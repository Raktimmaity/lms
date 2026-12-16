import bcrypt from 'bcryptjs'
import { Router } from 'express'
import multer from 'multer'
import { z } from 'zod'
import Batch from '../models/Batch.js'
import Organization, { organizationTypes, tuitionTypes } from '../models/Organization.js'
import Membership from '../models/OrganizationMembership.js'
import User, { statuses } from '../models/User.js'
import { clearLoginBranding } from '../utils/loginBranding.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { code, lockOrganization, transaction } from '../utils/management.js'
import { deleteOrganization } from '../utils/deleteOrganization.js'
import { email, literalSearch, mobile, name, objectId, paginate, paging, parse, parsePatch, primarySubject } from '../utils/validation.js'
import { accountUsername, encryptPhone, phoneHash, protectMobile, protectUsername, publicOrganizationPhone } from '../utils/phoneProtection.js'

const router = Router()
const status = z.enum(statuses)
const type = z.enum(organizationTypes)
const schema = z.strictObject({
  name, type, status: status.default('ACTIVE'),
  primarySubject: primarySubject.default('English'),
  logo: z.union([z.url({ protocol: /^https?$/ }).max(500), z.literal('')]).optional(),
  description: z.string().trim().max(2000).optional(),
  contactPerson: z.string().trim().max(120).optional(),
  email: z.union([email, z.literal('')]).optional(),
  mobile: z.union([mobile, z.literal('')]).optional(),
  address: z.string().trim().max(500).optional(),
})
const query = z.strictObject({ ...paging, status: status.optional(), type: type.optional() })
const createSchema = schema.extend({ mobile })
const temporaryPassword = 'nopass'
const multipart = multer({
  limits: { files: 1, fileSize: 1024 * 1024, fields: 1, fieldSize: 16 * 1024, parts: 3, fieldNestingDepth: 0 },
}).single('logoImage')

function readLogoUpload(req, res, next) {
  if (!req.is('multipart/form-data')) return next()
  multipart(req, res, (error) => {
    if (error?.code === 'LIMIT_FILE_SIZE') return next(new ApiError(413, 'The logo must be 1 MB or smaller.'))
    if (error) return next(new ApiError(400, 'Upload one image using the organization form.'))
    try {
      req.body = JSON.parse(req.body.organization)
    } catch {
      return next(new ApiError(400, 'Invalid organization details.'))
    }
    next()
  })
}

function logoDataUrl({ buffer, mimetype }) {
  const signatures = {
    'image/png': () => buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')),
    'image/jpeg': () => buffer.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex')),
    'image/webp': () => buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP',
  }
  if (!Object.hasOwn(signatures, mimetype) || !signatures[mimetype]()) {
    throw new ApiError(400, 'Select a valid PNG, JPEG, or WebP image.')
  }
  return `data:${mimetype};base64,${buffer.toString('base64')}`
}

async function counts(ids) {
  const [teachers, batches] = await Promise.all([
    Membership.aggregate([{ $match: { organizationId: { $in: ids }, status: 'ACTIVE' } }, { $group: { _id: '$organizationId', total: { $sum: 1 } } }]),
    Batch.aggregate([{ $match: { organizationId: { $in: ids } } }, { $group: { _id: '$organizationId', total: { $sum: 1 } } }]),
  ])
  return [new Map(teachers.map((row) => [String(row._id), row.total])),
    new Map(batches.map((row) => [String(row._id), row.total]))]
}

