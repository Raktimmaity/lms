import { randomUUID } from 'node:crypto'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { v2 as cloudinary } from 'cloudinary'
import express from 'express'
import ApiError from './ApiError.js'

const contentTypes = { pdf: 'application/pdf', jpg: 'image/jpeg' }
const delivery = { resource_type: 'image', type: 'authenticated' }

export const readHomeworkFile = express.raw({
  type: Object.values(contentTypes), limit: '8mb', inflate: false,
})

function storage() {
  const { CLOUDINARY_CLOUD_NAME: cloud_name, CLOUDINARY_API_KEY: api_key, CLOUDINARY_API_SECRET: api_secret } = process.env
  if (!cloud_name || !api_key || !api_secret) {
    throw new ApiError(503, 'Homework file storage is not configured. Contact the organization administrator.')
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

export async function storeHomeworkFile({ buffer, format, name }) {
  const client = storage()
  const publicId = `english_tuition_homework/${randomUUID()}`
  try {
    const result = await new Promise((resolve, reject) => {
      client.uploader.upload_stream({
        ...delivery, public_id: publicId, overwrite: false, timeout: 30000,
      }, (error, asset) => error ? reject(error) : resolve(asset)).end(buffer)
    })
    return { publicId: result.public_id, format, name, size: buffer.length }
  } catch {
    throw new ApiError(502, 'The file could not be saved to Cloudinary. Try again.')
  }
}

export async function discardHomeworkFile(file) {
  try {
    await storage().uploader.destroy(file.publicId, delivery)
  } catch {
    console.warn('Could not clean up a homework upload.')
  }
}

export async function sendHomeworkFile(res, file) {
  const client = storage()
  let response
  try {
    const url = client.utils.private_download_url(file.publicId, file.format, {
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

  res.set({
    'Content-Type': contentTypes[file.format],
    'Content-Disposition': 'inline',
    'Cache-Control': 'private, no-store',
  })
  await pipeline(Readable.fromWeb(response.body), res)
}
