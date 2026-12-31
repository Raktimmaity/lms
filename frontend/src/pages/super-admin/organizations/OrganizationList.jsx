
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Building2,
  UsersRound,
  Layers3,
  Plus,
  Search,
  SlidersHorizontal,
  LayoutGrid,
  List,
  Eye,
  Pencil,
  Power,
  ArrowUpRight,
  ChevronRight,
  LayoutDashboard,
  CheckCircle2,
  CircleDashed,
  RotateCcw,
  Hash,
  Inbox,
} from 'lucide-react'

import {
  optionsFor,
  pretty,
} from '../../../components/admin/options.js'

import { Field } from '../../../components/admin/fields.jsx'

import {
  organizationTypes,
  statuses,
  toggleStatus,
} from '../../../components/admin/forms.js'

import {
  Pagination,
  Panel,
  Resource,
  Status,
} from '../../../components/admin/ui.jsx'

import { useList } from '../../../hooks/useResource.js'

const root = '/super-admin/organizations'

/* ========================================
   ORGANIZATION LOGO
======================================== */

function OrganizationLogo({ item, small = false }) {
  return (
    <div
      className={`relative grid shrink-0 place-items-center overflow-hidden rounded-2xl border border-indigo-100 bg-indigo-50 font-bold text-indigo-600 ${
        small ? 'size-10 text-sm' : 'size-14 text-xl'
      }`}
    >
      {(item.name || 'OR').slice(0, 2).toUpperCase()}

      {item.logo && (
        <img
          key={item.logo}
          src={item.logo}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={(event) => {
            event.currentTarget.hidden = true
          }}
          className="absolute inset-0 size-full object-cover"
        />
      )}
    </div>
  )
}

/* ========================================
   SUMMARY CARD
======================================== */

function SummaryCard({ label, value, icon: Icon, style }) {
  return (
    <Panel className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-center gap-3 sm:gap-4">
        <div
          className={`flex size-11 shrink-0 items-center justify-center rounded-xl sm:size-12 ${style}`}
        >
          <Icon size={22} strokeWidth={1.8} />
        </div>

        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 sm:text-sm">
            {label}
          </p>

          <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-3xl">
            {Number(value ?? 0).toLocaleString('en-IN')}
          </p>
        </div>
      </div>
    </Panel>
  )
}

/* ========================================
   STATUS ACTION
======================================== */

