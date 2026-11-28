/**
 * Seed idempotente de usuarios iniciales para Helados del Valle.
 *
 * Ejecutar desde la raíz del proyecto:
 *   node Back/src/scripts/seed_usuarios.js
 *
 * Requiere definir en .env.local / .env:
 *   - SEED_ADMIN_PASSWORD
 *   - SEED_CAJERO_PASSWORD
 * (Opcional: SEED_ADMIN_EMAIL, SEED_CAJERO_EMAIL)
 */

const path = require("path");
const fs = require("fs");
const dotenv = require("dotenv");
const bcrypt = require("bcrypt");

// Cargar variables de entorno desde la raíz del proyecto
const envPaths = [
  path.resolve(__dirname, "../../../.env.local"),
  path.resolve(__dirname, "../../../.env"),
  path.resolve(__dirname, "../../.env.local"),
  path.resolve(__dirname, "../../.env"),
];
for (const p of envPaths) {
  if (fs.existsSync(p)) {
    dotenv.config({ path: p });
    console.log(`◇ Env cargado desde: ${p}`);
    break;
  }
}

const adminPassword = process.env.SEED_ADMIN_PASSWORD;
const cajeroPassword = process.env.SEED_CAJERO_PASSWORD;

if (!adminPassword || !adminPassword.trim() || !cajeroPassword || !cajeroPassword.trim()) {
  console.error(
    "\n❌ Error: Debes definir SEED_ADMIN_PASSWORD y SEED_CAJERO_PASSWORD en tu archivo .env / .env.local antes de ejecutar el seed.\n"
  );
  process.exit(1);
}

if (!process.env.DATABASE_URL) {
  console.error("\n❌ Error: DATABASE_URL no está definido en el entorno.\n");
  process.exit(1);
}

const { Pool } = require("pg");
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const SALT_ROUNDS = 12;

const USUARIOS_SEED = [
  {
    nombre: "Administrador",
    correo: process.env.SEED_ADMIN_EMAIL || "admin@heladosdelvalle.com",
    password: adminPassword,
    rol: "admin",
  },
  {
    nombre: "Cajero",
    correo: process.env.SEED_CAJERO_EMAIL || "cajero@heladosdelvalle.com",
    password: cajeroPassword,
    rol: "cajero",
  },
];

async function seed() {
  console.log("\n🌱 Iniciando seed de usuarios...\n");

  for (const u of USUARIOS_SEED) {
    const correo = u.correo.trim().toLowerCase();
    const hash = await bcrypt.hash(u.password, SALT_ROUNDS);

    const result = await pool.query(
      `INSERT INTO usuarios (nombre, correo, password_hash, rol, activo)
       VALUES ($1, $2, $3, $4, TRUE)
       ON CONFLICT (correo) DO UPDATE
         SET nombre        = EXCLUDED.nombre,
             password_hash = EXCLUDED.password_hash,
             rol           = EXCLUDED.rol,
             activo        = TRUE,
             updated_at    = NOW()
       RETURNING id, nombre, correo, rol, activo`,
      [u.nombre, correo, hash, u.rol]
    );

    const fila = result.rows[0];
    console.log(`  ✅ ${fila.rol.padEnd(6)} | ${fila.correo.padEnd(38)} | id=${fila.id}`);
  }

  console.log("\n✅ Seed completado. Ambas cuentas están activas en la BD.\n");
  await pool.end();
}

seed().catch((err) => {
  console.error("❌ Error en seed:", err.message);
  process.exit(1);
});
