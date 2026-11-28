/**
 * App.jsx — Punto de entrada con autenticación y control de roles.
 *
 * - Sin sesión → muestra LoginPage
 * - Con sesión → muestra Layout + módulo según rol
 *   · admin:  acceso a los 8 módulos
 *   · cajero: acceso solo a Ventas/POS, Productos, Eventos, Insumos
 *             (aterriza en 'ventas' y redirige si intenta entrar a rutas no permitidas)
 */
import { useEffect, useState } from 'react'
import { AuthProvider, useAuth } from './context/AuthContext.jsx'
import Layout from './components/Layout.jsx'
import LoginPage from './pages/LoginPage.jsx'
import DashboardPage   from './pages/DashboardPage.jsx'
import InsumosPage     from './pages/InsumosPage.jsx'
import InventarioPage  from './pages/InventarioPage.jsx'
import ProductosPage   from './pages/ProductosPage.jsx'
import RecetasPage     from './pages/RecetasPage.jsx'
import VentasPage      from './pages/VentasPage.jsx'
import EventosPage     from './pages/EventosPage.jsx'
import UsuariosPage    from './pages/UsuariosPage.jsx'
import { inventarioApi } from './services/api.js'
import './index.css'

// Secciones permitidas según rol
const SECCIONES_ADMIN  = ['dashboard','insumos','inventario','productos','recetas','ventas','eventos','usuarios']
const SECCIONES_CAJERO = ['ventas','productos','eventos','insumos']

function AppContenido({ usuario }) {
  const [seccion, setSeccion] = useState(() => (usuario.rol === 'cajero' ? 'ventas' : 'dashboard'))
  const [alertasCount, setAlertasCount] = useState(0)

  // Cargar badge de alertas (solo admin tiene acceso a /inventario/alertas)
  useEffect(() => {
    if (usuario.rol !== 'admin') return
    let cancelado = false
    inventarioApi.alertas()
      .then((data) => { if (!cancelado) setAlertasCount((data.alertas || []).length) })
      .catch(() => {})
    return () => { cancelado = true }
  }, [usuario.rol])

  // Protección de ruta por rol: si cajero intenta una sección no permitida
  const seccionesPermitidas = usuario.rol === 'admin' ? SECCIONES_ADMIN : SECCIONES_CAJERO
  const seccionFinal = seccionesPermitidas.includes(seccion)
    ? seccion
    : (usuario.rol === 'cajero' ? 'ventas' : 'dashboard')

  function handleNavegar(nueva) {
    if (seccionesPermitidas.includes(nueva)) {
      setSeccion(nueva)
    }
  }

  return (
    <Layout
      seccion={seccionFinal}
      onNavegar={handleNavegar}
      alertasCount={usuario.rol === 'admin' ? alertasCount : 0}
    >
      {seccionFinal === 'dashboard'  && <DashboardPage />}
      {seccionFinal === 'insumos'    && <InsumosPage soloLectura={usuario.rol === 'cajero'} />}
      {seccionFinal === 'inventario' && <InventarioPage />}
      {seccionFinal === 'productos'  && <ProductosPage soloLectura={usuario.rol === 'cajero'} />}
      {seccionFinal === 'recetas'    && <RecetasPage />}
      {seccionFinal === 'ventas'     && <VentasPage />}
      {seccionFinal === 'eventos'    && <EventosPage soloLectura={usuario.rol === 'cajero'} />}
      {seccionFinal === 'usuarios'   && <UsuariosPage />}
    </Layout>
  )
}

function AppInterna() {
  const { usuario, cargando } = useAuth()

  // Mientras valida sesión, pantalla de carga (evita flash)
  if (cargando) {
    return (
      <div style={{
        minHeight: '100svh', display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: '#FAF7F2', fontFamily: 'var(--font-body)',
      }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 36, marginBottom: 12 }}>🍦</div>
          <p style={{ color: '#78716c', fontSize: 14 }}>Cargando sistema…</p>
        </div>
      </div>
    )
  }

  if (!usuario) return <LoginPage />

  return <AppContenido key={`${usuario.id}-${usuario.rol}`} usuario={usuario} />
}

export default function App() {
  return (
    <AuthProvider>
      <AppInterna />
    </AuthProvider>
  )
}
