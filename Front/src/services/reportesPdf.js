/**
 * Generación de reportes PDF en cliente con jsPDF + jspdf-autotable.
 * Mantiene la identidad visual de Helados del Valle (crema, chocolate y ámbar).
 */

import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { fmtMoneda, fmtFecha, fmtFechaHora } from '../utils/formatters.js'

const COLOR_CHOCOLATE = [61, 34, 9]    // #3D2209
const COLOR_MARRON    = [107, 63, 28]  // #6B3F1C
const COLOR_AMBAR     = [232, 164, 74] // #E8A44A
const COLOR_CREMA     = [250, 247, 242]// #FAF7F2
const COLOR_TEXTO     = [28, 25, 23]   // #1c1917
const COLOR_MUTED     = [120, 113, 108]// #78716c

const METODO_LABEL = {
  efectivo: 'Efectivo',
  tarjeta: 'Tarjeta',
  transferencia: 'Transferencia',
}

function dibujarEncabezado(doc, titulo, subtitulo) {
  // Banda superior chocolate
  doc.setFillColor(...COLOR_CHOCOLATE)
  doc.rect(0, 0, 210, 28, 'F')

  // Línea inferior ámbar
  doc.setFillColor(...COLOR_AMBAR)
  doc.rect(0, 28, 210, 2, 'F')

  // Marca y título
  doc.setTextColor(255, 248, 242)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(15)
  doc.text('HELADOS DEL VALLE — ERP', 14, 12)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(232, 164, 74)
  doc.text(titulo, 14, 20)

  // Fecha de generación a la derecha
  doc.setFontSize(8.5)
  doc.setTextColor(230, 220, 210)
  doc.text(`Generado: ${fmtFechaHora(new Date())}`, 196, 12, { align: 'right' })
  if (subtitulo) {
    doc.text(subtitulo, 196, 20, { align: 'right' })
  }

  return 38
}

function dibujarPiePagina(doc) {
  const totalPages = doc.internal.getNumberOfPages()
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i)
    doc.setFontSize(8)
    doc.setTextColor(...COLOR_MUTED)
    doc.text(
      `Helados del Valle · Reporte confidencial de administración · Página ${i} de ${totalPages}`,
      105,
      290,
      { align: 'center' }
    )
  }
}

/**
 * Genera y descarga el PDF de Corte de Ventas del Día.
 * @param {object} data Respuesta de GET /api/reportes/ventas-dia
 */
