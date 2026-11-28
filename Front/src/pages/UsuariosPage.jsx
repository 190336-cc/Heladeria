/**
 * Módulo de Gestión de Usuarios — solo admin.
 * Tabla de usuarios con modal para crear, editar y cambiar estado.
 */

import { useEffect, useState } from 'react'
import { Plus, Pencil, UserCheck, UserX } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { usuariosApi } from '../services/api.js'
import { fmtFecha } from '../utils/formatters.js'

const BADGE_ROL = {
  admin:  { label: 'Administrador', bg: '#FEF3C7', color: '#92400E' },
  cajero: { label: 'Cajero',        bg: '#DBEAFE', color: '#1E40AF' },
}

function BadgeRol({ rol }) {
  const cfg = BADGE_ROL[rol] || { label: rol, bg: '#f4f4f5', color: '#3f3f46' }
  return (
    <span style={{
      background: cfg.bg, color: cfg.color,
      fontSize: 11, fontWeight: 600,
      padding: '2px 8px', borderRadius: 20,
    }}>{cfg.label}</span>
  )
}

function ModalUsuario({ usuario, onGuardar, onCerrar, cargando }) {
  const esEdicion = !!usuario?.id
  const [form, setForm] = useState({
    nombre:   usuario?.nombre   || '',
    correo:   usuario?.correo   || '',
    rol:      usuario?.rol      || 'cajero',
    password: '',
    activo:   usuario?.activo   ?? true,
  })
  const [error, setError] = useState('')

  function set(campo, valor) {
    setForm((f) => ({ ...f, [campo]: valor }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    try {
      await onGuardar(form, esEdicion ? usuario.id : null)
    } catch (err) {
      setError(err.message || 'Error al guardar.')
    }
  }

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 100,
      background: 'rgba(0,0,0,0.4)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: 16,
    }} onClick={onCerrar}>
      <div
        style={{
          background: 'white', borderRadius: 16, padding: 32,
          width: '100%', maxWidth: 440,
          boxShadow: '0 20px 60px rgba(0,0,0,0.2)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 style={{ fontSize: 18, fontWeight: 700, color: '#1c1917', marginBottom: 24 }}>
          {esEdicion ? 'Editar usuario' : 'Nuevo usuario'}
        </h2>

        <form onSubmit={handleSubmit}>
          {[
            { label: 'Nombre completo *', campo: 'nombre', type: 'text', placeholder: 'Ej. María González' },
            ...(!esEdicion ? [{ label: 'Correo electrónico *', campo: 'correo', type: 'email', placeholder: 'usuario@ejemplo.com' }] : []),
            { label: esEdicion ? 'Nueva contraseña (dejar en blanco para no cambiar)' : 'Contraseña *', campo: 'password', type: 'password', placeholder: '••••••••' },
          ].map(({ label, campo, type, placeholder }) => (
            <div key={campo} style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#3D2209', marginBottom: 6 }}>
                {label}
              </label>
              <input
                type={type}
                value={form[campo]}
                onChange={(e) => set(campo, e.target.value)}
                placeholder={placeholder}
                style={{
                  width: '100%', padding: '9px 12px',
                  border: '1.5px solid #e7e5e4', borderRadius: 8,
                  fontSize: 14, boxSizing: 'border-box', outline: 'none',
                }}
                onFocus={(e) => { e.target.style.borderColor = '#E8A44A' }}
                onBlur={(e) => { e.target.style.borderColor = '#e7e5e4' }}
              />
            </div>
          ))}

          {/* Rol */}
          <div style={{ marginBottom: 16 }}>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#3D2209', marginBottom: 6 }}>
              Rol *
            </label>
            <select
              value={form.rol}
              onChange={(e) => set('rol', e.target.value)}
              style={{
                width: '100%', padding: '9px 12px',
                border: '1.5px solid #e7e5e4', borderRadius: 8,
                fontSize: 14, background: 'white', outline: 'none',
              }}
            >
              <option value="cajero">Cajero</option>
              <option value="admin">Administrador</option>
            </select>
          </div>

          {/* Estado (solo edición) */}
          {esEdicion && (
            <div style={{ marginBottom: 20 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 14, color: '#1c1917' }}>
                <input
                  type="checkbox"
                  checked={form.activo}
                  onChange={(e) => set('activo', e.target.checked)}
                  style={{ width: 16, height: 16, accentColor: '#3D2209' }}
                />
                Cuenta activa
              </label>
            </div>
          )}

          {error && (
            <div style={{
              background: '#FEF2F2', border: '1px solid #FECACA',
              borderRadius: 8, padding: '8px 12px',
              fontSize: 13, color: '#DC2626', marginBottom: 16,
            }}>{error}</div>
          )}

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button type="button" onClick={onCerrar} style={{
              padding: '9px 20px', border: '1px solid #e7e5e4',
              borderRadius: 8, background: 'white', cursor: 'pointer', fontSize: 14,
            }}>Cancelar</button>
            <button type="submit" disabled={cargando} style={{
              padding: '9px 20px', background: cargando ? '#a8a29e' : '#3D2209',
              color: 'white', border: 'none', borderRadius: 8,
              cursor: cargando ? 'not-allowed' : 'pointer', fontSize: 14, fontWeight: 600,
            }}>
              {cargando ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function UsuariosPage() {
  const { usuario: yo } = useAuth()
  const [usuarios, setUsuarios] = useState([])
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [modal, setModal] = useState(null) // null | { usuario: null|{...} }
  const [exito, setExito] = useState('')

  async function cargar() {
    setCargando(true)
    try {
      const data = await usuariosApi.listar()
      setUsuarios(data)
    } catch (err) {
      console.error(err)
    } finally {
      setCargando(false)
    }
  }

  useEffect(() => {
    let cancelado = false
    usuariosApi.listar()
      .then((data) => {
        if (!cancelado) setUsuarios(data)
      })
      .catch((err) => console.error(err))
      .finally(() => {
        if (!cancelado) setCargando(false)
      })
    return () => {
      cancelado = true
    }
  }, [])

  async function handleGuardar(form, id) {
    setGuardando(true)
    try {
      if (id) {
        const payload = { nombre: form.nombre, rol: form.rol, activo: form.activo }
        if (form.password) payload.password = form.password
        await usuariosApi.editar(id, payload)
        setExito('Usuario actualizado correctamente.')
      } else {
        await usuariosApi.crear({
          nombre: form.nombre,
          correo: form.correo,
          password: form.password,
          rol: form.rol,
        })
        setExito('Usuario creado correctamente.')
      }
      setModal(null)
      await cargar()
      setTimeout(() => setExito(''), 3000)
    } finally {
      setGuardando(false)
    }
  }

  async function toggleActivo(u) {
    if (u.id === yo?.id) {
      alert('No puedes desactivar tu propia cuenta.')
      return
    }
    setGuardando(true)
    try {
      await usuariosApi.editar(u.id, { activo: !u.activo })
      await cargar()
    } catch (err) {
      alert(err.message || 'No se pudo cambiar el estado.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div style={{ maxWidth: 900 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 700, color: '#1c1917', margin: 0 }}>Usuarios</h1>
          <p style={{ fontSize: 13, color: '#78716c', marginTop: 4 }}>
            {usuarios.length} usuario{usuarios.length !== 1 ? 's' : ''} registrado{usuarios.length !== 1 ? 's' : ''}
          </p>
        </div>
        <button
          onClick={() => setModal({ usuario: null })}
          style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '10px 18px',
            background: '#3D2209', color: '#FFF8F2',
            border: 'none', borderRadius: 10,
            fontSize: 14, fontWeight: 600, cursor: 'pointer',
          }}
        >
          <Plus size={16} /> Nuevo usuario
        </button>
      </div>

      {/* Éxito */}
      {exito && (
        <div style={{
          background: '#F0FDF4', border: '1px solid #BBF7D0',
          borderRadius: 8, padding: '10px 14px',
          fontSize: 13, color: '#166534', marginBottom: 16,
        }}>{exito}</div>
      )}

      {/* Tabla */}
      <div style={{ background: 'white', borderRadius: 12, border: '1px solid #e7e5e4', overflow: 'hidden' }}>
        {cargando ? (
          <div style={{ padding: 40, textAlign: 'center', color: '#a8a29e' }}>Cargando usuarios…</div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
            <thead>
              <tr style={{ background: '#fafaf9', borderBottom: '1px solid #e7e5e4' }}>
                {['Nombre', 'Correo', 'Rol', 'Estado', 'Alta', 'Acciones'].map((h) => (
                  <th key={h} style={{
                    padding: '12px 16px', textAlign: 'left',
                    fontSize: 11, fontWeight: 600, color: '#78716c',
                    textTransform: 'uppercase', letterSpacing: '0.05em',
                  }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {usuarios.map((u) => (
                <tr key={u.id} style={{ borderBottom: '1px solid #f4f4f5' }}>
                  <td style={{ padding: '12px 16px', fontWeight: 500, color: '#1c1917' }}>
                    {u.nombre}
                    {u.id === yo?.id && (
                      <span style={{ fontSize: 10, color: '#E8A44A', marginLeft: 6 }}>Tú</span>
                    )}
                  </td>
                  <td style={{ padding: '12px 16px', color: '#57534e' }}>{u.correo}</td>
                  <td style={{ padding: '12px 16px' }}><BadgeRol rol={u.rol} /></td>
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{
                      fontSize: 11, fontWeight: 600,
                      padding: '2px 8px', borderRadius: 20,
                      background: u.activo ? '#DCFCE7' : '#F3F4F6',
                      color: u.activo ? '#166534' : '#6B7280',
                    }}>
                      {u.activo ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td style={{ padding: '12px 16px', color: '#78716c', fontSize: 12 }}>{fmtFecha(u.created_at)}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        onClick={() => setModal({ usuario: u })}
                        title="Editar"
                        style={{ padding: 6, border: 'none', background: 'transparent', cursor: 'pointer', color: '#6B3F1C' }}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        onClick={() => toggleActivo(u)}
                        disabled={guardando}
                        title={u.activo ? 'Desactivar' : 'Activar'}
                        style={{
                          padding: 6, border: 'none', background: 'transparent',
                          cursor: guardando ? 'not-allowed' : 'pointer',
                          color: u.activo ? '#DC2626' : '#16A34A',
                        }}
                      >
                        {u.activo ? <UserX size={15} /> : <UserCheck size={15} />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modal && (
        <ModalUsuario
          usuario={modal.usuario}
          onGuardar={handleGuardar}
          onCerrar={() => setModal(null)}
          cargando={guardando}
        />
      )}
    </div>
  )
}
