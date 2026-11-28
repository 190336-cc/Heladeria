/**
 * AuthContext — Gestión de sesión JWT en el frontend.
 *
 * Provee:
 *   - usuario: { id, nombre, correo, rol } | null
 *   - token: string | null
 *   - login(correo, password): Promise<void>
 *   - logout(): void
 *   - cargando: boolean (true mientras valida la sesión al arrancar)
 */

import { createContext, useCallback, useContext, useEffect, useState } from 'react'

const AuthContext = createContext(null)

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api'

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null)
  const [token, setToken] = useState(null)
  const [cargando, setCargando] = useState(() => Boolean(localStorage.getItem('hdv_token')))

  // Al arrancar, valida la sesión guardada en localStorage si existe token
  useEffect(() => {
    const tokenGuardado = localStorage.getItem('hdv_token')
    if (!tokenGuardado) return

    let cancelado = false
    fetch(`${BASE_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${tokenGuardado}` },
    })
      .then((r) => {
        if (!r.ok) throw new Error('Sesión inválida')
        return r.json()
      })
      .then((u) => {
        if (!cancelado) {
          setToken(tokenGuardado)
          setUsuario(u)
        }
      })
      .catch(() => {
        localStorage.removeItem('hdv_token')
        localStorage.removeItem('hdv_usuario')
      })
      .finally(() => {
        if (!cancelado) setCargando(false)
      })

    return () => {
      cancelado = true
    }
  }, [])

  // Escuchar evento de logout automático ante 401
  useEffect(() => {
    const handler = () => {
      setUsuario(null)
      setToken(null)
    }
    window.addEventListener('hdv:logout', handler)
    return () => window.removeEventListener('hdv:logout', handler)
  }, [])

  const login = useCallback(async (correo, password) => {
    const data = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ correo, password }),
    })

    let body
    try { body = await data.json() } catch { body = {} }

    if (!data.ok) {
      const err = new Error(body?.message || 'Error al iniciar sesión')
      err.status = data.status
      throw err
    }

    localStorage.setItem('hdv_token', body.token)
    localStorage.setItem('hdv_usuario', JSON.stringify(body.usuario))
    setToken(body.token)
    setUsuario(body.usuario)
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem('hdv_token')
    localStorage.removeItem('hdv_usuario')
    setToken(null)
    setUsuario(null)
  }, [])

  return (
    <AuthContext.Provider value={{ usuario, token, login, logout, cargando }}>
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>')
  return ctx
}
