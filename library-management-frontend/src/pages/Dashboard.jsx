import { useEffect, useState } from 'react'
import {
  AlertCircle, ArrowDownRight, ArrowUpRight, BookOpen, BookCopy, CalendarClock,
  CircleDollarSign, CreditCard, Library, Tags, UsersRound, Wallet,
} from 'lucide-react'
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import api, { getErrorMessage } from '../api'
import { useAuth } from '../useAuth'

const cards = [
  { key: 'total_books', label: 'Catalogue titles', icon: BookOpen, color: 'blue' },
  { key: 'total_book_copies', label: 'Total copies', icon: BookCopy, color: 'violet' },
  { key: 'available_copies', label: 'Available copies', icon: Library, color: 'emerald' },
  { key: 'borrowed_copies', label: 'Copies on loan', icon: BookCopy, color: 'amber' },
  { key: 'active_borrowings', label: 'Active loans', icon: CalendarClock, color: 'amber' },
  { key: 'total_members', label: 'Members', icon: UsersRound, color: 'sky' },
  { key: 'total_authors', label: 'Authors', icon: UsersRound, color: 'blue' },
  { key: 'total_categories', label: 'Categories', icon: Tags, color: 'violet' },
  { key: 'overdue_borrowings', label: 'Overdue loans', icon: CalendarClock, color: 'rose' },
  { key: 'total_reservations', label: 'Reservations', icon: BookOpen, color: 'sky' },
  { key: 'total_fines', label: 'Total fines', icon: CircleDollarSign, color: 'amber', currency: true },
  { key: 'outstanding_fines', label: 'Outstanding fines', icon: CircleDollarSign, color: 'rose', currency: true },
  { key: 'wallet_balance', label: 'Wallet balance', icon: Wallet, color: 'emerald', currency: true },
  { key: 'total_payments_collected', label: 'Payments collected', icon: CreditCard, color: 'emerald', currency: true },
]

