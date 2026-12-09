import { randomUUID } from 'node:crypto'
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
const maxFileBytes = 8 * 1024 * 1024
const maxCachedBytes = 64 * 1024 * 1024
const fileCacheTtl = 5 * 60_000
const cachedFiles = new Map()
const pendingFiles = new Map()
let cachedBytes = 0

function evictFile(key) {
  const cached = cachedFiles.get(key)
  if (!cached) return
  cachedBytes -= cached.bytes.length
  cachedFiles.delete(key)
}

function fileCacheKey(file, lesson) {
  return `${lesson ? 'material' : 'homework'}:${file.format}:${file.publicId}`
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
  const key = fileCacheKey(file, lesson)
  evictFile(key)
  pendingFiles.delete(key)
  try {
    await storage().uploader.destroy(file.publicId, lesson ? rawDelivery : delivery)
    return true
  } catch {
    console.warn('Could not clean up a file upload.')
    return false
  }
}

async function wordPreview(bytes) {
  const worker = new Worker(new URL('./wordPreviewWorker.js', import.meta.url), {
    workerData: bytes,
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

async function loadFile(file, lesson) {
  const client = storage()
  try {
    const url = lesson
      ? client.url(file.publicId, { ...rawDelivery, sign_url: true })
      : client.utils.private_download_url(file.publicId, file.format, {
        ...delivery, attachment: false, expires_at: Math.floor(Date.now() / 1000) + 120,
      })
    const response = await fetch(url, { signal: AbortSignal.timeout(30000) })
    if (!response.ok || !response.body) {
      await response.body?.cancel()
      throw new Error('File response unavailable')
    }
    const chunks = []
    let size = 0
    for await (const chunk of response.body) {
      size += chunk.byteLength
      if (size > maxFileBytes) throw new ApiError(413, 'This file is too large to load.')
      chunks.push(chunk)
    }
    return Buffer.concat(chunks, size)
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new ApiError(502, 'Cloudinary could not retrieve this file.')
  }
}

async function readStoredFile(file, lesson) {
  const key = fileCacheKey(file, lesson)
  const cached = cachedFiles.get(key)
  if (cached?.expiresAt > Date.now()) {
    cachedFiles.delete(key)
    cachedFiles.set(key, cached)
    return cached
  }
  evictFile(key)
  if (pendingFiles.has(key)) return pendingFiles.get(key)

  const pending = loadFile(file, lesson).then((bytes) => {
    const entry = { bytes, expiresAt: Date.now() + fileCacheTtl }
    if (pendingFiles.get(key) === pending) {
      while (cachedFiles.size >= 128 || cachedBytes + bytes.length > maxCachedBytes) {
        evictFile(cachedFiles.keys().next().value)
      }
      cachedFiles.set(key, entry)
      cachedBytes += bytes.length
    }
    return entry
  }).finally(() => {
    if (pendingFiles.get(key) === pending) pendingFiles.delete(key)
  })
  pendingFiles.set(key, pending)
  return pending
}

export async function sendHomeworkFile(res, file, { lesson = false, previewText = false } = {}) {
  const entry = await readStoredFile(file, lesson)

  res.set('Cache-Control', 'private, no-store')
  if (lesson && previewText && ['doc', 'docx'].includes(file.format)) {
    entry.preview ??= wordPreview(entry.bytes).catch((error) => {
      delete entry.preview
      throw error
    })
    return res.json(new ApiResponse('Word preview retrieved', { text: await entry.preview }))
  }

  res.set({
    'Content-Type': (lesson ? materialTypes : contentTypes)[file.format],
    'Content-Disposition': lesson ? 'attachment' : 'inline',
    'Content-Length': String(entry.bytes.length),
  })
  return res.end(entry.bytes)
}
