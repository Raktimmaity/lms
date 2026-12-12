import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { loadEnv } from '../src/config/env.js'
import { connectDatabase, disconnectDatabase } from '../src/config/database.js'
import User from '../src/models/User.js'
import { accountUsername, protectUsername } from '../src/utils/phoneProtection.js'
import { verifyPhoneDataKey } from '../src/utils/migratePhoneData.js'
import { email, name, password, username } from '../src/utils/validation.js'

const schema = z.object({
  SUPER_ADMIN_NAME: name,
  SUPER_ADMIN_USERNAME: username,
  SUPER_ADMIN_EMAIL: email,
  SUPER_ADMIN_PASSWORD: password,
})

async function seed() {
  const { MONGODB_URI } = loadEnv({ requireJwt: false })
  const result = schema.safeParse(process.env)
  if (!result.success) {
    const fields = result.error.issues.map(({ path }) => path[0])
    console.error(`Set valid seed variables: ${fields.join(', ')}.`)
    process.exitCode = 1
    return
  }

  const values = result.data
  try {
    await connectDatabase(MONGODB_URI)
    await verifyPhoneDataKey()
    await User.init()
    const login = values.SUPER_ADMIN_USERNAME
    const usernameFilter = { username: { $in: [accountUsername(login), login] } }
    let existing = await User.findOne(usernameFilter)
    if (!existing) {
      try {
        await User.create({
          name: values.SUPER_ADMIN_NAME,
          ...protectUsername(login),
          email: values.SUPER_ADMIN_EMAIL,
          passwordHash: await bcrypt.hash(values.SUPER_ADMIN_PASSWORD, 12),
          role: 'SUPER_ADMIN',
        })
        console.info('Super Admin created. First login requires a password change.')
        return
      } catch (error) {
        if (error.code !== 11000) throw error
        existing = await User.findOne(usernameFilter)
      }
    }

    if (existing?.role !== 'SUPER_ADMIN') {
      console.error('The seed username is already assigned to another role.')
      process.exitCode = 1
      return
    }

    console.info('Super Admin already exists.')
  } finally {
    await disconnectDatabase()
  }
}

seed().catch(() => {
  console.error('Super Admin seed failed. Check the backend configuration and database connection.')
  process.exitCode = 1
})