router.post('/', async (req, res) => {
  const values = parse(createSchema, req.body)
  const loginId = values.mobile
  const passwordHash = await bcrypt.hash(temporaryPassword, 12)
  const organization = await transaction(async (session) => {
    if (await User.exists({ $or: [{ username: accountUsername(loginId) }, { mobile: phoneHash(loginId) }] }).session(session)) {
      throw new ApiError(409, 'This mobile number is already used for an account.')
    }
    const [teacher] = await User.create([{
      name: values.contactPerson || values.name,
      primarySubject: values.primarySubject,
      ...protectUsername(loginId),
      ...protectMobile(loginId),
      email: values.email || undefined,
      passwordHash,
      role: 'TEACHER',
      mustChangePassword: true,
    }], { session })
    const [created] = await Organization.create([{
      ...values,
      mobile: encryptPhone(loginId),
      organizationCode: code('ORG'),
      createdBy: req.user._id,
      teacherAccountId: teacher._id,
    }], { session })
    await Membership.create([{ userId: teacher._id, organizationId: created._id }], { session })
    return created
  })
  res.set('Cache-Control', 'no-store')
  res.status(201).json(new ApiResponse('Organization login created', {
    ...organization.toJSON(),
    credentials: { loginId, temporaryPassword },
  }))
})

router.get('/', async (req, res) => {
  const { search, type, status, ...page } = parse(query, req.query)
  const filter = { ...(type && { type }), ...(status && { status }) }
  if (search) {
    const term = literalSearch(search)
    filter.$or = [{ name: term }, { organizationCode: term }]
  }
  const results = await paginate(Organization, filter, page)
  const [teachers, batches] = await counts(results.items.map(({ _id }) => _id))
  results.items = results.items.map((item) => ({
    ...publicOrganizationPhone(item), teacherCount: teachers.get(String(item._id)) ?? 0, batchCount: batches.get(String(item._id)) ?? 0,
  }))
  res.json(new ApiResponse('Organizations retrieved', results))
})

router.get('/:id', async (req, res) => {
  const id = parse(objectId, req.params.id)
  const organization = await Organization.findById(id).select('+uploadedLogo').lean()
  if (!organization) throw new ApiError(404, 'Organization not found.')
  const [teachers, batches, activeBatches] = await Promise.all([
    Membership.countDocuments({ organizationId: id, status: 'ACTIVE' }),
    Batch.countDocuments({ organizationId: id }),
    Batch.countDocuments({ organizationId: id, status: 'ACTIVE' }),
  ])
  res.json(new ApiResponse('Organization retrieved', {
    ...publicOrganizationPhone(organization), teacherCount: teachers, batchCount: batches, activeBatchCount: activeBatches,
  }))
})

router.patch('/:id', readLogoUpload, async (req, res) => {
  const id = parse(objectId, req.params.id)
  const changes = parsePatch(schema, req.body)
  const uploadedLogo = req.file ? logoDataUrl(req.file) : undefined
  if (changes.mobile) changes.mobile = encryptPhone(changes.mobile)
  const updated = await transaction(async (session) => {
    const organization = await lockOrganization(id, session)
    if (changes.type && !tuitionTypes.includes(changes.type) &&
      await Batch.exists({ organizationId: id, monthlyFee: { $gt: 0 } }).session(session)) {
      throw new ApiError(409, 'Set existing batch fees to zero before changing to this organization type.')
    }
    organization.set(changes)
    if (uploadedLogo) {
      organization.uploadedLogo = uploadedLogo
    } else if (Object.hasOwn(changes, 'logo')) {
      organization.uploadedLogo = undefined
      organization.markModified('uploadedLogo')
    }
    return organization.save({ session })
  })
  clearLoginBranding(updated.organizationCode)
  const organization = updated.toJSON()
  delete organization.uploadedLogo
  res.json(new ApiResponse('Organization updated', organization))
})

router.patch('/:id/status', async (req, res) => {
  const id = parse(objectId, req.params.id)
  const changes = parse(z.strictObject({ status }), req.body)
  const updated = await Organization.findByIdAndUpdate(id, changes, { returnDocument: 'after' })
  if (!updated) throw new ApiError(404, 'Organization not found.')
  clearLoginBranding(updated.organizationCode)
  res.json(new ApiResponse('Organization status updated', updated))
})

router.delete('/:id', async (req, res) => {
  const id = parse(objectId, req.params.id)
  const { confirmation } = parse(z.strictObject({ confirmation: z.string().trim().min(1).max(120) }), req.body)
  await deleteOrganization(id, confirmation)
  clearLoginBranding(confirmation)
  res.json(new ApiResponse('Organization permanently deleted'))
})

export default router
