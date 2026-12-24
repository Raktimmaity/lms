import { createContext, useContext } from 'react'

export const SupportContext = createContext({ unread: 0, revision: 0, refresh() {} })

export function useSupport() {
  return useContext(SupportContext)
}
