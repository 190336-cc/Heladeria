/**
 * Rutas de autenticación.
 * POST /api/auth/login  — devuelve JWT + datos del usuario
 * GET  /api/auth/me     — devuelve datos vigentes del usuario autenticado
 */

const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const pool = require("../db");
const { verifyToken } = require("../middleware/auth");

const router = express.Router();

const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "8h";

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || !secret.trim()) {
    throw new Error("JWT_SECRET no está configurado en las variables de entorno.");
  }
  return secret;
}

// ---------------------------------------------------------------------------
// POST /api/auth/login
// ---------------------------------------------------------------------------
router.post("/login", async (req, res) => {
  const { correo, password } = req.body;

  if (!correo || !password) {
    return res.status(400).json({ message: "Correo y contraseña son requeridos." });
  }

  const correoNormalizado = String(correo).trim().toLowerCase();

  try {
    const result = await pool.query(
      `SELECT id, nombre, correo, password_hash, rol, activo
       FROM usuarios
       WHERE correo = $1`,
      [correoNormalizado]
    );

    const usuario = result.rows[0];

    // Respuesta genérica para no revelar si el correo existe
    if (!usuario) {
      return res.status(401).json({ message: "Correo o contraseña incorrectos." });
    }

    if (!usuario.activo) {
      return res.status(401).json({ message: "Esta cuenta está desactivada. Contacta al administrador." });
    }

    const passwordValida = await bcrypt.compare(password, usuario.password_hash);
    if (!passwordValida) {
      return res.status(401).json({ message: "Correo o contraseña incorrectos." });
    }

    const payload = {
      id: Number(usuario.id),
      nombre: usuario.nombre,
      correo: usuario.correo,
      rol: usuario.rol,
    };

    const token = jwt.sign(payload, getJwtSecret(), { expiresIn: JWT_EXPIRES_IN });

    res.json({
      token,
      usuario: payload,
    });
  } catch (error) {
    console.error("Error en login:", error.message);
    res.status(500).json({ message: "Error al procesar el inicio de sesión." });
  }
});

// ---------------------------------------------------------------------------
// GET /api/auth/me
// ---------------------------------------------------------------------------
router.get("/me", verifyToken, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, nombre, correo, rol, activo
       FROM usuarios
       WHERE id = $1 AND activo = TRUE`,
      [req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ message: "Usuario no encontrado o inactivo." });
    }

    const u = result.rows[0];
    res.json({
      id: Number(u.id),
      nombre: u.nombre,
      correo: u.correo,
      rol: u.rol,
    });
  } catch (error) {
    console.error("Error en /me:", error.message);
    res.status(500).json({ message: "Error al obtener datos del usuario." });
  }
});

module.exports = router;
