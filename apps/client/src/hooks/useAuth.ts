import { useState, useEffect } from 'react'

interface User {
  id: string
  email: string
  name?: string
}

interface AuthState {
  user: User | null
  token: string | null
  isLoading: boolean
  error: string | null
}

const API_BASE = 'http://localhost:3004' // Nouveau port pour éviter les conflits

export function useAuth() {
  const [state, setState] = useState<AuthState>({
    user: null,
    token: localStorage.getItem('rpg_token'),
    isLoading: false,
    error: null
  })

  // Vérifier le token au chargement
  useEffect(() => {
    const token = localStorage.getItem('rpg_token')
    if (token) {
      setState(prev => ({ ...prev, token }))
      // TODO: Vérifier la validité du token avec l'API
    }
  }, [])

  const login = async (email: string, password: string) => {
    setState(prev => ({ ...prev, isLoading: true, error: null }))
    
    try {
      const response = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Erreur de connexion')
      }

      localStorage.setItem('rpg_token', data.token)
      setState(prev => ({
        ...prev,
        user: data.user,
        token: data.token,
        isLoading: false,
        error: null
      }))

    } catch (error: any) {
      setState(prev => ({
        ...prev,
        isLoading: false,
        error: error.message
      }))
      throw error
    }
  }

  const register = async (email: string, password: string, name?: string) => {
    setState(prev => ({ ...prev, isLoading: true, error: null }))
    
    try {
      const response = await fetch(`${API_BASE}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Erreur d\'inscription')
      }

      localStorage.setItem('rpg_token', data.token)
      setState(prev => ({
        ...prev,
        user: data.user,
        token: data.token,
        isLoading: false,
        error: null
      }))

    } catch (error: any) {
      setState(prev => ({
        ...prev,
        isLoading: false,
        error: error.message
      }))
      throw error
    }
  }

  const logout = () => {
    localStorage.removeItem('rpg_token')
    setState({
      user: null,
      token: null,
      isLoading: false,
      error: null
    })
  }

  const clearError = () => {
    setState(prev => ({ ...prev, error: null }))
  }

  return {
    user: state.user,
    token: state.token,
    isLoading: state.isLoading,
    error: state.error,
    login,
    register,
    logout,
    clearError,
    isAuthenticated: !!state.token
  }
}
