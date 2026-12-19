import multer from 'multer'
import ApiError from './ApiError.js'

const multipart = multer({
  limits: { files: 1, fileSize: 1024 * 1024, fields: 1, fieldSize: 16 * 1024, parts: 3, fieldNestingDepth: 0 },
}).single('logoImage')

export function readLogoUpload(req, res, next) {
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

export function logoDataUrl({ buffer, mimetype }) {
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
