
import {
  Building2,
  GraduationCap,
  Layers3,
  UsersRound,
  ArrowUpRight,
  ArrowRight,
  Plus,
  UserPlus,
  LayoutDashboard,
  Activity,
  CheckCircle2,
  CircleDashed,
  Clock3,
  Sparkles,
  ChevronRight,
  CalendarDays,
  Inbox,
} from 'lucide-react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import {
  Panel,
  Resource,
  Status,
} from '../../components/admin/ui.jsx'
import { useResource } from '../../hooks/useResource.js'

const root = '/super-admin'

const metrics = [
  {
    label: 'Total Organizations',
    key: 'totalOrganizations',
    icon: Building2,
    iconStyle: 'bg-indigo-50 text-indigo-600',
    accent: 'bg-indigo-500',
    path: 'organizations',
    description: 'Registered organizations',
  },
  {
    label: 'Total Teachers',
    key: 'totalTeachers',
    icon: UsersRound,
    iconStyle: 'bg-sky-50 text-sky-600',
    accent: 'bg-sky-500',
    path: 'teachers',
    description: 'Registered teachers',
  },
  {
    label: 'Active Batches',
    key: 'activeBatches',
    icon: Layers3,
    iconStyle: 'bg-emerald-50 text-emerald-600',
    accent: 'bg-emerald-500',
    path: 'batches',
    description: 'Currently active batches',
  },
  {
    label: 'Total Students',
    key: 'totalStudents',
    icon: GraduationCap,
    iconStyle: 'bg-amber-50 text-amber-600',
    accent: 'bg-amber-500',
    description: 'Registered students',
  },
]

const quickActions = [
  {
    title: 'Create Organization',
    description: 'Register a new institution',
    icon: Building2,
    path: 'organizations/new',
    style: 'bg-indigo-50 text-indigo-600',
  },
  {
    title: 'Add Teacher',
    description: 'Onboard a new teacher',
    icon: UserPlus,
    path: 'teachers/new',
    style: 'bg-sky-50 text-sky-600',
  },
  {
    title: 'Create Batch',
    description: 'Set up a new learning batch',
    icon: Layers3,
    path: 'batches/new',
    style: 'bg-emerald-50 text-emerald-600',
  },
]

const formatNumber = (value) =>
  Number(value ?? 0).toLocaleString('en-IN')

const getPercentage = (value, total) => {
  if (!total || total <= 0) return 0

  return Math.min(
    100,
    Math.max(0, Math.round((Number(value ?? 0) / total) * 100))
  )
}

/* ========================================
   SECTION HEADING
======================================== */

function SectionHeading({ title, description, icon: Icon }) {
  return (
    <div className="mb-4 flex items-start gap-3">
      {Icon && (
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
          <Icon size={19} aria-hidden="true" />
        </div>
      )}

      <div>
        <h2 className="text-base font-bold text-slate-900 sm:text-lg">
          {title}
        </h2>

        {description && (
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            {description}
          </p>
        )}
      </div>
    </div>
  )
}

/* ========================================
   STATISTICS CARD
======================================== */

function MetricCard({ metric, data }) {
  const Icon = metric.icon

  return (
    <Panel className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-md sm:p-5">
      <div
        className={`absolute left-0 top-5 h-9 w-1 rounded-r-full ${metric.accent}`}
        aria-hidden="true"
      />

      <div className="flex items-start justify-between gap-2">
        <div
          className={`flex size-11 items-center justify-center rounded-xl sm:size-12 ${metric.iconStyle}`}
        >
          <Icon size={23} strokeWidth={1.8} aria-hidden="true" />
        </div>

        {metric.path && (
          <Link
            to={`${root}/${metric.path}`}
            aria-label={`View ${metric.label}`}
            className="flex size-8 items-center justify-center rounded-lg border border-slate-100 text-slate-400 transition-colors hover:border-indigo-100 hover:bg-indigo-50 hover:text-indigo-600"
          >
            <ArrowUpRight size={16} />
          </Link>
        )}
      </div>

      <div className="mt-5">
        <p className="text-xs font-medium text-slate-500 sm:text-sm">
          {metric.label}
        </p>

        <h3 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-4xl">
          {formatNumber(data[metric.key])}
        </h3>
      </div>

      <div className="mt-4 border-t border-slate-100 pt-3">
        {metric.key === 'totalOrganizations' ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-600">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              {formatNumber(data.activeOrganizations)} Active
            </span>

            <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
              <span className="size-1.5 rounded-full bg-slate-400" />
              {formatNumber(data.inactiveOrganizations)} Inactive
            </span>
          </div>
        ) : metric.key === 'activeBatches' ? (
          <p className="text-xs text-slate-500">
            Out of{' '}
            <span className="font-semibold text-slate-700">
              {formatNumber(data.totalBatches)}
            </span>{' '}
            total batches
          </p>
        ) : (
          <p className="text-xs text-slate-500">
            {metric.description}
          </p>
        )}
      </div>
    </Panel>
  )
}