function StatCard({ item, value }) {
  const palettes = {
    blue: 'bg-blue-50 text-blue-600',
    violet: 'bg-violet-50 text-violet-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    sky: 'bg-sky-50 text-sky-600',
    rose: 'bg-rose-50 text-rose-600',
  }
  const Icon = item.icon

  return <article className="card p-5">
    <div className="flex items-start justify-between"><span className="text-xs font-medium text-slate-500">{item.label}</span><span className={`grid size-9 place-items-center rounded-xl ${palettes[item.color]}`}><Icon size={18} /></span></div>
    <p className="mt-4 text-2xl font-semibold tracking-tight text-slate-950">{item.currency ? `$${Number(value || 0).toFixed(2)}` : Number(value || 0).toLocaleString()}</p>
    <p className="mt-1 flex items-center gap-1 text-[10px] text-slate-400"><ArrowUpRight size={12} className="text-emerald-500" />Current library totals</p>
  </article>
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return <div className="rounded-lg border border-slate-100 bg-white px-3 py-2 shadow-lg">
    <p className="mb-1 text-[10px] text-slate-500">{new Date(`${label}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</p>
    {payload.map((point) => <p key={point.dataKey} className="text-xs font-medium" style={{ color: point.color }}>{point.name}: {point.dataKey === 'payments' ? `$${Number(point.value).toFixed(2)}` : point.value}</p>)}
  </div>
}

function ActivityChart({ title, description, data, dataKey, color, gradient, currency = false }) {
  return <section className="card p-5">
    <div className="mb-4"><h3 className="text-sm font-semibold text-slate-900">{title}</h3><p className="mt-1 text-[11px] text-slate-400">{description}</p></div>
    <div className="h-[230px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
          <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity={0.2} /><stop offset="100%" stopColor={color} stopOpacity={0} /></linearGradient></defs>
          <CartesianGrid stroke="#eef2f7" vertical={false} />
          <XAxis dataKey="date" tickFormatter={dateLabel} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} dy={8} />
          <YAxis allowDecimals={currency} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={(value) => currency ? `$${value}` : value} />
          <Tooltip content={<ChartTooltip />} />
          <Area type="monotone" dataKey={dataKey} name={currency ? 'Payments' : 'Borrowings'} stroke={color} strokeWidth={2} fill={`url(#${gradient})`} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  </section>
}

function dateLabel(value) {
  return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short' })
}

function RecentActivity({ borrowings, payments, isAdmin }) {
  const rows = [
    ...borrowings.map((row) => ({
      id: `borrowing-${row.id}`,
      date: row.borrowed_at,
      title: row.book_copy?.book?.title || 'Book',
      description: isAdmin ? `${row.borrower?.full_name || 'Member'} · ${row.status}` : `Loan ${row.status}`,
      type: 'Borrowing',
    })),
    ...(isAdmin ? payments : []).map((row) => ({
      id: `payment-${row.id}`,
      date: row.paid_at,
      title: `Payment of $${Number(row.amount).toFixed(2)}`,
      description: row.fine?.user?.full_name || `Fine #${row.fine_id}`,
      type: 'Fine payment',
    })),
  ].sort((first, second) => new Date(second.date) - new Date(first.date)).slice(0, 6)

  return <section className="card overflow-hidden">
    <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h3 className="text-sm font-semibold text-slate-900">Recent activity</h3><p className="mt-1 text-[11px] text-slate-400">{isAdmin ? 'Latest circulation and payment updates' : 'Your latest borrowing updates'}</p></div><CalendarClock size={17} className="text-slate-400" /></div>
    <div className="divide-y divide-slate-100">
      {rows.length === 0
        ? <p className="px-5 py-8 text-center text-xs text-slate-400">No recent activity.</p>
        : rows.map((row) => (
          <div key={row.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-800">{row.title}</p>
              <p className="mt-1 truncate text-[10px] text-slate-400">{row.description} · {row.type}</p>
            </div>
            <p className="shrink-0 text-right text-[10px] text-slate-400">
              {row.date ? new Date(row.date).toLocaleDateString() : '—'}
            </p>
          </div>
        ))}
    </div>
  </section>
}

export default function Dashboard() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/dashboard')
      .then(({ data: result }) => {
        setData({ ...result, stats: { ...result.stats, total_members: result.stats?.total_users } })
      })
      .catch((requestError) => setError(getErrorMessage(requestError)))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="card grid min-h-64 place-items-center text-sm text-slate-500">Loading dashboard…</div>
  if (error) return <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><AlertCircle className="mr-2 inline" size={16} />{error}</div>
  if (!data) return null

  const visibleCards = isAdmin
    ? cards.filter((item) => item.key !== 'wallet_balance')
    : cards.filter((item) => ['total_books', 'total_book_copies', 'available_copies', 'active_borrowings', 'overdue_borrowings', 'total_reservations', 'outstanding_fines', 'wallet_balance'].includes(item.key))

  return <div>
    <div className="mb-6 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
      <div><p className="eyebrow">Good to see you</p><h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Library overview</h2><p className="mt-1 text-sm text-slate-500">A real-time summary of your collection and circulation.</p></div>
      <p className="text-xs text-slate-400">Updated {new Date().toLocaleString()}</p>
    </div>

    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
      {visibleCards.map((item) => <StatCard key={item.key} item={item} value={data.stats?.[item.key]} />)}
    </div>

    {isAdmin && <div className="mt-5 grid gap-5 xl:grid-cols-2">
      <ActivityChart title="Borrowing activity" description="Books issued per day over the last 7 days" data={data.activity || []} dataKey="borrowings" color="#3b82f6" gradient="borrowingsGradient" />
      <ActivityChart title="Fine payments collected" description="Payments recorded per day over the last 7 days" data={data.activity || []} dataKey="payments" color="#10b981" gradient="paymentsGradient" currency />
    </div>}

    <div className={`mt-5 grid gap-5 ${isAdmin ? 'xl:grid-cols-2' : ''}`}>
      {isAdmin && <section className="card p-5">
        <div className="mb-4 flex items-center justify-between"><div><h3 className="text-sm font-semibold text-slate-900">Collection snapshot</h3><p className="mt-1 text-[11px] text-slate-400">Fine and payment totals</p></div><CreditCard size={18} className="text-slate-400" /></div>
        <div className="space-y-4">
          <div className="rounded-xl bg-emerald-50 p-4"><p className="text-[11px] font-medium text-emerald-700">Payments collected</p><p className="mt-1 text-2xl font-semibold text-emerald-950">${Number(data.stats?.total_payments_collected || 0).toFixed(2)}</p></div>
          <div className="rounded-xl bg-rose-50 p-4"><p className="text-[11px] font-medium text-rose-700">Fine balance outstanding</p><p className="mt-1 text-2xl font-semibold text-rose-950">${Number(data.stats?.outstanding_fines || 0).toFixed(2)}</p></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-100 p-3"><p className="text-[10px] text-slate-400">Overdue loans</p><p className="mt-1 text-lg font-semibold text-slate-800">{Number(data.stats?.overdue_borrowings || 0).toLocaleString()}</p></div>
            <div className="rounded-xl border border-slate-100 p-3"><p className="text-[10px] text-slate-400">Reservations</p><p className="mt-1 text-lg font-semibold text-slate-800">{Number(data.stats?.total_reservations || 0).toLocaleString()}</p></div>
          </div>
        </div>
      </section>}
      <RecentActivity
        borrowings={data.recent_borrowings || []}
        payments={data.recent_payments || []}
        isAdmin={isAdmin}
      />
    </div>
    <section className="card mt-5 overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><h3 className="text-sm font-semibold text-slate-900">Overdue books</h3><span className="flex items-center gap-1 text-[10px] text-rose-600"><ArrowDownRight size={13} />{data.overdue_borrowings?.length || 0} shown</span></div>
      {(data.overdue_borrowings || []).length === 0 ? <p className="px-5 py-8 text-center text-xs text-slate-400">No overdue books right now.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-xs"><thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-400"><tr>{isAdmin && <th className="px-5 py-3">Member</th>}<th className="px-5 py-3">Book</th><th className="px-5 py-3">Due date</th><th className="px-5 py-3">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{data.overdue_borrowings.map((row) => <tr key={row.id}>{isAdmin && <td className="px-5 py-3 font-medium text-slate-800">{row.borrower?.full_name || 'Member'}</td>}<td className="px-5 py-3 text-slate-600">{row.book_copy?.book?.title || 'Book'}</td><td className="px-5 py-3 text-rose-700">{new Date(row.due_date).toLocaleDateString()}</td><td className="px-5 py-3"><span className="rounded-full bg-rose-50 px-2.5 py-1 text-[10px] font-medium text-rose-700">Overdue</span></td></tr>)}</tbody></table></div>}
    </section>
  </div>
}
