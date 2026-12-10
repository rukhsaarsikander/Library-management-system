import { useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Send,
  Wallet,
  X,
} from 'lucide-react'
import api, { getErrorMessage } from '../api'

function toCents(value) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return 0
  return Math.round(numeric * 100)
}

function formatMoney(cents) {
  return (cents / 100).toFixed(2)
}

function calculateBreakdown({ outstandingCents, walletBalanceCents, useWallet, sentCents }) {
  const safeOutstanding = Math.max(0, outstandingCents)
  const safeWallet = Math.max(0, walletBalanceCents)
  const safeSent = Math.max(0, sentCents)

  const walletUsedCents = useWallet ? Math.min(safeWallet, safeOutstanding) : 0
  const remainingAfterWalletCents = safeOutstanding - walletUsedCents
  const appliedFromSentCents = Math.min(safeSent, remainingAfterWalletCents)
  const totalAppliedCents = walletUsedCents + appliedFromSentCents
  const extraToWalletCents = Math.max(0, safeSent - appliedFromSentCents)
  const remainingFineCents = Math.max(0, safeOutstanding - totalAppliedCents)
  const newWalletCents = safeWallet - walletUsedCents + extraToWalletCents

  return {
    walletUsedCents,
    remainingAfterWalletCents,
    appliedFromSentCents,
    totalAppliedCents,
    extraToWalletCents,
    remainingFineCents,
    newWalletCents,
    resultingStatus: remainingFineCents === 0 && totalAppliedCents > 0 ? 'paid' : 'partially_paid',
  }
}