/* ========================================
   ORGANIZATION OVERVIEW
======================================== */

function OrganizationOverview({ data }) {
  const total = Number(data.totalOrganizations ?? 0)
  const active = Number(data.activeOrganizations ?? 0)
  const inactive = Number(data.inactiveOrganizations ?? 0)

  const activePercentage = getPercentage(active, total)
  const inactivePercentage = getPercentage(inactive, total)

  return (
    <Panel className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
      <SectionHeading
        title="Organization Overview"
        description="Organization activity and distribution"
        icon={Building2}
      />

      <div className="flex flex-col items-center gap-6 py-4 sm:flex-row">
        {/* Donut chart */}
        <div className="relative size-40 shrink-0">
          <svg
            viewBox="0 0 120 120"
            className="size-full -rotate-90"
            role="img"
            aria-label={`${activePercentage}% active organizations`}
          >
            <circle
              cx="60"
              cy="60"
              r="48"
              fill="none"
              stroke="#e2e8f0"
              strokeWidth="12"
            />

            <circle
              cx="60"
              cy="60"
              r="48"
              fill="none"
              stroke="#10b981"
              strokeWidth="12"
              strokeLinecap="round"
              pathLength="100"
              strokeDasharray={`${activePercentage} 100`}
              className="transition-all duration-700"
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-3xl font-bold text-slate-900">
              {activePercentage}%
            </span>
            <span className="mt-1 text-xs font-medium text-slate-500">
              Active
            </span>
          </div>
        </div>

        {/* Organization statistics */}
        <div className="w-full flex-1 space-y-3">
          <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3">
            <div className="flex items-center gap-2.5">
              <Building2 size={17} className="text-slate-500" />
              <span className="text-sm text-slate-600">
                Total
              </span>
            </div>

            <span className="font-bold text-slate-900">
              {formatNumber(total)}
            </span>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-emerald-50 p-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 size={17} className="text-emerald-600" />
              <span className="text-sm font-medium text-emerald-700">
                Active
              </span>
            </div>

            <span className="font-bold text-emerald-700">
              {formatNumber(active)}
            </span>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-slate-100 p-3">
            <div className="flex items-center gap-2.5">
              <CircleDashed size={17} className="text-slate-500" />
              <span className="text-sm font-medium text-slate-600">
                Inactive
              </span>
            </div>

            <span className="font-bold text-slate-700">
              {formatNumber(inactive)}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-3 border-t border-slate-100 pt-4">
        <div className="mb-2 flex items-center justify-between text-xs font-medium">
          <span className="text-emerald-600">
            Active {activePercentage}%
          </span>

          <span className="text-slate-500">
            Inactive {inactivePercentage}%
          </span>
        </div>

        <div
          className="flex h-2 overflow-hidden rounded-full bg-slate-100"
          role="img"
          aria-label={`${activePercentage}% active, ${inactivePercentage}% inactive`}
        >
          <div
            className="rounded-full bg-emerald-500 transition-all duration-700"
            style={{ width: `${activePercentage}%` }}
          />

          <div
            className="bg-slate-300 transition-all duration-700"
            style={{ width: `${inactivePercentage}%` }}
          />
        </div>
      </div>
    </Panel>
  )
}

