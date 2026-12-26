
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react'

import api from '../api/axios'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  const clearSession = useCallback(() => {
    localStorage.removeItem('twiggy_token')
    setUser(null)
  }, [])

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem('twiggy_token')

    if (!token) {
      setUser(null)
      return null
    }

    try {
      const response = await api.get('/auth/me')
      const currentUser = response.data.data.user

      setUser(currentUser)
      return currentUser
    } catch (error) {
      clearSession()
      return null
    }
  }, [clearSession])

  useEffect(() => {
    let active = true

    const initializeAuth = async () => {
      const token = localStorage.getItem('twiggy_token')

      if (!token) {
        if (active) setLoading(false)
        return
      }

      try {
        const response = await api.get('/auth/me')

        if (active) {
          setUser(response.data.data.user)
        }
      } catch {
        if (active) {
          clearSession()
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    initializeAuth()

    return () => {
      active = false
    }
  }, [clearSession])

  const login = async (credentials) => {
    const response = await api.post('/auth/login', credentials)
    const { user: loggedInUser, token } = response.data.data

    localStorage.setItem('twiggy_token', token)
    setUser(loggedInUser)

    return loggedInUser
  }

  const register = async (userData) => {
    const response = await api.post('/auth/register', userData)
    const { user: registeredUser, token } = response.data.data

    localStorage.setItem('twiggy_token', token)
    setUser(registeredUser)

    return registeredUser
  }

  const updateUser = (updatedUser) => {
    setUser((currentUser) => ({
      ...currentUser,
      ...updatedUser,
    }))
  }

  const logout = () => {
    clearSession()
  }

  const value = {
    user,
    loading,
    isAuthenticated: Boolean(user),
    login,
    register,
    logout,
    refreshUser,
    updateUser,
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider')
  }

  return context
}
