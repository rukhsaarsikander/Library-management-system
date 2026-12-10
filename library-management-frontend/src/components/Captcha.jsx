
import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import api from '../api'

export default function Captcha({ value, onChange, refreshToken = 0 }) {
  const [imageUrl, setImageUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [refreshCount, setRefreshCount] = useState(0)

  useEffect(() => {
    let active = true
    let objectUrl = ''

    async function loadCaptcha() {
      setLoading(true)
      setError('')
      setImageUrl('')

      try {
        const response = await api.get('/auth/captcha', {
          responseType: 'blob',
        })

        objectUrl = URL.createObjectURL(response.data)

        if (active) {
          setImageUrl(objectUrl)
        }
      } catch {
        if (active) {
          setError('Unable to load CAPTCHA. Please refresh.')
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    loadCaptcha()

    return () => {
      active = false

      if (objectUrl) {
        URL.revokeObjectURL(objectUrl)
      }
    }
  }, [refreshToken, refreshCount])

  function refreshCaptcha() {
    onChange('')
    setRefreshCount((current) => current + 1)
  }

  return (
    <div>
      <label className="mb-2 block text-xs font-medium text-slate-700">
        CAPTCHA code <span className="text-rose-500">*</span>
      </label>

      <div className="flex items-center gap-3">
        <div className="flex h-[58px] w-[190px] items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
          {loading && (
            <span className="text-xs text-slate-500">Loading...</span>
          )}

          {!loading && imageUrl && (
            <img
              src={imageUrl}
              alt="CAPTCHA verification code"
              className="h-full w-full object-contain"
            />
          )}

          {!loading && error && (
            <span className="px-2 text-center text-[10px] text-rose-600">
              {error}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={refreshCaptcha}
          disabled={loading}
          className="rounded-lg border border-slate-200 p-3 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          aria-label="Refresh CAPTCHA"
          title="Refresh CAPTCHA"
        >
          <RefreshCw size={17} />
        </button>
      </div>

      <input
        type="text"
        value={value}
        onChange={(event) =>
          onChange(
            event.target.value
              .toUpperCase()
              .replace(/[^A-Z0-9]/g, '')
              .slice(0, 5)
          )
        }
        maxLength={5}
        autoComplete="off"
        spellCheck={false}
        required
        placeholder="Enter the code shown above"
        className="form-control mt-3 uppercase tracking-widest"
      />

      <p className="mt-1 text-[10px] text-slate-400">
        Enter the 5 characters displayed in the image.
      </p>
    </div>
  )
}
