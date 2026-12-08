import { lazy, Suspense, useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { Action, Panel } from '../components/admin/ui.jsx'
import SuperAdminLayout from '../layouts/SuperAdminLayout.jsx'
import NotFoundPage from '../pages/NotFoundPage.jsx'
import { request } from '../services/api.js'
import { clearSession, homeFor, sessionFailed, sessionLoading, setSession } from '../store/auth.js'

const LoginPage = lazy(() => import('../pages/auth/LoginPage.jsx'))
const ChangePassword = lazy(() => import('../pages/auth/ChangePassword.jsx'))
const StudentPortal = lazy(() => import('../pages/student/StudentPortal.jsx'))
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

function RoleGate({ role }) {
  const { user, organizationCode } = useSelector((state) => state.auth)
  if (!user || user.mustChangePassword || user.role !== role) return <Navigate to={homeFor(user, organizationCode)} replace />
  return <Outlet />
}

export default function AppRoutes() {
  const dispatch = useDispatch()
  const { user, status, organizationCode } = useSelector((state) => state.auth)
  useEffect(() => {
    if (status !== 'loading') return
    const controller = new AbortController()
    request('/auth/me', { signal: controller.signal }).then(
      (session) => dispatch(setSession(session)),
      (error) => {
        if (!controller.signal.aborted) dispatch(error.status === 401 ? clearSession() : sessionFailed())
      },
    )
    return () => controller.abort()
  }, [dispatch, status])

  if (status === 'loading') return <main role="status" className="grid min-h-dvh place-items-center p-4 text-sm text-secondary">Loading your session…</main>
  if (status === 'error') return (
    <main className="grid min-h-dvh place-items-center p-4">
      <Panel><p role="alert" className="mb-4">Unable to reach the server.</p>
        <Action onClick={() => dispatch(sessionLoading())}>Retry</Action>
        <span className="ml-2"><Action quiet to={homeFor(null, organizationCode)} onClick={() => dispatch(clearSession())}>Go to login</Action></span>
      </Panel>
    </main>
  )

  return (
    <Suspense fallback={<main role="status" className="p-6 text-sm text-secondary">Loading page?</main>}>
    <Routes>
      <Route path="/" element={<Navigate to={homeFor(user, organizationCode)} replace />} />
      <Route path="/login/:code?" element={<LoginPage />} />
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
        </Route>
      </Route>
      <Route element={<RoleGate role="TEACHER" />}>
        <Route path="/organization/dashboard" element={<OrganizationDashboard />} />
      </Route>
      <Route element={<RoleGate role="STUDENT" />}>
        <Route path="/student" element={<StudentPortal />} />
        <Route path="/student/practice/:lessonId" element={<StudentPracticeExam />} />
        <Route path="/student/homework/:homeworkId/practice" element={<StudentPracticeExam />} />
        <Route path="/student/class-tests/:homeworkId" element={<StudentPracticeExam classTest />} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
    </Suspense>
  )
}