export default function FinePaymentModal({
  mode,
  initialFine = null,
  walletBalance = 0,
  members = [],
  onClose,
  onSuccess,
}) {
  const isAdmin = mode === 'admin'

  const [selectedUserId, setSelectedUserId] = useState(
    initialFine?.user_id ? String(initialFine.user_id) : ''
  )
  const [userFines, setUserFines] = useState(initialFine ? [initialFine] : [])
  const [selectedFineId, setSelectedFineId] = useState(
    initialFine?.id ? String(initialFine.id) : ''
  )
  const [memberWalletCents, setMemberWalletCents] = useState(() =>
    toCents(initialFine?.user?.wallet_balance ?? walletBalance)
  )
  const [loadingMemberData, setLoadingMemberData] = useState(false)

  const activeFine = useMemo(() => {
    if (initialFine) return initialFine
    return userFines.find((item) => String(item.id) === String(selectedFineId)) || null
  }, [initialFine, userFines, selectedFineId])

  const outstandingCents = useMemo(() => {
    if (!activeFine) return 0
    const explicit = activeFine.outstanding_balance
    if (explicit !== undefined && explicit !== null) {
      return Math.max(0, toCents(explicit))
    }
    return Math.max(0, toCents(activeFine.amount) - toCents(activeFine.paid_amount))
  }, [activeFine])

  const [useWallet, setUseWallet] = useState(false)
  const [amountInput, setAmountInput] = useState(() =>
    initialFine ? formatMoney(Math.max(0, toCents(initialFine.outstanding_balance ?? (Number(initialFine.amount) - Number(initialFine.paid_amount))))) : ''
  )
  const [paymentMethod, setPaymentMethod] = useState(isAdmin ? 'cash' : 'online')
  const [reference, setReference] = useState('')
  const [step, setStep] = useState('entry')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const memberRequestRef = useRef(0)

  function handleSelectUser(nextUserId) {
    setSelectedUserId(nextUserId)
    setError('')
    setUseWallet(false)

    if (!nextUserId) {
      memberRequestRef.current += 1
      setUserFines([])
      setSelectedFineId('')
      setMemberWalletCents(0)
      setAmountInput('')
      setLoadingMemberData(false)
      return
    }

    const requestId = ++memberRequestRef.current
    setLoadingMemberData(true)

    Promise.all([
      api.get(`/users/${nextUserId}/fines`),
      api.get(`/users/${nextUserId}/wallet`),
    ])
      .then(([finesResponse, walletResponse]) => {
        if (memberRequestRef.current !== requestId) return
        const dueFines = (finesResponse.data || []).filter(
          (item) =>
            !['paid', 'waived'].includes(item.status) &&
            Number(item.outstanding_balance ?? (Number(item.amount) - Number(item.paid_amount))) > 0
        )
        setUserFines(dueFines)
        setMemberWalletCents(toCents(walletResponse.data?.wallet_balance ?? 0))

        if (dueFines.length > 0) {
          const first = dueFines[0]
          setSelectedFineId(String(first.id))
          const due = Math.max(
            0,
            toCents(first.outstanding_balance ?? (Number(first.amount) - Number(first.paid_amount)))
          )
          setAmountInput(formatMoney(due))
        } else {
          setSelectedFineId('')
          setAmountInput('')
        }
      })
      .catch((requestError) => {
        if (memberRequestRef.current === requestId) {
          setError(getErrorMessage(requestError))
        }
      })
      .finally(() => {
        if (memberRequestRef.current === requestId) {
          setLoadingMemberData(false)
        }
      })
  }

  const effectiveWalletCents = isAdmin
    ? memberWalletCents
    : toCents(walletBalance)

  const sentCents = toCents(amountInput)
  const breakdown = calculateBreakdown({
    outstandingCents,
    walletBalanceCents: effectiveWalletCents,
    useWallet,
    sentCents,
  })

  function handleToggleWallet(checked) {
    setUseWallet(checked)
    setError('')
    const walletApplied = checked ? Math.min(effectiveWalletCents, outstandingCents) : 0
    const needed = Math.max(0, outstandingCents - walletApplied)
    setAmountInput(formatMoney(needed))
  }

  function handleSelectFine(nextFineId) {
    setSelectedFineId(nextFineId)
    setError('')
    const picked = userFines.find((item) => String(item.id) === String(nextFineId))
    if (picked) {
      const due = Math.max(0, toCents(picked.outstanding_balance ?? (Number(picked.amount) - Number(picked.paid_amount))))
      const walletApplied = useWallet ? Math.min(effectiveWalletCents, due) : 0
      setAmountInput(formatMoney(Math.max(0, due - walletApplied)))
    }
  }

  function validateBeforeProceed() {
    if (!activeFine) {
      setError('Please select a due fine to pay.')
      return false
    }

    if (amountInput !== '' && Number(amountInput) < 0) {
      setError('Amount cannot be negative.')
      return false
    }

    if (breakdown.totalAppliedCents <= 0 && sentCents <= 0) {
      setError(
        useWallet
          ? 'Wallet balance is $0.00. Please enter an amount greater than zero.'
          : 'Please enter the amount you want to pay.'
      )
      return false
    }

    if (sentCents > 0 && !paymentMethod) {
      setError('Please choose a payment method.')
      return false
    }

    return true
  }

  function handleProceedToConfirmation(event) {
    event.preventDefault()
    setError('')
    if (!validateBeforeProceed()) return

    if (isAdmin) {
      submitPayment()
      return
    }

    setStep('confirm')
  }

  async function submitPayment() {
    if (!validateBeforeProceed()) return

    setSubmitting(true)
    setError('')

    const payload = {
      amount: Number(formatMoney(sentCents)),
      use_wallet: useWallet,
      payment_method: sentCents > 0 ? paymentMethod : 'wallet',
      ...(reference.trim() ? { transaction_reference: reference.trim() } : {}),
    }

    try {
      const response = isAdmin
        ? await api.post('/payments', {
            fine_id: activeFine.id,
            ...payload,
          })
        : await api.post(`/fines/${activeFine.id}/pay`, payload)

      await onSuccess(response.data)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
      if (!isAdmin) {
        setStep('entry')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const bookTitle = activeFine?.borrowing?.book_copy?.book?.title
  const memberName = isAdmin
    ? (activeFine?.user?.full_name || members.find((m) => String(m.value) === String(selectedUserId))?.label || 'Member')
    : 'Your account'

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/50 p-4"
      role="presentation"
      onMouseDown={(event) => event.target === event.currentTarget && !submitting && onClose()}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="fine-payment-modal-title"
        className="my-auto max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-blue-50 text-blue-600">
              {step === 'confirm' ? <Send size={17} /> : <CreditCard size={17} />}
            </span>
            <div>
              <h2 id="fine-payment-modal-title" className="font-semibold text-slate-900">
                {step === 'confirm'
                  ? 'Send money confirmation'
                  : isAdmin
                    ? 'Receive fine payment'
                    : 'Pay fine'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {step === 'confirm'
                  ? 'Review the payment and wallet summary before confirming'
                  : isAdmin
                    ? 'Collect fine for a member and update status'
                    : 'Enter amount to pay or use saved wallet balance'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        {error && (
          <div role="alert" className="mx-6 mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
            <AlertCircle size={15} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {step === 'entry' ? (
          <form onSubmit={handleProceedToConfirmation} className="space-y-4 p-6">
            {isAdmin && !initialFine && (
              <div className="space-y-3">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-slate-700">
                    Select member <span className="text-rose-500">*</span>
                  </span>
                  <select
                    className="form-control"
                    value={selectedUserId}
                    onChange={(event) => handleSelectUser(event.target.value)}
                    required
                  >
                    <option value="">Choose a member…</option>
                    {members.map((member) => (
                      <option key={member.value} value={member.value}>
                        {member.label}
                      </option>
                    ))}
                  </select>
                </label>

                {selectedUserId && (
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-slate-700">
                      Due fine <span className="text-rose-500">*</span>
                    </span>
                    {loadingMemberData ? (
                      <p className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-400">
                        Loading member fines…
                      </p>
                    ) : userFines.length === 0 ? (
                      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                        This member has no due fines right now.
                      </p>
                    ) : (
                      <select
                        className="form-control"
                        value={selectedFineId}
                        onChange={(event) => handleSelectFine(event.target.value)}
                        required
                      >
                        {userFines.map((item) => {
                          const due = Number(
                            item.outstanding_balance ?? (Number(item.amount) - Number(item.paid_amount))
                          ).toFixed(2)
                          return (
                            <option key={item.id} value={item.id}>
                              Fine #{item.id} · {item.fine_reason} · Due ${due} ({item.status.replaceAll('_', ' ')})
                            </option>
                          )
                        })}
                      </select>
                    )}
                  </label>
                )}
              </div>
            )}

            {activeFine && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">
                      Fine #{activeFine.id} {bookTitle ? `· ${bookTitle}` : ''}
                    </p>
                    <p className="mt-0.5 text-slate-500">
                      {isAdmin ? `${memberName} · ` : ''}{activeFine.fine_reason}
                    </p>
                  </div>
                  <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-semibold capitalize text-rose-700">
                    {String(activeFine.status).replaceAll('_', ' ')}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-200/80 pt-3">
                  <div>
                    <p className="text-[10px] text-slate-400">Total fine</p>
                    <p className="font-semibold text-slate-800">${Number(activeFine.amount).toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400">Already paid</p>
                    <p className="font-semibold text-slate-800">${Number(activeFine.paid_amount).toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-rose-500">Balance due</p>
                    <p className="font-semibold text-rose-700">${formatMoney(outstandingCents)}</p>
                  </div>
                </div>
              </div>
            )}

            {(activeFine || selectedUserId) && (
              <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs">
                <div className="flex items-center gap-2 text-emerald-900">
                  <Wallet size={16} className="text-emerald-600" />
                  <div>
                    <p className="font-medium">
                      {isAdmin ? "Member's wallet balance" : 'Your wallet balance'}
                    </p>
                    <p className="text-[10px] text-emerald-700">
                      Extra payments are saved here for future fines
                    </p>
                  </div>
                </div>
                <span className="text-sm font-bold text-emerald-800">
                  ${formatMoney(effectiveWalletCents)}
                </span>
              </div>
            )}

            {activeFine && effectiveWalletCents > 0 && (
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={useWallet}
                  onChange={(event) => handleToggleWallet(event.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                <span className="font-medium text-slate-700">
                  Use wallet balance (${formatMoney(Math.min(effectiveWalletCents, outstandingCents))} toward this fine)
                </span>
              </label>
            )}

            {activeFine && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-slate-700">
                      {isAdmin ? 'Amount received ($)' : 'Amount you want to pay ($)'}{' '}
                      <span className="text-rose-500">*</span>
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min={useWallet && effectiveWalletCents > 0 ? '0' : '0.01'}
                      className="form-control"
                      value={amountInput}
                      onChange={(event) => setAmountInput(event.target.value)}
                      placeholder="0.00"
                      required={!(useWallet && effectiveWalletCents > 0)}
                    />
                    <span className="mt-1 block text-[10px] text-slate-400">
                      Pay less for partial, exact to clear, or extra to save in wallet.
                    </span>
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-slate-700">
                      Payment method
                    </span>
                    <select
                      className="form-control"
                      value={sentCents > 0 ? paymentMethod : 'wallet'}
                      disabled={sentCents === 0 && useWallet}
                      onChange={(event) => setPaymentMethod(event.target.value)}
                    >
                      {sentCents === 0 && useWallet && (
                        <option value="wallet">Wallet balance</option>
                      )}
                      {isAdmin && <option value="cash">Cash</option>}
                      <option value="online">Online</option>
                      <option value="bank_transfer">Bank transfer</option>
                    </select>
                  </label>
                </div>

                {sentCents > 0 && (
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-slate-700">
                      Transaction reference (optional)
                    </span>
                    <input
                      type="text"
                      maxLength={100}
                      className="form-control"
                      value={reference}
                      onChange={(event) => setReference(event.target.value)}
                      placeholder="e.g. TXN-123456"
                    />
                  </label>
                )}

                <div className="space-y-1.5 rounded-xl border border-blue-100 bg-blue-50/50 p-3.5 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Applied to fine:</span>
                    <span className="font-semibold text-slate-900">
                      ${formatMoney(breakdown.totalAppliedCents)}
                    </span>
                  </div>
                  {breakdown.walletUsedCents > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Deducted from wallet:</span>
                      <span className="font-medium text-slate-800">
                        -${formatMoney(breakdown.walletUsedCents)}
                      </span>
                    </div>
                  )}
                  {breakdown.extraToWalletCents > 0 && (
                    <div className="flex justify-between font-medium text-emerald-700">
                      <span>Extra saved to wallet:</span>
                      <span>+${formatMoney(breakdown.extraToWalletCents)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-blue-100 pt-1.5 text-slate-700">
                    <span>Resulting fine status:</span>
                    <span
                      className={`font-semibold capitalize ${
                        breakdown.resultingStatus === 'paid'
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {breakdown.resultingStatus.replaceAll('_', ' ')}
                      {breakdown.remainingFineCents > 0
                        ? ` ($${formatMoney(breakdown.remainingFineCents)} left)`
                        : ''}
                    </span>
                  </div>
                </div>
              </>
            )}

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                className="button-secondary"
                onClick={onClose}
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="button-primary"
                disabled={submitting || !activeFine}
              >
                {submitting
                  ? 'Processing…'
                  : isAdmin
                    ? 'Confirm & receive fine'
                    : 'Continue to send money'}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4 p-6">
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-center">
              <p className="text-[11px] font-medium uppercase tracking-wider text-blue-700">
                {sentCents > 0 ? 'Amount to send' : 'Paying from wallet'}
              </p>
              <p className="mt-1 text-3xl font-bold tracking-tight text-slate-950">
                ${formatMoney(sentCents)}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {sentCents > 0
                  ? `Method: ${paymentMethod.replaceAll('_', ' ')}`
                  : '100% covered by your wallet balance'}
              </p>
            </div>

            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-xs">
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-slate-500">Fine</span>
                <span className="font-medium text-slate-800">
                  #{activeFine.id} {bookTitle ? `· ${bookTitle}` : ''}
                </span>
              </div>
              {breakdown.walletUsedCents > 0 && (
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-slate-500">Wallet balance used</span>
                  <span className="font-medium text-slate-800">
                    ${formatMoney(breakdown.walletUsedCents)}
                  </span>
                </div>
              )}
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-slate-500">Applied toward fine</span>
                <span className="font-semibold text-slate-900">
                  ${formatMoney(breakdown.totalAppliedCents)}
                </span>
              </div>
              {breakdown.extraToWalletCents > 0 && (
                <div className="flex justify-between bg-emerald-50/60 px-4 py-2.5">
                  <span className="font-medium text-emerald-800">Extra saved to your wallet</span>
                  <span className="font-semibold text-emerald-700">
                    +${formatMoney(breakdown.extraToWalletCents)}
                  </span>
                </div>
              )}
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-slate-500">Status after payment</span>
                <span
                  className={`font-semibold capitalize ${
                    breakdown.resultingStatus === 'paid' ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {breakdown.resultingStatus.replaceAll('_', ' ')}
                </span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-slate-500">Wallet balance after payment</span>
                <span className="font-semibold text-emerald-700">
                  ${formatMoney(breakdown.newWalletCents)}
                </span>
              </div>
            </div>

            {breakdown.extraToWalletCents > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" />
                <span>
                  You are sending ${formatMoney(breakdown.extraToWalletCents)} more than the due balance. This extra amount will be saved in your wallet for future fines.
                </span>
              </div>
            )}

            <div className="flex justify-between gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                className="button-secondary"
                onClick={() => setStep('entry')}
                disabled={submitting}
              >
                <ArrowLeft size={15} />
                Back
              </button>

              <button
                type="button"
                className="button-primary"
                onClick={submitPayment}
                disabled={submitting}
              >
                <Send size={14} />
                {submitting ? 'Sending money…' : 'Confirm & send money'}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
