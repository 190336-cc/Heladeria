/**
 * Rutas de reportes administrativos — exclusivo para rol 'admin'.
 * Montado en /api/reportes con verifyToken + requireRole('admin').
 *
 * GET /api/reportes/ventas-dia?fecha=YYYY-MM-DD
 * GET /api/reportes/eventos?evento_id=&estado=&fecha_inicio=&fecha_fin=
 */

const express = require("express");
const pool = require("../db");

const router = express.Router();

const ESTADOS_EVENTO_VALIDOS = ["programado", "realizado", "cancelado"];

function esFechaIsoValida(str) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [anio, mes, dia] = str.split("-").map(Number);
  const d = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    d.getUTCFullYear() === anio &&
    d.getUTCMonth() === mes - 1 &&
    d.getUTCDate() === dia
  );
}

function fechaLocalHoy() {
  const ahora = new Date();
  const y = ahora.getFullYear();
  const m = String(ahora.getMonth() + 1).padStart(2, "0");
  const d = String(ahora.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// ---------------------------------------------------------------------------
// GET /api/reportes/ventas-dia
// Corte diario de ventas activas para la fecha especificada (o la actual)
// ---------------------------------------------------------------------------
router.get("/ventas-dia", async (req, res) => {
  const fechaParam = req.query.fecha ? String(req.query.fecha).trim() : fechaLocalHoy();

  if (!esFechaIsoValida(fechaParam)) {
    return res.status(400).json({
      message: "El parámetro 'fecha' debe tener formato YYYY-MM-DD válido.",
    });
  }

  try {
    // 1. Resumen general del día
    const resumenRes = await pool.query(
      `SELECT
         COUNT(v.id)::int AS cantidad_ventas,
         COALESCE(SUM(v.total), 0)::numeric(12,2) AS total_vendido,
         COALESCE(AVG(v.total), 0)::numeric(12,2) AS ticket_promedio
       FROM ventas v
       WHERE v.estado = 'activa'
         AND (v.fecha AT TIME ZONE 'America/Mexico_City')::date = $1::date`,
      [fechaParam]
    );

    // 2. Desglose por método de pago
    const metodosRes = await pool.query(
      `SELECT
         v.metodo_pago,
         COUNT(v.id)::int AS cantidad_ventas,
         COALESCE(SUM(v.total), 0)::numeric(12,2) AS total
       FROM ventas v
       WHERE v.estado = 'activa'
         AND (v.fecha AT TIME ZONE 'America/Mexico_City')::date = $1::date
       GROUP BY v.metodo_pago
       ORDER BY total DESC`,
      [fechaParam]
    );

    // 3. Desglose por contexto (ventas generales vs asociadas a evento)
    const contextoRes = await pool.query(
      `SELECT
         CASE WHEN v.evento_id IS NULL THEN 'Venta general' ELSE 'Asociada a evento' END AS contexto,
         COUNT(v.id)::int AS cantidad_ventas,
         COALESCE(SUM(v.total), 0)::numeric(12,2) AS total
       FROM ventas v
       WHERE v.estado = 'activa'
         AND (v.fecha AT TIME ZONE 'America/Mexico_City')::date = $1::date
       GROUP BY (v.evento_id IS NULL)
       ORDER BY total DESC`,
      [fechaParam]
    );

    // 4. Ranking de productos más vendidos en esa fecha
    const productosRes = await pool.query(
      `SELECT
         p.id AS producto_id,
         p.nombre AS producto_nombre,
         SUM(dv.cantidad)::int AS unidades,
         COALESCE(SUM(dv.subtotal), 0)::numeric(12,2) AS subtotal
       FROM detalle_ventas dv
       JOIN ventas v ON v.id = dv.venta_id
       JOIN productos p ON p.id = dv.producto_id
       WHERE v.estado = 'activa'
         AND (v.fecha AT TIME ZONE 'America/Mexico_City')::date = $1::date
       GROUP BY p.id, p.nombre
       ORDER BY unidades DESC, subtotal DESC`,
      [fechaParam]
    );

    // 5. Listado detallado de las ventas del día
    const ventasRes = await pool.query(
      `SELECT
         v.id,
         v.fecha,
         u.nombre AS cajero_nombre,
         v.metodo_pago,
         v.evento_id,
         e.nombre AS evento_nombre,
         v.total::numeric(12,2) AS total
       FROM ventas v
       JOIN usuarios u ON u.id = v.usuario_id
       LEFT JOIN eventos e ON e.id = v.evento_id
       WHERE v.estado = 'activa'
         AND (v.fecha AT TIME ZONE 'America/Mexico_City')::date = $1::date
       ORDER BY v.fecha DESC, v.id DESC`,
      [fechaParam]
    );

    const r = resumenRes.rows[0];
    res.json({
      fecha: fechaParam,
      resumen: {
        cantidad_ventas: Number(r.cantidad_ventas || 0),
        total_vendido: Number(r.total_vendido || 0),
        ticket_promedio: Number(r.ticket_promedio || 0),
      },
      por_metodo_pago: metodosRes.rows.map((m) => ({
        metodo_pago: m.metodo_pago,
        cantidad_ventas: Number(m.cantidad_ventas),
        total: Number(m.total),
      })),
      por_contexto: contextoRes.rows.map((c) => ({
        contexto: c.contexto,
        cantidad_ventas: Number(c.cantidad_ventas),
        total: Number(c.total),
      })),
      productos_mas_vendidos: productosRes.rows.map((p) => ({
        producto_id: Number(p.producto_id),
        producto_nombre: p.producto_nombre,
        unidades: Number(p.unidades),
        subtotal: Number(p.subtotal),
      })),
      ventas: ventasRes.rows.map((v) => ({
        ...v,
        id: Number(v.id),
        evento_id: v.evento_id ? Number(v.evento_id) : null,
        total: Number(v.total),
      })),
    });
  } catch (error) {
    console.error("Error al generar reporte de ventas del día:", error.message);
    res.status(500).json({ message: "No se pudo generar el reporte de ventas del día." });
  }
});

// ---------------------------------------------------------------------------
// GET /api/reportes/eventos
// Reporte general de eventos/ferias o de un evento específico por evento_id
// ---------------------------------------------------------------------------
router.get("/eventos", async (req, res) => {
  const { evento_id, estado, fecha_inicio, fecha_fin } = req.query;

  if (evento_id !== undefined && evento_id !== "" && !/^\d+$/.test(String(evento_id))) {
    return res.status(400).json({ message: "El parámetro 'evento_id' debe ser numérico." });
  }
  if (estado !== undefined && estado !== "" && !ESTADOS_EVENTO_VALIDOS.includes(estado)) {
    return res.status(400).json({
      message: `El parámetro 'estado' debe ser uno de: ${ESTADOS_EVENTO_VALIDOS.join(", ")}.`,
    });
  }
  if (fecha_inicio !== undefined && fecha_inicio !== "" && !esFechaIsoValida(String(fecha_inicio))) {
    return res.status(400).json({ message: "El parámetro 'fecha_inicio' debe tener formato YYYY-MM-DD." });
  }
  if (fecha_fin !== undefined && fecha_fin !== "" && !esFechaIsoValida(String(fecha_fin))) {
    return res.status(400).json({ message: "El parámetro 'fecha_fin' debe tener formato YYYY-MM-DD." });
  }

  try {
    const condiciones = [];
    const params = [];

    if (evento_id) {
      params.push(Number(evento_id));
      condiciones.push(`e.id = $${params.length}`);
    }
    if (estado) {
      params.push(estado);
      condiciones.push(`e.estado = $${params.length}`);
    }
    if (fecha_inicio) {
      params.push(fecha_inicio);
      condiciones.push(`(e.fecha_inicio AT TIME ZONE 'America/Mexico_City')::date >= $${params.length}::date`);
    }
    if (fecha_fin) {
      params.push(fecha_fin);
      condiciones.push(`(e.fecha_inicio AT TIME ZONE 'America/Mexico_City')::date <= $${params.length}::date`);
    }

    const whereSql = condiciones.length > 0 ? `WHERE ${condiciones.join(" AND ")}` : "";

    const eventosRes = await pool.query(
      `SELECT
         e.id,
         e.nombre,
         te.nombre AS tipo_evento_nombre,
         e.ubicacion,
         e.fecha_inicio,
         e.fecha_fin,
         e.estado,
         e.observaciones,
         e.costo_evento::numeric(12,2) AS costo_evento,
         COUNT(v.id) FILTER (WHERE v.estado = 'activa')::int AS cantidad_ventas,
         COALESCE(SUM(v.total) FILTER (WHERE v.estado = 'activa'), 0)::numeric(12,2) AS ventas_totales
       FROM eventos e
       LEFT JOIN tipos_evento te ON te.id = e.tipo_evento_id
       LEFT JOIN ventas v ON v.evento_id = e.id
       ${whereSql}
       GROUP BY e.id, te.nombre
       ORDER BY e.fecha_inicio DESC, e.id DESC`,
      params
    );

    if (evento_id && eventosRes.rows.length === 0) {
      return res.status(404).json({ message: "Evento no encontrado." });
    }

    const eventoIds = eventosRes.rows.map((e) => Number(e.id));
    const mapaProductos = new Map();

    if (eventoIds.length > 0) {
      const prodRes = await pool.query(
        `SELECT
           v.evento_id,
           p.id AS producto_id,
           p.nombre AS producto_nombre,
           SUM(dv.cantidad)::int AS unidades,
           COALESCE(SUM(dv.subtotal), 0)::numeric(12,2) AS subtotal
         FROM detalle_ventas dv
         JOIN ventas v ON v.id = dv.venta_id
         JOIN productos p ON p.id = dv.producto_id
         WHERE v.estado = 'activa'
           AND v.evento_id = ANY($1::bigint[])
         GROUP BY v.evento_id, p.id, p.nombre
         ORDER BY v.evento_id, unidades DESC, subtotal DESC`,
        [eventoIds]
      );

      for (const row of prodRes.rows) {
        const eid = Number(row.evento_id);
        if (!mapaProductos.has(eid)) mapaProductos.set(eid, []);
        mapaProductos.get(eid).push({
          producto_id: Number(row.producto_id),
          producto_nombre: row.producto_nombre,
          unidades: Number(row.unidades),
          subtotal: Number(row.subtotal),
        });
      }
    }

    const eventos = eventosRes.rows.map((e) => {
      const idNum = Number(e.id);
      return {
        id: idNum,
        nombre: e.nombre,
        tipo_evento_nombre: e.tipo_evento_nombre || "Evento",
        ubicacion: e.ubicacion || null,
        fecha_inicio: e.fecha_inicio,
        fecha_fin: e.fecha_fin,
        estado: e.estado,
        observaciones: e.observaciones || null,
        costo_evento: Number(e.costo_evento || 0),
        cantidad_ventas: Number(e.cantidad_ventas || 0),
        ventas_totales: Number(e.ventas_totales || 0),
        productos_mas_vendidos: mapaProductos.get(idNum) || [],
      };
    });

    const resumenGlobal = eventos.reduce(
      (acc, ev) => {
        acc.total_eventos += 1;
        acc.ventas_totales += ev.ventas_totales;
        acc.total_tickets += ev.cantidad_ventas;
        acc.costo_operativo_total += ev.costo_evento;
        return acc;
      },
      { total_eventos: 0, ventas_totales: 0, total_tickets: 0, costo_operativo_total: 0 }
    );

    res.json({
      filtro: {
        evento_id: evento_id ? Number(evento_id) : null,
        estado: estado || null,
        fecha_inicio: fecha_inicio || null,
        fecha_fin: fecha_fin || null,
      },
      resumen_global: resumenGlobal,
      eventos,
    });
  } catch (error) {
    console.error("Error al generar reporte de eventos:", error.message);
    res.status(500).json({ message: "No se pudo generar el reporte de eventos." });
  }
});

module.exports = router;
