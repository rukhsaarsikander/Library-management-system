import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api',
  withCredentials: true,
  headers: { Accept: 'application/json' },
})

let csrfRequest

async function loadCsrfToken() {
  if (!csrfRequest) {
    csrfRequest = api.get('/auth/csrf')
      .then(({ data }) => data.csrf_token)
      .finally(() => {
        csrfRequest = undefined
      })
  }

  return csrfRequest
}

api.interceptors.request.use(async (config) => {
  if (['post', 'put', 'patch', 'delete'].includes(config.method?.toLowerCase())) {
    config.headers.set('X-CSRF-TOKEN', await loadCsrfToken())
  }

  return config
})

export function getErrorMessage(error) {
  const data = error?.response?.data
  if (data?.errors) {
    return Object.values(data.errors).flat().join(' ')
  }

  return data?.message || error?.message || 'Something went wrong. Please try again.'
}

export default api
