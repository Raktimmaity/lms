import mongoose from 'mongoose'
import ApiResponse from '../utils/ApiResponse.js'

export function getHealth(req, res) {
  const connected = mongoose.connection.readyState === 1
  const data = {
    application: 'English Tuition LMS',
    status: connected ? 'healthy' : 'unavailable',
    database: connected ? 'connected' : 'unavailable',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
  }

  res.set('Cache-Control', 'no-store')

  if (!connected) {
    return res.status(503).json({ success: false, message: 'Database unavailable', data })
  }

  return res.json(new ApiResponse('English Tuition LMS API is running', data))
}