/* ========================================
   BATCH OVERVIEW
======================================== */

function BatchOverview({ data }) {
  const total = Number(data.totalBatches ?? 0)
  const active = Number(data.activeBatches ?? 0)
  const inactive = Math.max(0, total - active)

  const percentage = getPercentage(active, total)

  return (
    <Panel className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
      <SectionHeading
        title="Batch Overview"
        description="Monitor your learning batches"
        icon={Layers3}
      />

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-4">
          <Layers3 size={20} className="mb-3 text-indigo-600" />

          <p className="text-3xl font-bold text-indigo-700">
            {formatNumber(total)}
          </p>

          <p className="mt-1 text-xs font-medium text-indigo-600">
            Total Batches
          </p>
        </div>

        <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-4">
          <Activity size={20} className="mb-3 text-emerald-600" />

          <p className="text-3xl font-bold text-emerald-700">
            {formatNumber(active)}
          </p>

          <p className="mt-1 text-xs font-medium text-emerald-600">
            Active Batches
          </p>
        </div>
      </div>

      <div className="mt-5 rounded-xl border border-slate-100 bg-slate-50/70 p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-slate-700">
              Batch Activation Rate
            </p>

            <p className="mt-1 text-xs text-slate-500">
              Active batches across the platform
            </p>
          </div>

          <span className="text-xl font-bold text-indigo-600">
            {percentage}%
          </span>
        </div>

        <div
          className="mt-4 h-2.5 overflow-hidden rounded-full bg-slate-200"
          role="progressbar"
          aria-label="Batch activation rate"
          aria-valuenow={percentage}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full rounded-full bg-linear-to-r from-indigo-500 to-violet-500 transition-all duration-700"
            style={{ width: `${percentage}%` }}
          />
        </div>

        <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs">
          <span className="flex items-center gap-1.5 text-emerald-600">
            <span className="size-2 rounded-full bg-emerald-500" />
            {formatNumber(active)} Active
          </span>

          <span className="flex items-center gap-1.5 text-slate-500">
            <span className="size-2 rounded-full bg-slate-400" />
            {formatNumber(inactive)} Non-active
          </span>
        </div>
      </div>

      <Link
        to={`${root}/batches`}
        className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-600 transition-colors hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600"
      >
        Manage All Batches
        <ArrowRight size={15} />
      </Link>
    </Panel>
  )
}

/* ========================================
   QUICK ACTIONS
======================================== */

