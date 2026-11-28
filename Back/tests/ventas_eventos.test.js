/**
 * Pruebas de integración para Ventas, Eventos y Dashboard.
 *
 * Ejecución:
 *   node Back/tests/ventas_eventos.test.js
 *
 * Requiere el backend corriendo en localhost:3000
 */

const fetch = require("node-fetch");
const crypto = require("crypto");
const path = require("path");
const fs = require("fs");
const dotenv = require("dotenv");
const bcrypt = require("bcrypt");
const { Pool } = require("pg");

const BASE = "http://localhost:3000/api";

let tokenAdmin = null;
let tokenCajero = null;

function cargarEnv() {
  const envPaths = [
    path.resolve(__dirname, "../../.env.local"),
    path.resolve(__dirname, "../../.env"),
    path.resolve(__dirname, "../.env.local"),
    path.resolve(__dirname, "../.env"),
  ];
  for (const p of envPaths) {
    if (fs.existsSync(p)) {
      dotenv.config({ path: p });
      break;
    }
  }
}

let passed = 0;
let failed = 0;
const errores = [];

async function test(nombre, fn) {
  try {
    await fn();
    console.log(`  ✅ ${nombre}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ ${nombre}`);
    console.error(`     ${err.message}`);
    errores.push({ nombre, error: err.message });
    failed++;
  }
}

function assert(condicion, mensaje) {
  if (!condicion) throw new Error(mensaje || "Aserción fallida");
}

function headers(token = tokenAdmin, json = false) {
  const h = {};
  if (json) h["Content-Type"] = "application/json";
  if (token) h["Authorization"] = `Bearer ${token}`;
  return h;
}

async function get(path, token = tokenAdmin) {
  const res = await fetch(`${BASE}${path}`, { headers: headers(token, false) });
  return { status: res.status, body: await res.json() };
}

async function post(path, data, token = tokenAdmin) {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: headers(token, true),
    body: JSON.stringify(data),
  });
  return { status: res.status, body: await res.json() };
}

async function put(path, data, token = tokenAdmin) {
  const res = await fetch(`${BASE}${path}`, {
    method: "PUT",
    headers: headers(token, true),
    body: JSON.stringify(data),
  });
  return { status: res.status, body: await res.json() };
}

