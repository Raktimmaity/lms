import { lazy, Suspense, useEffect, useLayoutEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { matchPath, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { Action, Panel, Resource } from '../components/admin/ui.jsx'
import SuperAdminLayout from '../layouts/SuperAdminLayout.jsx'
import SupportProvider from '../layouts/SupportProvider.jsx'
import BrowserPushPrompt from '../pages/student/BrowserPushPrompt.jsx'
import PrivateRoomEntry from '../pages/PrivateRoomEntry.jsx'
import NotFoundPage from '../pages/NotFoundPage.jsx'
import LoginPage from '../pages/auth/LoginPage.jsx'
import StudentPortalSkeleton from '../pages/student/StudentPortalSkeleton.jsx'
import { request } from '../services/api.js'
import { clearSession, homeFor, sessionFailed, sessionLoading, setSession } from '../store/auth.js'
import '../pages/student/studentTheme.css'

const ChangePassword = lazy(() => import('../pages/auth/ChangePassword.jsx'))
const StudentPortal = lazy(() => import('../pages/student/StudentPortal.jsx'))
const StudentNotificationLayout = lazy(() => import('../pages/student/StudentNotificationLayout.jsx'))
const StudentPracticeExam = lazy(() => import('../pages/student/StudentPracticeExam.jsx'))
const OrganizationDashboard = lazy(() => import('../pages/organization/OrganizationDashboard.jsx'))
const Dashboard = lazy(() => import('../pages/super-admin/Dashboard.jsx'))
const Profile = lazy(() => import('../pages/super-admin/Profile.jsx'))
const BatchDetails = lazy(() => import('../pages/super-admin/batches/BatchDetails.jsx'))
const BatchList = lazy(() => import('../pages/super-admin/batches/BatchList.jsx'))
const CreateBatch = lazy(() => import('../pages/super-admin/batches/CreateBatch.jsx'))
const EditBatch = lazy(() => import('../pages/super-admin/batches/EditBatch.jsx'))
const CreateOrganization = lazy(() => import('../pages/super-admin/organizations/CreateOrganization.jsx'))
const EditOrganization = lazy(() => import('../pages/super-admin/organizations/EditOrganization.jsx'))
const OrganizationDetails = lazy(() => import('../pages/super-admin/organizations/OrganizationDetails.jsx'))
const OrganizationList = lazy(() => import('../pages/super-admin/organizations/OrganizationList.jsx'))
const CreateTeacher = lazy(() => import('../pages/super-admin/teachers/CreateTeacher.jsx'))
const TeacherList = lazy(() => import('../pages/super-admin/teachers/TeacherList.jsx'))
const SupportPage = lazy(() => import('../pages/support/SupportPage.jsx'))

function RoleGate({ role }) {
  const { user, organizationCode, organizationId, csrfToken } = useSelector((state) => state.auth)
  if (!user || user.mustChangePassword || user.role !== role) return <Navigate to={homeFor(user, organizationCode)} replace />
  const pushEndpoint = role === 'STUDENT' ? '/student/notifications/push'
    : role === 'TEACHER' && organizationId ? `/organization/workspaces/${organizationId}/notifications/push` : null
  return <SupportProvider>
    <Outlet />
    {pushEndpoint && <BrowserPushPrompt key={csrfToken} endpoint={pushEndpoint} />}
  </SupportProvider>
}

export default function AppRoutes() {
  const dispatch = useDispatch()
  const { pathname } = useLocation()
  const { user, status, organizationCode } = useSelector((state) => state.auth)
  const isRoomEntry = Boolean(matchPath('/r/:slug', pathname))
  const isStudentRoute = /^\/student(?:\/|$)/i.test(pathname)
  const [studentDark, setStudentDark] = useState(() => {
    try {
      return localStorage.getItem('lms-student-theme') === 'dark'
    } catch {
      return false
    }
  })
  useLayoutEffect(() => {
    if (!isStudentRoute) return
    document.documentElement.dataset.studentTheme = studentDark ? 'dark' : 'light'
    return () => { delete document.documentElement.dataset.studentTheme }
  }, [isStudentRoute, studentDark])

  function toggleStudentTheme() {
    const next = !studentDark
    setStudentDark(next)
    try {
      localStorage.setItem('lms-student-theme', next ? 'dark' : 'light')
    } catch {
      // The theme still works for the current session.
    }
  }

  useEffect(() => {
    if (isRoomEntry || status !== 'loading') return
    const controller = new AbortController()
    const retryDelays = [2000, 5000]
    let timer
    async function restore(attempt = 0) {
      try {
        const session = await request('/auth/me', { signal: controller.signal, timeout: 30000 })
        if (!controller.signal.aborted) dispatch(setSession(session))
      } catch (error) {
        if (controller.signal.aborted) return
        if (error.sessionUnavailable) dispatch(clearSession())
        else if (attempt < retryDelays.length) timer = setTimeout(() => restore(attempt + 1), retryDelays[attempt])
        else dispatch(sessionFailed())
      }
    }
    void restore()
    return () => { controller.abort(); clearTimeout(timer) }
  }, [dispatch, isRoomEntry, status])

  const loadingPage = /^\/student\/?$/i.test(pathname) ? <StudentPortalSkeleton darkMode={studentDark} />
    : <main className="mx-auto max-w-5xl p-4"><Resource resource={{ loading: true }} /></main>
  if (isRoomEntry) return <Routes><Route path="/r/:slug" element={<PrivateRoomEntry />} /></Routes>
  if (status === 'loading') return loadingPage
  if (status === 'error') return (
    <main className="grid min-h-dvh place-items-center p-4">
      <Panel><p role="alert" className="mb-4">Unable to reach the server.</p>
        <Action onClick={() => dispatch(sessionLoading())}>Retry</Action>
      </Panel>
    </main>
  )

  return (
    <Suspense fallback={loadingPage}>
    <Routes>
      <Route path="/" element={<Navigate to={homeFor(user, organizationCode)} replace />} />
      <Route path="/login/:code?" element={user ? <Navigate to={homeFor(user)} replace /> : <LoginPage />} />
      <Route path="/change-password" element={<ChangePassword />} />
      <Route element={<RoleGate role="SUPER_ADMIN" />}>
        <Route path="/super-admin" element={<SuperAdminLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="organizations" element={<OrganizationList />} />
          <Route path="organizations/new" element={<CreateOrganization />} />
          <Route path="organizations/:id" element={<OrganizationDetails />} />
          <Route path="organizations/:id/edit" element={<EditOrganization />} />
          <Route path="teachers" element={<TeacherList />} />
          <Route path="teachers/new" element={<CreateTeacher />} />
          <Route path="batches" element={<BatchList />} />
          <Route path="batches/new" element={<CreateBatch />} />
          <Route path="batches/:id" element={<BatchDetails />} />
          <Route path="batches/:id/edit" element={<EditBatch />} />
          <Route path="profile" element={<Profile />} />
          <Route path="support" element={<SupportPage />} />
        </Route>
      </Route>
      <Route element={<RoleGate role="TEACHER" />}>
        <Route path="/organization/dashboard" element={<OrganizationDashboard />} />
      </Route>
      <Route element={<RoleGate role="STUDENT" />}>
        <Route element={<StudentNotificationLayout />}>
          <Route path="/student" element={<StudentPortal darkMode={studentDark} onToggleTheme={toggleStudentTheme} />} />
          <Route path="/student/practice/:lessonId" element={<StudentPracticeExam />} />
          <Route path="/student/sunday-practice" element={<StudentPracticeExam sunday />} />
          <Route path="/student/homework/:homeworkId/practice" element={<StudentPracticeExam />} />
          <Route path="/student/class-tests/:homeworkId" element={<StudentPracticeExam classTest />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
    </Suspense>
  )
}
