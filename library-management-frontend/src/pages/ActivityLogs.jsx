
import { useEffect, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import {
  Activity,
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  AlertCircle,
} from 'lucide-react'
import api, { getErrorMessage } from '../api'

const actionStyles = {
  created: 'bg-emerald-100 text-emerald-700',
  updated: 'bg-blue-100 text-blue-700',
  deleted: 'bg-rose-100 text-rose-700',
  status_changed: 'bg-amber-100 text-amber-700',
  returned: 'bg-violet-100 text-violet-700',
  paid: 'bg-emerald-100 text-emerald-700',
}

const modules = {
  books: 'Books',
  categories: 'Categories',
  authors: 'Authors',
  'book-copies': 'Book Copies',
  borrowings: 'Borrowings',
  reservations: 'Reservations',
  members: 'Members/Users',
  admins: 'Admins',
  fines: 'Fines',
  payments: 'Payments',
}

const actions = [
  'created',
  'updated',
  'deleted',
  'status_changed',
  'returned',
  'lost',
  'fulfilled',
  'cancelled',
  'expired',
  'paid',
]

function formatDate(date) {
  if (!date) return '—'

  return new Date(date).toLocaleString('en-PK', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

export default function ActivityLogs() {
  const { module: moduleSlug } = useParams()
  const moduleName = modules[moduleSlug]

  if (!moduleName) {
    return <Navigate to="/activity-logs/books" replace />
  }

  return <ModuleActivityLogs key={moduleSlug} moduleName={moduleName} />
}

function ModuleActivityLogs({ moduleName }) {
  const [activities, setActivities] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [page, setPage] = useState(1)
  const [refreshKey, setRefreshKey] = useState(0)
  const [pagination, setPagination] = useState({
    current_page: 1,
    last_page: 1,
    total: 0,
  })

  const [filters, setFilters] = useState({
    search: '',
    action: '',
    from: '',
    to: '',
  })

  useEffect(() => {
    let active = true
    const params = {
      page,
      per_page: 15,
      module: moduleName,
    }

    Object.entries(filters).forEach(([key, value]) => {
      if (value) params[key] = value
    })

    api.get('/activity-logs', { params })
      .then(({ data }) => {
        if (!active) return

        setActivities(data.data || [])
        setPagination({
          current_page: data.current_page,
          last_page: data.last_page,
          total: data.total,
        })
      })
      .catch((err) => {
        if (!active) return

        setError(getErrorMessage(err))
        setActivities([])
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [filters, moduleName, page, refreshKey])

  function updateFilter(key, value) {
    setLoading(true)
    setError('')
    setPage(1)
    setFilters((previous) => ({
      ...previous,
      [key]: value,
    }))
  }

  function clearFilters() {
    setLoading(true)
    setError('')
    setPage(1)
    setFilters({
      search: '',
      action: '',
      from: '',
      to: '',
    })
  }

  function goToPage(nextPage) {
    setLoading(true)
    setPage(nextPage)
  }

  return (
    <div className="space-y-6">

      {/* Page heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="text-blue-600" size={23} />
            <h2 className="text-xl font-bold text-slate-900">
              {moduleName} Activity History
            </h2>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Monitor actions performed across your library system.
          </p>
        </div>

        <button
          onClick={() => {
            setLoading(true)
            setError('')
            setRefreshKey((previous) => previous + 1)
          }}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {/* Summary */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <p className="text-sm text-slate-500">Total recorded activities</p>
        <p className="mt-2 text-3xl font-bold text-slate-900">
          {pagination.total}
        </p>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-semibold text-slate-800">Filter activities</h3>

          <button
            onClick={clearFilters}
            className="text-sm font-medium text-blue-600 hover:text-blue-700"
          >
            Clear filters
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">

          <div className="relative lg:col-span-2">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => updateFilter('search', e.target.value)}
              placeholder="Search activities..."
              className="w-full rounded-lg border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <select
            value={filters.action}
            onChange={(e) => updateFilter('action', e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
          >
            <option value="">All actions</option>
            {actions.map((action) => (
              <option key={action} value={action}>
                {action.replaceAll('_', ' ')}
              </option>
            ))}
          </select>

          <div>
            <label className="mb-1 block text-xs text-slate-500">
              From date
            </label>
            <input
              type="date"
              value={filters.from}
              onChange={(e) => updateFilter('from', e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-500">
              To date
            </label>
            <input
              type="date"
              value={filters.to}
              min={filters.from || undefined}
              onChange={(e) => updateFilter('to', e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
            />
          </div>
        </div>
      </div>

      {/* Activity table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h3 className="font-semibold text-slate-800">
            Recorded activities
          </h3>
        </div>

        {error && (
          <div className="m-5 flex items-start gap-2 rounded-lg bg-rose-50 p-4 text-sm text-rose-700">
            <AlertCircle size={18} className="shrink-0" />
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-16 text-center text-sm text-slate-500">
            Loading activity history...
          </div>
        ) : activities.length === 0 ? (
          <div className="py-16 text-center">
            <Activity size={32} className="mx-auto text-slate-300" />
            <p className="mt-3 font-medium text-slate-700">
              No activities found
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Activities will appear here when users perform actions.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-4">Activity</th>
                  <th className="px-5 py-4">Performed by</th>
                  <th className="px-5 py-4">Module</th>
                  <th className="px-5 py-4">Action</th>
                  <th className="px-5 py-4">Date & time</th>
                  <th className="px-5 py-4">Details</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {activities.map((activity) => (
                  <tr key={activity.id} className="hover:bg-slate-50/70">
                    <td className="max-w-xs px-5 py-4">
                      <p className="font-medium text-slate-800">
                        {activity.description}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        Log #{activity.id}
                      </p>
                    </td>

                    <td className="px-5 py-4">
                      <p className="font-medium text-slate-700">
                        {activity.causer_name || 'Unknown'}
                      </p>
                      <p className="mt-1 text-xs capitalize text-slate-400">
                        {activity.causer_role || 'Unknown'}
                      </p>
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {activity.module}
                    </td>

                    <td className="px-5 py-4">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        actionStyles[activity.action] ||
                        'bg-slate-100 text-slate-600'
                      }`}>
                        {activity.action}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays size={14} />
                        {formatDate(activity.created_at)}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      {activity.old_values || activity.new_values ? (
                        <details className="cursor-pointer">
                          <summary className="font-medium text-blue-600 hover:text-blue-800">
                            View changes
                          </summary>
                          <div className="mt-2 max-w-xs space-y-2">
                            {activity.old_values && (
                              <div>
                                <p className="text-xs font-semibold text-slate-500">
                                  Previous values
                                </p>
                                <pre className="mt-1 overflow-x-auto rounded bg-slate-50 p-2 text-xs text-slate-600">
                                  {JSON.stringify(activity.old_values, null, 2)}
                                </pre>
                              </div>
                            )}

                            {activity.new_values && (
                              <div>
                                <p className="text-xs font-semibold text-slate-500">
                                  New values
                                </p>
                                <pre className="mt-1 overflow-x-auto rounded bg-slate-50 p-2 text-xs text-slate-600">
                                  {JSON.stringify(activity.new_values, null, 2)}
                                </pre>
                              </div>
                            )}
                          </div>
                        </details>
                      ) : (
                        <span className="text-xs text-slate-400">No details</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {!loading && activities.length > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-5 py-4 sm:flex-row">
            <p className="text-xs text-slate-500">
              Page {pagination.current_page} of {pagination.last_page}
              {' · '}
              {pagination.total} total activities
            </p>

            <div className="flex gap-2">
              <button
                disabled={pagination.current_page <= 1}
                onClick={() => goToPage(pagination.current_page - 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft size={16} />
                Previous
              </button>

              <button
                disabled={pagination.current_page >= pagination.last_page}
                onClick={() => goToPage(pagination.current_page + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
