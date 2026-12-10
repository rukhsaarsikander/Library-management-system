
import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Activity,
  BookCopy,
  BookOpen,
  ChartNoAxesCombined,
  ChevronDown,
  CircleDollarSign,
  ClipboardList,
  CreditCard,
  House,
  LibraryBig,
  LogOut,
  Menu,
  Settings,
  Tags,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react'
import { useAuth } from '../useAuth'
import { getErrorMessage } from '../api'

const navigation = [
  { label: 'Dashboard', path: '/dashboard', icon: House },
  { label: 'Books', path: '/books', icon: BookOpen },
  { label: 'Categories', path: '/categories', icon: Tags },
  { label: 'Authors', path: '/authors', icon: UserRound },
  { label: 'Book copies', path: '/book-copies', icon: BookCopy },
  { label: 'Members', path: '/members', icon: UsersRound },
  { label: 'Borrowings', path: '/borrowings', icon: ClipboardList },
  { label: 'Reservations', path: '/reservations', icon: LibraryBig },
  { label: 'Fines', path: '/fines', icon: CircleDollarSign },
  { label: 'Payments', path: '/payments', icon: CreditCard },
  { label: 'Reports', path: '/reports', icon: ChartNoAxesCombined },
  { label: 'Activity Logs', path: '/activity-logs', icon: Activity },
]

const reportNavigation = [
  { label: 'Library Summary', path: '/reports/library-summary' },
  { label: 'Books Report', path: '/reports/books' },
  { label: 'Borrowings Report', path: '/reports/borrowings' },
  { label: 'Overdue Books', path: '/reports/overdue' },
  { label: 'Members Report', path: '/reports/users' },
  { label: 'Fines Report', path: '/reports/fines' },
  { label: 'Payments Report', path: '/reports/payments' },
]

const activityNavigation = [
  { label: 'Books', path: '/activity-logs/books' },
  { label: 'Categories', path: '/activity-logs/categories' },
  { label: 'Authors', path: '/activity-logs/authors' },
  { label: 'Book Copies', path: '/activity-logs/book-copies' },
  { label: 'Borrowings', path: '/activity-logs/borrowings' },
  { label: 'Reservations', path: '/activity-logs/reservations' },
  { label: 'Members/Users', path: '/activity-logs/members' },
  { label: 'Admins', path: '/activity-logs/admins' },
  { label: 'Fines', path: '/activity-logs/fines' },
  { label: 'Payments', path: '/activity-logs/payments' },
]

