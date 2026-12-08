import { randomUUID } from 'node:crypto'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { Worker } from 'node:worker_threads'
import { v2 as cloudinary } from 'cloudinary'
import express from 'express'
import ApiError from './ApiError.js'
import ApiResponse from './ApiResponse.js'

const contentTypes = { pdf: 'application/pdf', jpg: 'image/jpeg' }
const delivery = { resource_type: 'image', type: 'authenticated' }
const rawDelivery = { resource_type: 'raw', type: 'authenticated' }
const materialTypes = {
  ...contentTypes,
  png: 'image/png',
  webp: 'image/webp',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
}

export const readHomeworkFile = express.raw({
  type: Object.values(contentTypes), limit: '8mb', inflate: false,
})

function storage() {
  const { CLOUDINARY_CLOUD_NAME: cloud_name, CLOUDINARY_API_KEY: api_key, CLOUDINARY_API_SECRET: api_secret } = process.env
  if (!cloud_name || !api_key || !api_secret) {
    throw new ApiError(503, 'File storage is not configured. Contact the organization administrator.')
  }
  cloudinary.config({ cloud_name, api_key, api_secret, secure: true })
  return cloudinary
}

export function parseHomeworkFile({ buffer, contentType, originalName }, { pdfOnly = false } = {}) {
  const type = contentType?.split(';', 1)[0].toLowerCase()
  let format
  if (Buffer.isBuffer(buffer)) {
    if (type === contentTypes.pdf && buffer.subarray(0, 5).toString('ascii') === '%PDF-') format = 'pdf'
    if (!pdfOnly && type === contentTypes.jpg && buffer.length >= 4 &&
      buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) format = 'jpg'
  }
  if (!format) throw new ApiError(400, pdfOnly ? 'Select a valid PDF file.' : 'Select a valid PDF or JPG file.')

  const name = (originalName ?? '').split(/[\\/]/).at(-1).replace(/[\u0000-\u001f\u007f]/gu, '').trim().slice(0, 120)
  return { buffer, format, name: name || `homework.${format}` }
}

export function validateHomeworkFile(req, options) {
  let originalName = ''
  try {
    originalName = decodeURIComponent(req.get('X-File-Name') || '')
  } catch {
    // Use a generic name when a client sends an invalid encoded filename.
  }
  return parseHomeworkFile({
    buffer: req.body, contentType: req.get('Content-Type'), originalName,
  }, options)
}

export function parseLessonMaterial({ buffer, originalname }) {
  const name = originalname.split(/[\\/]/).at(-1).replace(/[\u0000-\u001f\u007f]/gu, '').trim()
  const extension = name.split('.').at(-1).toLowerCase()
  const format = extension === 'jpeg' ? 'jpg' : extension
  const signatures = {
    pdf: () => buffer.subarray(0, 5).equals(Buffer.from('%PDF-')),
    jpg: () => buffer.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex')),
    png: () => buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')),
    webp: () => buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP',
    doc: () => buffer.subarray(0, 8).equals(Buffer.from('d0cf11e0a1b11ae1', 'hex')),
    docx: () => buffer.subarray(0, 4).equals(Buffer.from('504b0304', 'hex')) &&
      buffer.includes('[Content_Types].xml') && buffer.includes('word/document.xml'),
  }
  if (!Object.hasOwn(signatures, format) || !signatures[format]()) {
    throw new ApiError(400, 'Select a valid PDF, Word, JPG, PNG, or WebP file.')
  }
  return { buffer, format, name: name.length > 120 ? `${name.slice(0, 115)}.${format}` : name }
}

export async function storeHomeworkFile({ buffer, format, name }, { lesson = false } = {}) {
  const client = storage()
  const publicId = lesson ? `english_tuition_lessons/${randomUUID()}.${format}` : `english_tuition_homework/${randomUUID()}`
  try {
    const result = await new Promise((resolve, reject) => {
      client.uploader.upload_stream({
        ...(lesson ? rawDelivery : delivery), public_id: publicId, overwrite: false, timeout: 30000,
      }, (error, asset) => error ? reject(error) : resolve(asset)).end(buffer)
    })
    return { publicId: result.public_id, format, name, size: buffer.length }
  } catch {
    throw new ApiError(502, 'The file could not be saved to Cloudinary. Try again.')
  }
}

export async function discardHomeworkFile(file, { lesson = false } = {}) {
  try {
    await storage().uploader.destroy(file.publicId, lesson ? rawDelivery : delivery)
    return true
  } catch {
    console.warn('Could not clean up a file upload.')
    return false
  }
}

async function wordPreview(body) {
  const chunks = []
  let size = 0
  for await (const chunk of body) {
    size += chunk.byteLength
    if (size > 8 * 1024 * 1024) throw new ApiError(413, 'This Word file is too large to preview.')
    chunks.push(chunk)
  }
  const worker = new Worker(new URL('./wordPreviewWorker.js', import.meta.url), {
    workerData: Buffer.concat(chunks, size),
    resourceLimits: { maxOldGenerationSizeMb: 64 },
    execArgv: [],
  })
  try {
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Preview timed out')), 5000)
      worker.once('message', (text) => { clearTimeout(timer); resolve(text) })
      worker.once('error', (error) => { clearTimeout(timer); reject(error) })
      worker.once('exit', () => { clearTimeout(timer); reject(new Error('Preview ended')) })
    })
  } catch {
    throw new ApiError(422, 'This Word document could not be previewed. You can still download the file.')
  } finally {
    await worker.terminate()
  }
}

export async function sendHomeworkFile(res, file, { lesson = false, previewText = false } = {}) {
  const client = storage()
  let response
  try {
    const url = lesson
      ? client.url(file.publicId, { ...rawDelivery, sign_url: true })
      : client.utils.private_download_url(file.publicId, file.format, {
        ...delivery, attachment: false, expires_at: Math.floor(Date.now() / 1000) + 120,
      })
    response = await fetch(url, { signal: AbortSignal.timeout(30000) })
  } catch {
    throw new ApiError(502, 'Cloudinary could not retrieve this file.')
  }
  if (!response.ok || !response.body) {
    await response.body?.cancel()
    throw new ApiError(502, 'Cloudinary could not retrieve this file.')
  }

  res.set('Cache-Control', 'private, no-store')
  if (lesson && previewText && ['doc', 'docx'].includes(file.format)) {
    const text = await wordPreview(response.body)
    return res.json(new ApiResponse('Word preview retrieved', { text }))
  }

  res.set({
    'Content-Type': (lesson ? materialTypes : contentTypes)[file.format],
    'Content-Disposition': lesson ? 'attachment' : 'inline',
  })
  await pipeline(Readable.fromWeb(response.body), res)
}
