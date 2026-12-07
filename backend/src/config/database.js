import mongoose from 'mongoose'

mongoose.connection.on('connected', () => console.info('MongoDB connected.'))
mongoose.connection.on('disconnected', () => console.info('MongoDB disconnected.'))
mongoose.connection.on('error', () => console.error('MongoDB connection error.'))

export function connectDatabase(uri) {
  return mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 })
}

export function disconnectDatabase() {
  return mongoose.disconnect()
}
