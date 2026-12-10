import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import api, { getErrorMessage } from '../api'

export default function ResetPassword() {
  const [searchParams] = useSearchParams()
  const email = searchParams.get('email') || ''
  const token = searchParams.get('token') || ''
  const accountType = searchParams.get('account_type') || ''
  const [form, setForm] = useState({
    password: '',
    password_confirmation: '',
  })
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(
    email && token && ['member', 'admin'].includes(accountType)
      ? ''
      : 'This password reset link is incomplete. Request a new link.'
  )

  async function submit(event) {
    event.preventDefault()
    setLoading(true)
    setError('')
    setMessage('')

    try {
      const { data } = await api.post('/auth/reset-password', {
        email,
        token,
        account_type: accountType,
        ...form,
      })
      setMessage(data.message)
      setForm({ password: '', password_confirmation: '' })
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }

  const linkIsValid = email && token && ['member', 'admin'].includes(accountType)

  return (
    <main className="grid min-h-screen place-items-center bg-[#f5f7fb] px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <p className="eyebrow">Account recovery</p>
        <h1 className="mt-2 text-2xl font-semibold text-slate-950">
          Choose a new password
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Resetting the {accountType === 'admin' ? 'administrator' : 'member'} account for {email || 'your account'}.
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

        {linkIsValid && !message && (
          <form className="mt-6 space-y-4" onSubmit={submit}>
            <label className="block">
              <span className="mb-2 block text-xs font-medium text-slate-700">New password</span>
              <input
                className="form-control"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={form.password}
                onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
              />
            </label>
            <label className="block">
              <span className="mb-2 block text-xs font-medium text-slate-700">Confirm new password</span>
              <input
                className="form-control"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={form.password_confirmation}
                onChange={(event) => setForm((current) => ({ ...current, password_confirmation: event.target.value }))}
              />
            </label>
            <button type="submit" className="button-primary w-full justify-center py-3" disabled={loading}>
              {loading ? 'Updating password…' : 'Set new password'}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-xs text-slate-500">
          <Link to="/login" className="font-semibold text-blue-600 hover:text-blue-700">
            Return to sign in
          </Link>
        </p>
      </section>
    </main>
  )
}
