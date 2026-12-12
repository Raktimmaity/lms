import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { pathToFileURL } from 'node:url'
import bcrypt from 'bcryptjs'
import { loadEnv } from '../src/config/env.js'
import { connectDatabase, disconnectDatabase } from '../src/config/database.js'
import User from '../src/models/User.js'
import { accountUsername } from '../src/utils/phoneProtection.js'
import { verifyPhoneDataKey } from '../src/utils/migratePhoneData.js'
import { password, username } from '../src/utils/validation.js'

export async function resetSuperAdminPassword(login, newPassword) {
  const identifier = username.parse(login)
  const passwordHash = await bcrypt.hash(password.parse(newPassword), 12)
  const result = await User.updateOne(
    { username: { $in: [accountUsername(identifier), identifier] }, role: 'SUPER_ADMIN', status: 'ACTIVE' },
    { $set: { passwordHash, mustChangePassword: false }, $inc: { tokenVersion: 1 } },
  )
  return result.matchedCount === 1
}

async function promptForPassword() {
  const silentOutput = new Writable({ write(_chunk, _encoding, done) { done() } })
  const terminal = createInterface({ input: process.stdin, output: silentOutput, terminal: true })
  const controller = new AbortController()
  terminal.once('SIGINT', () => controller.abort())
  terminal.once('close', () => controller.abort())

  async function ask(prompt) {
    process.stdout.write(prompt)
    try {
      return await terminal.question('', { signal: controller.signal })
    } finally {
      process.stdout.write('\n')
    }
  }

  try {
    const candidate = await ask('New Super Admin password (hidden): ')
    const validation = password.safeParse(candidate)
    if (!validation.success) {
      console.error(validation.error.issues[0].message)
      return null
    }
    if (candidate !== await ask('Confirm new password (hidden): ')) {
      console.error('The passwords did not match.')
      return null
    }
    return candidate
  } finally {
    terminal.close()
  }
}

async function main() {
  if (!process.stdin.isTTY) {
    console.error('Run the reset command in an interactive terminal.')
    process.exitCode = 1
    return
  }

  const { MONGODB_URI } = loadEnv({ requireJwt: false })
  const login = process.argv[2] || process.env.SUPER_ADMIN_USERNAME
  if (!username.safeParse(login).success) {
    console.error('Set SUPER_ADMIN_USERNAME in backend/.env or pass the username after --.')
    process.exitCode = 1
    return
  }

  const candidate = await promptForPassword()
  if (candidate === null) {
    process.exitCode = 1
    return
  }

  try {
    await connectDatabase(MONGODB_URI)
    await verifyPhoneDataKey()
    if (!(await resetSuperAdminPassword(login, candidate))) {
      console.error('No active Super Admin matched that username.')
      process.exitCode = 1
      return
    }

    console.info('Super Admin password reset. Previous sessions were signed out.')
  } finally {
    await disconnectDatabase()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.name === 'AbortError' ? 'Password reset cancelled.' : 'Password reset failed. Check the backend configuration and database connection.')
    process.exitCode = 1
  })
}
