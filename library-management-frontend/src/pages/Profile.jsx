import { useState } from 'react'
import { AlertCircle, Check, KeyRound, Save, UserRound } from 'lucide-react'
import { useAuth } from '../useAuth'
import api, { getErrorMessage } from '../api'
import {
  ENGLISH_WORDS_MESSAGE,
  ENGLISH_WORDS_PATTERN,
  isEnglishWords,
} from '../utils/englishWords'

export default function Profile() {
  const { user, updateUser } = useAuth()
  const [form, setForm] = useState({
    full_name: user?.name || '',
    email: user?.email || '',
    password: '',
    password_confirmation: '',
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const invalidName = form.full_name !== '' && !isEnglishWords(form.full_name)

  async function submit(event) {
    event.preventDefault()
    setError('')
    setSuccess('')
    setLoading(true)
    const payload = { full_name: form.full_name, email: form.email }
    if (form.password) {
      payload.password = form.password
      payload.password_confirmation = form.password_confirmation
    }

    try {
      const { data } = await api.put('/auth/profile', payload)
      updateUser(data.user)
      setForm((current) => ({ ...current, password: '', password_confirmation: '' }))
      setSuccess(data.message)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }

  return <section className="mx-auto max-w-3xl">
    <div className="mb-6"><p className="eyebrow">Account</p><h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Profile & settings</h2><p className="mt-1 text-sm text-slate-500">Manage the details associated with your library account.</p></div>
    {user?.role === 'member' && <div role="status" className="mb-5 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">Your Member account can browse the catalogue and view your own loans, requests, and fines. Admins manage the catalogue, members, and borrowing approvals.</div>}
    {success && <div role="status" className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><Check size={16} />{success}</div>}
    {error && <div role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><AlertCircle size={16} className="mt-0.5 shrink-0" />{error}</div>}
    <form className="card overflow-hidden" onSubmit={submit}>
      <div className="flex items-center gap-3 border-b border-slate-100 p-5"><span className="grid size-10 place-items-center rounded-xl bg-blue-50 text-blue-600"><UserRound size={19} /></span><div><h3 className="text-sm font-semibold text-slate-900">Personal details</h3><p className="text-[11px] text-slate-400">Signed in as {user?.role}</p></div></div>
      <div className="grid gap-4 p-5 sm:grid-cols-2">
        <label><span className="mb-1.5 block text-xs font-medium text-slate-700">Full name</span><input className="form-control" required maxLength={100} pattern={ENGLISH_WORDS_PATTERN} title={ENGLISH_WORDS_MESSAGE} aria-invalid={invalidName || undefined} value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} />{invalidName && <span role="alert" className="mt-1 block text-[10px] text-rose-600">{ENGLISH_WORDS_MESSAGE}</span>}</label>
        <label><span className="mb-1.5 block text-xs font-medium text-slate-700">Email address</span><input className="form-control" type="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
      </div>
      <div className="flex items-center gap-3 border-y border-slate-100 bg-slate-50/60 p-5"><span className="grid size-10 place-items-center rounded-xl bg-violet-50 text-violet-600"><KeyRound size={18} /></span><div><h3 className="text-sm font-semibold text-slate-900">Change password</h3><p className="text-[11px] text-slate-400">Leave both fields blank to keep your current password.</p></div></div>
      <div className="grid gap-4 p-5 sm:grid-cols-2">
        <label><span className="mb-1.5 block text-xs font-medium text-slate-700">New password</span><input className="form-control" type="password" minLength={8} autoComplete="new-password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /></label>
        <label><span className="mb-1.5 block text-xs font-medium text-slate-700">Confirm new password</span><input className="form-control" type="password" minLength={8} autoComplete="new-password" value={form.password_confirmation} onChange={(event) => setForm({ ...form, password_confirmation: event.target.value })} /></label>
      </div>
      <div className="flex justify-end border-t border-slate-100 px-5 py-4"><button className="button-primary" disabled={loading}><Save size={15} />{loading ? 'Saving…' : 'Save changes'}</button></div>
    </form>
  </section>
}
