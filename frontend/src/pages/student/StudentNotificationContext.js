import { createContext, useContext } from 'react'

export const StudentNotificationContext = createContext(null)
export const useStudentNotifications = () => useContext(StudentNotificationContext)
