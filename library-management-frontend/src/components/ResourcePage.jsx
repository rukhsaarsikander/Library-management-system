
import { useCallback, useEffect, useMemo, useState, useRef } from 'react'
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Plus,
  RefreshCw,
  Search,
  Wallet,
  X,
} from 'lucide-react'
import api, { getErrorMessage } from '../api'
import { useAuth } from '../useAuth'
import FinePaymentModal from './FinePaymentModal'
import WalletHistoryModal from './WalletHistoryModal'
import $ from '../utils/select2'
import {
  ENGLISH_WORDS_MESSAGE,
  ENGLISH_WORDS_PATTERN,
  isEnglishWords,
} from '../utils/englishWords'

const statusOptions = [
  { value: 'available', label: 'Available' },
  { value: 'borrowed', label: 'Borrowed' },
  { value: 'lost', label: 'Lost' },
  { value: 'damaged', label: 'Damaged' },
  { value: 'maintenance', label: 'Maintenance' },
]

const sources = {
  books: { endpoint: '/books', label: 'title' },
  categories: { endpoint: '/categories', label: 'name' },
  authors: { endpoint: '/authors', label: 'name' },
  users: { endpoint: '/users?per_page=100', label: 'full_name' },
  copies: {
    endpoint: '/book-copies',
    label: 'accession_number',
    availableOnly: true,
    bookId: true,
  },
  fines: {
    endpoint: '/fines?per_page=100',
    label: (row) =>
      `#${row.id} · ${row.user?.full_name || 'Member'} · $${row.amount}`,
  },
}

