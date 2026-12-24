import toast from 'react-hot-toast'
import { useList } from './useResource.js'
import { useNotificationUpdates } from './useNotificationUpdates.js'
import { request } from '../services/api.js'

export function useTeacherNotifications(organizationId, csrfToken) {
  const endpoint = organizationId ? `/organization/workspaces/${organizationId}/notifications` : null
  const list = useList(endpoint)
  useNotificationUpdates(endpoint && csrfToken, list.retry)

  async function markRead(id) {
    try {
      await request(`${endpoint}/${id ? `${id}/read` : 'read-all'}`, { method: 'patch' })
      list.retry()
    } catch (error) {
      toast.error(error.message)
    }
  }

  return {
    ...list, markRead, pushEndpoint: endpoint ? `${endpoint}/push` : null,
    unread: (list.data ?? list.previousData)?.unread ?? 0,
  }
}
