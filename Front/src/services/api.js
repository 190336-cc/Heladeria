/**
 * Capa centralizada de comunicación con el backend.
 * Inyecta el token JWT automáticamente desde localStorage y maneja respuestas 401.
 */

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api'

// ---------------------------------------------------------------------------
// Helper interno
// ---------------------------------------------------------------------------
async function request(path, options = {}) {
  const token = localStorage.getItem('hdv_token')
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  }

  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers })

  // Sesión expirada o token inválido → limpiar y notificar a AuthContext
  if (res.status === 401) {
    localStorage.removeItem('hdv_token')
    localStorage.removeItem('hdv_usuario')
    window.dispatchEvent(new Event('hdv:logout'))
  }

  let data
  try {
    data = await res.json()
  } catch {
    data = { message: 'Respuesta inesperada del servidor' }
  }

  if (!res.ok) {
    const err = new Error(data?.message || `Error ${res.status}`)
    err.status = res.status
    err.data = data
    throw err
  }

  return data
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------
export const authApi = {
  me: () => request('/auth/me'),
}

// ---------------------------------------------------------------------------
// Usuarios (solo admin)
// ---------------------------------------------------------------------------
export const usuariosApi = {
  listar: () => request('/usuarios'),

  crear: (body) =>
    request('/usuarios', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  editar: (id, body) =>
    request(`/usuarios/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
}

// ---------------------------------------------------------------------------
// Insumos
// ---------------------------------------------------------------------------
export const insumosApi = {
  listar: () => request('/insumos'),

  obtener: (id) => request(`/insumos/${id}`),

  crear: (body) =>
    request('/insumos', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  editar: (id, body) =>
    request(`/insumos/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  cambiarEstado: (id, activo) =>
    request(`/insumos/${id}/estado`, {
      method: 'PATCH',
      body: JSON.stringify({ activo }),
    }),
}

// ---------------------------------------------------------------------------
// Inventario
// ---------------------------------------------------------------------------
export const inventarioApi = {
  resumen: () => request('/inventario/resumen'),

  alertas: () => request('/inventario/alertas'),

  movimientos: () => request('/inventario/movimientos'),

  registrarMovimiento: (body) =>
    request('/inventario/movimientos', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
}

// ---------------------------------------------------------------------------
// Productos
// ---------------------------------------------------------------------------
export const productosApi = {
  listar: (params = {}) => {
    const query = new URLSearchParams()
    if (params.nombre) query.set('nombre', params.nombre)
    if (params.q) query.set('q', params.q)
    if (params.estado && params.estado !== 'todos') query.set('estado', params.estado)
    if (params.activo !== undefined) query.set('activo', params.activo)
    const qs = query.toString()
    return request(`/productos${qs ? `?${qs}` : ''}`)
  },

  obtener: (id) => request(`/productos/${id}`),

  crear: (body) =>
    request('/productos', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  editar: (id, body) =>
    request(`/productos/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  cambiarEstado: (id, activo) =>
    request(`/productos/${id}/estado`, {
      method: 'PATCH',
      body: JSON.stringify(activo !== undefined ? { activo } : {}),
    }),
}

// ---------------------------------------------------------------------------
// Recetas
// ---------------------------------------------------------------------------
export const recetasApi = {
  obtener: (productoId) => request(`/productos/${productoId}/receta`),

  actualizar: (productoId, payloadOrInsumos, recetaNombre) => {
    const body = Array.isArray(payloadOrInsumos)
      ? { insumos: payloadOrInsumos, receta_nombre: recetaNombre }
      : payloadOrInsumos
    return request(`/productos/${productoId}/receta`, {
      method: 'PUT',
      body: JSON.stringify(body),
    })
  },
}

// ---------------------------------------------------------------------------
// Ventas / POS
// ---------------------------------------------------------------------------
export const ventasApi = {
  listar: (params = {}) => {
    const query = new URLSearchParams()
    if (params.limite) query.set('limite', params.limite)
    if (params.evento_id) query.set('evento_id', params.evento_id)
    const qs = query.toString()
    return request(`/ventas${qs ? `?${qs}` : ''}`)
  },

  obtener: (id) => request(`/ventas/${id}`),

  crear: (body) =>
    request('/ventas', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
}

// ---------------------------------------------------------------------------
// Eventos
// ---------------------------------------------------------------------------
export const eventosApi = {
  listar: (params = {}) => {
    const query = new URLSearchParams()
    if (params.vigentes) query.set('vigentes', 'true')
    const qs = query.toString()
    return request(`/eventos${qs ? `?${qs}` : ''}`)
  },

  obtener: (id) => request(`/eventos/${id}`),

  tipos: () => request('/eventos/tipos'),

  crear: (body) =>
    request('/eventos', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  editar: (id, body) =>
    request(`/eventos/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  cambiarEstado: (id, estado) =>
    request(`/eventos/${id}/estado`, {
      method: 'PATCH',
      body: JSON.stringify({ estado }),
    }),
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------
export const dashboardApi = {
  resumen: () => request('/dashboard/resumen'),
}

// ---------------------------------------------------------------------------
// Reportes (solo admin)
// ---------------------------------------------------------------------------
export const reportesApi = {
  ventasDia: (fecha) => {
    const qs = fecha ? `?fecha=${encodeURIComponent(fecha)}` : ''
    return request(`/reportes/ventas-dia${qs}`)
  },

  eventos: (params = {}) => {
    const query = new URLSearchParams()
    if (params.evento_id) query.set('evento_id', params.evento_id)
    if (params.estado) query.set('estado', params.estado)
    if (params.fecha_inicio) query.set('fecha_inicio', params.fecha_inicio)
    if (params.fecha_fin) query.set('fecha_fin', params.fecha_fin)
    const qs = query.toString()
    return request(`/reportes/eventos${qs ? `?${qs}` : ''}`)
  },
}