const configs = {
  books: {
    title: 'Books',
    description: 'Browse the library catalogue and check copy availability.',
    endpoint: '/books',
    serverPaged: false,
    create: true,
    edit: true,
    remove: true,
    details: true,
    categoryFilter: true,
    searchParam: true,
    memberRequest: true,
    columns: [
      {
        key: 'cover_image',
        label: 'Cover',
        render: (row) =>
          row.cover_image ? (
            <img
              src={getCoverImageUrl(row.cover_image)}
              alt={`${row.title} cover`}
              className="h-16 w-12 rounded-md object-cover shadow-sm"
            />
          ) : (
            <div className="flex h-16 w-12 items-center justify-center rounded-md bg-slate-100 text-[9px] text-slate-400">
              No cover
            </div>
          ),
      },
      { key: 'title', label: 'Book title', primary: true },
      { key: 'isbn', label: 'ISBN' },
      { key: 'category.name', label: 'Category' },
      {
        key: 'authors',
        label: 'Authors',
        render: (row) =>
          row.authors?.map((author) => author.name).join(', ') || '—',
      },
      { key: 'copies_count', label: 'Copies' },
      { key: 'available_copies_count', label: 'Available' },
    ],
    fields: [
      {
        name: 'title',
        label: 'Title',
        required: true,
        englishWords: true,
        placeholder: 'e.g. The Great Gatsby',
      },
      {
        name: 'isbn',
        label: 'ISBN',
        placeholder: 'e.g. 9780743273565',
      },
      {
        name: 'category_id',
        label: 'Category',
        type: 'select',
        source: 'categories',
        required: true,
      },
      {
        name: 'author_ids',
        label: 'Authors',
        type: 'multi',
        source: 'authors',
      },
      {
        name: 'publisher',
        label: 'Publisher',
        englishWords: true,
        placeholder: 'e.g. Scribner',
      },
      {
        name: 'publication_year',
        label: 'Publication year',
        type: 'number',
        placeholder: 'e.g. 1925',
      },
      {
        name: 'edition',
        label: 'Edition',
        placeholder: 'e.g. First Edition',
      },
      {
        name: 'language',
        label: 'Language',
        placeholder: 'e.g. English',
      },
      {
        name: 'description',
        label: 'Description',
        type: 'textarea',
        wide: true,
        placeholder: 'Enter a short description of the book...',
      },
      {
        name: 'cover_image',
        label: 'Book cover image',
        type: 'file',
        wide: true,
      },
    ],
  },

  categories: {
    title: 'Categories',
    description: 'Organize books into searchable collections.',
    endpoint: '/categories',
    create: true,
    edit: true,
    remove: true,
    columns: [
      { key: 'name', label: 'Category', primary: true },
      { key: 'description', label: 'Description' },
    ],
    fields: [
      { name: 'name', label: 'Name', required: true, englishWords: true },
      {
        name: 'description',
        label: 'Description',
        type: 'textarea',
        wide: true,
      },
    ],
  },

  authors: {
    title: 'Authors',
    description: 'Maintain author profiles and associated catalogue records.',
    endpoint: '/authors',
    create: true,
    edit: true,
    remove: true,
    columns: [
      { key: 'name', label: 'Author', primary: true },
      { key: 'biography', label: 'Biography' },
      {
        key: 'books',
        label: 'Books',
        render: (row) =>
          row.books?.map((book) => book.title).join(', ') || '—',
      },
    ],
    fields: [
      { name: 'name', label: 'Name', required: true, englishWords: true },
      {
        name: 'biography',
        label: 'Biography',
        type: 'textarea',
        wide: true,
      },
    ],
  },

  bookCopies: {
    title: 'Book copies',
    description: 'Track individual copies and their circulation status.',
    endpoint: '/book-copies',
    create: true,
    edit: true,
    remove: true,
    statusFilter: statusOptions.map((option) => option.value),
    columns: [
      { key: 'accession_number', label: 'Accession no.', primary: true },
      { key: 'book.title', label: 'Book' },
      { key: 'status', label: 'Status', badge: true },
    ],
    fields: [
      {
        name: 'book_id',
        label: 'Book',
        type: 'select',
        source: 'books',
        required: true,
      },
      {
        name: 'accession_number',
        label: 'Accession number',
        required: true,
      },
      {
        name: 'status',
        label: 'Status',
        type: 'select',
        options: statusOptions,
        required: true,
      },
    ],
  },

  users: {
    title: 'Members',
    description: 'Search members, review their details, and manage account roles.',
    endpoint: '/users',
    serverPaged: true,
    searchParam: true,
    edit: true,
    create: true,
    remove: true,
    details: true,
    columns: [
      { key: 'full_name', label: 'Member', primary: true },
      { key: 'email', label: 'Email' },
      { key: 'phone', label: 'Phone' },
      {
        key: 'wallet_balance',
        label: 'Wallet',
        render: (row) => `$${Number(row.wallet_balance || 0).toFixed(2)}`,
      },
      { key: 'role', label: 'Role', badge: true },
      { key: 'created_at', label: 'Joined', date: true },
    ],
    fields: [
      {
        name: 'full_name',
        label: 'Full name',
        required: true,
        englishWords: true,
      },
      {
        name: 'father_name',
        label: "Father's name",
        required: true,
        englishWords: true,
      },
      {
        name: 'mobile_operator',
        label: 'Mobile operator',
        required: true,
        englishWords: true,
      },
      { name: 'email', label: 'Email', type: 'email', required: true },
      { name: 'phone', label: 'Phone (11 digits)', required: true },
      {
        name: 'cnic',
        label: 'CNIC',
        required: true,
        placeholder: 'XXXXX-XXXXXXX-X',
      },
      {
        name: 'issuance_date',
        label: 'CNIC issuance date',
        type: 'date',
        required: true,
      },
      {
        name: 'lifetime_cnic',
        label: 'Lifetime CNIC',
        type: 'checkbox',
      },
      {
        name: 'expiry_date',
        label: 'CNIC expiry date',
        type: 'date',
        required: true,
      },
      {
        name: 'current_address',
        label: 'Current address',
        type: 'textarea',
        required: true,
        wide: true,
      },
      {
        name: 'same_as_current_address',
        label: 'Permanent address same as current address',
        type: 'checkbox',
        wide: true,
      },
      {
        name: 'permanent_address',
        label: 'Permanent address',
        type: 'textarea',
        required: true,
        wide: true,
      },
      {
        name: 'password',
        label: 'Temporary password',
        type: 'password',
        required: true,
      },
      {
        name: 'password_confirmation',
        label: 'Confirm password',
        type: 'password',
        required: true,
      },
      {
        name: 'role',
        label: 'Role',
        type: 'select',
        options: [
          { value: 'user', label: 'Member' },
          { value: 'admin', label: 'Admin' },
        ],
        required: true,
      },
    ],
    editFields: [
      {
        name: 'full_name',
        label: 'Full name',
        required: true,
        englishWords: true,
      },
      { name: 'email', label: 'Email', type: 'email', required: true },
      { name: 'phone', label: 'Phone' },
      {
        name: 'role',
        label: 'Role',
        type: 'select',
        options: [
          { value: 'user', label: 'Member' },
          { value: 'admin', label: 'Admin' },
        ],
        required: true,
      },
    ],
    adminColumns: [
      { key: 'full_name', label: 'Administrator', primary: true },
      { key: 'email', label: 'Email' },
      { key: 'cnic', label: 'CNIC' },
      { key: 'created_at', label: 'Created', date: true },
    ],
    administratorFields: [
      {
        name: 'full_name',
        label: 'Full name',
        required: true,
        englishWords: true,
      },
      { name: 'email', label: 'Email', type: 'email', required: true },
      { name: 'cnic', label: 'CNIC' },
    ],
  },

  borrowings: {
    title: 'Borrowings',
    description: 'Issue copies, process returns, and track due dates.',
    endpoint: '/borrowings',
    serverPaged: true,
    create: true,
    edit: false,
    remove: false,
    statusFilter: ['borrowed', 'returned', 'lost'],
    overdueFilter: true,
    columns: [
      { key: 'borrower.full_name', label: 'Member', primary: true },
      { key: 'book_copy.book.title', label: 'Book' },
      { key: 'book_copy.accession_number', label: 'Accession no.' },
      { key: 'borrowed_at', label: 'Issued', date: true },
      { key: 'due_date', label: 'Due date', date: true },
      { key: 'status', label: 'Status', badge: true },
    ],
    fields: [
      {
        name: 'user_id',
        label: 'Member',
        type: 'select',
        source: 'users',
        required: true,
      },
      {
        name: 'copy_id',
        label: 'Available copy',
        type: 'select',
        source: 'copies',
        required: true,
      },
      {
        name: 'due_date',
        label: 'Due date',
        type: 'date',
        required: true,
      },
    ],
    actions: [
      { label: 'Return', value: 'returned' },
      {
        label: 'Return damaged',
        value: 'returned',
        copy_status: 'damaged',
        danger: true,
      },
      { label: 'Mark lost', value: 'lost', danger: true },
    ],
  },

  reservations: {
    title: 'Borrowing requests',
    description:
      'Members request available books; Admins approve requests and issue a copy.',
    endpoint: '/reservations',
    serverPaged: true,
    create: false,
    edit: true,
    remove: true,
    memberRequest: true,
    statusFilter: ['pending', 'fulfilled', 'cancelled', 'expired'],
    columns: [
      { key: 'user.full_name', label: 'Member', primary: true },
      { key: 'book.title', label: 'Book' },
      { key: 'reserved_at', label: 'Reserved', date: true },
      { key: 'status', label: 'Status', badge: true },
    ],
    fields: [
      {
        name: 'book_id',
        label: 'Book',
        type: 'select',
        source: 'books',
        required: true,
      },
    ],
    editFields: [
      {
        name: 'status',
        label: 'Decision',
        type: 'select',
        required: true,
        options: [
          { value: 'fulfilled', label: 'Accept and issue book' },
          { value: 'cancelled', label: 'Decline request' },
          { value: 'expired', label: 'Mark expired' },
        ],
      },
      {
        name: 'copy_id',
        label: 'Available copy',
        type: 'select',
        source: 'copies',
        required: true,
        whenStatus: 'fulfilled',
      },
      {
        name: 'due_date',
        label: 'Due date',
        type: 'date',
        required: true,
        whenStatus: 'fulfilled',
      },
    ],
  },

  fines: {
    title: 'Fines',
    description:
      'Generate overdue charges and review outstanding member balances.',
    endpoint: '/fines',
    serverPaged: true,
    create: false,
    edit: false,
    remove: false,
    generate: true,
    dateFilters: true,
    statusFilter: ['unpaid', 'partially_paid', 'paid', 'waived'],
    userFilter: true,
    columns: [
      { key: 'user.full_name', label: 'Member', primary: true },
      { key: 'borrowing_id', label: 'Borrowing' },
      {
        key: 'overdue_days',
        label: 'Overdue days',
        render: (row) => getOverdueDays(row.borrowing),
      },
      { key: 'fine_reason', label: 'Reason' },
      { key: 'amount', label: 'Fine' },
      { key: 'paid_amount', label: 'Paid' },
      {
        key: 'outstanding_balance',
        label: 'Balance',
        render: (row) =>
          `$${Number(
            row.outstanding_balance ??
              (row.status === 'waived'
                ? 0
                : Number(row.amount) - Number(row.paid_amount))
          ).toFixed(2)}`,
      },
      { key: 'status', label: 'Status', badge: true },
    ],
  },

  payments: {
    title: 'Payments',
    description: 'Record manual fine payments and review their history.',
    endpoint: '/payments',
    serverPaged: true,
    create: true,
    edit: false,
    remove: false,
    dateFilters: true,
    columns: [
      { key: 'fine.user.full_name', label: 'Member', primary: true },
      { key: 'fine_id', label: 'Fine #' },
      {
        key: 'amount',
        label: 'Amount',
        render: (row) => {
          const base = `$${Number(row.amount || 0).toFixed(2)}`
          const parts = []
          if (Number(row.wallet_used) > 0) {
            parts.push(`$${Number(row.wallet_used).toFixed(2)} wallet`)
          }
          if (Number(row.wallet_credited) > 0) {
            parts.push(`+$${Number(row.wallet_credited).toFixed(2)} to wallet`)
          }
          return parts.length ? `${base} (${parts.join(', ')})` : base
        },
      },
      { key: 'payment_method', label: 'Method', badge: true },
      { key: 'paid_at', label: 'Paid on', date: true },
      {
        key: 'receiver.full_name',
        label: 'Received by',
        render: (row) => row.receiver?.full_name || 'Member self-service',
      },
    ],
    fields: [
      {
        name: 'fine_id',
        label: 'Unpaid fine',
        type: 'select',
        source: 'fines',
        required: true,
      },
      {
        name: 'amount',
        label: 'Amount',
        type: 'number',
        step: '0.01',
        min: '0.01',
        required: true,
      },
      {
        name: 'payment_method',
        label: 'Payment method',
        type: 'select',
        required: true,
        options: [
          { value: 'cash', label: 'Cash' },
          { value: 'bank_transfer', label: 'Bank transfer' },
          { value: 'online', label: 'Online/manual' },
        ],
      },
      {
        name: 'transaction_reference',
        label: 'Reference (optional)',
      },
    ],
  },
}

function getCoverImageUrl(path) {
  if (!path) return ''

  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path
  }

  const apiBase =
    api.defaults.baseURL || 'http://127.0.0.1:8000/api'

  const origin = apiBase.replace(/\/api\/?$/, '')

  return `${origin}/storage/${path.replace(/^\/+/, '')}`
}

function getValue(row, path) {
  return path.split('.').reduce((value, part) => value?.[part], row)
}

function normalizeRows(payload) {
  return Array.isArray(payload) ? payload : payload?.data || []
}

function readableDate(value) {
  if (!value) return '—'

  const date = new Date(value)

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
}

function getOverdueDays(borrowing) {
  if (!borrowing?.due_date) return '—'

  const due = new Date(
    `${borrowing.due_date.slice(0, 10)}T00:00:00`
  )

  const end = borrowing.returned_at
    ? new Date(`${borrowing.returned_at.slice(0, 10)}T00:00:00`)
    : new Date(new Date().toDateString())

  return Math.max(0, Math.floor((end - due) / 86400000))
}

