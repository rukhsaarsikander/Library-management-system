import { useState } from 'react'
import { ArrowLeft, Mail } from 'lucide-react'
import { Link } from 'react-router-dom'
import api, { getErrorMessage } from '../api'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [accountType, setAccountType] = useState('member')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    setLoading(true)
    setError('')
    setMessage('')

    try {
      const { data } = await api.post('/auth/forgot-password', {
        email,
        account_type: accountType,
      })
      setMessage(data.message)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#f5f7fb] px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <Link
          to="/login"
          className="mb-7 inline-flex items-center gap-2 text-xs font-medium text-slate-500 hover:text-blue-700"
        >
          <ArrowLeft size={15} />
          Back to sign in
        </Link>

        <p className="eyebrow">Account recovery</p>
        <h1 className="mt-2 text-2xl font-semibold text-slate-950">
          Reset your password
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Enter your account email and we’ll send a time-limited reset link if it matches an account.
        </p>

        {message && (
          <div role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs leading-5 text-emerald-800">
            {message}
          </div>
        )}
        {error && (
          <div role="alert" className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs leading-5 text-rose-800">
            {error}
          </div>
        )}

        <form className="mt-6 space-y-4" onSubmit={submit}>
          <label className="block">
            <span className="mb-2 block text-xs font-medium text-slate-700">
              Account type
            </span>
            <select
              className="form-control"
              value={accountType}
              onChange={(event) => setAccountType(event.target.value)}
            >
              <option value="member">Member</option>
              <option value="admin">Administrator</option>
            </select>
          </label>

          <label className="block">
            <span className="mb-2 block text-xs font-medium text-slate-700">
              Email address
            </span>
            <span className="relative block">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <input
                className="form-control pl-10"
                type="email"
                autoComplete="email"
                required
                maxLength={150}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@library.org"
              />
            </span>
          </label>

          <button type="submit" className="button-primary w-full justify-center py-3" disabled={loading}>
            {loading ? 'Sending link…' : 'Send reset link'}
          </button>
        </form>
      </section>
    </main>
  )
}