export function generarPdfVentasDia(data) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const fechaStr = data.fecha || new Date().toISOString().slice(0, 10)
  let y = dibujarEncabezado(
    doc,
    'Corte Diario de Ventas',
    `Fecha del corte: ${fmtFecha(`${fechaStr}T12:00:00`)}`
  )

  const res = data.resumen || {}

  // Tarjetas resumen en barra crema
  doc.setFillColor(...COLOR_CREMA)
  doc.setDrawColor(231, 229, 228)
  doc.roundedRect(14, y, 182, 22, 2, 2, 'FD')

  const kpis = [
    { label: 'TOTAL VENDIDO', val: fmtMoneda(res.total_vendido || 0), x: 20 },
    { label: 'TICKETS / VENTAS', val: String(res.cantidad_ventas || 0), x: 85 },
    { label: 'TICKET PROMEDIO', val: fmtMoneda(res.ticket_promedio || 0), x: 145 },
  ]

  kpis.forEach((k) => {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.5)
    doc.setTextColor(...COLOR_MUTED)
    doc.text(k.label, k.x, y + 7)
    doc.setFontSize(13)
    doc.setTextColor(...COLOR_CHOCOLATE)
    doc.text(k.val, k.x, y + 16)
  })

  y += 30

  // Desglose por método de pago
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(...COLOR_TEXTO)
  doc.text('Desglose por método de pago', 14, y)
  y += 3

  const metodosRows = (data.por_metodo_pago || []).map((m) => [
    METODO_LABEL[m.metodo_pago] || m.metodo_pago,
    String(m.cantidad_ventas),
    fmtMoneda(m.total),
  ])

  autoTable(doc, {
    startY: y,
    head: [['Método de pago', 'Tickets', 'Total']],
    body: metodosRows.length ? metodosRows : [['Sin movimientos en esta fecha', '0', fmtMoneda(0)]],
    theme: 'grid',
    headStyles: { fillColor: COLOR_MARRON, textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9, textColor: COLOR_TEXTO },
    columnStyles: { 1: { halign: 'center' }, 2: { halign: 'right' } },
    margin: { left: 14, right: 14 },
  })

  y = doc.lastAutoTable.finalY + 8

  // Desglose por contexto (general vs evento)
  if (Array.isArray(data.por_contexto) && data.por_contexto.length > 0) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.setTextColor(...COLOR_TEXTO)
    doc.text('Ventas generales vs. eventos', 14, y)
    y += 3

    autoTable(doc, {
      startY: y,
      head: [['Contexto', 'Tickets', 'Total']],
      body: data.por_contexto.map((c) => [
        c.contexto,
        String(c.cantidad_ventas),
        fmtMoneda(c.total),
      ]),
      theme: 'grid',
      headStyles: { fillColor: COLOR_MARRON, textColor: 255, fontSize: 9 },
      bodyStyles: { fontSize: 9, textColor: COLOR_TEXTO },
      columnStyles: { 1: { halign: 'center' }, 2: { halign: 'right' } },
      margin: { left: 14, right: 14 },
    })

    y = doc.lastAutoTable.finalY + 8
  }

  // Ranking de productos más vendidos
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(...COLOR_TEXTO)
  doc.text('Productos más vendidos del día', 14, y)
  y += 3

  const prodRows = (data.productos_mas_vendidos || []).map((p, idx) => [
    String(idx + 1),
    p.producto_nombre,
    String(p.unidades),
    fmtMoneda(p.subtotal),
  ])

  autoTable(doc, {
    startY: y,
    head: [['#', 'Producto', 'Unidades', 'Subtotal']],
    body: prodRows.length ? prodRows : [['—', 'Sin productos vendidos', '0', fmtMoneda(0)]],
    theme: 'striped',
    headStyles: { fillColor: COLOR_MARRON, textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9, textColor: COLOR_TEXTO },
    columnStyles: {
      0: { halign: 'center', cellWidth: 12 },
      2: { halign: 'center', cellWidth: 25 },
      3: { halign: 'right', cellWidth: 35 },
    },
    margin: { left: 14, right: 14 },
  })

  y = doc.lastAutoTable.finalY + 8

  // Detalle de ventas del día
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(...COLOR_TEXTO)
  doc.text('Detalle de ventas del día', 14, y)
  y += 3

  const ventasRows = (data.ventas || []).map((v) => [
    `#${v.id}`,
    fmtFechaHora(v.fecha),
    v.cajero_nombre || '—',
    METODO_LABEL[v.metodo_pago] || v.metodo_pago,
    v.evento_nombre || 'Venta general',
    fmtMoneda(v.total),
  ])

  autoTable(doc, {
    startY: y,
    head: [['Folio', 'Fecha y hora', 'Usuario', 'Pago', 'Evento / Origen', 'Total']],
    body: ventasRows.length ? ventasRows : [['—', '—', 'Sin ventas registradas', '—', '—', fmtMoneda(0)]],
    theme: 'striped',
    headStyles: { fillColor: COLOR_CHOCOLATE, textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5, textColor: COLOR_TEXTO },
    columnStyles: {
      0: { cellWidth: 16 },
      5: { halign: 'right', cellWidth: 26 },
    },
    margin: { left: 14, right: 14 },
  })

  dibujarPiePagina(doc)
  doc.save(`corte-ventas-${fechaStr}.pdf`)
}

/**
 * Genera y descarga el PDF de Reporte de Eventos y Ferias.
 * @param {object} data Respuesta de GET /api/reportes/eventos
 */