function getLocalDate(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

function getTomorrowDate() {
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)

  return getLocalDate(tomorrow)
}

function Select2Dropdown({
  field,
  value,
  options = [],
  onChange,
  disabled = false,
}) {
  const selectRef = useRef(null)
  const onChangeRef = useRef(onChange)

  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  useEffect(() => {
    const $select = $(selectRef.current)

    $select.select2({
      width: '100%',
      placeholder:
        field.type === 'multi'
          ? 'Search and select...'
          : 'Search or select...',
      allowClear: !field.required,
      closeOnSelect: field.type !== 'multi',
      dropdownParent: $(selectRef.current).closest('[role="dialog"]'),
    })

    const handleChange = () => {
      const selected = $select.val()

      if (field.type === 'multi') {
        onChangeRef.current((selected || []).map(Number))
      } else {
        onChangeRef.current(selected || '')
      }
    }

    $select.on('change.resourcePage', handleChange)

    return () => {
      $select.off('.resourcePage')

      if ($select.hasClass('select2-hidden-accessible')) {
        $select.select2('destroy')
      }
    }
  }, [field.name, field.type, field.required])

  useEffect(() => {
    const $select = $(selectRef.current)

    const selectedValue =
      field.type === 'multi'
        ? (value || []).map(String)
        : (value ?? '').toString()

    $select.val(selectedValue).trigger('change.select2')
    $select.prop('disabled', disabled)
  }, [value, options, disabled, field.type])

  return (
    <select
      ref={selectRef}
      id={field.name}
      name={field.name}
      multiple={field.type === 'multi'}
      disabled={disabled}
      required={field.required}
      className="form-control"
    >
      {field.type !== 'multi' && <option value="">Select...</option>}

      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  )
}

function CoverImageField({
  value,
  existingImage,
  removeImage,
  onChange,
  onRemove,
}) {
  const [preview, setPreview] = useState('')

  useEffect(() => {
    if (!value) {
      setPreview('')
      return
    }

    const objectUrl = URL.createObjectURL(value)
    setPreview(objectUrl)

    return () => URL.revokeObjectURL(objectUrl)
  }, [value])

  const imageUrl =
    preview ||
    (!removeImage && existingImage
      ? getCoverImageUrl(existingImage)
      : '')

  return (
    <div className="md:col-span-2">
      <label className="mb-1.5 block text-xs font-medium text-slate-700">
        Book cover image
      </label>

      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(event) =>
          onChange(event.target.files?.[0] || null)
        }
        className="form-control"
      />

      <p className="mt-1 text-[10px] text-slate-400">
        JPG, PNG, or WEBP. Maximum size: 2 MB.
      </p>

      {imageUrl && (
        <div className="mt-3 flex items-start gap-3">
          <img
            src={imageUrl}
            alt="Book cover preview"
            className="h-32 w-24 rounded-lg border border-slate-200 object-cover"
          />

          <div className="flex flex-col items-start gap-2">
            <span className="text-xs text-slate-500">
              {preview ? 'New image preview' : 'Current book cover'}
            </span>

            <button
              type="button"
              onClick={onRemove}
              className="text-xs font-medium text-rose-600 hover:text-rose-700"
            >
              Remove cover
            </button>
          </div>
        </div>
      )}

      {removeImage && (
        <p className="mt-2 text-xs text-rose-600">
          The existing cover will be removed when you save.
        </p>
      )}
    </div>
  )
}

function FormField({
  field,
  value,
  onChange,
  options,
  form,
  disabled = false,
  onRemoveCover,
}) {
  const invalidEnglishWords =
    field.englishWords && value !== '' && !isEnglishWords(value)

  if (field.type === 'file') {
    return (
      <CoverImageField
        value={value}
        existingImage={form?.existing_cover_image}
        removeImage={Boolean(form?.remove_cover_image)}
        onChange={onChange}
        onRemove={onRemoveCover}
      />
    )
  }

  if (field.type === 'checkbox') {
    return (
      <label
        className={`flex items-center gap-2 ${
          field.wide ? 'md:col-span-2' : ''
        }`}
      >
        <input
          type="checkbox"
          id={field.name}
          name={field.name}
          checked={Boolean(value)}
          onChange={(event) => onChange(event.target.checked)}
          className="h-4 w-4 rounded border-slate-300"
        />

        <span className="text-xs font-medium text-slate-700">
          {field.label}
        </span>
      </label>
    )
  }

  const common = {
    id: field.name,
    name: field.name,
    required:
      field.name === 'expiry_date'
        ? !form?.lifetime_cnic
        : field.required,
    value:
      field.type === 'multi'
        ? (value || []).map(String)
        : (value ?? ''),
    placeholder: field.placeholder || '',
    disabled,
    onChange: (event) => {
      if (field.type === 'multi') {
        onChange(
          [...event.target.selectedOptions].map((option) =>
            Number(option.value)
          )
        )
      } else if (field.type === 'number') {
        onChange(
          event.target.value === ''
            ? ''
            : Number(event.target.value)
        )
      } else if (field.name === 'cnic') {
        const digits = event.target.value
          .replace(/\D/g, '')
          .slice(0, 13)

        const formatted = digits
          .replace(/^(\d{5})(\d)/, '$1-$2')
          .replace(/^(\d{5}-\d{7})(\d)/, '$1-$2')

        onChange(formatted)
      } else {
        onChange(event.target.value)
      }
    },
    className: 'form-control',
  }

  return (
    <label
      htmlFor={field.name}
      className={`block ${field.wide ? 'md:col-span-2' : ''}`}
    >
      <span className="mb-1.5 block text-xs font-medium text-slate-700">
        {field.label}

        {field.required &&
          (field.name !== 'expiry_date' || !form?.lifetime_cnic) && (
            <span className="text-rose-500"> *</span>
          )}
      </span>

      {field.type === 'textarea' && (
        <textarea {...common} rows={4} />
      )}

      {(field.type === 'select' || field.type === 'multi') && (
        <Select2Dropdown
          field={field}
          value={value}
          options={options}
          disabled={disabled}
          onChange={onChange}
        />
      )}

      {!['textarea', 'select', 'multi'].includes(field.type) && (
        <input
          {...common}
          type={field.type || 'text'}
          step={field.step}
          min={
            field.name === 'expiry_date'
              ? getTomorrowDate()
              : field.min
          }
          max={
            field.name === 'issuance_date'
              ? getLocalDate()
              : field.max
          }
          maxLength={field.name === 'cnic' ? 15 : undefined}
          inputMode={field.name === 'cnic' ? 'numeric' : undefined}
          pattern={
            field.englishWords
              ? ENGLISH_WORDS_PATTERN
              : undefined
          }
          title={
            field.englishWords
              ? ENGLISH_WORDS_MESSAGE
              : undefined
          }
          aria-invalid={invalidEnglishWords || undefined}
        />
      )}

      {invalidEnglishWords && (
        <span
          role="alert"
          className="mt-1 block text-[10px] text-rose-600"
        >
          {ENGLISH_WORDS_MESSAGE}
        </span>
      )}

      {field.type === 'multi' && (
        <span className="mt-1 block text-[10px] text-slate-400">
          Use Ctrl or Command to select multiple authors.
        </span>
      )}
    </label>
  )
}

