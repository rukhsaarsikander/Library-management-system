
import { useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, LibraryBig, UserRound } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../useAuth'
import api, { getErrorMessage } from '../api'
import Captcha from '../components/Captcha'
import {
  ENGLISH_WORDS_MESSAGE,
  ENGLISH_WORDS_PATTERN,
  isEnglishWords,
} from '../utils/englishWords'

const initialForm = {
  full_name: '',
  father_name: '',
  mobile_operator: '',
  phone: '',
  email: '',
  cnic: '',
  country: '',
  other_country: '',
  province_id: '',
  division_id: '',
  district_id: '',
  tehsil_id: '',
  issuance_date: '',
  expiry_date: '',
  lifetime_cnic: false,
  current_address: '',
  permanent_address: '',
  password: '',
  password_confirmation: '',
}

const locationParents = {
  province_id: { level: 'divisions', parent: 'province_id', clears: ['division_id', 'district_id', 'tehsil_id'] },
  division_id: { level: 'districts', parent: 'division_id', clears: ['district_id', 'tehsil_id'] },
  district_id: { level: 'tehsils', parent: 'district_id', clears: ['tehsil_id'] },
}

function LocationSelect({ label, name, value, options, disabled, loading, onChange }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-slate-700">
        {label}<span className="text-rose-500"> *</span>
      </span>
      <select
        className="form-control"
        name={name}
        value={value}
        onChange={onChange}
        required
        disabled={disabled || loading}
      >
        <option value="">
          {loading ? 'Loading…' : `Select ${label.toLowerCase()}`}
        </option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>{option.name}</option>
        ))}
      </select>
    </label>
  )
}

function Field({
  name,
  label,
  value,
  onChange,
  type = 'text',
  required = true,
  englishWords = false,
  ...attributes
}) {
  const invalidEnglishWords = englishWords && value !== '' && !isEnglishWords(value)

  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-slate-700">
        {label}{required && <span className="text-rose-500"> *</span>}
      </span>

      <input
        {...attributes}
        id={name}
        name={name}
        className="form-control"
        type={type}
        value={value}
        onChange={onChange}
        required={required}
        pattern={englishWords ? ENGLISH_WORDS_PATTERN : attributes.pattern}
        title={englishWords ? ENGLISH_WORDS_MESSAGE : attributes.title}
        aria-invalid={invalidEnglishWords || undefined}
      />

      {invalidEnglishWords && (
        <span role="alert" className="mt-1 block text-[10px] text-rose-600">
          {ENGLISH_WORDS_MESSAGE}
        </span>
      )}
    </label>
  )
}

