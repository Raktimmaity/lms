import OrganizationFileCleanup from '../models/OrganizationFileCleanup.js'
import { discardHomeworkFile } from './homeworkStorage.js'

export function startOrganizationFileCleanup() {
  let running = false

  async function clean() {
    if (running) return
    running = true
    try {
      const jobs = await OrganizationFileCleanup.find({ retryAt: { $lte: new Date() } })
        .sort({ retryAt: 1, _id: 1 }).limit(15).lean()
      await Promise.all(jobs.map(async (job) => {
        if (await discardHomeworkFile(job, { lesson: job.lesson })) {
          await OrganizationFileCleanup.deleteOne({ _id: job._id })
        } else {
          await OrganizationFileCleanup.updateOne({ _id: job._id }, { $set: { retryAt: new Date(Date.now() + 60_000) } })
        }
      }))
    } catch {
      console.warn('Organization file cleanup could not complete. It will retry.')
    } finally {
      running = false
    }
  }

  void clean()
  const timer = setInterval(clean, 15_000)
  timer.unref()
  return () => clearInterval(timer)
}
