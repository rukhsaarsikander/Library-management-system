import { useEffect, useState } from 'react'
import { AlertCircle, ArrowDownLeft, ArrowUpRight, Wallet, X } from 'lucide-react'
import api, { getErrorMessage } from '../api'

export default function WalletHistoryModal({ onClose }) {
  const [balance, setBalance] = useState('0.00')
  const [transactions, setTransactions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    api
      .get('/wallet?per_page=50')
      .then(({ data }) => {
        if (cancelled) return
        setBalance(data.wallet_balance || '0.00')
        setTransactions(data.transactions?.data || [])
      })
      .catch((requestError) => {
        if (!cancelled) setError(getErrorMessage(requestError))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/50 p-4"
      role="presentation"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="wallet-history-title"
        className="my-auto max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-emerald-50 text-emerald-600">
              <Wallet size={18} />
            </span>
            <div>
              <h2 id="wallet-history-title" className="font-semibold text-slate-900">
                My wallet
              </h2>
              <p className="text-[11px] text-slate-400">
                Extra payments saved for future library fines
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
            aria-label="Close wallet"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <div>
              <p className="text-xs font-medium text-emerald-700">Available wallet balance</p>
              <p className="mt-0.5 text-[11px] text-emerald-600">
                Automatically applied when you check &ldquo;Use wallet balance&rdquo; while paying a fine.
              </p>
            </div>
            <p className="text-2xl font-bold text-emerald-900">${Number(balance || 0).toFixed(2)}</p>
          </div>

          {error && (
            <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <p className="py-10 text-center text-xs text-slate-400">Loading wallet activity…</p>
          ) : transactions.length === 0 ? (
            <p className="rounded-xl border border-slate-100 py-10 text-center text-xs text-slate-400">
              No wallet transactions yet. Any extra amount paid on a fine will appear here.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-100">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5">Type</th>
                    <th className="px-4 py-2.5">Description</th>
                    <th className="px-4 py-2.5">Amount</th>
                    <th className="px-4 py-2.5">Balance</th>
                    <th className="px-4 py-2.5">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions.map((txn) => {
                    const isCredit = txn.type === 'credit'
                    return (
                      <tr key={txn.id}>
                        <td className="px-4 py-2.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              isCredit
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {isCredit ? <ArrowDownLeft size={11} /> : <ArrowUpRight size={11} />}
                            {isCredit ? 'Saved' : 'Used'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-slate-700">{txn.description}</td>
                        <td
                          className={`px-4 py-2.5 font-semibold ${
                            isCredit ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {isCredit ? '+' : '-'}${Number(txn.amount).toFixed(2)}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-slate-800">
                          ${Number(txn.balance_after).toFixed(2)}
                        </td>
                        <td className="px-4 py-2.5 text-slate-400">
                          {txn.created_at ? new Date(txn.created_at).toLocaleDateString() : '—'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