export default function Register() {
  const { register } = useAuth()
  const navigate = useNavigate()

  const [form, setForm] = useState(initialForm)
  const [captcha, setCaptcha] = useState('')
  const [captchaRefresh, setCaptchaRefresh] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [locationError, setLocationError] = useState('')
  const [locationLoading, setLocationLoading] = useState('')
  const [locations, setLocations] = useState({
    provinces: [],
    divisions: [],
    districts: [],
    tehsils: [],
  })
  const locationRequestId = useRef(0)

  async function loadLocations(level, parentId, parentKey) {
    const requestId = ++locationRequestId.current
    setLocationLoading(level)
    setLocationError('')

    try {
      const { data } = await api.get(`/locations/${level}`, {
        params: parentId ? { [parentKey]: parentId } : {},
      })

      if (requestId === locationRequestId.current) {
        setLocations((previous) => ({
          ...previous,
          [level]: data,
        }))
      }
    } catch (locationRequestError) {
      if (requestId === locationRequestId.current) {
        setLocationError(getErrorMessage(locationRequestError))
        setLocations((previous) => ({ ...previous, [level]: [] }))
      }
    } finally {
      if (requestId === locationRequestId.current) {
        setLocationLoading('')
      }
    }
  }

  function updateField(event) {
    const { name, value, checked, type } = event.target
    const nextValue = type === 'checkbox' ? checked : value

    setForm((current) => ({
      ...current,
      [name]: nextValue,
      ...(name === 'country'
        ? { province_id: '', division_id: '', district_id: '', tehsil_id: '' }
        : {}),
      ...(locationParents[name]
        ? Object.fromEntries(locationParents[name].clears.map((key) => [key, '']))
        : {}),
    }))

    if (name === 'country') {
      locationRequestId.current += 1
      setLocationLoading('')
      setLocationError('')
      setLocations({ provinces: [], divisions: [], districts: [], tehsils: [] })
      if (value === 'Pakistan') loadLocations('provinces')
      return
    }

    const locationParent = locationParents[name]
    if (locationParent) {
      locationRequestId.current += 1
      setLocationLoading('')
      setLocations((previous) => ({
        ...previous,
        ...Object.fromEntries(locationParent.clears.map((key) => [
          key === 'division_id' ? 'divisions' : key === 'district_id' ? 'districts' : 'tehsils',
          [],
        ])),
      }))
      if (value) loadLocations(locationParent.level, value, locationParent.parent)
    }
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    setLoading(true)

    try {
      const payload = {
        ...form,
        country: form.country === 'Other' ? form.other_country.trim() : form.country,
        expiry_date: form.lifetime_cnic ? null : form.expiry_date,
        captcha,
      }
      delete payload.other_country
      if (form.country !== 'Pakistan') {
        delete payload.province_id
        delete payload.division_id
        delete payload.district_id
        delete payload.tehsil_id
      }

      await register({
        ...payload,
      })

      navigate('/dashboard', { replace: true })
    } catch (registrationError) {
      setError(getErrorMessage(registrationError))
      setCaptcha('')
      setCaptchaRefresh((current) => current + 1)
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="min-h-screen bg-[#f5f7fb] px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-3xl">
        <Link
          to="/login"
          className="mb-6 inline-flex items-center gap-2 text-xs font-medium text-slate-500 hover:text-blue-700"
        >
          <ArrowLeft size={15} />
          Back to sign in
        </Link>

        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          <header className="flex items-center gap-3 border-b border-slate-100 px-5 py-5 sm:px-8">
            <span className="grid size-11 place-items-center rounded-xl bg-blue-600 text-white">
              <LibraryBig size={21} />
            </span>

            <div>
              <p className="text-sm font-semibold text-slate-900">
                Create a member account
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Your information will be saved to the library member directory.
              </p>
            </div>
          </header>

          <form onSubmit={submit}>
            <div className="space-y-7 p-5 sm:p-8">
              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs leading-5 text-rose-800"
                >
                  {error}
                </div>
              )}

              <section>
                <h2 className="mb-4 flex items-center gap-2 text-xs font-semibold text-slate-800">
                  <UserRound size={15} className="text-blue-600" />
                  Personal information
                </h2>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    name="full_name"
                    label="Full name"
                    englishWords
                    autoComplete="name"
                    maxLength={100}
                    value={form.full_name}
                    onChange={updateField}
                  />

                  <Field
                    name="father_name"
                    label="Father's name"
                    englishWords
                    maxLength={100}
                    value={form.father_name}
                    onChange={updateField}
                  />

                  <Field
                    name="email"
                    label="Email address"
                    type="email"
                    autoComplete="email"
                    maxLength={150}
                    value={form.email}
                    onChange={updateField}
                  />

                  <Field
                    name="phone"
                    label="Phone number"
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]{11}"
                    maxLength={11}
                    placeholder="11 digits"
                    autoComplete="tel"
                    value={form.phone}
                    onChange={updateField}
                  />

                  <Field
                    name="mobile_operator"
                    label="Mobile operator"
                    englishWords
                    maxLength={20}
                    placeholder="e.g. Jazz"
                    value={form.mobile_operator}
                    onChange={updateField}
                  />
                </div>
              </section>

              <section>
                <h2 className="mb-4 text-xs font-semibold text-slate-800">
                  CNIC information
                </h2>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    name="cnic"
                    label="CNIC number"
                    inputMode="numeric"
                    pattern="[0-9]{13}"
                    maxLength={13}
                    placeholder="13 digits, no dashes"
                    value={form.cnic}
                    onChange={updateField}
                  />

                  <Field
                    name="issuance_date"
                    label="CNIC issuance date"
                    type="date"
                    max={new Date().toISOString().slice(0, 10)}
                    value={form.issuance_date}
                    onChange={updateField}
                  />

                  <label className="flex items-center gap-2.5 self-end rounded-lg border border-slate-200 px-3 py-3 text-xs text-slate-700 sm:col-span-2">
                    <input
                      className="size-4 accent-blue-600"
                      type="checkbox"
                      name="lifetime_cnic"
                      checked={form.lifetime_cnic}
                      onChange={updateField}
                    />
                    This is a lifetime CNIC (no expiry date)
                  </label>

                  {!form.lifetime_cnic && (
                    <Field
                      name="expiry_date"
                      label="CNIC expiry date"
                      type="date"
                      min={form.issuance_date || undefined}
                      value={form.expiry_date}
                      onChange={updateField}
                    />
                  )}
                </div>
              </section>

              <section>
                <h2 className="mb-4 text-xs font-semibold text-slate-800">
                  Address
                </h2>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block sm:col-span-2">
                    <span className="mb-1.5 block text-xs font-medium text-slate-700">
                      Country <span className="text-rose-500">*</span>
                    </span>
                    <select
                      className="form-control"
                      name="country"
                      value={form.country}
                      onChange={updateField}
                      required
                    >
                      <option value="">Select country</option>
                      <option value="Pakistan">Pakistan</option>
                      <option value="Other">Other country</option>
                    </select>
                  </label>

                  {form.country === 'Other' && (
                    <div className="sm:col-span-2">
                      <Field
                        name="other_country"
                        label="Country name"
                        autoComplete="country-name"
                        maxLength={100}
                        value={form.other_country}
                        onChange={updateField}
                      />
                    </div>
                  )}

                  {form.country === 'Pakistan' && (
                    <>
                      <LocationSelect
                        label="Province"
                        name="province_id"
                        value={form.province_id}
                        options={locations.provinces}
                        loading={locationLoading === 'provinces'}
                        onChange={updateField}
                      />
                      <LocationSelect
                        label="Division"
                        name="division_id"
                        value={form.division_id}
                        options={locations.divisions}
                        disabled={!form.province_id}
                        loading={locationLoading === 'divisions'}
                        onChange={updateField}
                      />
                      <LocationSelect
                        label="District"
                        name="district_id"
                        value={form.district_id}
                        options={locations.districts}
                        disabled={!form.division_id}
                        loading={locationLoading === 'districts'}
                        onChange={updateField}
                      />
                      <LocationSelect
                        label="Tehsil"
                        name="tehsil_id"
                        value={form.tehsil_id}
                        options={locations.tehsils}
                        disabled={!form.district_id}
                        loading={locationLoading === 'tehsils'}
                        onChange={updateField}
                      />
                    </>
                  )}

                  {locationError && (
                    <p role="alert" className="text-xs text-rose-600 sm:col-span-2">
                      {locationError}
                    </p>
                  )}

                  <label className="block sm:col-span-2">
                    <span className="mb-1.5 block text-xs font-medium text-slate-700">
                      Current address <span className="text-rose-500">*</span>
                    </span>

                    <textarea
                      className="form-control"
                      name="current_address"
                      rows={2}
                      required
                      value={form.current_address}
                      onChange={updateField}
                    />
                  </label>

                  <label className="block sm:col-span-2">
                    <span className="mb-1.5 block text-xs font-medium text-slate-700">
                      Permanent address <span className="text-rose-500">*</span>
                    </span>

                    <textarea
                      className="form-control"
                      name="permanent_address"
                      rows={2}
                      required
                      value={form.permanent_address}
                      onChange={updateField}
                    />
                  </label>
                </div>
              </section>

              <section>
                <h2 className="mb-4 text-xs font-semibold text-slate-800">
                  Secure your account
                </h2>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    name="password"
                    label="Password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    value={form.password}
                    onChange={updateField}
                  />

                  <Field
                    name="password_confirmation"
                    label="Confirm password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    value={form.password_confirmation}
                    onChange={updateField}
                  />
                </div>

                <p className="mt-2 text-[10px] text-slate-400">
                  Passwords must be at least 8 characters. Your account is created with member access.
                </p>
              </section>

              <section>
                <Captcha
                  value={captcha}
                  onChange={setCaptcha}
                  refreshToken={captchaRefresh}
                />
              </section>
            </div>

            <footer className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
              <p className="text-[11px] text-slate-500">
                Already registered?{' '}
                <Link
                  to="/login"
                  className="font-semibold text-blue-600 hover:text-blue-700"
                >
                  Sign in
                </Link>
              </p>

              <button
                type="submit"
                className="button-primary justify-center"
                disabled={loading}
              >
                {loading ? 'Creating account…' : 'Create account'}
                {!loading && <ArrowRight size={15} />}
              </button>
            </footer>
          </form>
        </section>
      </div>
    </main>
  )
}