function StatusBadge({ value }) {
  const status = String(value || 'unknown').toLowerCase()

  const color =
    status === 'available' ||
    status === 'returned' ||
    status === 'paid' ||
    status === 'fulfilled'
      ? 'bg-emerald-50 text-emerald-700'
      : status === 'borrowed' ||
          status === 'pending' ||
          status === 'partially_paid' ||
          status === 'admin'
        ? 'bg-amber-50 text-amber-700'
        : status === 'lost' ||
            status === 'unpaid' ||
            status === 'cancelled' ||
            status === 'damaged'
          ? 'bg-rose-50 text-rose-700'
          : 'bg-slate-100 text-slate-600'

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold capitalize ${color}`}
    >
      {status.replaceAll('_', ' ')}
    </span>
  )
}

function Dialog({
  title,
  children,
  onClose,
  onSubmit,
  saving,
  submitLabel,
}) {
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/45 p-4"
      role="presentation"
      onMouseDown={(event) =>
        event.target === event.currentTarget && onClose()
      }
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        className="my-auto max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 id="dialog-title" className="font-semibold text-slate-900">
            {title}
          </h2>

          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
            aria-label="Close dialog"
            type="button"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={onSubmit}>
          <div className="grid gap-4 p-6 sm:grid-cols-2">
            {children}
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 px-6 py-4">
            <button
              type="button"
              className="button-secondary"
              onClick={onClose}
            >
              Cancel
            </button>

            <button
              disabled={saving}
              className="button-primary"
              type="submit"
            >
              {saving ? 'Saving…' : submitLabel}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}

export default function ResourcePage({ resource }) {
  const { user, refreshUser } = useAuth()
  const isAdmin = user?.role === 'admin'
  const config = configs[resource]

  const [rows, setRows] = useState([])
  const [lookups, setLookups] = useState({})
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageInfo, setPageInfo] = useState({
    last_page: 1,
    total: 0,
  })
  const [statusFilter, setStatusFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [overdueFilter, setOverdueFilter] = useState('')
  const [userFilter, setUserFilter] = useState('')
  const [accountView, setAccountView] = useState('members')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [dialog, setDialog] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [details, setDetails] = useState(null)
  const [detailsLoading, setDetailsLoading] = useState(false)
  const [form, setForm] = useState({})
  const [localPage, setLocalPage] = useState(1)
  const [finePayModal, setFinePayModal] = useState(null)
  const [walletOpen, setWalletOpen] = useState(false)

  const administratorView =
    resource === 'users' && accountView === 'administrators'

  const canCreate = isAdmin && config.create
  const canEdit = isAdmin && config.edit
  const canRemove = isAdmin && config.remove
  const canRequest =
    !isAdmin && resource === 'books' && config.memberRequest
  const canReturnBook = !isAdmin && resource === 'borrowings'
  const canCancelRequest = !isAdmin && resource === 'reservations'
  const overdueBorrowings =
    resource === 'borrowings' && overdueFilter === 'overdue'

  const columns = administratorView
    ? config.adminColumns
    : config.columns

  const showDetails = config.details && !administratorView

  const hasActions =
    canEdit ||
    canRemove ||
    (isAdmin && config.actions) ||
    showDetails ||
    canRequest ||
    canReturnBook ||
    canCancelRequest ||
    resource === 'fines'

  const queryRows = useCallback(async () => {
    const params = {}

    if (config.serverPaged || resource === 'reservations') {
      params.page = page
      params.per_page = 20
    }

    if (isAdmin && config.searchParam && search) {
      params.search = search
    }

    if (isAdmin && config.userFilter && userFilter) {
      params.user_id = userFilter
    }

    if (config.statusFilter && statusFilter && !overdueBorrowings) {
      params.status = statusFilter
    }

    if (config.dateFilters && dateFrom) params.from = dateFrom
    if (config.dateFilters && dateTo) params.to = dateTo

    const endpoint = administratorView
      ? '/administrators'
      : overdueBorrowings
        ? '/reports/overdue'
        : config.endpoint

    const { data } = await api.get(endpoint, { params })

    return data
  }, [
    config,
    resource,
    administratorView,
    overdueBorrowings,
    page,
    search,
    userFilter,
    statusFilter,
    dateFrom,
    dateTo,
    isAdmin,
  ])

  const fetchRows = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const data = await queryRows()

      setRows(normalizeRows(data))
      setPageInfo({
        last_page: data?.last_page || 1,
        total: data?.total ?? normalizeRows(data).length,
      })
    } catch (fetchError) {
      setError(getErrorMessage(fetchError))
    } finally {
      setLoading(false)
    }
  }, [queryRows])

  useEffect(() => {
    let active = true

    queryRows()
      .then((data) => {
        if (!active) return

        setError('')
        setRows(normalizeRows(data))
        setPageInfo({
          last_page: data?.last_page || 1,
          total: data?.total ?? normalizeRows(data).length,
        })
      })
      .catch((fetchError) => {
        if (active) setError(getErrorMessage(fetchError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [queryRows])

  useEffect(() => {
    if (!isAdmin) {
      if (config.categoryFilter) {
        api
          .get('/categories')
          .then(({ data }) =>
            setLookups((current) => ({
              ...current,
              categories: normalizeRows(data).map((row) => ({
                value: row.id,
                label: row.name,
              })),
            }))
          )
          .catch((lookupError) =>
            setError(getErrorMessage(lookupError))
          )
      }

      return
    }

    const needed = [
      ...new Set([
        ...[...(config.fields || []), ...(config.editFields || [])]
          .map((field) => field.source)
          .filter(Boolean),
        ...(config.userFilter || resource === 'fines' || resource === 'payments'
          ? ['users']
          : []),
      ]),
    ]

    if (!needed.length) return

    let active = true

    Promise.all(
      needed.map(async (source) => {
        const { endpoint } = sources[source]
        const { data } = await api.get(endpoint)

        const options = normalizeRows(data)
          .filter(
            (row) =>
              !sources[source].availableOnly ||
              row.status === 'available'
          )
          .filter(
            (row) =>
              !source.includes('fines') ||
              !['paid', 'waived'].includes(row.status)
          )
          .map((row) => ({
            value: row.id,
            label:
              typeof sources[source].label === 'function'
                ? sources[source].label(row)
                : row[sources[source].label],
            ...(sources[source].bookId
              ? { book_id: row.book_id }
              : {}),
          }))

        return [source, options]
      })
    )
      .then((entries) => {
        if (active) setLookups(Object.fromEntries(entries))
      })
      .catch((lookupError) => {
        if (active) setError(getErrorMessage(lookupError))
      })

    return () => {
      active = false
    }
  }, [config, isAdmin, resource])

  function updateFilter(setter, value) {
    setter(value)
    setPage(1)
    setLocalPage(1)
    setLoading(true)
  }

  const filteredRows = useMemo(
    () =>
      rows.filter((row) => {
        const query = search.trim().toLowerCase()

        const matchesSearch =
          !query ||
          columns.some((column) => {
            // Do not search the rendered cover image element.
            if (column.key === 'cover_image') return false

            const value = column.render
              ? column.render(row)
              : getValue(row, column.key)

            return String(value ?? '').toLowerCase().includes(query)
          })

        const matchesStatus =
          overdueBorrowings || !statusFilter || row.status === statusFilter

        const matchesCategory =
          !categoryFilter ||
          String(row.category_id) === String(categoryFilter)

        const matchesUser =
          !userFilter || String(row.user_id) === String(userFilter)

        return (
          matchesSearch &&
          matchesStatus &&
          matchesCategory &&
          matchesUser
        )
      }),
    [
      rows,
      search,
      columns,
      overdueBorrowings,
      statusFilter,
      categoryFilter,
      userFilter,
    ]
  )

  const visibleRows = config.serverPaged
    ? filteredRows
    : filteredRows.slice((localPage - 1) * 10, localPage * 10)

  const totalPages = config.serverPaged
    ? pageInfo.last_page
    : Math.max(1, Math.ceil(filteredRows.length / 10))

  const currentPage = config.serverPaged ? page : localPage

  function showNotice(message) {
    setNotice(message)
    window.setTimeout(() => setNotice(''), 3500)
  }

  function openForm(mode, row = null) {
    const fields = administratorView
      ? config.administratorFields
      : mode === 'edit' && config.editFields
        ? config.editFields
        : config.fields

    const initial = {}

    for (const field of fields) {
      if (field.type === 'multi' && field.name === 'author_ids') {
        initial[field.name] =
          row?.authors?.map((author) => author.id) || []
      } else if (
        resource === 'reservations' &&
        mode === 'edit' &&
        field.name === 'status'
      ) {
        initial[field.name] = ''
      } else if (field.type === 'checkbox') {
        initial[field.name] = Boolean(row?.[field.name] ?? false)
      } else {
        initial[field.name] =
          row?.[field.name] ?? (field.type === 'multi' ? [] : '')
      }
    }

    if (resource === 'books') {
      initial.cover_image = null
      initial.remove_cover_image = false
      initial.existing_cover_image = row?.cover_image || ''
    }

    setForm(initial)
    setDialog({ mode, row, fields })
  }

  async function openDetails(row) {
    setDetailsLoading(true)
    setError('')

    try {
      const { data } = await api.get(`${config.endpoint}/${row.id}`)
      setDetails(data)
    } catch (detailsError) {
      setError(getErrorMessage(detailsError))
    } finally {
      setDetailsLoading(false)
    }
  }

  async function submitForm(event) {
    event.preventDefault()
    setError('')

    if (resource === 'books') {
      const title = String(form.title || '').trim()

      if (!/^(?=.*[A-Za-z])[A-Za-z ]+$/.test(title)) {
        setError(
          'Book title must contain English letters (A-Z) and spaces only. Numbers and special characters are not allowed.'
        )
        return
      }
    }

    if (resource === 'users' && dialog.mode === 'create') {
      const today = getLocalDate()
      const cnicDigits = String(form.cnic || '').replace(/\D/g, '')

      if (cnicDigits.length !== 13) {
        setError('CNIC must contain exactly 13 digits.')
        return
      }

      if (!form.issuance_date) {
        setError('Please select the CNIC issuance date.')
        return
      }

      if (form.issuance_date > today) {
        setError('CNIC issuance date cannot be in the future.')
        return
      }

      if (!form.lifetime_cnic) {
        if (!form.expiry_date) {
          setError('Please select the CNIC expiry date.')
          return
        }

        if (form.expiry_date <= today) {
          setError('CNIC expiry date must be a future date.')
          return
        }
      }

      if (!form.current_address?.trim()) {
        setError('Please enter the current address.')
        return
      }

      if (!form.permanent_address?.trim()) {
        setError('Please enter the permanent address.')
        return
      }
    }

    setSaving(true)

    try {
      let payload = {
        ...form,
        ...(resource === 'books'
          ? { title: String(form.title || '').trim() }
          : {}),
      }

      if (
        resource === 'users' &&
        !administratorView &&
        dialog.mode === 'edit'
      ) {
        payload = Object.fromEntries(
          Object.entries(payload).filter(([name, value]) => {
            return (
              String(value ?? '') !==
              String(dialog.row?.[name] ?? '')
            )
          })
        )
      }

      if (resource === 'users' && !administratorView) {
        if (Object.hasOwn(payload, 'cnic')) {
          payload.cnic = String(payload.cnic || '').replace(/\D/g, '')
        }

        if (Object.hasOwn(payload, 'lifetime_cnic')) {
          payload.lifetime_cnic = Boolean(payload.lifetime_cnic)
        }

        delete payload.same_as_current_address

        if (payload.lifetime_cnic === true) {
          payload.expiry_date = null
        }
      }

      // Book forms use FormData because they may contain an uploaded image.
      if (resource === 'books') {
        const formData = new FormData()

        Object.entries(payload).forEach(([name, value]) => {
          if (
            name === 'cover_image' ||
            name === 'existing_cover_image' ||
            name === 'remove_cover_image'
          ) {
            return
          }

          if (Array.isArray(value)) {
            value.forEach((item, index) => {
              formData.append(`${name}[${index}]`, item)
            })
          } else if (value !== undefined && value !== null) {
            formData.append(name, String(value))
          }
        })

        if (form.cover_image instanceof File) {
          formData.append('cover_image', form.cover_image)
        }

        if (
          dialog.mode === 'edit' &&
          form.remove_cover_image
        ) {
          formData.append('remove_cover_image', '1')
        }

        if (dialog.mode === 'edit') {
          // Laravel receives this POST as a PUT request.
          formData.append('_method', 'PUT')

          await api.post(
            `${config.endpoint}/${dialog.row.id}`,
            formData
          )

          showNotice('Book updated successfully.')
        } else {
          await api.post(config.endpoint, formData)
          showNotice('Book added successfully.')
        }
      } else if (dialog.mode === 'edit') {
        const endpoint = administratorView
          ? '/administrators'
          : config.endpoint

        await api.put(
          `${endpoint}/${dialog.row.id}`,
          payload
        )

        showNotice(
          resource === 'reservations' && payload.status === 'fulfilled'
            ? 'Request accepted and book issued.'
            : resource === 'reservations' &&
                payload.status === 'cancelled'
              ? 'Request declined.'
              : 'Changes saved successfully.'
        )
      } else {
        await api.post(config.endpoint, payload)
        showNotice('Record created successfully.')
      }

      setDialog(null)
      await fetchRows()
    } catch (submitError) {
      setError(getErrorMessage(submitError))
    } finally {
      setSaving(false)
    }
  }

  async function removeRow(row) {
    setConfirm({
      title:
        resource === 'reservations'
          ? 'Cancel this request?'
          : 'Delete this record?',
      message:
        resource === 'reservations'
          ? 'The request will be marked as cancelled and retained in history.'
          : 'This cannot be undone. Records with related history may be protected by the database.',
      onConfirm: async () => {
        setConfirm(null)

        try {
          await api.delete(`${config.endpoint}/${row.id}`)

          showNotice(
            resource === 'reservations'
              ? 'Request cancelled.'
              : 'Record deleted.'
          )

          await fetchRows()
        } catch (deleteError) {
          setError(getErrorMessage(deleteError))
        }
      },
    })
  }

  async function requestBook(row) {
    setError('')

    try {
      const { data } = await api.post('/reservations', {
        book_id: row.id,
      })

      showNotice(data.message || 'Book request submitted.')

      if (resource === 'books') {
        await fetchRows()
      }
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    }
  }

  async function setBorrowingStatus(row, action) {
    try {
      await api.put(`${config.endpoint}/${row.id}`, {
        status: action.value,
        ...(action.copy_status
          ? { copy_status: action.copy_status }
          : {}),
      })

      showNotice(
        action.value === 'returned'
          ? 'Book return recorded.'
          : 'Book marked as lost.'
      )

      await fetchRows()
    } catch (actionError) {
      setError(getErrorMessage(actionError))
    }
  }

  async function generateFines() {
    setSaving(true)

    try {
      const { data } = await api.post('/fines/generate')

      showNotice(
        `${data.created} new fines generated; ${data.updated} existing fines recalculated.`
      )

      await fetchRows()
    } catch (generateError) {
      setError(getErrorMessage(generateError))
    } finally {
      setSaving(false)
    }
  }

  function changePage(nextPage) {
    setLoading(true)

    if (config.serverPaged) {
      setPage(nextPage)
    } else {
      setLocalPage(nextPage)
    }
  }

  return (
    <section>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">Library operations</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">
            {config.title}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {config.description}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            className="button-secondary"
            onClick={fetchRows}
            disabled={loading}
          >
            <RefreshCw
              size={15}
              className={loading ? 'animate-spin' : ''}
            />
            Refresh
          </button>

          {!isAdmin && resource === 'fines' && (
            <button
              type="button"
              className="button-secondary"
              onClick={() => setWalletOpen(true)}
            >
              <Wallet size={15} className="text-emerald-600" />
              Wallet: ${Number(user?.wallet_balance || 0).toFixed(2)}
            </button>
          )}

          {isAdmin && resource === 'fines' && (
            <button
              type="button"
              className="button-secondary"
              onClick={() => setFinePayModal({ mode: 'admin', fine: null })}
            >
              <CreditCard size={15} className="text-blue-600" />
              Receive fine for member
            </button>
          )}

          {config.generate && (
            <button
              className="button-primary"
              onClick={generateFines}
              disabled={saving}
            >
              <CircleDollarIcon />
              {saving ? 'Generating…' : 'Generate overdue fines'}
            </button>
          )}

          {canCreate && (
            <button
              className="button-primary"
              onClick={() =>
                resource === 'payments'
                  ? setFinePayModal({ mode: 'admin', fine: null })
                  : openForm('create')
              }
            >
              <Plus size={16} />
              {resource === 'payments'
                ? 'Record payment'
                : resource === 'borrowings'
                  ? 'Issue book'
                  : 'Add record'}
            </button>
          )}
        </div>
      </div>

      {!isAdmin && resource === 'fines' && (
        <div className="mb-5 grid gap-4 sm:grid-cols-2">
          <div className="card flex items-center justify-between p-4">
            <div>
              <p className="text-[11px] font-medium text-slate-500">Outstanding fines</p>
              <p className="mt-1 text-xl font-semibold text-rose-700">
                $
                {rows
                  .reduce(
                    (sum, item) =>
                      sum +
                      (item.status === 'waived'
                        ? 0
                        : Math.max(
                            0,
                            Number(
                              item.outstanding_balance ??
                                Number(item.amount) - Number(item.paid_amount)
                            )
                          )),
                    0
                  )
                  .toFixed(2)}
              </p>
            </div>
            <span className="grid size-10 place-items-center rounded-xl bg-rose-50 text-rose-600">
              <CreditCard size={18} />
            </span>
          </div>

          <div className="card flex items-center justify-between p-4">
            <div>
              <p className="text-[11px] font-medium text-slate-500">My wallet balance</p>
              <p className="mt-1 text-xl font-semibold text-emerald-700">
                ${Number(user?.wallet_balance || 0).toFixed(2)}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-400">
                Extra payments are saved here and reusable later
              </p>
            </div>
            <button
              type="button"
              className="button-secondary"
              onClick={() => setWalletOpen(true)}
            >
              <Wallet size={15} className="text-emerald-600" />
              Wallet history
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <Check size={16} />
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <AlertCircle
            className="mt-0.5 shrink-0"
            size={16}
          />
          <span className="flex-1">{error}</span>
          <button
            aria-label="Dismiss error"
            onClick={() => setError('')}
          >
            <X size={16} />
          </button>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 md:flex-row md:items-center md:justify-between">
          {isAdmin && resource === 'users' && (
            <div className="inline-flex rounded-lg bg-slate-100 p-1 text-[11px]">
              <button
                type="button"
                className={`rounded-md px-3 py-2 ${
                  !administratorView
                    ? 'bg-white font-semibold text-slate-800 shadow-sm'
                    : 'text-slate-500'
                }`}
                onClick={() =>
                  updateFilter(setAccountView, 'members')
                }
              >
                Members
              </button>

              <button
                type="button"
                className={`rounded-md px-3 py-2 ${
                  administratorView
                    ? 'bg-white font-semibold text-slate-800 shadow-sm'
                    : 'text-slate-500'
                }`}
                onClick={() =>
                  updateFilter(setAccountView, 'administrators')
                }
              >
                Administrators
              </button>
            </div>
          )}

          <div className="relative w-full md:max-w-sm">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              size={16}
            />
            <input
              className="form-control pl-9"
              placeholder={`Search ${config.title.toLowerCase()}…`}
              value={search}
              onChange={(event) =>
                updateFilter(setSearch, event.target.value)
              }
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {config.statusFilter &&
              (isAdmin || resource === 'reservations') &&
              !overdueBorrowings && (
                <select
                  className="form-control min-w-[145px]"
                  value={statusFilter}
                  onChange={(event) =>
                    updateFilter(setStatusFilter, event.target.value)
                  }
                >
                  <option value="">All statuses</option>
                  {config.statusFilter.map((status) => (
                    <option key={status} value={status}>
                      {status.replaceAll('_', ' ')}
                    </option>
                  ))}
                </select>
              )}

            {config.categoryFilter && (
              <select
                className="form-control min-w-[150px]"
                value={categoryFilter}
                onChange={(event) =>
                  updateFilter(setCategoryFilter, event.target.value)
                }
              >
                <option value="">All categories</option>
                {(lookups.categories || []).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            )}

            {config.overdueFilter && (
              <select
                className="form-control min-w-[145px]"
                value={overdueFilter}
                onChange={(event) =>
                  updateFilter(setOverdueFilter, event.target.value)
                }
              >
                <option value="">All due dates</option>
                <option value="overdue">Overdue only</option>
              </select>
            )}

            {isAdmin && config.userFilter && (
              <select
                className="form-control min-w-[160px]"
                value={userFilter}
                onChange={(event) =>
                  updateFilter(setUserFilter, event.target.value)
                }
              >
                <option value="">All members</option>
                {(lookups.users || []).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            )}

            {isAdmin && config.dateFilters && (
              <>
                <input
                  aria-label="From date"
                  className="form-control"
                  type="date"
                  value={dateFrom}
                  onChange={(event) =>
                    updateFilter(setDateFrom, event.target.value)
                  }
                />

                <input
                  aria-label="To date"
                  className="form-control"
                  type="date"
                  value={dateTo}
                  onChange={(event) =>
                    updateFilter(setDateTo, event.target.value)
                  }
                />
              </>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-50/80 text-[10px] uppercase tracking-[.12em] text-slate-500">
              <tr>
                {columns.map((column) => (
                  <th
                    key={column.key}
                    className="px-5 py-3 font-semibold"
                  >
                    {column.label}
                  </th>
                ))}

                {hasActions && (
                  <th className="px-5 py-3 text-right font-semibold">
                    Actions
                  </th>
                )}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={columns.length + Number(hasActions)}
                    className="px-5 py-14 text-center text-sm text-slate-500"
                  >
                    <RefreshCw
                      size={17}
                      className="mx-auto mb-2 animate-spin"
                    />
                    Loading records…
                  </td>
                </tr>
              ) : visibleRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length + Number(hasActions)}
                    className="px-5 py-14 text-center text-sm text-slate-500"
                  >
                    No matching records found.
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => (
                  <tr
                    key={row.id}
                    className="transition hover:bg-slate-50/70"
                  >
                    {columns.map((column) => {
                      const value = column.render
                        ? column.render(row)
                        : getValue(row, column.key)

                      return (
                        <td
                          key={column.key}
                          className={`max-w-[280px] px-5 py-3.5 ${
                            column.key === 'cover_image'
                              ? ''
                              : 'truncate'
                          } ${
                            column.primary
                              ? 'font-medium text-slate-900'
                              : 'text-slate-600'
                          }`}
                        >
                          {column.badge ? (
                            <StatusBadge value={value} />
                          ) : column.date ? (
                            readableDate(value)
                          ) : (
                            value ?? '—'
                          )}
                        </td>
                      )
                    })}

                    {hasActions && (
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          {isAdmin &&
                            config.actions &&
                            row.status === 'borrowed' &&
                            config.actions.map((action) => (
                              <button
                                key={action.label}
                                className={`rounded-md px-2 py-1 text-xs font-medium ${
                                  action.danger
                                    ? 'text-rose-600 hover:bg-rose-50'
                                    : 'text-blue-700 hover:bg-blue-50'
                                }`}
                                onClick={() =>
                                  setConfirm({
                                    title: `${action.label} this copy?`,
                                    message:
                                      'This will update the borrowing record and copy availability.',
                                    onConfirm: () => {
                                      setConfirm(null)
                                      setBorrowingStatus(row, action)
                                    },
                                  })
                                }
                              >
                                {action.label}
                              </button>
                            ))}

                          {canReturnBook && row.status === 'borrowed' && (
                            <button
                              className="rounded-md px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50"
                              onClick={() =>
                                setConfirm({
                                  title: 'Return this book?',
                                  message:
                                    'Confirm only after you have returned the book to the library. This will immediately mark the copy available.',
                                  onConfirm: () => {
                                    setConfirm(null)
                                    setBorrowingStatus(row, {
                                      label: 'Return',
                                      value: 'returned',
                                    })
                                  },
                                })
                              }
                            >
                              Return book
                            </button>
                          )}

                          {resource === 'fines' &&
                            !['paid', 'waived'].includes(row.status) &&
                            Number(
                              row.outstanding_balance ??
                                Number(row.amount) - Number(row.paid_amount)
                            ) > 0 && (
                              <button
                                className="rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white shadow-sm hover:bg-blue-700"
                                onClick={() =>
                                  setFinePayModal({
                                    mode: isAdmin ? 'admin' : 'member',
                                    fine: row,
                                  })
                                }
                              >
                                {isAdmin ? 'Receive fine' : 'Pay fine'}
                              </button>
                            )}

                          {showDetails && (
                            <button
                              className="rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                              onClick={() => openDetails(row)}
                            >
                              View
                            </button>
                          )}

                          {canRequest &&
                            Number(row.available_copies_count) > 0 && (
                              <button
                                className="rounded-md px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50"
                                onClick={() => requestBook(row)}
                              >
                                Request book
                              </button>
                            )}

                          {isAdmin &&
                            resource === 'reservations' &&
                            row.status === 'pending' && (
                              <button
                                className="rounded-md px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50"
                                onClick={() => openForm('edit', row)}
                              >
                                Review
                              </button>
                            )}

                          {canEdit && resource !== 'reservations' && (
                            <button
                              className="rounded-md px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50"
                              onClick={() => openForm('edit', row)}
                            >
                              Edit
                            </button>
                          )}

                          {canRemove && resource !== 'reservations' && (
                            <button
                              className="rounded-md px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50"
                              onClick={() => removeRow(row)}
                            >
                              Delete
                            </button>
                          )}

                          {row.status === 'pending' &&
                            (isAdmin || canCancelRequest) && (
                              <button
                                className="rounded-md px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50"
                                onClick={() => removeRow(row)}
                              >
                                {isAdmin ? 'Decline' : 'Cancel'}
                              </button>
                            )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
          <span>
            {config.serverPaged
              ? `${pageInfo.total} records`
              : `${rows.length} records`}
          </span>

          <div className="flex items-center gap-2">
            <button
              aria-label="Previous page"
              disabled={currentPage <= 1 || loading}
              onClick={() => changePage(currentPage - 1)}
              className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
            >
              <ChevronLeft size={16} />
            </button>

            <span>
              Page {currentPage} of {totalPages}
            </span>

            <button
              aria-label="Next page"
              disabled={currentPage >= totalPages || loading}
              onClick={() => changePage(currentPage + 1)}
              className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {dialog && (
        <Dialog
          title={
            dialog.mode === 'edit' && resource === 'reservations'
              ? 'Review borrowing request'
              : `${dialog.mode === 'edit' ? 'Edit' : 'Add'} ${config.title
                  .toLowerCase()
                  .replace(/s$/, '')}`
          }
          onClose={() => setDialog(null)}
          onSubmit={submitForm}
          saving={saving}
          submitLabel={
            dialog.mode === 'edit' ? 'Save changes' : 'Create'
          }
        >
          {dialog.fields
            .filter(
              (field) =>
                !field.whenStatus ||
                form.status === field.whenStatus
            )
            .filter(
              (field) =>
                !(
                  field.name === 'expiry_date' &&
                  form.lifetime_cnic
                )
            )
            .map((field) => {
              const options =
                field.source === 'copies' &&
                resource === 'reservations' &&
                dialog.row
                  ? (lookups.copies || []).filter(
                      (option) =>
                        String(option.book_id) ===
                        String(dialog.row.book_id)
                    )
                  : field.options || lookups[field.source] || []

              return (
                <FormField
                  key={field.name}
                  field={field}
                  value={form[field.name]}
                  form={form}
                  options={options}
                  disabled={
                    field.name === 'permanent_address' &&
                    Boolean(form.same_as_current_address)
                  }
                  onChange={(value) =>
                    setForm((current) => {
                      const next = {
                        ...current,
                        [field.name]: value,
                      }

                      if (
                        field.name === 'cover_image' &&
                        value
                      ) {
                        next.remove_cover_image = false
                      }

                      if (
                        field.name === 'lifetime_cnic' &&
                        value
                      ) {
                        next.expiry_date = ''
                      }

                      if (
                        field.name === 'same_as_current_address' &&
                        value
                      ) {
                        next.permanent_address =
                          current.current_address || ''
                      }

                      if (
                        field.name === 'current_address' &&
                        current.same_as_current_address
                      ) {
                        next.permanent_address = value
                      }

                      return next
                    })
                  }
                  onRemoveCover={() =>
                    setForm((current) => ({
                      ...current,
                      cover_image: null,
                      remove_cover_image: true,
                    }))
                  }
                />
              )
            })}
        </Dialog>
      )}

      {detailsLoading && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-slate-950/30 text-sm text-white">
          Loading details…
        </div>
      )}

      {details && (
        <div
          className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/45 p-4"
          role="presentation"
          onMouseDown={(event) =>
            event.target === event.currentTarget &&
            setDetails(null)
          }
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="details-title"
            className="my-auto max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2
                id="details-title"
                className="font-semibold text-slate-900"
              >
                {details.user
                  ? details.user.full_name
                  : details.title}
              </h2>

              <button
                onClick={() => setDetails(null)}
                aria-label="Close details"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            {details.user ? (
              <div className="space-y-5 p-6">
                <div className="grid gap-3 sm:grid-cols-4">
                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="text-[10px] text-slate-400">
                      Email
                    </p>
                    <p className="mt-1 break-all text-xs font-medium text-slate-800">
                      {details.user.email}
                    </p>
                  </div>

                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="text-[10px] text-slate-400">
                      Phone
                    </p>
                    <p className="mt-1 text-xs font-medium text-slate-800">
                      {details.user.phone || '—'}
                    </p>
                  </div>

                  <div className="rounded-xl bg-rose-50 p-4">
                    <p className="text-[10px] text-rose-600">
                      Outstanding fines
                    </p>
                    <p className="mt-1 text-xs font-semibold text-rose-900">
                      $
                      {Number(
                        details.outstanding_balance || 0
                      ).toFixed(2)}
                    </p>
                  </div>

                  <div className="rounded-xl bg-emerald-50 p-4">
                    <p className="text-[10px] text-emerald-700">
                      Wallet balance
                    </p>
                    <p className="mt-1 text-xs font-semibold text-emerald-900">
                      $
                      {Number(
                        details.wallet_balance ?? details.user.wallet_balance ?? 0
                      ).toFixed(2)}
                    </p>
                  </div>
                </div>

                <div>
                  <h3 className="mb-2 text-xs font-semibold text-slate-800">
                    Borrowing history
                  </h3>

                  <div className="overflow-x-auto rounded-lg border border-slate-100">
                    <table className="w-full min-w-[520px] text-left text-xs">
                      <thead className="bg-slate-50 text-[10px] uppercase text-slate-400">
                        <tr>
                          <th className="px-3 py-2">Book</th>
                          <th className="px-3 py-2">Borrowed</th>
                          <th className="px-3 py-2">Due</th>
                          <th className="px-3 py-2">Status</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
                        {(details.borrowings || []).length ? (
                          details.borrowings.map((borrowing) => (
                            <tr key={borrowing.id}>
                              <td className="px-3 py-2">
                                {borrowing.book_copy?.book?.title ||
                                  'Book'}
                              </td>
                              <td className="px-3 py-2">
                                {readableDate(borrowing.borrowed_at)}
                              </td>
                              <td className="px-3 py-2">
                                {readableDate(borrowing.due_date)}
                              </td>
                              <td className="px-3 py-2">
                                <StatusBadge
                                  value={borrowing.status}
                                />
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td
                              colSpan="4"
                              className="px-3 py-5 text-center text-slate-400"
                            >
                              No borrowings recorded.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <h3 className="mb-2 text-xs font-semibold text-slate-800">
                    Fines
                  </h3>

                  <div className="overflow-x-auto rounded-lg border border-slate-100">
                    <table className="w-full min-w-[440px] text-left text-xs">
                      <thead className="bg-slate-50 text-[10px] uppercase text-slate-400">
                        <tr>
                          <th className="px-3 py-2">Reason</th>
                          <th className="px-3 py-2">Amount</th>
                          <th className="px-3 py-2">Paid</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2 text-right">Action</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
                        {(details.fines || []).length ? (
                          details.fines.map((fine) => {
                            const isDue =
                              !['paid', 'waived'].includes(fine.status) &&
                              Number(
                                fine.outstanding_balance ??
                                  Number(fine.amount) - Number(fine.paid_amount)
                              ) > 0
                            return (
                              <tr key={fine.id}>
                                <td className="px-3 py-2">
                                  {fine.fine_reason}
                                </td>
                                <td className="px-3 py-2">
                                  ${Number(fine.amount).toFixed(2)}
                                </td>
                                <td className="px-3 py-2">
                                  ${Number(fine.paid_amount).toFixed(2)}
                                </td>
                                <td className="px-3 py-2">
                                  <StatusBadge value={fine.status} />
                                </td>
                                <td className="px-3 py-2 text-right">
                                  {isDue ? (
                                    <button
                                      type="button"
                                      className="rounded-md bg-blue-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-blue-700"
                                      onClick={() =>
                                        setFinePayModal({
                                          mode: 'admin',
                                          fine: {
                                            ...fine,
                                            user: details.user,
                                          },
                                        })
                                      }
                                    >
                                      Receive fine
                                    </button>
                                  ) : (
                                    <span className="text-slate-300">—</span>
                                  )}
                                </td>
                              </tr>
                            )
                          })
                        ) : (
                          <tr>
                            <td
                              colSpan="5"
                              className="px-3 py-5 text-center text-slate-400"
                            >
                              No fines recorded.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <h3 className="mb-2 text-xs font-semibold text-slate-800">
                    Wallet transactions
                  </h3>

                  <div className="overflow-x-auto rounded-lg border border-slate-100">
                    <table className="w-full min-w-[440px] text-left text-xs">
                      <thead className="bg-slate-50 text-[10px] uppercase text-slate-400">
                        <tr>
                          <th className="px-3 py-2">Type</th>
                          <th className="px-3 py-2">Description</th>
                          <th className="px-3 py-2">Amount</th>
                          <th className="px-3 py-2">Balance after</th>
                          <th className="px-3 py-2">Date</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
                        {(details.wallet_transactions || []).length ? (
                          details.wallet_transactions.map((txn) => (
                            <tr key={txn.id}>
                              <td className="px-3 py-2 capitalize">
                                <span
                                  className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                    txn.type === 'credit'
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-amber-50 text-amber-700'
                                  }`}
                                >
                                  {txn.type === 'credit' ? 'Saved' : 'Used'}
                                </span>
                              </td>
                              <td className="px-3 py-2">{txn.description}</td>
                              <td className="px-3 py-2 font-medium">
                                {txn.type === 'credit' ? '+' : '-'}$
                                {Number(txn.amount).toFixed(2)}
                              </td>
                              <td className="px-3 py-2">
                                ${Number(txn.balance_after).toFixed(2)}
                              </td>
                              <td className="px-3 py-2">
                                {readableDate(txn.created_at)}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td
                              colSpan="5"
                              className="px-3 py-5 text-center text-slate-400"
                            >
                              No wallet activity recorded.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid gap-4 p-6 sm:grid-cols-2">
                {details.cover_image && (
                  <div className="flex justify-center sm:col-span-2">
                    <img
                      src={getCoverImageUrl(details.cover_image)}
                      alt={`${details.title} cover`}
                      className="h-56 w-40 rounded-xl border border-slate-200 object-cover shadow-md"
                    />
                  </div>
                )}

                <div>
                  <p className="text-[10px] text-slate-400">
                    ISBN
                  </p>
                  <p className="mt-1 text-xs text-slate-800">
                    {details.isbn || 'Sample: 9780743273565'}
                  </p>
                </div>

                <div>
                  <p className="text-[10px] text-slate-400">
                    Category
                  </p>
                  <p className="mt-1 text-xs text-slate-800">
                    {details.category?.name || 'Sample: Fiction'}
                  </p>
                </div>

                <div>
                  <p className="text-[10px] text-slate-400">
                    Publisher
                  </p>
                  <p className="mt-1 text-xs text-slate-800">
                    {details.publisher || 'Sample: Scribner'}
                  </p>
                </div>

                <div>
                  <p className="text-[10px] text-slate-400">
                    Publication year
                  </p>
                  <p className="mt-1 text-xs text-slate-800">
                    {details.publication_year || 'Sample: 1925'}
                  </p>
                </div>

                <div>
                  <p className="text-[10px] text-slate-400">
                    Edition & language
                  </p>
                  <p className="mt-1 text-xs text-slate-800">
                    {[
                      details.edition || 'Sample: First Edition',
                      details.language || 'Sample: English',
                    ].join(' · ')}
                  </p>
                </div>

                <div>
                  <p className="text-[10px] text-slate-400">
                    Authors
                  </p>
                  <p className="mt-1 text-xs text-slate-800">
                    {details.authors
                      ?.map((author) => author.name)
                      .join(', ') ||
                      'Sample: F. Scott Fitzgerald'}
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <p className="text-[10px] text-slate-400">
                    Description
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-700">
                    {details.description ||
                      'Sample: A classic novel exploring themes of wealth, love, and the American Dream.'}
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <p className="text-[10px] text-slate-400">
                    Copies
                  </p>

                  <div className="mt-2 flex flex-wrap gap-2">
                    {(details.copies || []).map((copy) => (
                      <span
                        key={copy.id}
                        className="rounded-md bg-slate-100 px-2.5 py-1.5 text-[10px] text-slate-600"
                      >
                        {copy.accession_number} · {copy.status}
                      </span>
                    ))}

                    {!details.copies?.length && (
                      <span className="text-xs text-slate-400">
                        No copies registered.
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {confirm && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/45 p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          >
            <h2 className="font-semibold text-slate-900">
              {confirm.title}
            </h2>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              {confirm.message}
            </p>

            <div className="mt-6 flex justify-end gap-2">
              <button
                className="button-secondary"
                onClick={() => setConfirm(null)}
              >
                Keep record
              </button>

              <button
                className="button-primary"
                onClick={confirm.onConfirm}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {finePayModal && (
        <FinePaymentModal
          mode={finePayModal.mode}
          initialFine={finePayModal.fine}
          walletBalance={user?.wallet_balance ?? 0}
          members={lookups.users || []}
          onClose={() => setFinePayModal(null)}
          onSuccess={async (result) => {
            const extraMsg =
              Number(result.wallet_credited) > 0
                ? ` $${Number(result.wallet_credited).toFixed(2)} extra saved to wallet.`
                : ''
            const statusText = result.fine?.status
              ? ` Status: ${String(result.fine.status).replaceAll('_', ' ')}.`
              : ''

            setFinePayModal(null)
            showNotice(`${result.message}${statusText}${extraMsg}`)
            await fetchRows()

            if (!isAdmin) {
              await refreshUser()
            } else if (details?.user) {
              await openDetails(details.user)
            }
          }}
        />
      )}

      {walletOpen && (
        <WalletHistoryModal onClose={() => setWalletOpen(false)} />
      )}
    </section>
  )
}

function CircleDollarIcon() {
  return <span className="text-base leading-none">$</span>
}