export default function Layout() {
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  const [mobileOpen, setMobileOpen] = useState(false)
  const [reportsExpanded, setReportsExpanded] = useState(
    location.pathname.startsWith('/reports')
  )
  const [activityLogsExpanded, setActivityLogsExpanded] = useState(
    location.pathname.startsWith('/activity-logs')
  )
  const [error, setError] = useState('')

  const isReportsRoute = location.pathname.startsWith('/reports')
  const isActivityLogsRoute = location.pathname.startsWith('/activity-logs')

  const memberPaths = [
    '/dashboard',
    '/books',
    '/categories',
    '/authors',
    '/book-copies',
    '/borrowings',
    '/reservations',
    '/fines',
  ]

  const workspace = user?.role === 'admin'
    ? navigation
    : navigation
        .filter((item) => memberPaths.includes(item.path))
        .map((item) => ({
          ...item,
          label:
            item.path === '/borrowings'
              ? 'My borrowings'
              : item.path === '/reservations'
                ? 'My requests'
                : item.path === '/fines'
                  ? 'My fines'
                  : item.label,
        }))

  const selectedReport = reportNavigation.find(
    (item) => item.path === location.pathname
  )
  const selectedActivity = activityNavigation.find(
    (item) => item.path === location.pathname
  )

  const page = selectedReport?.label
    || selectedActivity?.label
    || workspace.find((item) => item.path === location.pathname)?.label
    || navigation.find((item) => item.path === location.pathname)?.label
    || 'Profile & settings'

  async function handleLogout() {
    setError('')

    try {
      await logout()
      navigate('/login', { replace: true })
    } catch (logoutError) {
      setError(getErrorMessage(logoutError))
    }
  }

  return (
    <div className="min-h-screen bg-[#f5f7fb]">

      {mobileOpen && (
        <button
          aria-label="Close navigation"
          className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col bg-[#101a2d] text-white transition-transform lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >

        {/* Sidebar Header */}
        <div className="flex h-[76px] items-center justify-between border-b border-white/10 px-6">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-blue-500">
              <LibraryBig size={21} />
            </span>

            <div>
              <p className="font-semibold tracking-tight">LibraryDesk</p>
              <p className="text-[11px] text-slate-400">
                Management portal
              </p>
            </div>
          </div>

          <button
            className="text-slate-400 lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          >
            <X size={19} />
          </button>
        </div>

        {/* Sidebar Navigation */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
          <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[.17em] text-slate-500">
            Workspace
          </p>

          {workspace.map(({ label, path, icon: Icon, end }) => {

            // Special expandable Reports menu
            if (path === '/reports') {
              return (
                <div key={path}>

                  <button
                    type="button"
                    onClick={() => setReportsExpanded((previous) => !previous)}
                    aria-expanded={reportsExpanded}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-[13px] transition ${
                      isReportsRoute
                        ? 'bg-blue-500 text-white shadow-md shadow-blue-950/30'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon size={17} strokeWidth={1.8} />
                      {label}
                    </span>

                    <ChevronDown
                      size={16}
                      className={`transition-transform ${
                        reportsExpanded ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {reportsExpanded && (
                    <div className="ml-4 mt-1 space-y-1 border-l border-white/10 pl-3">

                      {reportNavigation.map((report) => {
                        const isActive = location.pathname === report.path

                        return (
                          <button
                            key={report.path}
                            type="button"
                            onClick={() => {
                              navigate(report.path)
                              setMobileOpen(false)
                            }}
                            className={`block w-full rounded-lg px-3 py-2 text-left text-xs transition ${
                              isActive
                                ? 'bg-white/10 font-semibold text-blue-300'
                                : 'text-slate-400 hover:bg-white/5 hover:text-white'
                            }`}
                          >
                            {report.label}
                          </button>
                        )
                      })}

                    </div>
                  )}
                </div>
              )
            }

            if (path === '/activity-logs') {
              return (
                <div key={path}>
                  <button
                    type="button"
                    onClick={() => setActivityLogsExpanded((previous) => !previous)}
                    aria-expanded={activityLogsExpanded}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-[13px] transition ${
                      isActivityLogsRoute
                        ? 'bg-blue-500 text-white shadow-md shadow-blue-950/30'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon size={17} strokeWidth={1.8} />
                      {label}
                    </span>
                    <ChevronDown
                      size={16}
                      className={`transition-transform ${
                        activityLogsExpanded ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {activityLogsExpanded && (
                    <div className="ml-4 mt-1 space-y-1 border-l border-white/10 pl-3">
                      {activityNavigation.map((activity) => (
                        <button
                          key={activity.path}
                          type="button"
                          onClick={() => {
                            navigate(activity.path)
                            setMobileOpen(false)
                          }}
                          className={`block w-full rounded-lg px-3 py-2 text-left text-xs transition ${
                            location.pathname === activity.path
                              ? 'bg-white/10 font-semibold text-blue-300'
                              : 'text-slate-400 hover:bg-white/5 hover:text-white'
                          }`}
                        >
                          {activity.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )
            }

            return (
              <NavLink
                key={path}
                to={path}
                end={end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] transition ${
                    isActive
                      ? 'bg-blue-500 text-white shadow-md shadow-blue-950/30'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`
                }
              >
                <Icon size={17} strokeWidth={1.8} />
                {label}
              </NavLink>
            )
          })}
        </nav>

        {/* Account Section */}
        <div className="border-t border-white/10 p-3">
          <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[.17em] text-slate-500">
            Account
          </p>

          <NavLink
            to="/profile"
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `mb-2 flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] ${
                isActive
                  ? 'bg-white/10 text-white'
                  : 'text-slate-300 hover:bg-white/5'
              }`
            }
          >
            <Settings size={17} />
            Profile & settings
          </NavLink>

          <button
            onClick={handleLogout}
            className="mb-2 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] text-slate-300 hover:bg-white/5 hover:text-white"
          >
            <LogOut size={17} />
            Logout
          </button>

          <div className="flex items-center gap-3 rounded-lg bg-white/[.04] p-3">
            <div className="grid size-9 shrink-0 place-items-center rounded-full bg-blue-400/20 text-xs font-semibold text-blue-200">
              {(user?.name || 'A')
                .split(/\s+/)
                .map((part) => part[0])
                .slice(0, 2)
                .join('')
                .toUpperCase()}
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium">{user?.name}</p>
              <p className="truncate text-[10px] capitalize text-slate-400">
                {user?.role}
              </p>
            </div>
          </div>

          {error && (
            <p className="mt-2 text-xs text-rose-300">{error}</p>
          )}
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="lg:pl-[260px]">

        <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur md:px-8">

          <div className="flex items-center gap-3">
            <button
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
              onClick={() => setMobileOpen(true)}
            >
              <Menu size={20} />
            </button>

            <div>
              <p className="text-[11px] text-slate-500">
                Library management
              </p>
              <h1 className="text-sm font-semibold text-slate-900">
                {page}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden text-right sm:block">
              <span className="block text-xs font-medium text-slate-700">
                {user?.name}
              </span>
              <span className="block text-[10px] capitalize text-slate-400">
                {user?.role} account
              </span>
            </span>

            <div className="grid size-9 place-items-center rounded-full bg-blue-50 text-xs font-semibold text-blue-700">
              {(user?.name || 'A')
                .split(/\s+/)
                .map((part) => part[0])
                .slice(0, 2)
                .join('')
                .toUpperCase()}
            </div>

            <NavLink
              to="/profile"
              aria-label="Settings"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
            >
              <Settings size={18} />
            </NavLink>
          </div>
        </header>

        <main className="mx-auto max-w-[1500px] px-4 py-6 md:px-8 md:py-8">
          <Outlet />
        </main>

      </div>
    </div>
  )
}
