import { loadEnv } from '../src/config/env.js'
import { connectDatabase, disconnectDatabase } from '../src/config/database.js'
import Batch from '../src/models/Batch.js'

try {
  const { MONGODB_URI } = loadEnv({ requireJwt: false })
  await connectDatabase(MONGODB_URI)
  const regular = await Batch.collection.updateMany(
    { batchType: { $exists: false }, type: { $ne: 'GRAMMAR_SPECIAL' } },
    { $set: { batchType: 'regular', accessPolicy: { mode: 'enrolled_only' } } },
  )
  const special = await Batch.collection.updateMany(
    { batchType: { $exists: false }, type: 'GRAMMAR_SPECIAL' },
    { $set: { batchType: 'special' } },
  )
  console.info(`Updated ${regular.modifiedCount} regular and ${special.modifiedCount} legacy special batches.`)
} catch (error) {
  console.error('Batch category migration failed.', error.name)
  process.exitCode = 1
} finally {
  await disconnectDatabase()
}