async function run() {
  console.log("🧪 Pruebas de integración: Ventas, Eventos y Dashboard\n");

  // Verificar conexión inicial
  try {
    const salud = await get("/health", null);
    assert(salud.status === 200, "El servidor debe responder 200 en /health");
  } catch {
    console.error("❌ El servidor no está respondiendo en http://localhost:3000. Inicia el backend antes de correr las pruebas.");
    process.exit(1);
  }

  cargarEnv();
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const idsTemp = [];

  try {
    // Crear usuarios efímeros para autenticar la suite sin credenciales fijas
    const sufijo = `${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
    const adminEmail = `test.ve.admin.${sufijo}@heladosdelvalle.test`;
    const adminPass = crypto.randomBytes(16).toString("hex");
    const cajeroEmail = `test.ve.cajero.${sufijo}@heladosdelvalle.test`;
    const cajeroPass = crypto.randomBytes(16).toString("hex");

    const rAdmin = await pool.query(
      `INSERT INTO usuarios (nombre, correo, password_hash, rol, activo)
       VALUES ($1, $2, $3, 'admin', TRUE) RETURNING id`,
      ["Admin VE Test", adminEmail, await bcrypt.hash(adminPass, 10)]
    );
    idsTemp.push(rAdmin.rows[0].id);

    const rCajero = await pool.query(
      `INSERT INTO usuarios (nombre, correo, password_hash, rol, activo)
       VALUES ($1, $2, $3, 'cajero', TRUE) RETURNING id`,
      ["Cajero VE Test", cajeroEmail, await bcrypt.hash(cajeroPass, 10)]
    );
    idsTemp.push(rCajero.rows[0].id);

    // Autenticar admin y cajero para la suite
    const loginAdmin = await post("/auth/login", {
      correo: adminEmail,
      password: adminPass,
    }, null);
    assert(loginAdmin.status === 200 && loginAdmin.body.token, "Login admin debe funcionar");
    tokenAdmin = loginAdmin.body.token;

    const loginCajero = await post("/auth/login", {
      correo: cajeroEmail,
      password: cajeroPass,
    }, null);
    assert(loginCajero.status === 200 && loginCajero.body.token, "Login cajero debe funcionar");
    tokenCajero = loginCajero.body.token;

  await test("Cajero recibe 403 en /dashboard/resumen y POST /eventos, pero 200 en GET /eventos y GET /ventas", async () => {
    const dash = await get("/dashboard/resumen", tokenCajero);
    assert(dash.status === 403, `Dashboard para cajero esperaba 403, recibí ${dash.status}`);

    const evPost = await post("/eventos", { nombre: "No permitido", fecha_inicio: "2026-12-01" }, tokenCajero);
    assert(evPost.status === 403, `POST /eventos para cajero esperaba 403, recibí ${evPost.status}`);

    const evGet = await get("/eventos", tokenCajero);
    assert(evGet.status === 200, `GET /eventos para cajero esperaba 200, recibí ${evGet.status}`);

    const venGet = await get("/ventas", tokenCajero);
    assert(venGet.status === 200, `GET /ventas para cajero esperaba 200, recibí ${venGet.status}`);
  });

  // 1. Dashboard
  await test("GET /dashboard/resumen responde 200 con estructura de KPIs completa", async () => {
    const { status, body } = await get("/dashboard/resumen");
    assert(status === 200, `Status esperado 200, recibido ${status}`);
    assert(body.success === true, "success debe ser true");
    assert(body.kpis !== undefined, "debe contener kpis");
    assert(Array.isArray(body.ventas_ultimos_7_dias), "ventas_ultimos_7_dias debe ser un arreglo");
    assert(Array.isArray(body.top_productos), "top_productos debe ser un arreglo");
    assert(Array.isArray(body.eventos_recientes), "eventos_recientes debe ser un arreglo");
  });

  // 2. Eventos
  let eventoCreadoId = null;

  await test("GET /eventos/tipos responde 200 con tipos de eventos", async () => {
    const { status, body } = await get("/eventos/tipos");
    assert(status === 200, `Status esperado 200, recibido ${status}`);
    assert(Array.isArray(body), "debe responder un arreglo de tipos");
    assert(body.length > 0, "debe haber al menos un tipo de evento");
  });

  await test("POST /eventos valida nombre obligatorio", async () => {
    const { status } = await post("/eventos", {
      nombre: "   ",
      fecha_inicio: "2026-12-01",
    });
    assert(status === 400, `Status esperado 400, recibido ${status}`);
  });

  await test("POST /eventos registra un nuevo evento correctamente", async () => {
    const { status, body } = await post("/eventos", {
      nombre: "Feria de Prueba Test Runner",
      fecha_inicio: "2026-12-15T10:00:00Z",
      ubicacion: "Parque Central",
      observaciones: "Prueba automatizada",
      costo_evento: 500,
      estado: "programado",
    });

    assert(status === 201, `Status esperado 201, recibido ${status}`);
    assert(body.success === true, "success debe ser true");
    assert(body.evento?.id, "debe devolver el ID del evento");
    eventoCreadoId = body.evento.id;
  });

  await test("GET /eventos lista eventos con cálculo de ventas totales", async () => {
    const { status, body } = await get("/eventos");
    assert(status === 200, `Status esperado 200, recibido ${status}`);
    assert(Array.isArray(body), "debe responder un arreglo");
    const ev = body.find((e) => e.id === eventoCreadoId);
    assert(ev !== undefined, "el evento creado debe estar en la lista");
    assert(ev.ventas_totales !== undefined, "debe incluir ventas_totales");
    assert(ev.es_vigente !== undefined, "debe indicar si es_vigente");
  });

  await test("GET /eventos?vigentes=true filtra sólo eventos que ocurren en la fecha actual", async () => {
    // 1. Crear evento vigente hoy
    const hoyStr = new Date().toISOString();
    const evHoy = await post("/eventos", {
      nombre: "Feria Hoy Activa Test",
      fecha_inicio: hoyStr,
      fecha_fin: hoyStr,
      ubicacion: "Plaza Central",
      costo_evento: 0,
      estado: "programado",
    });
    assert(evHoy.status === 201, "evento hoy debe crearse");

    // 2. Consultar con ?vigentes=true
    const { status, body } = await get("/eventos?vigentes=true");
    assert(status === 200, `Status esperado 200, recibido ${status}`);
    assert(Array.isArray(body), "debe devolver arreglo");
    const encontrado = body.find((e) => e.id === evHoy.body.evento.id);
    assert(encontrado !== undefined, "el evento de hoy debe estar incluido en vigentes");

    // El evento futuro (2026-12-15) NO debe estar en vigentes hoy
    const noVigente = body.find((e) => e.id === eventoCreadoId);
    assert(noVigente === undefined, "el evento futuro no debe estar incluido en vigentes");
  });

  // 3. Recetas con nombre
  await test("PUT y GET /productos/:id/receta soporta asignar y consultar nombre de receta", async () => {
    // Obtener un producto existente
    const prods = await get("/productos");
    assert(prods.status === 200 && prods.body.length > 0, "debe haber al menos un producto");
    const prodId = prods.body[0].id;

    // Asignar receta con nombre
    const putRes = await put(`/productos/${prodId}/receta`, {
      receta_nombre: "Fórmula de Prueba Automatizada",
      insumos: [],
    });
    assert(putRes.status === 200, `Status esperado 200, recibido ${putRes.status}`);
    assert(putRes.body.receta_nombre === "Fórmula de Prueba Automatizada", "debe retornar receta_nombre en PUT");

    // Consultar receta
    const getRes = await get(`/productos/${prodId}/receta`);
    assert(getRes.status === 200, "debe responder 200 en GET receta");
    assert(getRes.body.receta_nombre === "Fórmula de Prueba Automatizada", "GET debe incluir receta_nombre persistido");
  });

  // 4. Ventas
  await test("POST /ventas rechaza método de pago inválido", async () => {
    const { status } = await post("/ventas", {
      metodo_pago: "cripto",
      items: [{ producto_id: 1, cantidad: 1 }],
    });
    assert(status === 400, `Status esperado 400, recibido ${status}`);
  });

  await test("POST /ventas rechaza orden sin items", async () => {
    const { status } = await post("/ventas", {
      metodo_pago: "efectivo",
      items: [],
    });
    assert(status === 400, `Status esperado 400, recibido ${status}`);
  });

  await test("POST /ventas rechaza productos inexistentes", async () => {
    const { status } = await post("/ventas", {
      metodo_pago: "efectivo",
      items: [{ producto_id: 999999, cantidad: 1 }],
    });
    assert(status === 400, `Status esperado 400, recibido ${status}`);
  });

  await test("GET /ventas lista ventas con items agregados", async () => {
    const { status, body } = await get("/ventas");
    assert(status === 200, `Status esperado 200, recibido ${status}`);
    assert(Array.isArray(body), "debe responder un arreglo");
  });

  // 5. Reportes PDF (exclusivo admin)
  await test("Reportes rechazan petición sin token con 401", async () => {
    const r1 = await get("/reportes/ventas-dia", null);
    assert(r1.status === 401, `Esperaba 401, recibí ${r1.status}`);
    const r2 = await get("/reportes/eventos", null);
    assert(r2.status === 401, `Esperaba 401, recibí ${r2.status}`);
  });

  await test("Reportes bloquean a cajero con 403", async () => {
    const r1 = await get("/reportes/ventas-dia", tokenCajero);
    assert(r1.status === 403, `Esperaba 403, recibí ${r1.status}`);
    const r2 = await get("/reportes/eventos", tokenCajero);
    assert(r2.status === 403, `Esperaba 403, recibí ${r2.status}`);
  });

  await test("GET /reportes/ventas-dia valida formato de fecha y responde 200 a admin", async () => {
    const invalida = await get("/reportes/ventas-dia?fecha=2026-99-99", tokenAdmin);
    assert(invalida.status === 400, `Fecha inválida esperaba 400, recibí ${invalida.status}`);

    const { status, body } = await get("/reportes/ventas-dia", tokenAdmin);
    assert(status === 200, `Esperaba 200, recibí ${status}`);
    assert(body.fecha && body.resumen !== undefined, "Debe incluir fecha y resumen");
    assert(Array.isArray(body.por_metodo_pago), "por_metodo_pago debe ser arreglo");
    assert(Array.isArray(body.productos_mas_vendidos), "productos_mas_vendidos debe ser arreglo");
    assert(Array.isArray(body.ventas), "ventas debe ser arreglo");
  });

  await test("GET /reportes/eventos responde 200 a admin con resumen y eventos", async () => {
    const { status, body } = await get("/reportes/eventos", tokenAdmin);
    assert(status === 200, `Esperaba 200, recibí ${status}`);
    assert(body.resumen_global !== undefined, "Debe incluir resumen_global");
    assert(Array.isArray(body.eventos), "eventos debe ser arreglo");
  });
  } finally {
    if (idsTemp.length > 0) {
      await pool.query("DELETE FROM usuarios WHERE id = ANY($1::bigint[])", [idsTemp]).catch(() => {});
    }
    await pool.end();
  }

  console.log(`\n🏁 Resultado: ${passed} pasadas, ${failed} fallidas`);
  if (failed > 0) process.exit(1);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});