export function generarPdfEventos(data) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const hoy = new Date().toISOString().slice(0, 10)
  const eventos = data.eventos || []
  const esEspecifico = Boolean(data.filtro?.evento_id) && eventos.length === 1
  const subtitulo = esEspecifico
    ? `Evento: ${eventos[0].nombre}`
    : `Total eventos incluidos: ${eventos.length}`

  let y = dibujarEncabezado(doc, 'Reporte de Eventos y Ferias', subtitulo)

  const res = data.resumen_global || {}

  // Resumen global
  doc.setFillColor(...COLOR_CREMA)
  doc.setDrawColor(231, 229, 228)
  doc.roundedRect(14, y, 182, 22, 2, 2, 'FD')

  const kpis = [
    { label: 'EVENTOS', val: String(res.total_eventos || 0), x: 20 },
    { label: 'VENTAS TOTALES', val: fmtMoneda(res.ventas_totales || 0), x: 65 },
    { label: 'TICKETS EN EVENTOS', val: String(res.total_tickets || 0), x: 125 },
    { label: 'COSTO OPERATIVO', val: fmtMoneda(res.costo_operativo_total || 0), x: 165 },
  ]

  kpis.forEach((k) => {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7)
    doc.setTextColor(...COLOR_MUTED)
    doc.text(k.label, k.x, y + 7)
    doc.setFontSize(11.5)
    doc.setTextColor(...COLOR_CHOCOLATE)
    doc.text(k.val, k.x, y + 16)
  })

  y += 30

  // Tabla principal de eventos
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(...COLOR_TEXTO)
  doc.text('Detalle de eventos y rendimiento', 14, y)
  y += 3

  const evRows = eventos.map((e) => [
    e.nombre,
    e.ubicacion || '—',
    e.fecha_inicio ? fmtFecha(e.fecha_inicio) : '—',
    e.estado,
    String(e.cantidad_ventas || 0),
    fmtMoneda(e.ventas_totales || 0),
  ])

  autoTable(doc, {
    startY: y,
    head: [['Evento', 'Ubicación', 'Inicio', 'Estado', 'Tickets', 'Ventas']],
    body: evRows.length ? evRows : [['Sin eventos registrados', '—', '—', '—', '0', fmtMoneda(0)]],
    theme: 'grid',
    headStyles: { fillColor: COLOR_MARRON, textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5, textColor: COLOR_TEXTO },
    columnStyles: {
      4: { halign: 'center', cellWidth: 16 },
      5: { halign: 'right', cellWidth: 28 },
    },
    margin: { left: 14, right: 14 },
  })

  y = doc.lastAutoTable.finalY + 8

  // Productos más vendidos por evento (o del evento específico)
  const eventosConProductos = eventos.filter(
    (e) => Array.isArray(e.productos_mas_vendidos) && e.productos_mas_vendidos.length > 0
  )

  if (eventosConProductos.length > 0) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.setTextColor(...COLOR_TEXTO)
    doc.text('Productos más vendidos por evento', 14, y)
    y += 3

    const prodRows = []
    for (const ev of eventosConProductos) {
      for (const p of ev.productos_mas_vendidos) {
        prodRows.push([ev.nombre, p.producto_nombre, String(p.unidades), fmtMoneda(p.subtotal)])
      }
    }

    autoTable(doc, {
      startY: y,
      head: [['Evento', 'Producto', 'Unidades', 'Subtotal']],
      body: prodRows,
      theme: 'striped',
      headStyles: { fillColor: COLOR_CHOCOLATE, textColor: 255, fontSize: 8.5 },
      bodyStyles: { fontSize: 8.5, textColor: COLOR_TEXTO },
      columnStyles: {
        2: { halign: 'center', cellWidth: 22 },
        3: { halign: 'right', cellWidth: 28 },
      },
      margin: { left: 14, right: 14 },
    })
  }

  dibujarPiePagina(doc)

  const sufijoArchivo = esEspecifico
    ? `evento-${eventos[0].id}-${hoy}`
    : hoy
  doc.save(`reporte-eventos-${sufijoArchivo}.pdf`)
}
