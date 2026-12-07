import ApiError from '../utils/ApiError.js'

const requestErrors = new Map([
  ['entity.parse.failed', new ApiError(400, 'Invalid request body')],
  ['request.aborted', new ApiError(400, 'Request was interrupted')],
  ['request.size.invalid', new ApiError(400, 'Invalid request body size')],
  ['entity.too.large', new ApiError(413, 'Request body is too large')],
  ['parameters.too.many', new ApiError(413, 'Too many form parameters')],
  ['charset.unsupported', new ApiError(415, 'Unsupported request character set')],
  ['encoding.unsupported', new ApiError(415, 'Unsupported request encoding')],
])

export default function errorMiddleware(error, req, res, next) {
  if (res.headersSent) return next(error)

  if (error?.code === 11000) {
    return res.status(409).json({ success: false, message: 'A record with this identifier already exists.' })
  }

  const publicError = error instanceof ApiError ? error : requestErrors.get(error?.type)
  if (!publicError) {
    console.error('An unexpected API error occurred.')
    return res.status(500).json({ success: false, message: 'Internal server error' })
  }

  const { status, message, errors } = publicError
  return res.status(status).json({ success: false, message, ...(errors && { errors }) })
}
