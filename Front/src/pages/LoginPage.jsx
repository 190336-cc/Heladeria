/**
 * Pantalla de Login — Helados del Valle.
 * Estética crema / chocolate / ámbar, sin dependencias externas adicionales.
 */

import { useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'

export default function LoginPage() {
  const { login } = useAuth()
  const [correo, setCorreo] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (!correo.trim() || !password) {
      setError('Ingresa tu correo y contraseña.')
      return
    }

    setCargando(true)
    try {
      await login(correo.trim(), password)
      // AuthContext actualiza estado → App.jsx redirige automáticamente
    } catch (err) {
      setError(err.message || 'Error al iniciar sesión. Intenta de nuevo.')
    } finally {
      setCargando(false)
    }
  }

  return (
    <div style={{
      minHeight: '100svh',
      background: 'linear-gradient(135deg, #FAF7F2 0%, #F0E8D8 100%)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
      fontFamily: 'var(--font-body, system-ui)',
    }}>
      <div style={{
        width: '100%',
        maxWidth: 400,
        background: 'white',
        borderRadius: 20,
        boxShadow: '0 8px 40px rgba(61,34,9,0.12)',
        padding: '40px 36px',
      }}>
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <div style={{
            width: 56, height: 56, borderRadius: 14,
            background: '#3D2209',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 28, margin: '0 auto 12px',
          }}>🍦</div>
          <h1 style={{
            fontSize: 20, fontWeight: 700,
            color: '#3D2209',
            fontFamily: 'var(--font-display, Georgia)',
            margin: 0,
          }}>Helados del Valle</h1>
          <p style={{ fontSize: 13, color: '#78716c', marginTop: 4 }}>Sistema de Gestión ERP</p>
        </div>

        <form onSubmit={handleSubmit}>
          {/* Correo */}
          <div style={{ marginBottom: 16 }}>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#3D2209', marginBottom: 6 }}>
              Correo electrónico
            </label>
            <input
              type="email"
              autoComplete="username"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              placeholder="usuario@heladosdelvalle.com"
              required
              style={{
                width: '100%',
                padding: '10px 14px',
                border: '1.5px solid #e7e5e4',
                borderRadius: 10,
                fontSize: 14,
                outline: 'none',
                boxSizing: 'border-box',
                transition: 'border-color 0.15s',
                background: '#fafaf9',
              }}
              onFocus={(e) => { e.target.style.borderColor = '#E8A44A' }}
              onBlur={(e) => { e.target.style.borderColor = '#e7e5e4' }}
            />
          </div>

          {/* Contraseña */}
          <div style={{ marginBottom: 24 }}>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#3D2209', marginBottom: 6 }}>
              Contraseña
            </label>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              style={{
                width: '100%',
                padding: '10px 14px',
                border: '1.5px solid #e7e5e4',
                borderRadius: 10,
                fontSize: 14,
                outline: 'none',
                boxSizing: 'border-box',
                transition: 'border-color 0.15s',
                background: '#fafaf9',
              }}
              onFocus={(e) => { e.target.style.borderColor = '#E8A44A' }}
              onBlur={(e) => { e.target.style.borderColor = '#e7e5e4' }}
            />
          </div>

          {/* Error */}
          {error && (
            <div style={{
              background: '#FEF2F2',
              border: '1px solid #FECACA',
              borderRadius: 8,
              padding: '10px 14px',
              fontSize: 13,
              color: '#DC2626',
              marginBottom: 20,
            }}>
              {error}
            </div>
          )}

          {/* Botón */}
          <button
            type="submit"
            disabled={cargando}
            style={{
              width: '100%',
              padding: '12px',
              background: cargando ? '#a8a29e' : '#3D2209',
              color: '#FFF8F2',
              border: 'none',
              borderRadius: 10,
              fontSize: 15,
              fontWeight: 600,
              cursor: cargando ? 'not-allowed' : 'pointer',
              transition: 'background 0.15s',
            }}
          >
            {cargando ? 'Iniciando sesión…' : 'Iniciar sesión'}
          </button>
        </form>

        <p style={{ textAlign: 'center', fontSize: 11, color: '#a8a29e', marginTop: 28 }}>
          Helados del Valle · Sistema privado de gestión
        </p>
      </div>
    </div>
  )
}
