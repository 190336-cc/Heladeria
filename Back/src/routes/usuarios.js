/**
 * CRUD de usuarios — exclusivo para admin.
 * Todas las rutas requieren verifyToken + requireRole('admin').
 *
 * GET    /api/usuarios        — lista todos los usuarios
 * POST   /api/usuarios        — crea un nuevo usuario
 * PATCH  /api/usuarios/:id    — edita nombre, rol, activo, password
 */

const express = require("express");
const bcrypt = require("bcrypt");
const pool = require("../db");
const { verifyToken, requireRole } = require("../middleware/auth");

const router = express.Router();

const SALT_ROUNDS = 12;
const ROLES_VALIDOS = ["admin", "cajero"];

// Aplica auth a todas las rutas de este router
router.use(verifyToken, requireRole("admin"));

// ---------------------------------------------------------------------------
// GET /api/usuarios
// ---------------------------------------------------------------------------
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, nombre, correo, rol, activo, created_at
       FROM usuarios
       ORDER BY created_at ASC`
    );
    res.json(result.rows.map((u) => ({ ...u, id: Number(u.id) })));
  } catch (error) {
    console.error("Error al listar usuarios:", error.message);
    res.status(500).json({ message: "No se pudieron obtener los usuarios." });
  }
});

// ---------------------------------------------------------------------------
// POST /api/usuarios
// ---------------------------------------------------------------------------
router.post("/", async (req, res) => {
  const { nombre, correo, password, rol } = req.body;

  if (!nombre || !String(nombre).trim()) {
    return res.status(400).json({ message: "El nombre es requerido." });
  }
  if (!correo || !String(correo).trim()) {
    return res.status(400).json({ message: "El correo es requerido." });
  }
  if (!password || String(password).length < 6) {
    return res.status(400).json({ message: "La contraseña debe tener al menos 6 caracteres." });
  }
  if (!rol || !ROLES_VALIDOS.includes(rol)) {
    return res.status(400).json({ message: `El rol debe ser uno de: ${ROLES_VALIDOS.join(", ")}.` });
  }

  const correoNorm = String(correo).trim().toLowerCase();

  // Validar formato básico de correo
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correoNorm)) {
    return res.status(400).json({ message: "El formato del correo no es válido." });
  }

  try {
    const existe = await pool.query("SELECT id FROM usuarios WHERE correo = $1", [correoNorm]);
    if (existe.rows.length > 0) {
      return res.status(409).json({ message: "Ya existe un usuario con ese correo." });
    }

    const hash = await bcrypt.hash(password, SALT_ROUNDS);

    const result = await pool.query(
      `INSERT INTO usuarios (nombre, correo, password_hash, rol, activo)
       VALUES ($1, $2, $3, $4, TRUE)
       RETURNING id, nombre, correo, rol, activo, created_at`,
      [String(nombre).trim(), correoNorm, hash, rol]
    );

    const u = result.rows[0];
    res.status(201).json({ ...u, id: Number(u.id) });
  } catch (error) {
    console.error("Error al crear usuario:", error.message);
    if (error.code === "23505") {
      return res.status(409).json({ message: "Ya existe un usuario con ese correo." });
    }
    res.status(500).json({ message: "No se pudo crear el usuario." });
  }
});

// ---------------------------------------------------------------------------
// PATCH /api/usuarios/:id
// ---------------------------------------------------------------------------
router.patch("/:id", async (req, res) => {
  const { id } = req.params;

  if (!/^\d+$/.test(id)) {
    return res.status(400).json({ message: "El ID debe ser numérico." });
  }

  const { nombre, rol, activo, password } = req.body;

  // Validar que venga al menos un campo a actualizar
  if (nombre === undefined && rol === undefined && activo === undefined && password === undefined) {
    return res.status(400).json({ message: "Debes enviar al menos un campo para actualizar." });
  }

  if (rol !== undefined && !ROLES_VALIDOS.includes(rol)) {
    return res.status(400).json({ message: `El rol debe ser uno de: ${ROLES_VALIDOS.join(", ")}.` });
  }

  if (password !== undefined && String(password).length < 6) {
    return res.status(400).json({ message: "La contraseña debe tener al menos 6 caracteres." });
  }

  try {
    // Verificar que el usuario existe
    const existeRes = await pool.query("SELECT id, rol, activo FROM usuarios WHERE id = $1", [id]);
    if (existeRes.rows.length === 0) {
      return res.status(404).json({ message: "Usuario no encontrado." });
    }

    // Protección: evitar que el único admin activo se desactive o cambie de rol
    if (activo === false || rol === "cajero") {
      const adminActivos = await pool.query(
        "SELECT COUNT(*) AS total FROM usuarios WHERE rol = 'admin' AND activo = TRUE"
      );
      const totalAdmins = Number(adminActivos.rows[0].total);

      if (
        totalAdmins <= 1 &&
        existeRes.rows[0].rol === "admin" &&
        existeRes.rows[0].activo === true
      ) {
        return res.status(409).json({
          message: "No puedes desactivar o cambiar el rol del único administrador activo.",
        });
      }
    }

    // Construir la actualización dinámica
    const campos = [];
    const valores = [];
    let idx = 1;

    if (nombre !== undefined) {
      campos.push(`nombre = $${idx++}`);
      valores.push(String(nombre).trim());
    }
    if (rol !== undefined) {
      campos.push(`rol = $${idx++}`);
      valores.push(rol);
    }
    if (activo !== undefined) {
      campos.push(`activo = $${idx++}`);
      valores.push(Boolean(activo));
    }
    if (password !== undefined) {
      const hash = await bcrypt.hash(password, SALT_ROUNDS);
      campos.push(`password_hash = $${idx++}`);
      valores.push(hash);
    }
    campos.push(`updated_at = NOW()`);

    valores.push(id);

    const result = await pool.query(
      `UPDATE usuarios SET ${campos.join(", ")} WHERE id = $${idx} RETURNING id, nombre, correo, rol, activo, updated_at`,
      valores
    );

    const u = result.rows[0];
    res.json({ ...u, id: Number(u.id) });
  } catch (error) {
    console.error("Error al actualizar usuario:", error.message);
    res.status(500).json({ message: "No se pudo actualizar el usuario." });
  }
});

module.exports = router;
