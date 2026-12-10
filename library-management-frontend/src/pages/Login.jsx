
import { useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  Eye,
  EyeOff,
  LibraryBig,
  LockKeyhole,
  Mail,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../useAuth'
import { getErrorMessage } from '../api'
import Captcha from '../components/Captcha'

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()

  const [form, setForm] = useState({ email: '', password: '' })
  const [captcha, setCaptcha] = useState('')
  const [captchaRefresh, setCaptchaRefresh] = useState(0)
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    setError('')
    setLoading(true)

    try {
      await login({
        ...form,
        captcha,
      })

      navigate('/dashboard', { replace: true })
    } catch (loginError) {
      setError(getErrorMessage(loginError))
      setCaptcha('')
      setCaptchaRefresh((current) => current + 1)
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="grid min-h-screen bg-white lg:grid-cols-[1.05fr_.95fr]">
      <section className="relative hidden overflow-hidden bg-[#101a2d] p-12 text-white lg:flex lg:flex-col lg:justify-between xl:p-16">
        <div className="absolute -right-36 -top-32 size-[520px] rounded-full border border-white/[.06]" />
        <div className="absolute -right-20 -top-16 size-[380px] rounded-full border border-white/[.08]" />

        <div className="relative flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-blue-500">
            <LibraryBig size={23} />
          </span>
          <span>
            <span className="block font-semibold">LibraryDesk</span>
            <span className="block text-[11px] text-slate-400">Management portal</span>
          </span>
        </div>

        <div className="relative max-w-xl">
          <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-blue-300/20 bg-blue-300/10 px-3 py-1.5 text-[10px] font-medium tracking-wide text-blue-200">
            <BookOpen size={13} />
            A calmer way to run your library
          </span>

          <h1 className="text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">
            Every book, borrower, and detail in its place.
          </h1>

          <p className="mt-5 max-w-md text-sm leading-7 text-slate-400">
            Manage your collection and circulation with a clear view of what is happening across your library.
          </p>

          <div className="mt-10 flex gap-3">
            <div className="rounded-xl border border-white/10 bg-white/[.04] px-4 py-3">
              <p className="text-lg font-semibold">One</p>
              <p className="mt-1 text-[10px] text-slate-400">connected workspace</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[.04] px-4 py-3">
              <p className="text-lg font-semibold">Real</p>
              <p className="mt-1 text-[10px] text-slate-400">library data</p>
            </div>
          </div>
        </div>

        <p className="relative text-[10px] text-slate-500">
          Library operations • Secure staff access
        </p>
      </section>

      <section className="flex items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-[390px]">
          <div className="mb-10 flex items-center gap-3 lg:hidden">
            <span className="grid size-10 place-items-center rounded-xl bg-blue-600 text-white">
              <LibraryBig size={20} />
            </span>
            <span className="font-semibold text-slate-900">LibraryDesk</span>
          </div>

          <p className="eyebrow">Staff access</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">
            Welcome back
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Sign in with your library account to continue.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs leading-5 text-rose-700"
            >
              {error}
            </div>
          )}

          <form className="mt-8 space-y-5" onSubmit={submit}>
            <label className="block">
              <span className="mb-2 block text-xs font-medium text-slate-700">
                Email address
              </span>
              <span className="relative block">
                <Mail
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  size={16}
                />
                <input
                  className="form-control pl-10"
                  type="email"
                  autoComplete="username"
                  required
                  value={form.email}
                  onChange={(event) =>
                    setForm({ ...form, email: event.target.value })
                  }
                  placeholder="you@library.org"
                />
              </span>
            </label>

            <label className="block">
              <span className="mb-2 block text-xs font-medium text-slate-700">
                Password
              </span>
              <span className="relative block">
                <LockKeyhole
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  size={16}
                />
                <input
                  className="form-control pl-10 pr-10"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={form.password}
                  onChange={(event) =>
                    setForm({ ...form, password: event.target.value })
                  }
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </span>
            </label>

            <div className="-mt-2 flex justify-end">
              <Link
                to="/forgot-password"
                className="text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                Forgot Password?
              </Link>
            </div>

            <Captcha
              value={captcha}
              onChange={setCaptcha}
              refreshToken={captchaRefresh}
            />

            <button
              type="submit"
              disabled={loading}
              className="button-primary mt-2 w-full justify-center py-3"
            >
              {loading ? 'Signing in…' : 'Sign in'}
              {!loading && <ArrowRight size={16} />}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-500">
            New to the library?{' '}
            <Link to="/register" className="font-semibold text-blue-600 hover:text-blue-700">
              Create a member account
            </Link>
          </p>

          <p className="mt-3 text-center text-[10px] text-slate-400">
            Members can browse the catalogue and track their own requests. Admin access is required for library operations.
          </p>
        </div>
      </section>
    </main>
  )
}
