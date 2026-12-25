import cookieParser from 'cookie-parser'
import cors from 'cors'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import helmet from 'helmet'
import errorMiddleware from './middleware/errorMiddleware.js'
import notFoundMiddleware from './middleware/notFoundMiddleware.js'
import { cacheTtlHeader, invalidateReadsAfterWrite } from './middleware/readCache.js'
import apiRoutes from './routes/index.js'
import ApiError from './utils/ApiError.js'
import { isClientOrigin } from './utils/clientOrigin.js'

export default function createApp(env) {
  const app = express()

  if (process.env.RENDER === 'true') app.set('trust proxy', 1)
  else if (env.NODE_ENV === 'development') app.set('trust proxy', 'loopback')

  app.disable('x-powered-by')
  app.use(helmet())
  app.use(cors({
    origin: (origin, callback) => callback(null, isClientOrigin(env, origin)),
    credentials: true,
    exposedHeaders: [cacheTtlHeader],
  }))

  app.use('/api', rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 120,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res, next) => next(new ApiError(429, 'Too many requests. Try again later.')),
  }))
  app.post('/api/organization/workspaces/:organizationId/promotions', express.json({ limit: '512kb' }))
  app.post('/api/organization/workspaces/:organizationId/homework', express.json({ limit: '4mb' }))
  app.post('/api/student/homework/:id/practice', express.json({ limit: '2mb' }))
  app.use(express.json({ limit: '100kb' }))
  app.use(express.urlencoded({ extended: false, limit: '100kb' }))
  app.use(cookieParser())

  app.get('/', (_req, res) => res.redirect('/api'))
  app.use('/api', invalidateReadsAfterWrite, apiRoutes(env))
  app.use(notFoundMiddleware)
  app.use(errorMiddleware)

  return app
}
