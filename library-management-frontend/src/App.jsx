
import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './AuthContext'
import { useAuth } from './useAuth'
import Layout from './components/Layout'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const Login = lazy(() => import('./pages/Login'))
const Register = lazy(() => import('./pages/Register'))
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))
const Profile = lazy(() => import('./pages/Profile'))
const Reports = lazy(() => import('./pages/Reports'))
const ResourcePage = lazy(() => import('./components/ResourcePage'))
const ActivityLogs = lazy(() => import('./pages/ActivityLogs'))

function ProtectedApp() {
  const { user, loading } = useAuth()
  console.log('Current user:', user)
  console.log('User role:', user?.role)

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center text-slate-500">
        Loading your workspace…
      </div>
    )
  }

  return (
    <Suspense
      fallback={
        <div className="grid min-h-screen place-items-center text-slate-500">
          Loading page…
        </div>
      }
    >
      <Routes>
        <Route
          path="/login"
          element={user ? <Navigate to="/" replace /> : <Login />}
        />

        <Route
          path="/register"
          element={user ? <Navigate to="/dashboard" replace /> : <Register />}
        />

        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />

        <Route
          element={user ? <Layout /> : <Navigate to="/login" replace />}
        >
          <Route index element={<Navigate to="/dashboard" replace />} />

          <Route path="dashboard" element={<Dashboard />} />

          <Route path="books" element={<ResourcePage resource="books" />} />
          <Route path="categories" element={<ResourcePage resource="categories" />} />
          <Route path="authors" element={<ResourcePage resource="authors" />} />
          <Route path="book-copies" element={<ResourcePage resource="bookCopies" />} />
          <Route path="borrowings" element={<ResourcePage resource="borrowings" />} />
          <Route path="reservations" element={<ResourcePage resource="reservations" />} />
          <Route path="fines" element={<ResourcePage resource="fines" />} />

          <Route
            path="members"
            element={
              user?.role === 'admin'
                ? <ResourcePage resource="users" />
                : <Navigate to="/dashboard" replace />
            }
          />

          <Route
            path="payments"
            element={
              user?.role === 'admin'
                ? <ResourcePage resource="payments" />
                : <Navigate to="/dashboard" replace />
            }
          />
            <Route
            path="activity-logs"
            element={
              user?.role === 'admin'
                  ? <Navigate to="/activity-logs/books" replace />
                : <Navigate to="/dashboard" replace />
            }
            />
            <Route
              path="activity-logs/:module"
              element={
                user?.role === 'admin'
                  ? <ActivityLogs />
                  : <Navigate to="/dashboard" replace />
              }
            />
          {/* Reports */}
          <Route
            path="reports"
            element={
              user?.role === 'admin'
                ? <Navigate to="/reports/library-summary" replace />
                : <Navigate to="/dashboard" replace />
            }
          />

          <Route
            path="reports/:reportType"
            element={
              user?.role === 'admin'
                ? <Reports />
                : <Navigate to="/dashboard" replace />
            }
          />

          <Route path="profile" element={<Profile />} />
        </Route>

        <Route
          path="*"
          element={
            <Navigate
              to={user ? '/dashboard' : '/login'}
              replace
            />
          }
        />
        
      </Routes>
    </Suspense>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ProtectedApp />
      </AuthProvider>
    </BrowserRouter>
  )
}