function StatusAction({ item, retry, iconOnly = false }) {
  const isActive = item.status === 'ACTIVE'
  const [pending, setPending] = useState(false)

  const label = isActive ? 'Deactivate' : 'Activate'

  async function handleToggle() {
    if (pending) return

    setPending(true)

    try {
      await toggleStatus('/organizations', item, retry)
    } catch (error) {
      console.error('Organization status update failed:', error)
    } finally {
      setPending(false)
    }
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={pending}
      title={`${label} ${item.name}`}
      aria-label={`${label} ${item.name}`}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        iconOnly ? 'size-9' : 'min-h-9 px-3 py-2'
      } ${
        isActive
          ? 'border-rose-100 bg-rose-50 text-rose-600 hover:bg-rose-100'
          : 'border-emerald-100 bg-emerald-50 text-emerald-600 hover:bg-emerald-100'
      }`}
    >
      <Power
        size={15}
        className={pending ? 'animate-pulse' : ''}
      />

      {!iconOnly && (
        <span>{pending ? 'Updating...' : label}</span>
      )}
    </button>
  )
}

/* ========================================
   ORGANIZATION GRID CARD
======================================== */

function OrganizationCard({ item, retry }) {
  return (
    <Panel className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-0 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md">

      {/* Card accent */}
      <div
        className={`h-1 w-full ${
          item.status === 'ACTIVE'
            ? 'bg-linear-to-r from-indigo-500 to-violet-400'
            : 'bg-slate-300'
        }`}
      />

      <div className="flex flex-1 flex-col p-4 sm:p-5">

        {/* Organization information */}
        <div className="flex items-start gap-3">
          <OrganizationLogo item={item} />

          <div className="min-w-0 flex-1">
            <Link
              to={`${root}/${item._id}`}
              className="line-clamp-2 text-base font-bold leading-snug text-slate-900 transition-colors hover:text-indigo-600"
            >
              {item.name}
            </Link>

            <div className="mt-1.5 flex items-center gap-1 text-xs text-slate-500">
              <Hash size={12} className="shrink-0" />

              <span className="truncate">
                {item.organizationCode || 'No code'}
              </span>
            </div>
          </div>

          <div className="shrink-0">
            <Status value={item.status} />
          </div>
        </div>

        {/* Organization type */}
        <div className="mt-4">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-600">
            <Building2 size={13} />

            {item.type ? pretty(item.type) : 'Not specified'}
          </span>
        </div>

        {/* Organization statistics */}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3">
            <div className="flex items-center gap-2">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-600">
                <UsersRound size={17} />
              </div>

              <span className="text-xs font-medium text-sky-700">
                Teachers
              </span>
            </div>

            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {item.teacherCount ?? 0}
            </p>
          </div>

          <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3">
            <div className="flex items-center gap-2">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600">
                <Layers3 size={17} />
              </div>

              <span className="text-xs font-medium text-emerald-700">
                Batches
              </span>
            </div>

            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {item.batchCount ?? 0}
            </p>
          </div>
        </div>
      </div>

      {/* Card footer */}
      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-3 sm:px-5">

        <Link
          to={`${root}/${item._id}`}
          className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
        >
          <Eye size={15} />
          View Details
        </Link>

        <Link
          to={`${root}/${item._id}/edit`}
          className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition-colors hover:border-indigo-200 hover:text-indigo-600"
        >
          <Pencil size={14} />
          Edit
        </Link>

        <StatusAction item={item} retry={retry} iconOnly />
      </div>
    </Panel>
  )
}

/* ========================================
   ORGANIZATION TABLE VIEW
======================================== */

function OrganizationTable({ items, retry }) {
  return (
    <Panel className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-0 shadow-sm">

      <div className="overflow-x-auto">
        <table className="w-full min-w-225 text-left">
          <thead className="border-b border-slate-200 bg-slate-50">
            <tr>
              {[
                'Organization',
                'Type',
                'Teachers',
                'Batches',
                'Status',
                'Actions',
              ].map((heading) => (
                <th
                  key={heading}
                  scope="col"
                  className="whitespace-nowrap px-5 py-4 text-xs font-semibold uppercase tracking-wide text-slate-500"
                >
                  {heading}
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {items.map((item) => (
              <tr
                key={item._id}
                className="transition-colors hover:bg-slate-50/70"
              >
                {/* Organization */}
                <td className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <OrganizationLogo item={item} small />

                    <div className="min-w-0">
                      <Link
                        to={`${root}/${item._id}`}
                        className="block max-w-60 truncate text-sm font-semibold text-slate-800 hover:text-indigo-600"
                      >
                        {item.name}
                      </Link>

                      <p className="mt-1 text-xs text-slate-500">
                        {item.organizationCode}
                      </p>
                    </div>
                  </div>
                </td>

                {/* Type */}
                <td className="px-5 py-4">
                  <span className="inline-flex whitespace-nowrap rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-600">
                    {item.type ? pretty(item.type) : '—'}
                  </span>
                </td>

                {/* Teachers */}
                <td className="px-5 py-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                    <UsersRound
                      size={16}
                      className="text-sky-500"
                    />

                    {item.teacherCount ?? 0}
                  </div>
                </td>

                {/* Batches */}
                <td className="px-5 py-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                    <Layers3
                      size={16}
                      className="text-emerald-500"
                    />

                    {item.batchCount ?? 0}
                  </div>
                </td>

                {/* Status */}
                <td className="px-5 py-4">
                  <Status value={item.status} />
                </td>

                {/* Actions */}
                <td className="px-5 py-4">
                  <div className="flex items-center gap-2">
                    <Link
                      to={`${root}/${item._id}`}
                      title="View organization"
                      aria-label={`View ${item.name}`}
                      className="flex size-9 items-center justify-center rounded-lg border border-indigo-100 bg-indigo-50 text-indigo-600 hover:bg-indigo-100"
                    >
                      <Eye size={16} />
                    </Link>

                    <Link
                      to={`${root}/${item._id}/edit`}
                      title="Edit organization"
                      aria-label={`Edit ${item.name}`}
                      className="flex size-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                    >
                      <Pencil size={15} />
                    </Link>

                    <StatusAction
                      item={item}
                      retry={retry}
                      iconOnly
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

/* ========================================
   EMPTY STATE
======================================== */

function EmptyState({ hasFilters, onReset }) {
  return (
    <Panel className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 sm:p-14">
      <div className="flex flex-col items-center justify-center text-center">
        <div className="relative flex size-20 items-center justify-center rounded-3xl bg-indigo-50">
          {hasFilters ? (
            <Search
              size={34}
              strokeWidth={1.5}
              className="text-indigo-400"
            />
          ) : (
            <Inbox
              size={36}
              strokeWidth={1.5}
              className="text-indigo-400"
            />
          )}

          <div className="absolute -bottom-1 -right-1 flex size-7 items-center justify-center rounded-full border-2 border-white bg-indigo-600 text-white">
            <Building2 size={13} />
          </div>
        </div>

        <h3 className="mt-5 text-lg font-bold text-slate-900">
          {hasFilters
            ? 'No matching organizations'
            : 'No organizations yet'}
        </h3>

        <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-500">
          {hasFilters
            ? 'Try adjusting your search or filters to find the organization you are looking for.'
            : 'Get started by creating your first organization and onboarding teachers and learning batches.'}
        </p>

        {hasFilters ? (
          <button
            type="button"
            onClick={onReset}
            className="mt-5 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw size={15} />
            Clear Filters
          </button>
        ) : (
          <Link
            to={`${root}/new`}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Plus size={17} />
            Create Organization
          </Link>
        )}
      </div>
    </Panel>
  )
}

/* ========================================
   MAIN ORGANIZATION LIST
======================================== */

export default function OrganizationList() {
  const list = useList('/organizations')

  const [viewMode, setViewMode] = useState('grid')

  const items = Array.isArray(list.data?.items)
    ? list.data.items
    : []

  const activeCount = items.filter(
    (item) => item.status === 'ACTIVE'
  ).length

  const inactiveCount = items.filter(
    (item) => item.status === 'INACTIVE'
  ).length

  const hasFilters = Boolean(
    list.filters.search ||
    list.filters.type ||
    list.filters.status
  )

  function resetFilters() {
    list.setFilter('search', '')
    list.setFilter('type', '')
    list.setFilter('status', '')
  }

  return (
    <div className="mx-auto max-w-400 space-y-6 pb-6">

      {/* ========================================
          PAGE HEADER
      ======================================== */}

      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500">
            <Link
              to="/super-admin"
              className="flex items-center gap-1.5 hover:text-indigo-600"
            >
              <LayoutDashboard size={13} />
              Super Admin
            </Link>

            <ChevronRight size={12} />

            <span className="text-indigo-600">
              Organizations
            </span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Organizations
          </h1>

          <p className="mt-1.5 text-sm text-slate-500">
            Manage institutions, teachers and learning batches
            across your platform.
          </p>
        </div>

        <Link
          to={`${root}/new`}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm shadow-indigo-500/20 transition-all hover:bg-indigo-700 hover:shadow-md"
        >
          <Plus size={19} />
          Create Organization
        </Link>
      </header>

      {/* ========================================
          SUMMARY STATISTICS
      ======================================== */}

      {/* {list.data && (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-700">
              Organization Summary
            </h2>

            <span className="text-xs text-slate-500">
              Current page
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
            <SummaryCard
              label="Organizations"
              value={items.length}
              icon={Building2}
              style="bg-indigo-50 text-indigo-600"
            />

            <SummaryCard
              label="Active Organizations"
              value={activeCount}
              icon={CheckCircle2}
              style="bg-emerald-50 text-emerald-600"
            />

            <SummaryCard
              label="Inactive Organizations"
              value={inactiveCount}
              icon={CircleDashed}
              style="bg-amber-50 text-amber-600"
            />
          </div>
        </section>
      )} */}

      {/* ========================================
          SEARCH AND FILTERS
      ======================================== */}

      <Panel className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <SlidersHorizontal size={19} />
            </div>

            <div>
              <h2 className="text-sm font-bold text-slate-800">
                Search & Filters
              </h2>

              <p className="mt-0.5 text-xs text-slate-500">
                Find and filter organizations
              </p>
            </div>
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-indigo-600"
            >
              <RotateCcw size={13} />
              Reset Filters
            </button>
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-4">

          {/* Search */}
          <div className="md:col-span-2">
            <Field
              id="search"
              label="Search Organizations"
              type="search"
              placeholder="Search by name or organization code..."
              value={list.filters.search ?? ''}
              onChange={(event) =>
                list.setFilter('search', event.target.value)
              }
            />
          </div>

          {/* Type */}
          <Field
            id="type"
            label="Organization Type"
            value={list.filters.type ?? ''}
            options={optionsFor(
              organizationTypes,
              'All types'
            )}
            onChange={(event) =>
              list.setFilter('type', event.target.value)
            }
          />

          {/* Status */}
          <Field
            id="status"
            label="Status"
            value={list.filters.status ?? ''}
            options={optionsFor(
              statuses,
              'All statuses'
            )}
            onChange={(event) =>
              list.setFilter('status', event.target.value)
            }
          />
        </div>

        {/* Applied filters */}
        {hasFilters && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
            <span className="text-xs font-medium text-slate-500">
              Applied filters:
            </span>

            {[
              {
                key: 'search',
                label: 'Search',
                value: list.filters.search,
              },
              {
                key: 'type',
                label: 'Type',
                value: list.filters.type
                  ? pretty(list.filters.type)
                  : '',
              },
              {
                key: 'status',
                label: 'Status',
                value: list.filters.status
                  ? pretty(list.filters.status)
                  : '',
              },
            ]
              .filter((filter) => filter.value)
              .map((filter) => (
                <button
                  key={filter.key}
                  type="button"
                  onClick={() =>
                    list.setFilter(filter.key, '')
                  }
                  aria-label={`Remove ${filter.label} filter`}
                  className="inline-flex max-w-full items-center gap-2 rounded-lg border border-indigo-100 bg-indigo-50 px-2.5 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-100"
                >
                  <span className="truncate">
                    {filter.label}: {filter.value}
                  </span>

                  <span className="text-base leading-none">
                    ×
                  </span>
                </button>
              ))}
          </div>
        )}
      </Panel>

      {/* ========================================
          LIST TOOLBAR
      ======================================== */}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 sm:text-lg">
            All Organizations
          </h2>

          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            {list.data
              ? `Showing ${items.length} organization${
                  items.length !== 1 ? 's' : ''
                } on this page`
              : 'Browse registered organizations'}
          </p>
        </div>

        {/* View mode switcher */}
        <div
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm"
          role="group"
          aria-label="Organization view mode"
        >
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            aria-pressed={viewMode === 'grid'}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
              viewMode === 'grid'
                ? 'bg-indigo-50 text-indigo-600'
                : 'text-slate-500 hover:bg-slate-50'
            }`}
          >
            <LayoutGrid size={16} />
            <span className="hidden sm:inline">Grid</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('table')}
            aria-pressed={viewMode === 'table'}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
              viewMode === 'table'
                ? 'bg-indigo-50 text-indigo-600'
                : 'text-slate-500 hover:bg-slate-50'
            }`}
          >
            <List size={17} />
            <span className="hidden sm:inline">Table</span>
          </button>
        </div>
      </div>

      {/* ========================================
          ORGANIZATION CONTENT
      ======================================== */}

      <Resource resource={list}>
        {list.data && (
          <>
            {items.length === 0 ? (
              <EmptyState
                hasFilters={hasFilters}
                onReset={resetFilters}
              />
            ) : viewMode === 'grid' ? (
              <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                {items.map((item) => (
                  <OrganizationCard
                    key={item._id}
                    item={item}
                    retry={list.retry}
                  />
                ))}
              </div>
            ) : (
              <OrganizationTable
                items={items}
                retry={list.retry}
              />
            )}
          </>
        )}
      </Resource>

      {/* ========================================
          PAGINATION
      ======================================== */}

      {list.data && items.length > 0 && (
        <Panel className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-sm sm:px-5">
          <Pagination list={list} />
        </Panel>
      )}
    </div>
  )
}
