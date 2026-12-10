
import { useEffect, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import {
  AlertCircle,
  Download,
  FileBarChart,
  RefreshCw,
  Search,
} from 'lucide-react'
import api, { getErrorMessage } from '../api'
import { escapeCsvCell } from '../utils/csv'

const reports = [
  { value: 'library-summary', label: 'Library Management Summary' },
  { value: 'books', label: 'Books Report' },
  { value: 'borrowings', label: 'Borrowings Report' },
  { value: 'overdue', label: 'Overdue Books Report' },
  { value: 'users', label: 'Members Report' },
  { value: 'fines', label: 'Fines Report' },
  { value: 'payments', label: 'Payments Report' },
]

function flatten(value, prefix = '', result = {}) {
  for (const [key, item] of Object.entries(value || {})) {
    if (['created_at', 'updated_at'].includes(key) && item == null) continue

    const name = prefix ? `${prefix}.${key}` : key

    if (item && typeof item === 'object' && !Array.isArray(item)) {
      flatten(item, name, result)
    } else if (!Array.isArray(item)) {
      result[name] = item ?? ''
    }
  }

  return result
}

function exportCsv(rows, filename) {
  if (!rows.length) return

  const flatRows = rows.map((row) => flatten(row))
  const headers = [...new Set(flatRows.flatMap((row) => Object.keys(row)))]

  const csv = [
    headers.map(escapeCsvCell).join(','),
    ...flatRows.map((row) =>
      headers.map((header) => escapeCsvCell(row[header])).join(',')
    ),
  ].join('\r\n')

  const blob = new Blob([`\uFEFF${csv}`], {
    type: 'text/csv;charset=utf-8',
  })

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')

  link.href = url
  link.download = `${filename}-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()

  URL.revokeObjectURL(url)
}

function formatCell(value) {
  if (value == null || value === '') return '—'

  if (typeof value === 'object') {
    return Array.isArray(value)
      ? value.map((item) => item.name || item.title || item.id).join(', ')
      : value.full_name || value.title || value.name || JSON.stringify(value)
  }

  if (typeof value === 'string' && value.includes('T')) {
    const date = new Date(value)

    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleDateString()
    }
  }

  return String(value)
}

function formatAmount(value) {
  return Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

async function getDownloadErrorMessage(error) {
  const body = error?.response?.data

  if (!(body instanceof Blob)) {
    return getErrorMessage(error)
  }

  const text = await body.text()

  if (!text) {
    return getErrorMessage(error)
  }

  try {
    return getErrorMessage({
      response: { data: JSON.parse(text) },
    })
  } catch {
    return 'The report could not be downloaded. Please try again.'
  }
}

export default function Reports() {
  const { reportType } = useParams()

  const validReport = reports.find(
    (option) => option.value === reportType
  )

  const report = validReport?.value || 'library-summary'

  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [search, setSearch] = useState('')
  const [rows, setRows] = useState([])
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(false)
  const [exportingPdf, setExportingPdf] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')

  // Automatically load the selected report when the route changes.
  useEffect(() => {
    let cancelled = false

    async function fetchSelectedReport() {
      setError('')
      setLoading(true)
      setLoaded(false)
      setRows([])
      setSummary(null)
      setSearch('')
      setFrom('')
      setTo('')

      try {
        const params = report === 'library-summary'
          ? { format: 'json' }
          : { per_page: 100 }

        const { data } = await api.get(`/reports/${report}`, { params })

        if (cancelled) return

        if (report === 'library-summary') {
          setSummary(data)
          setRows([])
        } else {
          setSummary(null)
          setRows(Array.isArray(data) ? data : data.data || [])
        }

        setLoaded(true)
      } catch (requestError) {
        if (!cancelled) {
          setError(getErrorMessage(requestError))
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    fetchSelectedReport()

    return () => {
      cancelled = true
    }
  }, [report])

  // Generate report manually (also applies selected date filters).
  async function loadReport(event) {
    event?.preventDefault()

    setError('')
    setLoading(true)

    try {
      const params = report === 'library-summary'
        ? { format: 'json' }
        : {
            from: from || undefined,
            to: to || undefined,
            per_page: 100,
          }

      const { data } = await api.get(`/reports/${report}`, { params })

      if (report === 'library-summary') {
        setSummary(data)
        setRows([])
      } else {
        setSummary(null)
        setRows(Array.isArray(data) ? data : data.data || [])
      }

      setLoaded(true)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }

  // Export library summary as PDF.
  async function exportPdf() {
    setError('')
    setExportingPdf(true)

    try {
      const { data, headers: responseHeaders } = await api.get(
        '/reports/library-summary',
        {
          params: { format: 'pdf' },
          responseType: 'blob',
        }
      )

      const contentType =
        responseHeaders['content-type'] || data.type || ''

      if (!contentType.includes('application/pdf')) {
        throw new Error(
          await getDownloadErrorMessage({
            response: { data },
            message: 'The server did not return a PDF file.',
          })
        )
      }

      const url = URL.createObjectURL(data)
      const link = document.createElement('a')

      link.href = url
      link.download = 'library-management-summary.pdf'

      document.body.appendChild(link)
      link.click()
      link.remove()

      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (downloadError) {
      setError(await getDownloadErrorMessage(downloadError))
    } finally {
      setExportingPdf(false)
    }
  }

  // Search inside the currently loaded report.
  const filtered = rows.filter((row) =>
    JSON.stringify(flatten(row))
      .toLowerCase()
      .includes(search.toLowerCase())
  )

  const headers = [
    ...new Set(
      filtered.flatMap((row) => Object.keys(flatten(row)))
    ),
  ].slice(0, 8)

  // Prevent invalid report URLs.
  if (!validReport) {
    return <Navigate to="/reports/library-summary" replace />
  }

  return (
    <section>

      {/* Page Heading */}
      <div className="mb-6">
        <p className="eyebrow">Insights & exports</p>

        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">
          {validReport.label}
        </h2>

        <p className="mt-1 text-sm text-slate-500">
          View and generate {validReport.label.toLowerCase()} using your library records.
        </p>
      </div>

      {/* Report Filters */}
      <form
        onSubmit={loadReport}
        className={`card mb-5 grid gap-3 p-4 sm:grid-cols-2 ${
          report === 'library-summary'
            ? 'xl:grid-cols-[auto]'
            : 'xl:grid-cols-[1fr_1fr_auto]'
        } xl:items-end`}
      >

        {report !== 'library-summary' && (
          <>
            <label>
              <span className="mb-1.5 block text-xs font-medium text-slate-700">
                From
              </span>

              <input
                className="form-control"
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
            </label>

            <label>
              <span className="mb-1.5 block text-xs font-medium text-slate-700">
                To
              </span>

              <input
                className="form-control"
                type="date"
                value={to}
                onChange={(event) => setTo(event.target.value)}
              />
            </label>
          </>
        )}

        <button
          type="submit"
          className="button-primary justify-center"
          disabled={loading}
        >
          <FileBarChart size={16} />
          {loading ? 'Generating…' : 'Generate report'}
        </button>

      </form>

      {/* Error Message */}
      {error && (
        <div
          role="alert"
          className="mb-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
        >
          <AlertCircle size={16} />
          {error}
        </div>
      )}

      <div className="card overflow-hidden">

        {/* Report Toolbar */}
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">

          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {validReport.label}
            </h3>

            <p className="mt-1 text-[10px] text-slate-400">
              {loaded
                ? report === 'library-summary'
                  ? 'Summary of live library records'
                  : `${filtered.length} rows shown · maximum 100 per report`
                : 'Your selected report is ready to generate.'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">

            {report !== 'library-summary' && (
              <label className="relative">
                <Search
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  size={15}
                />

                <input
                  className="form-control pl-9"
                  placeholder="Search report…"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
            )}

            {report === 'library-summary' ? (
              <button
                type="button"
                className="button-secondary"
                disabled={!loaded || !summary || exportingPdf}
                onClick={exportPdf}
              >
                <Download size={15} />
                {exportingPdf ? 'Exporting…' : 'Export PDF'}
              </button>
            ) : (
              <button
                type="button"
                className="button-secondary"
                disabled={!filtered.length}
                onClick={() => exportCsv(filtered, report)}
              >
                <Download size={15} />
                Export CSV
              </button>
            )}

            <button
              type="button"
              className="button-secondary px-3"
              aria-label="Refresh report"
              disabled={loading || exportingPdf}
              onClick={() => loadReport()}
            >
              <RefreshCw
                size={15}
                className={loading ? 'animate-spin' : ''}
              />
            </button>

          </div>
        </div>

        {/* Library Summary */}
        {report === 'library-summary' ? (

          <div className="p-4">

            {loading ? (
              <p className="py-12 text-center text-sm text-slate-500">
                Loading summary…
              </p>
            ) : !loaded || !summary ? (
              <p className="py-12 text-center text-sm text-slate-500">
                Generate the summary to view current library statistics.
              </p>
            ) : (

              <div className="space-y-6">

                <p className="text-xs text-slate-500">
                  Generated {formatCell(summary.generatedAt)} · Summary data reflects current records and is not date-filtered.
                </p>

                {/* Summary Statistics */}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">

                  {[
                    ['Book titles', summary.totalTitles],
                    ['Book copies', summary.totalCopies],
                    ['Available copies', summary.availableCopies],
                    ['Borrowed copies', summary.borrowedCopies],
                    ['Borrowing records', summary.totalBorrowings],
                    ['Active borrowings', summary.activeBorrowings],
                    ['Overdue books', summary.overdueBorrowings],
                    ['Fine records', summary.fineCount],
                    ['Fines generated', formatAmount(summary.totalFines)],
                    ['Fines paid', formatAmount(summary.paidFines)],
                    ['Outstanding fines', formatAmount(summary.outstandingFines)],
                    ['Payments received', formatAmount(summary.totalPayments)],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-4"
                    >
                      <p className="text-xs text-slate-500">{label}</p>

                      <p className="mt-1 text-lg font-semibold text-slate-900">
                        {value}
                      </p>
                    </div>
                  ))}

                </div>

                {/* Overdue and Recent Borrowings */}
                <div className="grid gap-6 xl:grid-cols-2">

                  <section>
                    <h4 className="mb-2 text-sm font-semibold text-slate-900">
                      Overdue books ({summary.overdueRecords.length})
                    </h4>

                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full min-w-[560px] text-left text-xs">
                        <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                          <tr>
                            <th className="px-3 py-2">Member</th>
                            <th className="px-3 py-2">Book</th>
                            <th className="px-3 py-2">Due date</th>
                          </tr>
                        </thead>

                        <tbody className="divide-y divide-slate-100">
                          {summary.overdueRecords.length ? (
                            summary.overdueRecords.map((borrowing) => (
                              <tr key={borrowing.id}>
                                <td className="px-3 py-2">
                                  {borrowing.borrower?.full_name || 'N/A'}
                                </td>

                                <td className="px-3 py-2">
                                  {borrowing.book_copy?.book?.title || 'N/A'}
                                </td>

                                <td className="px-3 py-2">
                                  {formatCell(borrowing.due_date)}
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td
                                className="px-3 py-6 text-center text-slate-500"
                                colSpan={3}
                              >
                                No overdue books.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  <section>
                    <h4 className="mb-2 text-sm font-semibold text-slate-900">
                      Recent borrowing details
                    </h4>

                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full min-w-[560px] text-left text-xs">
                        <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                          <tr>
                            <th className="px-3 py-2">Member</th>
                            <th className="px-3 py-2">Book</th>
                            <th className="px-3 py-2">Due date</th>
                            <th className="px-3 py-2">Status</th>
                          </tr>
                        </thead>

                        <tbody className="divide-y divide-slate-100">
                          {summary.recentBorrowings.length ? (
                            summary.recentBorrowings.map((borrowing) => (
                              <tr key={borrowing.id}>
                                <td className="px-3 py-2">
                                  {borrowing.borrower?.full_name || 'N/A'}
                                </td>

                                <td className="px-3 py-2">
                                  {borrowing.book_copy?.book?.title || 'N/A'}
                                </td>

                                <td className="px-3 py-2">
                                  {formatCell(borrowing.due_date)}
                                </td>

                                <td className="px-3 py-2 capitalize">
                                  {borrowing.status}
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td
                                className="px-3 py-6 text-center text-slate-500"
                                colSpan={4}
                              >
                                No borrowing records.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>

                </div>

                {/* Payment Methods */}
                <section>
                  <h4 className="mb-2 text-sm font-semibold text-slate-900">
                    Payments by method ({summary.paymentCount} payments)
                  </h4>

                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-3 py-2">Method</th>
                          <th className="px-3 py-2">Payments</th>
                          <th className="px-3 py-2">Amount received</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
                        {summary.paymentMethods.length ? (
                          summary.paymentMethods.map((method) => (
                            <tr key={method.payment_method}>
                              <td className="px-3 py-2 capitalize">
                                {method.payment_method.replaceAll('_', ' ')}
                              </td>

                              <td className="px-3 py-2">
                                {method.payment_count}
                              </td>

                              <td className="px-3 py-2">
                                {formatAmount(method.total_amount)}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td
                              className="px-3 py-6 text-center text-slate-500"
                              colSpan={3}
                            >
                              No payments recorded.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>

              </div>
            )}
          </div>

        ) : (

          /* Other Reports Table */
          <div className="overflow-x-auto">

            <table className="w-full min-w-[700px] text-left text-xs">

              <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                <tr>
                  {headers.map((header) => (
                    <th
                      key={header}
                      className="px-4 py-3 font-semibold"
                    >
                      {header.replaceAll('.', ' ')}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">

                {loading ? (
                  <tr>
                    <td
                      className="px-4 py-12 text-center text-slate-500"
                      colSpan={Math.max(headers.length, 1)}
                    >
                      Loading report…
                    </td>
                  </tr>
                ) : !loaded || filtered.length === 0 ? (
                  <tr>
                    <td
                      className="px-4 py-12 text-center text-slate-500"
                      colSpan={Math.max(headers.length, 1)}
                    >
                      {loaded
                        ? 'No records match these filters.'
                        : 'Generate a report to view records.'}
                    </td>
                  </tr>
                ) : (
                  filtered.map((row) => {
                    const values = flatten(row)

                    return (
                      <tr
                        key={row.id}
                        className="hover:bg-slate-50"
                      >
                        {headers.map((header) => (
                          <td
                            key={header}
                            className="max-w-[260px] truncate px-4 py-3 text-slate-600"
                          >
                            {formatCell(values[header])}
                          </td>
                        ))}
                      </tr>
                    )
                  })
                )}

              </tbody>
            </table>

          </div>
        )}

      </div>
    </section>
  )
}
