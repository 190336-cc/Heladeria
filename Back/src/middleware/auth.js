/**
 * Middlewares de autenticación y autorización.
 * - verifyToken: valida el JWT del header Authorization
 * - requireRole: comprueba que req.user.rol esté permitido
 */

const jwt = require("jsonwebtoken");

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || !secret.trim()) {
    throw new Error("JWT_SECRET no está configurado en las variables de entorno.");
  }
  return secret;
}

/**
 * Extrae y verifica el token JWT del header Authorization: Bearer <token>.
 * Si es válido adjunta req.user = { id, nombre, correo, rol }.
 * Si falta, es inválido o expiró, responde 401.
 */
function verifyToken(req, res, next) {
  const authHeader = req.headers["authorization"] || req.headers["Authorization"];

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Se requiere autenticación. Inicia sesión para continuar." });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ message: "Token no proporcionado." });
  }

  try {
    const payload = jwt.verify(token, getJwtSecret());
    req.user = {
      id: payload.id,
      nombre: payload.nombre,
      correo: payload.correo,
      rol: payload.rol,
    };
    next();
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return res.status(401).json({ message: "La sesión ha expirado. Vuelve a iniciar sesión." });
    }
    return res.status(401).json({ message: "Token inválido." });
  }
}

/**
 * Fábrica de middleware de roles.
 * Uso: requireRole('admin') | requireRole('admin', 'cajero')
 */
function requireRole(...rolesPermitidos) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: "Se requiere autenticación." });
    }
    if (!rolesPermitidos.includes(req.user.rol)) {
      return res.status(403).json({
        message: `Acceso denegado. Se requiere rol: ${rolesPermitidos.join(" o ")}.`,
      });
    }
    next();
  };
}

module.exports = { verifyToken, requireRole };
