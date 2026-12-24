import { useReducer } from 'react'
import { useSelector } from 'react-redux'
import { useResource } from '../hooks/useResource.js'
import { useNotificationUpdates } from '../hooks/useNotificationUpdates.js'
import { SupportContext } from '../hooks/SupportContext.js'

export default function SupportProvider({ children }) {
  const { user, csrfToken } = useSelector((state) => state.auth)
  const [revision, increment] = useReducer((value) => value + 1, 0)
  const count = useResource(user.role === 'STUDENT' ? null : '/support/unread')
  function refresh() {
    increment()
    if (user.role !== 'STUDENT') count.retry()
  }
  useNotificationUpdates(csrfToken, refresh, 'support')
  return <SupportContext.Provider value={{
    revision, refresh, unread: (count.data ?? count.previousData)?.unread ?? 0,
  }}>{children}</SupportContext.Provider>
}
