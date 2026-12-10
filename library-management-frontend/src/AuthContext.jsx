import { useEffect, useMemo, useState } from 'react'
import api from './api'
import { AuthContext } from './AuthContextValue'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/auth/me')
      .then(({ data }) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [])

  const value = useMemo(() => ({
    user,
    loading,
    async login(credentials) {
      const { data } = await api.post('/auth/login', credentials)
      setUser(data.user)
      return data.user
    },
    async register(profile) {
      const { data } = await api.post('/auth/register', profile)
      setUser(data.user)
      return data.user
    },
    async logout() {
      await api.post('/auth/logout')
      setUser(null)
    },
    updateUser(updatedUser) {
      setUser(updatedUser)
    },
    async refreshUser() {
      const { data } = await api.get('/auth/me')
      setUser(data.user)
      return data.user
    },
  }), [user, loading])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
