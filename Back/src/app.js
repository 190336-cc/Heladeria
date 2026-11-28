const express = require("express");
const cors = require("cors");
const pool = require("./db");

// Rutas
const authRoutes       = require("./routes/auth");
const usuariosRoutes   = require("./routes/usuarios");
const insumosRoutes    = require("./routes/insumos");
const inventarioRoutes = require("./routes/inventario");
const productosRoutes  = require("./routes/productos");
const ventasRoutes     = require("./routes/ventas");
const eventosRoutes    = require("./routes/eventos");
const dashboardRoutes  = require("./routes/dashboard");
const reportesRoutes   = require("./routes/reportes");

// Middlewares de auth
const { verifyToken, requireRole } = require("./middleware/auth");

const app = express();

app.use(cors());
app.use(express.json());

// ── Rutas públicas (sin auth) ────────────────────────────────────────────────
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", message: "API de Helados del Valle funcionando" });
});

app.get("/api/db-test", async (req, res) => {
  try {
    const r = await pool.query("SELECT current_database() AS base_datos, NOW() AS fecha_servidor");
    res.json({
      status: "ok",
      message: "Conexión con Neon exitosa",
      database: r.rows[0].base_datos,
      serverTime: r.rows[0].fecha_servidor,
    });
  } catch (error) {
    console.error("Error al conectar con PostgreSQL:", error.message);
    res.status(500).json({ status: "error", message: "No se pudo conectar con la base de datos" });
  }
});

// ── Auth (login público, /me protegido internamente) ────────────────────────
app.use("/api/auth", authRoutes);

// ── Usuarios (solo admin — el router ya aplica verifyToken + requireRole) ────
app.use("/api/usuarios", usuariosRoutes);

// ── Rutas protegidas ─────────────────────────────────────────────────────────

// Ventas/POS: admin y cajero
app.use("/api/ventas", verifyToken, requireRole("admin", "cajero"), ventasRoutes);

// Productos GET → admin + cajero (excepto /receta, que es solo admin); escritura → solo admin
app.use("/api/productos", verifyToken, (req, res, next) => {
  if (req.path.endsWith("/receta")) {
    return requireRole("admin")(req, res, next);
  }
  if (req.method === "GET") {
    return requireRole("admin", "cajero")(req, res, next);
  }
  return requireRole("admin")(req, res, next);
});
app.use("/api/productos", productosRoutes);

// Eventos GET → admin + cajero; escritura → solo admin
app.use("/api/eventos", verifyToken, (req, res, next) => {
  if (req.method === "GET") {
    return requireRole("admin", "cajero")(req, res, next);
  }
  return requireRole("admin")(req, res, next);
});
app.use("/api/eventos", eventosRoutes);

// Insumos GET → admin + cajero; escritura → solo admin
app.use("/api/insumos", verifyToken, (req, res, next) => {
  if (req.method === "GET") {
    return requireRole("admin", "cajero")(req, res, next);
  }
  return requireRole("admin")(req, res, next);
});
app.use("/api/insumos", insumosRoutes);

// Inventario: solo admin (GET y POST)
app.use("/api/inventario", verifyToken, requireRole("admin"), inventarioRoutes);

// Dashboard: solo admin
app.use("/api/dashboard", verifyToken, requireRole("admin"), dashboardRoutes);

// Reportes PDF: solo admin
app.use("/api/reportes", verifyToken, requireRole("admin"), reportesRoutes);

module.exports = app;
