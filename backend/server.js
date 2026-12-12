import { once } from 'node:events'
import { createServer } from 'node:http'
import { loadEnv } from './src/config/env.js'

async function main() {
  let env
  try {
    env = loadEnv()
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
    return
  }

  const [{ default: createApp }, { connectDatabase, disconnectDatabase }, { startOrganizationFileCleanup }] = await Promise.all([
    import('./src/app.js'),
    import('./src/config/database.js'),
    import('./src/utils/organizationFileCleanup.js'),
  ])
  const server = createServer(createApp(env))
  let stopping = false
  let stopFileCleanup

  const startup = (async () => {
    try {
      await connectDatabase(env.MONGODB_URI)
      const { initializeModels } = await import('./src/models/index.js')
      await initializeModels()
    } catch {
      if (!stopping) {
        console.error('MongoDB startup connection failed. Check the Atlas URI, database user, and IP access list.')
        process.exitCode = 1
      }
      return
    }

    if (stopping) return

    try {
      const { migratePhoneData } = await import('./src/utils/migratePhoneData.js')
      await migratePhoneData()
    } catch {
      if (!stopping) {
        console.error('Phone data migration failed. Check PHONE_DATA_KEY and database write access.')
        process.exitCode = 1
      }
      return
    }

    if (stopping) return

    try {
      const listening = once(server, 'listening')
      server.listen(env.PORT, '0.0.0.0')
      await listening
      if (!stopping) stopFileCleanup = startOrganizationFileCleanup()
      console.info(`English Tuition LMS API listening on port ${env.PORT}.`)
    } catch (error) {
      console.error(error.code === 'EADDRINUSE'
        ? `Port ${env.PORT} is already in use.`
        : 'The HTTP server could not start.')
      process.exitCode = 1
    }
  })()

  async function shutdown() {
    if (stopping) return

    stopping = true
    const timeout = setTimeout(() => {
      console.error('Graceful shutdown timed out.')
      process.exit(1)
    }, 15000).unref()

    try {
      await startup
      stopFileCleanup?.()
      if (server.listening) {
        await new Promise((resolve, reject) => {
          server.close((error) => error ? reject(error) : resolve())
        })
      }
    } finally {
      try {
        await disconnectDatabase()
      } finally {
        clearTimeout(timeout)
      }
    }
  }

  function requestShutdown() {
    shutdown().catch(() => {
      console.error('Server shutdown failed.')
      process.exitCode = 1
    })
  }

  process.once('SIGINT', requestShutdown)
  process.once('SIGTERM', requestShutdown)

  await startup
  if (process.exitCode === 1) await shutdown()
}

main().catch(() => {
  console.error('Backend initialization failed.')
  process.exitCode = 1
})