function QuickActions() {
  return (
    <Panel className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
      <SectionHeading
        title="Quick Actions"
        description="Frequently used administrative actions"
        icon={Sparkles}
      />

      <div className="grid gap-3 md:grid-cols-3">
        {quickActions.map((action) => {
          const Icon = action.icon

          return (
            <Link
              key={action.path}
              to={`${root}/${action.path}`}
              className="group flex items-center gap-3 rounded-xl border border-slate-200 p-4 transition-all duration-200 hover:border-indigo-200 hover:bg-indigo-50/30 hover:shadow-sm"
            >
              <div
                className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${action.style}`}
              >
                <Icon size={21} strokeWidth={1.8} />
              </div>

              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-slate-800 group-hover:text-indigo-600">
                  {action.title}
                </h3>

                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  {action.description}
                </p>
              </div>

              <ChevronRight
                size={17}
                className="shrink-0 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-indigo-600"
              />
            </Link>
          )
        })}
      </div>
    </Panel>
  )
}

/* ========================================
   RECENT RECORDS
======================================== */

function Recent({
  title,
  description,
  items = [],
  path,
  code,
  icon: Icon,
  iconStyle,
}) {
  const records = Array.isArray(items) ? items : []

  return (
    <Panel className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-0 shadow-sm">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
        <div className="flex items-center gap-3">
          <div
            className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${iconStyle}`}
          >
            <Icon size={20} />
          </div>

          <div>
            <h2 className="text-base font-bold text-slate-900">
              {title}
            </h2>

            <p className="mt-0.5 text-xs text-slate-500">
              {description}
            </p>
          </div>
        </div>

        <Link
          to={`${root}/${path}`}
          className="flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 sm:text-sm"
        >
          View All
          <ArrowRight size={14} />
        </Link>
      </div>

      {records.length > 0 ? (
        <>
          {/* Table headings */}
          <div className="flex items-center justify-between bg-slate-50/80 px-5 py-3">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Name / Code
            </span>

            <span className="mr-6 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Status
            </span>
          </div>

          {/* Records */}
          <ul className="divide-y divide-slate-100">
            {records.map((item) => (
              <li key={item._id}>
                <Link
                  to={`${root}/${path}/${item._id}`}
                  className="group flex items-center justify-between gap-3 px-5 py-4 transition-colors hover:bg-slate-50"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div
                      className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${iconStyle}`}
                    >
                      <Icon size={18} strokeWidth={1.8} />
                    </div>

                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-800 group-hover:text-indigo-600">
                        {item.name || 'Unnamed record'}
                      </p>

                      <p className="mt-1 truncate text-xs text-slate-500">
                        {item[code] || 'No code assigned'}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Status value={item.status} />

                    <ChevronRight
                      size={15}
                      className="hidden text-slate-400 transition-transform group-hover:translate-x-1 sm:block"
                    />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="flex min-h-60 flex-col items-center justify-center px-5 py-10 text-center">
          <div className="flex size-16 items-center justify-center rounded-2xl bg-slate-100">
            <Inbox size={28} className="text-slate-400" />
          </div>

          <h3 className="mt-4 text-sm font-semibold text-slate-800">
            No records found
          </h3>

          <p className="mt-1 max-w-60 text-xs leading-relaxed text-slate-500">
            Newly created {path} will appear here.
          </p>

          <Link
            to={`${root}/${path}/new`}
            className="mt-4 flex items-center gap-1.5 rounded-lg bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-600 hover:bg-indigo-100"
          >
            <Plus size={14} />
            Create {path === 'organizations' ? 'Organization' : 'Batch'}
          </Link>
        </div>
      )}

      {/* Footer */}
      <div className="flex items-center gap-1.5 border-t border-slate-100 px-5 py-3">
        <Clock3 size={13} className="text-slate-400" />

        <p className="text-xs text-slate-500">
          Showing {records.length} recent records
        </p>
      </div>
    </Panel>
  )
}

/* ========================================
   MAIN DASHBOARD
======================================== */

export default function Dashboard() {
  const name = useSelector(
    (state) => state.auth.user?.name
  )

  const resource = useResource('/super-admin/dashboard')
  const data = resource.data

  const firstName = name?.trim().split(/\s+/)[0] || 'Admin'

  const today = new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date())

  return (
    <div className="mx-auto max-w-400 space-y-6 pb-6">

      {/* Page heading */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <LayoutDashboard size={13} />
            <span>Super Admin</span>
            <ChevronRight size={12} />
            <span className="text-indigo-600">Dashboard</span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Dashboard
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Monitor and manage your entire learning platform.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-600 shadow-sm sm:text-sm">
          <CalendarDays size={16} className="text-indigo-500" />
          {today}
        </div>
      </div>

      {/* Welcome banner */}
      <section className="relative isolate overflow-hidden rounded-2xl bg-linear-to-br from-[#312e81] via-[#4338ca] to-[#6366f1] px-5 py-7 text-white shadow-lg shadow-indigo-500/10 sm:px-8 sm:py-9">

        {/* Decorative elements */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-32 -z-10 size-96 rounded-full border-40 border-white/5"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-36 right-24 -z-10 size-80 rounded-full border-30 border-white/5"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-10 top-10 -z-10 size-36 rounded-full bg-violet-400/20 blur-3xl"
        />

        <div className="flex items-center justify-between gap-6">
          <div className="max-w-xl">
            <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-medium tracking-wide text-indigo-100">
              <Sparkles size={13} />
              SUPER ADMIN WORKSPACE
            </div>

            <h2 className="text-2xl font-bold tracking-tight wrap-anywhere sm:text-4xl">
              Welcome back, {firstName}!
            </h2>

            <p className="mt-3 max-w-lg text-sm leading-relaxed text-indigo-100 sm:text-base">
              Manage organizations, empower teachers, organize
              learning batches and monitor your platform from
              one central workspace.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to={`${root}/organizations/new`}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-indigo-700 shadow-sm transition-colors hover:bg-indigo-50"
              >
                <Plus size={18} />
                Create Organization
              </Link>

              <Link
                to={`${root}/organizations`}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/20"
              >
                View Organizations
                <ArrowRight size={16} />
              </Link>
            </div>
          </div>

          {/* Desktop decorative illustration */}
          <div
            aria-hidden="true"
            className="relative hidden h-44 w-64 shrink-0 items-center justify-center lg:flex"
          >
            <div className="absolute size-44 rounded-full border border-white/15" />
            <div className="absolute size-56 rounded-full border border-white/10" />

            <div className="flex size-28 rotate-6 items-center justify-center rounded-3xl border border-white/25 bg-white/15 shadow-2xl backdrop-blur-md">
              <Building2 size={58} strokeWidth={1.3} />
            </div>

            <div className="absolute left-1 top-3 flex size-14 -rotate-12 items-center justify-center rounded-2xl border border-white/20 bg-white/15 shadow-lg backdrop-blur-md">
              <GraduationCap size={27} strokeWidth={1.6} />
            </div>

            <div className="absolute bottom-0 right-1 flex size-14 rotate-12 items-center justify-center rounded-2xl border border-white/20 bg-white/15 shadow-lg backdrop-blur-md">
              <UsersRound size={25} strokeWidth={1.6} />
            </div>

            <div className="absolute right-4 top-0 flex size-10 items-center justify-center rounded-xl border border-white/20 bg-white/10">
              <Layers3 size={20} strokeWidth={1.6} />
            </div>
          </div>
        </div>
      </section>

      <Resource resource={resource}>
        {data && (
          <>
            {/* Statistics section */}
            <section>
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Platform Overview
                  </h2>

                  <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
                    Key statistics across your platform
                  </p>
                </div>

                <span className="hidden items-center gap-1.5 text-xs text-slate-500 sm:flex">
                  <Activity size={14} className="text-indigo-500" />
                  Summary
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                {metrics.map((metric) => (
                  <MetricCard
                    key={metric.key}
                    metric={metric}
                    data={data}
                  />
                ))}
              </div>
            </section>

            {/* Quick actions */}
            <QuickActions />

            {/* Analytics */}
            <section>
              <div className="mb-4">
                <h2 className="text-lg font-bold text-slate-900">
                  Platform Analytics
                </h2>

                <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
                  Track organization and batch activity
                </p>
              </div>

              <div className="grid gap-4 xl:grid-cols-2">
                <OrganizationOverview data={data} />
                <BatchOverview data={data} />
              </div>
            </section>

            {/* Recent records */}
            <section>
              <div className="mb-4">
                <h2 className="text-lg font-bold text-slate-900">
                  Recent Activity
                </h2>

                <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
                  Recently added organizations and batches
                </p>
              </div>

              <div className="grid items-start gap-4 xl:grid-cols-2">
                <Recent
                  title="Recent Organizations"
                  description="Latest registered organizations"
                  items={data.recentOrganizations}
                  path="organizations"
                  code="organizationCode"
                  icon={Building2}
                  iconStyle="bg-indigo-50 text-indigo-600"
                />

                <Recent
                  title="Recent Batches"
                  description="Latest created learning batches"
                  items={data.recentBatches}
                  path="batches"
                  code="batchCode"
                  icon={Layers3}
                  iconStyle="bg-emerald-50 text-emerald-600"
                />
              </div>
            </section>

            {/* Footer */}
            <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
              <p className="text-xs text-slate-400">
                © {new Date().getFullYear()} Lexora. All rights reserved.
              </p>

              <p className="text-xs font-medium text-slate-400">
                Super Admin Console
              </p>
            </footer>
          </>
        )}
      </Resource>
    </div>
  )
}
