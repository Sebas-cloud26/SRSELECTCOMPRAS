/* =========================================================
   SR SELECT SHOP · servidor (Cloudflare Worker + D1)
   - /api/tienda            catálogo publicado y valores de la tienda (público)
   - /api/pedidos           crear pedido desde la tienda (público)
   - /api/panel/...         panel del equipo (requiere sesión)
   - /fotos/...             fotos subidas desde el panel (guardadas en R2)
   - /api/inventario.csv    inventario para Google Sheets (requiere ?clave=INVENTARIO_CLAVE)
   Todo lo demás son los archivos de la tienda (HTML, CSS, JS, fotos, videos).
   ========================================================= */

const DIA = 24 * 60 * 60 * 1000;
const SESION_DIAS = 7;
const COOKIE = "sr_sesion";
const ITERACIONES = 100000; // máximo que permite PBKDF2 en Workers
const MAX_INTENTOS = 5;     // intentos fallidos antes de bloquear 15 minutos

const ESTADOS_PEDIDO = ["pendiente", "abonado", "comprado", "camino", "listo", "entregado", "cancelado"];
const ESTADOS_TALLA = ["disponible", "encargo", "pronto"];
const GENEROS = ["mujer", "hombre", "unisex"];

// Qué puede hacer cada rol en el servidor (el panel solo muestra; aquí se hace cumplir)
const PERMISOS = {
  dueno: ["pedidos", "pedidos:editar", "productos", "productos:editar", "finanzas", "equipo:ver", "equipo", "portada:ver", "portada"],
  // Ve todo; no cancela, borra ni cambia portada, cupones o equipo
  socio: ["pedidos", "pedidos:editar", "productos", "productos:editar", "finanzas", "equipo:ver", "portada:ver"],
  vendedor: ["pedidos", "pedidos:editar", "productos", "productos:editar"],
  bodega: ["productos", "productos:editar"],
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/fotos/")) return servirFoto(request, env, url.pathname.slice(7));
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    try {
      return await api(request, env, url, ctx);
    } catch (e) {
      if (e instanceof ErrorApi) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: "Ocurrió un error en el servidor. Intenta de nuevo." }, 500);
    }
  },
};

/* ---------- Utilidades ---------- */
class ErrorApi extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const falla = (status, message) => { throw new ErrorApi(status, message); };

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

async function cuerpo(request) {
  if (!(request.headers.get("content-type") || "").includes("application/json")) falla(415, "Formato no válido.");
  try { return await request.json(); } catch { falla(400, "Datos no válidos."); }
}

// Las peticiones que cambian algo deben venir de la propia tienda (protección CSRF)
function mismoOrigen(request, url) {
  const origen = request.headers.get("origin");
  if (origen && origen !== url.origin) falla(403, "Origen no permitido.");
}

const texto = (v, max = 200) => String(v ?? "").trim().slice(0, max);
const entero = (v) => { const n = Number(String(v ?? "").replace(/[^\d-]/g, "")); return Number.isSafeInteger(n) ? n : NaN; };
const ahora = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");
const hoy = () => new Date().toISOString().slice(0, 10);
const esFecha = (f) => /^\d{4}-\d{2}-\d{2}$/.test(f) && !isNaN(Date.parse(f));

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const aleatorio = (n) => crypto.getRandomValues(new Uint8Array(n));
async function sha256(t) { return b64(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t))); }

async function hashClave(clave, salB64) {
  const sal = Uint8Array.from(atob(salB64), (c) => c.charCodeAt(0));
  const llave = await crypto.subtle.importKey("raw", new TextEncoder().encode(clave), "PBKDF2", false, ["deriveBits"]);
  return b64(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: ITERACIONES }, llave, 256));
}
function igualSeguro(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function nuevaClave(clave) {
  const sal = b64(aleatorio(16));
  return { sal, hash: await hashClave(clave, sal) };
}
function validarClave(c) {
  if (typeof c !== "string" || c.length < 10) falla(400, "La contraseña debe tener al menos 10 caracteres.");
  if (c.length > 200) falla(400, "La contraseña es demasiado larga.");
}

async function configuracion(env) {
  const { results } = await env.DB.prepare("SELECT clave, valor FROM configuracion").all();
  // Valores fijos del negocio (mandan sobre lo guardado en la base)
  return { ...Object.fromEntries(results.map((r) => [r.clave, JSON.parse(r.valor)])), envio: ENVIO_NACIONAL, regaloValor: EMPAQUE_REGALO };
}
const ENVIO_NACIONAL = 15000, EMPAQUE_REGALO = 9900;
// Bogotá tiene envío gratis (acepta "Bogotá", "bogota", "Bogotá D.C.", etc.)
const esBogota = (ciudad) => /^bogota\b/.test(String(ciudad || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase());

/* ---------- Enrutador ---------- */
async function api(request, env, url, ctx) {
  const ruta = url.pathname.replace(/\/+$/, "");
  const m = request.method;
  if (m !== "GET" && m !== "HEAD") mismoOrigen(request, url);

  // Público
  if (ruta === "/api/tienda" && m === "GET") return tienda(env);
  if (ruta === "/api/pedidos" && m === "POST") return crearPedido(request, env, ctx);
  if (ruta === "/api/cupon" && m === "POST") return validarCupon(request, env);
  if (ruta === "/api/inventario.csv" && m === "GET") return inventarioCsv(env, url);
  if (ruta === "/api/reporte.csv" && m === "GET") return reporteCsv(env, url);

  // Sesión
  if (ruta === "/api/panel/entrar" && m === "POST") return entrar(request, env, url);
  if (ruta === "/api/panel/salir" && m === "POST") return salir(request, env);

  const yo = await sesionActual(request, env);
  if (!yo) falla(401, "Tu sesión terminó. Vuelve a ingresar.");
  if (ruta === "/api/panel/yo" && m === "GET") return json({ usuario: publicoUsuario(yo), permisos: PERMISOS[yo.rol] });
  if (ruta === "/api/panel/clave" && m === "POST") return cambiarClave(request, env, yo);
  if (yo.debe_cambiar) falla(403, "Primero cambia tu contraseña.");

  const puede = (p) => PERMISOS[yo.rol]?.includes(p) || falla(403, "Tu rol no tiene acceso a esta sección.");
  let x;
  const soloDueno = (u) => u.rol === "dueno" || falla(403, "Solo el Jefe puede hacer esto.");

  if (ruta === "/api/panel/pedidos" && m === "GET") { puede("pedidos"); return listarPedidos(env, url); }
  if ((x = ruta.match(/^\/api\/panel\/pedidos\/(SR-[\w-]+)$/))) {
    puede("pedidos");
    if (m === "GET") return verPedido(env, x[1]);
    if (m === "PATCH") { puede("pedidos:editar"); return editarPedido(request, env, yo, x[1]); }
    if (m === "DELETE") { soloDueno(yo); return borrarPedido(env, x[1]); }
  }
  if ((x = ruta.match(/^\/api\/panel\/pedidos\/(SR-[\w-]+)\/pagos$/)) && m === "POST") { puede("finanzas"); return registrarPago(request, env, yo, x[1]); }

  if (ruta === "/api/panel/ventas" && m === "POST") { puede("pedidos:editar"); return ventaExterna(request, env, yo); }
  if (ruta === "/api/panel/utilidad" && m === "GET") { puede("finanzas"); return utilidadApi(env, url); }
  if (ruta === "/api/panel/fotos" && m === "POST") { puede("productos:editar"); return subirFoto(request, env); }
  if (ruta === "/api/panel/productos" && m === "GET") { puede("productos"); return listarProductosPanel(env); }
  if (ruta === "/api/panel/productos" && m === "POST") { puede("productos:editar"); return guardarProducto(request, env, null); }
  if ((x = ruta.match(/^\/api\/panel\/productos\/(\d+)$/))) {
    puede("productos:editar");
    if (m === "PUT") return guardarProducto(request, env, Number(x[1]));
    if (m === "DELETE" && url.searchParams.get("definitivo") === "1") { soloDueno(yo); return borrarProducto(env, Number(x[1])); }
    if (m === "DELETE") return ocultarProducto(env, Number(x[1]));
  }

  if (ruta === "/api/panel/cupones" && m === "GET") { puede("portada:ver"); return listarCupones(env); }
  if (ruta === "/api/panel/cupones" && m === "PUT") { puede("portada"); return guardarCupones(request, env); }
  if ((x = ruta.match(/^\/api\/panel\/config\/(\w+)$/)) && m === "PUT") { puede("portada"); return guardarConfig(request, env, x[1]); }
  if (ruta === "/api/panel/videos" && m === "POST") { puede("portada"); return subirFoto(request, env, true); }

  if (ruta === "/api/panel/finanzas" && m === "GET") { puede("finanzas"); return finanzas(env, url); }
  if (ruta === "/api/panel/gastos" && m === "POST") { puede("finanzas"); return crearGasto(request, env, yo); }
  if ((x = ruta.match(/^\/api\/panel\/gastos\/(\d+)$/)) && m === "DELETE") { puede("finanzas"); soloDueno(yo); return borrarGasto(env, Number(x[1])); }

  if (ruta === "/api/panel/equipo" && m === "GET") { puede("equipo:ver"); return listarEquipo(env); }
  if (ruta === "/api/panel/equipo" && m === "POST") { puede("equipo"); return crearPersona(request, env); }
  if ((x = ruta.match(/^\/api\/panel\/equipo\/(\d+)$/)) && m === "PATCH") { puede("equipo"); return editarPersona(request, env, yo, Number(x[1])); }

  falla(404, "No encontrado.");
}

/* ---------- Anti-spam ---------- */
const ipDe = (request) => request.headers.get("cf-connecting-ip") || "local";
async function limitar(limitador, request, mensaje) {
  if (!limitador) return;
  const { success } = await limitador.limit({ key: ipDe(request) });
  if (!success) falla(429, mensaje);
}

/* ---------- Tienda (público) ---------- */
async function cargarProductos(env, soloPublicados) {
  const filtro = soloPublicados ? "WHERE publicado = 1" : "";
  const [prods, tallas, fotos] = await env.DB.batch([
    env.DB.prepare(`SELECT id, codigo, nombre, marca, genero, categoria, color, precio, costo, ref_marca, nota, descripcion, destacado, publicado FROM productos ${filtro} ORDER BY destacado DESC, id DESC`),
    env.DB.prepare("SELECT producto_id, talla, estado, stock FROM producto_tallas ORDER BY producto_id, orden, id"),
    env.DB.prepare("SELECT producto_id, url FROM producto_fotos ORDER BY producto_id, orden, id"),
  ]);
  const porId = new Map(prods.results.map((p) => [p.id, { ...p, destacado: !!p.destacado, publicado: !!p.publicado, tallas: [], fotos: [] }]));
  for (const t of tallas.results) porId.get(t.producto_id)?.tallas.push({ t: t.talla, e: t.estado, stock: t.stock });
  for (const f of fotos.results) porId.get(f.producto_id)?.fotos.push(f.url);
  return [...porId.values()];
}

async function tienda(env) {
  const [productos, cfg] = await Promise.all([cargarProductos(env, true), configuracion(env)]);
  // La tienda no necesita saber cuántas unidades exactas hay
  // ni los datos internos (código, costo, referencia, nota). El color sí se muestra.
  for (const p of productos) {
    for (const k of ["publicado", "codigo", "costo", "ref_marca", "nota"]) delete p[k];
    // Solo se avisa "últimas unidades" cuando de verdad quedan 3 o menos
    p.tallas = p.tallas.map(({ t, e, stock }) => (e === "disponible" && stock > 0 && stock <= 3 ? { t, e, q: stock } : { t, e }));
  }
  delete cfg.cupones; // los códigos de descuento nunca se publican
  return json({ productos, config: cfg }, 200, { "cache-control": "public, max-age=30" });
}

// Descuento por cantidad de prendas (sin tocar la base de datos)
const DESC_DESDE = 3, DESC_PCT = 10;
const descuentoDe = (bruto, unidades) => (unidades >= DESC_DESDE ? Math.round((bruto * DESC_PCT) / 100) : 0);

function costoEnvio(cfg, subtotal, ciudad) {
  if (esBogota(ciudad)) return 0;
  if (cfg.envioGratisDesde != null && subtotal > cfg.envioGratisDesde) return 0;
  return cfg.envio;
}

// El pedido guarda el nombre con su color ("Camiseta Hugo · Verde") para no confundir prendas iguales
const nombreColor = (p) => (p.color && !p.nombre.toLowerCase().includes(p.color.toLowerCase()) ? `${p.nombre} · ${p.color}` : p.nombre);

const MAX_PEDIDOS_HORA = 6; // por conexión

async function crearPedido(request, env, ctx) {
  await limitar(env.LIMITE_PEDIDOS, request, "Estás enviando pedidos muy seguido. Espera un minuto e intenta de nuevo.");
  const d = await cuerpo(request);
  // Campo trampa: las personas no lo ven; los robots lo llenan
  if (d.web) falla(400, "No pudimos procesar el pedido.");
  const ipHash = await sha256("sr|" + ipDe(request));
  const recientes = await env.DB.prepare("SELECT COUNT(*) AS n FROM pedidos WHERE ip_hash = ? AND creado > ?")
    .bind(ipHash, new Date(Date.now() - 3600 * 1000).toISOString().replace(/\.\d+Z$/, "Z")).first();
  if (recientes.n >= MAX_PEDIDOS_HORA) falla(429, "Ya recibimos varios pedidos desde esta conexión. Escríbenos por WhatsApp y te ayudamos.");
  const c = d.cliente || {};
  const cliente = {
    nombre: texto(c.nombre, 120), cedula: texto(c.cedula, 20).replace(/[^\dA-Za-z]/g, ""),
    correo: texto(c.correo, 160).toLowerCase(), celular: texto(c.celular, 20).replace(/[^\d+]/g, ""),
    ciudad: texto(c.ciudad, 80), direccion: texto(c.direccion, 200),
  };
  if (Object.values(cliente).some((v) => !v)) falla(400, "Completa todos los datos de entrega.");
  if (!/^\S+@\S+\.\S+$/.test(cliente.correo)) falla(400, "Revisa el correo.");
  if (cliente.celular.replace(/\D/g, "").length < 10) falla(400, "Revisa el celular (10 dígitos).");
  if (d.acepto !== true) falla(400, "Debes aceptar los términos y la autorización de datos.");

  const cfg = await configuracion(env);
  const pedidos = Array.isArray(d.items) ? d.items.slice(0, 30) : [];
  if (!pedidos.length) falla(400, "Tu carrito está vacío.");

  // Los precios y el estado de cada talla salen de la base, nunca de lo que envía el navegador
  const ids = [...new Set(pedidos.map((i) => entero(i.id)).filter((n) => n > 0))];
  if (!ids.length) falla(400, "Tu carrito está vacío.");
  const marcas = ids.map(() => "?").join(",");
  const [prods, tallas] = await env.DB.batch([
    env.DB.prepare(`SELECT id, codigo, nombre, marca, color, precio, costo FROM productos WHERE publicado = 1 AND id IN (${marcas})`).bind(...ids),
    env.DB.prepare(`SELECT producto_id, talla, estado FROM producto_tallas WHERE producto_id IN (${marcas})`).bind(...ids),
  ]);
  const P = new Map(prods.results.map((p) => [p.id, p]));
  const T = new Map(tallas.results.map((t) => [`${t.producto_id}|${t.talla}`, t.estado]));

  const items = [];
  for (const i of pedidos) {
    const p = P.get(entero(i.id));
    const talla = texto(i.talla, 20);
    const cant = entero(i.cant);
    if (!p) falla(409, "Uno de los productos ya no está disponible. Revisa tu carrito.");
    const estado = T.get(`${p.id}|${talla}`);
    if (!estado) falla(409, `La talla ${talla} de ${p.nombre} ya no está disponible.`);
    if (!(cant >= 1 && cant <= (cfg.maxUnidades || 10))) falla(400, "Revisa las cantidades.");
    items.push({ producto_id: p.id, codigo: p.codigo, marca: p.marca, nombre: nombreColor(p), talla, estado, precio: p.precio, costo: p.costo || null, cantidad: cant });
  }

  const bruto = items.reduce((s, i) => s + i.precio * i.cantidad, 0);
  const porVolumen = descuentoDe(bruto, items.reduce((s, i) => s + i.cantidad, 0));
  // Cupón (influencers): no se suma al descuento por 3 prendas, se aplica el que más le convenga al cliente
  let cupon = null;
  const codigoCupon = texto(d.cupon, 30).toUpperCase();
  if (codigoCupon) {
    cupon = (await leerCupones(env)).find((c) => c.activo && c.codigo === codigoCupon);
    if (!cupon) falla(400, "Ese cupón no existe o ya no está vigente.");
  }
  const porCupon = cupon ? Math.round((bruto * cupon.porcentaje) / 100) : 0;
  const usaCupon = cupon && porCupon >= porVolumen;
  const descuento = usaCupon ? porCupon : porVolumen;
  const subtotal = bruto - descuento; // el subtotal guardado ya trae el descuento aplicado
  const envio = costoEnvio(cfg, subtotal, cliente.ciudad);
  const regalo = d.regalo === true;
  const empaque = regalo ? EMPAQUE_REGALO : 0;
  const total = subtotal + envio + empaque;
  // Pago 50-50 (anticipo 50% y 50% contra entrega) o pago total
  const pagoTotal = d.modalidad === "total";
  const abono = pagoTotal ? total : Math.round((subtotal * cfg.abonoPorcentaje) / 100);
  const porcentaje = pagoTotal ? 100 : cfg.abonoPorcentaje;
  const direccionFinal = (usaCupon ? `[CUPÓN ${cupon.codigo} -${cupon.porcentaje}%] ` : "") + (regalo ? "[REGALO: empacar como regalo] " : "") + cliente.direccion;

  for (let intento = 0; intento < 5; intento++) {
    const ref = await siguienteRef(env);
    try {
      const fila = await env.DB.prepare(
        `INSERT INTO pedidos (ref, cliente_nombre, cliente_cedula, cliente_correo, cliente_celular, ciudad, direccion,
           subtotal, envio, abono, abono_porcentaje, total, acepto_terminos, ip_hash)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id`
      ).bind(ref, cliente.nombre, cliente.cedula, cliente.correo, cliente.celular, cliente.ciudad, direccionFinal,
        subtotal, envio, abono, porcentaje, total, ahora(), ipHash).first();
      await env.DB.batch([
        ...items.map((i) => env.DB.prepare(
          "INSERT INTO pedido_items (pedido_id, producto_id, codigo, marca, nombre, talla, estado, precio, cantidad, costo) VALUES (?,?,?,?,?,?,?,?,?,?)"
        ).bind(fila.id, i.producto_id, i.codigo || null, i.marca, i.nombre, i.talla, i.estado, i.precio, i.cantidad, i.costo)),
        env.DB.prepare("INSERT INTO pedido_historial (pedido_id, estado) VALUES (?, 'pendiente')").bind(fila.id),
      ]);
      ctx?.waitUntil(avisarPedido(env, { ref, cliente, cupon: usaCupon ? cupon : null, items, subtotal, descuento, envio, regalo, empaque, pagoTotal, abono, total }).catch((e) => console.error("correo", e)));
      return json({ ref, subtotal, descuento, envio, regalo, empaque, cupon: usaCupon ? { codigo: cupon.codigo, porcentaje: cupon.porcentaje } : null, modalidad: pagoTotal ? "total" : "50-50", abono, total, abonoPorcentaje: porcentaje, items }, 201);
    } catch (e) {
      if (!String(e.message).includes("UNIQUE")) throw e; // referencia repetida: probar otra
    }
  }
  falla(500, "No pudimos crear el pedido. Intenta de nuevo.");
}

/* ---------- Aviso por correo de pedido nuevo ----------
   Usa el envío de correo de Cloudflare (Email Routing). Funciona cuando en wrangler.jsonc
   existe el enlace "send_email" llamado CORREO; si no existe, no hace nada. */
const pesosTxt = (n) => "$" + Math.round(n).toLocaleString("es-CO");
const b64utf8 = (t) => btoa(String.fromCharCode(...new TextEncoder().encode(t)));

async function avisarPedido(env, p) {
  if (!env.CORREO || !env.CORREO_DESDE || !env.CORREO_PARA) return;
  const { EmailMessage } = await import("cloudflare:email");
  const lineas = p.items.map((i) => `- ${i.cantidad} x ${i.codigo ? `[${i.codigo}-${i.talla}] ` : ""}${i.marca} ${i.nombre} (talla ${i.talla}, ${i.estado}) ${pesosTxt(i.precio * i.cantidad)}`);
  const texto = [
    `Nuevo pedido ${p.ref}`, "",
    ...lineas, "",
    ...(p.descuento ? [`Descuento${p.cupon ? ` con cupón ${p.cupon.codigo} (${p.cupon.porcentaje}%)` : ` 3 prendas (${DESC_PCT}%)`}: -${pesosTxt(p.descuento)}`] : []),
    `Productos: ${pesosTxt(p.subtotal)}`, `Envío: ${p.envio ? pesosTxt(p.envio) : "Gratis"}`,
    ...(p.regalo ? [`Empaque de regalo: ${pesosTxt(p.empaque)}`] : []),
    `Modalidad: ${p.pagoTotal ? "PAGO TOTAL" : "Pago 50-50 (50% anticipo, 50% contra entrega)"}`,
    `Abono: ${pesosTxt(p.abono)}`, `Total: ${pesosTxt(p.total)}`, "",
    `Cliente: ${p.cliente.nombre} · Cédula ${p.cliente.cedula}`, `Celular: ${p.cliente.celular}`,
    `Correo: ${p.cliente.correo}`, `Dirección: ${p.cliente.direccion}, ${p.cliente.ciudad}`, "",
    "Ver en el panel: https://srselectshop.com/panel.html#pedidos",
  ].join("\r\n");
  const asunto = `Nuevo pedido ${p.ref} · ${pesosTxt(p.total)} · ${p.cliente.nombre}`;
  const raw = [
    `From: SR Select Shop <${env.CORREO_DESDE}>`, `To: ${env.CORREO_PARA}`,
    `Subject: =?UTF-8?B?${b64utf8(asunto)}?=`, `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${p.ref}.${Date.now()}@srselectshop.com>`, "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "",
    b64utf8(texto).replace(/.{76}/g, "$&\r\n"),
  ].join("\r\n");
  await env.CORREO.send(new EmailMessage(env.CORREO_DESDE, env.CORREO_PARA, raw));
}

/* ---------- Sesión del panel ---------- */
function leerCookie(request) {
  const c = request.headers.get("cookie") || "";
  const m = c.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return m ? m[1] : null;
}
function cookieSesion(url, token, maxAge) {
  const segura = url.protocol === "https:" ? "; Secure" : "";
  return `${COOKIE}=${token}; Path=/api/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${segura}`;
}
// "socio" se guarda como vendedor + socio = 1 (ver migración 0008)
const conRol = (u) => (u && u.socio && u.rol === "vendedor" ? { ...u, rol: "socio" } : u);
const rolBase = (rol) => (rol === "socio" ? ["vendedor", 1] : [rol, 0]);
const publicoUsuario = (u) => ({ id: u.id, usuario: u.usuario, nombre: u.nombre, rol: u.rol, debeCambiar: !!u.debe_cambiar });

async function sesionActual(request, env) {
  const token = leerCookie(request);
  if (!token) return null;
  return conRol(await env.DB.prepare(
    `SELECT u.* FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
     WHERE s.token_hash = ? AND s.expira > ? AND u.activo = 1`
  ).bind(await sha256(token), ahora()).first());
}

async function entrar(request, env, url) {
  await limitar(env.LIMITE_ENTRAR, request, "Demasiados intentos. Espera un minuto.");
  const d = await cuerpo(request);
  const usuario = texto(d.usuario, 60).toLowerCase();
  const clave = String(d.clave ?? "").slice(0, 200);
  if (!usuario || !clave) falla(400, "Escribe tu usuario y tu contraseña.");
  const u = conRol(await env.DB.prepare("SELECT * FROM usuarios WHERE usuario = ?").bind(usuario).first());
  const incorrecto = "Usuario o contraseña incorrectos.";
  if (!u) { await hashClave(clave, b64(aleatorio(16))); falla(401, incorrecto); } // mismo tiempo de respuesta
  if (u.bloqueado_hasta && u.bloqueado_hasta > ahora()) falla(429, "Demasiados intentos. Espera 15 minutos e intenta de nuevo.");
  const ok = igualSeguro(await hashClave(clave, u.clave_sal), u.clave_hash);
  if (!ok || !u.activo) {
    const intentos = u.intentos + 1;
    const bloqueo = intentos >= MAX_INTENTOS ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;
    await env.DB.prepare("UPDATE usuarios SET intentos = ?, bloqueado_hasta = ? WHERE id = ?")
      .bind(bloqueo ? 0 : intentos, bloqueo, u.id).run();
    falla(401, incorrecto);
  }
  const token = b64(aleatorio(32)).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" }[c]));
  await env.DB.batch([
    env.DB.prepare("UPDATE usuarios SET intentos = 0, bloqueado_hasta = NULL WHERE id = ?").bind(u.id),
    env.DB.prepare("DELETE FROM sesiones WHERE expira <= ?").bind(ahora()),
    env.DB.prepare("INSERT INTO sesiones (token_hash, usuario_id, expira) VALUES (?, ?, ?)")
      .bind(await sha256(token), u.id, new Date(Date.now() + SESION_DIAS * DIA).toISOString()),
  ]);
  return json({ usuario: publicoUsuario(u), permisos: PERMISOS[u.rol] }, 200,
    { "set-cookie": cookieSesion(url, token, SESION_DIAS * 86400) });
}

async function salir(request, env) {
  const token = leerCookie(request);
  if (token) await env.DB.prepare("DELETE FROM sesiones WHERE token_hash = ?").bind(await sha256(token)).run();
  return json({ ok: true }, 200, { "set-cookie": cookieSesion(new URL(request.url), "", 0) });
}

async function cambiarClave(request, env, yo) {
  const d = await cuerpo(request);
  const actual = await hashClave(String(d.actual ?? ""), yo.clave_sal);
  if (!igualSeguro(actual, yo.clave_hash)) falla(401, "La contraseña actual no es correcta.");
  validarClave(d.nueva);
  if (d.nueva === d.actual) falla(400, "La contraseña nueva debe ser distinta.");
  const { sal, hash } = await nuevaClave(d.nueva);
  const token = leerCookie(request);
  await env.DB.batch([
    env.DB.prepare("UPDATE usuarios SET clave_hash = ?, clave_sal = ?, debe_cambiar = 0 WHERE id = ?").bind(hash, sal, yo.id),
    // Cierra las demás sesiones abiertas de esta persona
    env.DB.prepare("DELETE FROM sesiones WHERE usuario_id = ? AND token_hash <> ?").bind(yo.id, await sha256(token)),
  ]);
  return json({ ok: true });
}

/* ---------- Pedidos (panel) ---------- */
async function listarPedidos(env, url) {
  const estado = url.searchParams.get("estado");
  const where = ESTADOS_PEDIDO.includes(estado) ? "WHERE p.estado = ?" : "";
  const stmt = env.DB.prepare(
    `SELECT p.*, COALESCE((SELECT SUM(valor) FROM pagos WHERE pedido_id = p.id), 0) AS pagado
     FROM pedidos p ${where} ORDER BY p.creado DESC LIMIT 500`
  );
  const pedidos = (await (where ? stmt.bind(estado) : stmt).all()).results;
  if (!pedidos.length) return json({ pedidos: [] });
  const { results: items } = await env.DB.prepare(
    `SELECT * FROM pedido_items WHERE pedido_id IN (${pedidos.map(() => "?").join(",")})`
  ).bind(...pedidos.map((p) => p.id)).all();
  for (const p of pedidos) p.items = items.filter((i) => i.pedido_id === p.id);
  return json({ pedidos });
}

async function verPedido(env, ref) {
  const p = await env.DB.prepare("SELECT * FROM pedidos WHERE ref = ?").bind(ref).first();
  if (!p) falla(404, "Pedido no encontrado.");
  const [items, historial, pagos] = await env.DB.batch([
    env.DB.prepare("SELECT * FROM pedido_items WHERE pedido_id = ?").bind(p.id),
    env.DB.prepare("SELECT h.estado, h.fecha, u.nombre AS quien FROM pedido_historial h LEFT JOIN usuarios u ON u.id = h.usuario_id WHERE h.pedido_id = ? ORDER BY h.id").bind(p.id),
    env.DB.prepare("SELECT * FROM pagos WHERE pedido_id = ? ORDER BY fecha, id").bind(p.id),
  ]);
  return json({ pedido: { ...p, items: items.results, historial: historial.results, pagos: pagos.results } });
}

async function editarPedido(request, env, yo, ref) {
  const d = await cuerpo(request);
  const p = await env.DB.prepare("SELECT id, estado, stock_descontado FROM pedidos WHERE ref = ?").bind(ref).first();
  if (!p) falla(404, "Pedido no encontrado.");
  const cambios = [], valores = [], extra = [];
  if (d.estado !== undefined) {
    if (!ESTADOS_PEDIDO.includes(d.estado)) falla(400, "Estado no válido.");
    if (d.estado === "cancelado" && yo.rol !== "dueno") falla(403, "Solo el Jefe puede cancelar pedidos.");
    if (d.estado !== p.estado) {
      cambios.push("estado = ?"); valores.push(d.estado);
      extra.push(env.DB.prepare("INSERT INTO pedido_historial (pedido_id, estado, usuario_id) VALUES (?,?,?)").bind(p.id, d.estado, yo.id));
      extra.push(...await movimientoStock(env, p, d.estado));
    }
  }
  // Anticipo con el que se queda el negocio al cancelar. Si el pedido se reactiva, vuelve a 0.
  const final = d.estado ?? p.estado;
  if (d.retenido !== undefined) {
    if (yo.rol !== "dueno") falla(403, "Solo el Jefe puede registrar el anticipo de un pedido cancelado.");
    if (final !== "cancelado") falla(400, "Solo aplica a pedidos cancelados.");
    const pagado = (await env.DB.prepare("SELECT COALESCE(SUM(valor),0) AS t FROM pagos WHERE pedido_id = ?").bind(p.id).first()).t;
    const retenido = entero(d.retenido);
    if (!(retenido >= 0 && retenido <= pagado)) falla(400, "El valor no puede ser mayor a lo que pagó el cliente.");
    cambios.push("anticipo_retenido = ?"); valores.push(retenido);
  } else if (final !== "cancelado" && p.estado === "cancelado") cambios.push("anticipo_retenido = 0");
  if (d.guia !== undefined) { cambios.push("guia = ?"); valores.push(texto(d.guia, 60) || null); }
  if (d.notas !== undefined) { cambios.push("notas = ?"); valores.push(texto(d.notas, 2000)); }
  if (!cambios.length) return verPedido(env, ref);
  await env.DB.batch([
    env.DB.prepare(`UPDATE pedidos SET ${cambios.join(", ")}, actualizado = ? WHERE id = ?`).bind(...valores, ahora(), p.id),
    ...extra,
  ]);
  return verPedido(env, ref);
}

// Borrar un pedido del todo (solo el Jefe). Devuelve las unidades al inventario si estaban descontadas.
async function borrarPedido(env, ref) {
  const p = await env.DB.prepare("SELECT id, estado, stock_descontado FROM pedidos WHERE ref = ?").bind(ref).first();
  if (!p) falla(404, "Pedido no encontrado.");
  const ops = p.stock_descontado ? await movimientoStock(env, p, "cancelado") : [];
  await env.DB.batch([
    ...ops,
    env.DB.prepare("DELETE FROM pedido_items WHERE pedido_id = ?").bind(p.id),
    env.DB.prepare("DELETE FROM pedido_historial WHERE pedido_id = ?").bind(p.id),
    env.DB.prepare("DELETE FROM pagos WHERE pedido_id = ?").bind(p.id),
    env.DB.prepare("DELETE FROM pedidos WHERE id = ?").bind(p.id),
  ]);
  return json({ ok: true });
}

/* ---------- Cupones de descuento (se guardan en la tabla de configuración, sin tabla nueva) ---------- */
async function leerCupones(env) {
  const r = await env.DB.prepare("SELECT valor FROM configuracion WHERE clave = 'cupones'").first();
  try { return r ? JSON.parse(r.valor) : []; } catch (e) { return []; }
}

async function validarCupon(request, env) {
  await limitar(env.LIMITE_ENTRAR, request, "Demasiados intentos. Espera un minuto.");
  const d = await cuerpo(request);
  const codigo = texto(d.codigo, 30).toUpperCase();
  const c = codigo && (await leerCupones(env)).find((x) => x.activo && x.codigo === codigo);
  if (!c) falla(404, "Ese cupón no existe o ya no está vigente.");
  return json({ ok: true, codigo: c.codigo, porcentaje: c.porcentaje });
}

async function listarCupones(env) {
  const lista = await leerCupones(env);
  const conUsos = await Promise.all(lista.map(async (c) => {
    const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM pedidos WHERE estado <> 'cancelado' AND direccion LIKE ?").bind(`[CUPÓN ${c.codigo} %`).first();
    return { ...c, usos: r.n };
  }));
  return json({ cupones: conUsos });
}

async function guardarCupones(request, env) {
  const d = await cuerpo(request);
  const lista = (Array.isArray(d.cupones) ? d.cupones : []).slice(0, 60).map((c) => ({
    codigo: texto(c.codigo, 20).toUpperCase().replace(/[^A-Z0-9_-]/g, ""),
    porcentaje: Math.round(Number(c.porcentaje)),
    activo: c.activo !== false,
  }));
  for (const c of lista) {
    if (c.codigo.length < 3) falla(400, "Cada código necesita al menos 3 letras o números (sin espacios).");
    if (!(c.porcentaje >= 1 && c.porcentaje <= 60)) falla(400, `El descuento de ${c.codigo} debe estar entre 1% y 60%.`);
  }
  if (new Set(lista.map((c) => c.codigo)).size !== lista.length) falla(400, "Hay códigos repetidos.");
  await env.DB.prepare(`INSERT INTO configuracion (clave, valor, actualizado) VALUES ('cupones', ?, ?)
    ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado = excluded.actualizado`).bind(JSON.stringify(lista), ahora()).run();
  return listarCupones(env);
}

// Unidades de entrega inmediata: se restan cuando el pedido pasa de "Esperando abono" a cualquier
// estado activo, y se devuelven si vuelve a "Esperando abono" o se cancela.
// Si una talla se queda sin unidades pasa a "Por encargo" en la tienda.
async function movimientoStock(env, p, nuevo) {
  const sinStock = ["pendiente", "cancelado"].includes(nuevo);
  if (sinStock === !p.stock_descontado) return [];
  const { results: items } = await env.DB.prepare(
    "SELECT producto_id, talla, SUM(cantidad) AS cant FROM pedido_items WHERE pedido_id = ? AND estado = 'disponible' AND producto_id IS NOT NULL GROUP BY producto_id, talla"
  ).bind(p.id).all();
  const ops = items.map((i) => sinStock
    ? env.DB.prepare("UPDATE producto_tallas SET stock = stock + ?, estado = 'disponible' WHERE producto_id = ? AND talla = ?").bind(i.cant, i.producto_id, i.talla)
    : env.DB.prepare(`UPDATE producto_tallas SET stock = MAX(stock - ?, 0),
        estado = CASE WHEN stock - ? <= 0 THEN 'encargo' ELSE estado END
        WHERE producto_id = ? AND talla = ? AND estado = 'disponible'`).bind(i.cant, i.cant, i.producto_id, i.talla));
  ops.push(env.DB.prepare("UPDATE pedidos SET stock_descontado = ? WHERE id = ?").bind(sinStock ? 0 : 1, p.id));
  return ops;
}

async function registrarPago(request, env, yo, ref) {
  const d = await cuerpo(request);
  const p = await env.DB.prepare("SELECT id FROM pedidos WHERE ref = ?").bind(ref).first();
  if (!p) falla(404, "Pedido no encontrado.");
  const valor = entero(d.valor);
  const tipo = ["abono", "saldo", "otro"].includes(d.tipo) ? d.tipo : falla(400, "Tipo de pago no válido.");
  if (!(valor > 0)) falla(400, "Escribe el valor recibido.");
  const fecha = esFecha(d.fecha) ? d.fecha : hoy();
  await env.DB.prepare("INSERT INTO pagos (pedido_id, tipo, valor, medio, fecha, usuario_id) VALUES (?,?,?,?,?,?)")
    .bind(p.id, tipo, valor, texto(d.medio, 60), fecha, yo.id).run();
  return verPedido(env, ref);
}

/* ---------- Códigos internos (HB001) ----------
   2 letras de la marca + número consecutivo por marca. Se asigna al crear el producto y no cambia. */
const PREFIJOS = {
  "hugo boss": "HB", "boss": "HB", "nike": "NK", "adidas": "AD", "michael kors": "MK", "karl lagerfeld": "KL",
  "coach": "CO", "nautica": "NA", "puma": "PU", "guess": "GU", "calvin klein": "CK", "tommy hilfiger": "TH",
  "under armour": "UA", "us polo": "UP", "u.s. polo assn.": "UP", "us polo assn": "UP", "apple": "AP", "samsung": "SA",
};
function prefijoMarca(marca) {
  const limpia = marca.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  if (PREFIJOS[limpia]) return PREFIJOS[limpia];
  const palabras = limpia.replace(/[^a-z ]/g, "").split(/\s+/).filter(Boolean);
  const p = palabras.length > 1 ? palabras[0][0] + palabras[1][0] : (palabras[0] || "xx").slice(0, 2);
  return p.padEnd(2, "X").toUpperCase();
}
async function ponerCodigo(env, id, marca) {
  const pre = prefijoMarca(marca);
  for (let intento = 0; intento < 5; intento++) {
    const { results } = await env.DB.prepare("SELECT codigo FROM productos WHERE codigo LIKE ?").bind(pre + "%").all();
    const max = results.reduce((m, r) => { const x = r.codigo.match(/^[A-Z]{2}(\d+)$/); return x ? Math.max(m, Number(x[1])) : m; }, 0);
    const codigo = pre + String(max + 1 + intento).padStart(3, "0");
    try { await env.DB.prepare("UPDATE productos SET codigo = ? WHERE id = ? AND codigo IS NULL").bind(codigo, id).run(); return codigo; }
    catch (e) { if (!String(e.message).includes("UNIQUE")) throw e; }
  }
}
async function asegurarCodigos(env) {
  const { results } = await env.DB.prepare("SELECT id, marca FROM productos WHERE codigo IS NULL ORDER BY id").all();
  for (const p of results) await ponerCodigo(env, p.id, p.marca);
}


/* ---------- Ventas externas (WhatsApp, Instagram, tienda) ---------- */
const CANALES = { whatsapp: "WhatsApp", instagram: "Instagram", tienda: "En persona", otro: "Otro" };
const ENVIO_ASUMIDO = 15000; // lo que cuesta un envío que se regala (envío gratis)
const RECARGO_TARJETA = 5;   // % que el cliente paga de más con tarjeta o link de pago
const medioGrupo = (m) => (/tarjeta|link|bold|volt/i.test(m || "") ? "Tarjeta / link de pago" : /efectivo/i.test(m || "") ? "Efectivo" : "Bancolombia / Bre-B");

// Registra una venta hecha fuera de la web: queda entregada, descuenta inventario y anota el pago
async function ventaExterna(request, env, yo) {
  const d = await cuerpo(request);
  const canal = CANALES[d.canal] ? d.canal : "otro";
  const medio = texto(d.medio, 60) || "Transferencia Bancolombia";
  const fecha = esFecha(d.fecha) ? d.fecha : hoy();
  const lineas = Array.isArray(d.items) ? d.items.slice(0, 30) : [];
  if (!lineas.length) falla(400, "Agrega al menos un producto.");

  const ids = [...new Set(lineas.map((l) => entero(l.producto_id)).filter((n) => n > 0))];
  const marcas = ids.map(() => "?").join(",");
  const [prods, tallas] = ids.length ? await env.DB.batch([
    env.DB.prepare(`SELECT id, codigo, nombre, marca, color, costo FROM productos WHERE id IN (${marcas})`).bind(...ids),
    env.DB.prepare(`SELECT producto_id, talla, estado, stock FROM producto_tallas WHERE producto_id IN (${marcas})`).bind(...ids),
  ]) : [{ results: [] }, { results: [] }];
  const P = new Map(prods.results.map((p) => [p.id, p]));
  const T = new Map(tallas.results.map((t) => [`${t.producto_id}|${t.talla}`, t]));

  const items = [];
  const pedido = new Map(); // unidades pedidas por talla, para revisar el inventario
  for (const l of lineas) {
    const cant = entero(l.cant), precio = entero(l.precio);
    if (!(cant >= 1 && cant <= 100)) falla(400, "Revisa las cantidades.");
    if (!(precio > 0)) falla(400, "Escribe el precio de venta de cada producto.");
    if (entero(l.producto_id) > 0) {
      const p = P.get(entero(l.producto_id)), talla = texto(l.talla, 20), t = T.get(`${entero(l.producto_id)}|${talla}`);
      if (!p || !t) falla(404, "Ese producto o talla ya no existe.");
      if (t.estado === "disponible") {
        const k = `${p.id}|${talla}`;
        pedido.set(k, (pedido.get(k) || 0) + cant);
        if (pedido.get(k) > t.stock) falla(409, `De ${p.nombre} talla ${talla} solo quedan ${t.stock} en el inventario.`);
      }
      items.push({ producto_id: p.id, codigo: p.codigo, marca: p.marca, nombre: nombreColor(p), talla, estado: t.estado, precio, costo: p.costo || null, cantidad: cant });
    } else {
      const nombre = texto(l.nombre, 120);
      if (!nombre) falla(400, "Escribe el nombre del producto que no está en el inventario.");
      items.push({ producto_id: null, codigo: null, marca: "", nombre, talla: texto(l.talla, 20) || "-", estado: "disponible", precio, costo: Math.max(0, entero(l.costo) || 0) || null, cantidad: cant });
    }
  }

  const subtotal = items.reduce((s, i) => s + i.precio * i.cantidad, 0);
  const pagoValor = medioGrupo(medio) === "Tarjeta / link de pago" ? Math.round(subtotal * (1 + RECARGO_TARJETA / 100)) : subtotal;
  const envioPagado = Math.max(0, entero(d.envioPagado) || 0);
  const cliente = texto(d.cliente, 120) || `Cliente ${CANALES[canal]}`;
  const momento = `${fecha}T17:00:00Z`;

  for (let intento = 0; intento < 5; intento++) {
    const ref = await siguienteRef(env);
    try {
      const fila = await env.DB.prepare(
        `INSERT INTO pedidos (ref, estado, cliente_nombre, cliente_cedula, cliente_correo, cliente_celular, ciudad, direccion,
           subtotal, envio, abono, abono_porcentaje, total, acepto_terminos, ip_hash, canal, creado, actualizado)
         VALUES (?, 'entregado', ?, '-', '-', '-', '-', ?, ?, 0, ?, 100, ?, ?, 'externa', ?, ?, ?) RETURNING id`
      ).bind(ref, cliente, `Venta por ${CANALES[canal]}`, subtotal, subtotal, subtotal, ahora(), canal, momento, ahora()).first();
      await env.DB.batch([
        ...items.map((i) => env.DB.prepare(
          "INSERT INTO pedido_items (pedido_id, producto_id, codigo, marca, nombre, talla, estado, precio, cantidad, costo) VALUES (?,?,?,?,?,?,?,?,?,?)"
        ).bind(fila.id, i.producto_id, i.codigo, i.marca, i.nombre, i.talla, i.estado, i.precio, i.cantidad, i.costo)),
        env.DB.prepare("INSERT INTO pedido_historial (pedido_id, estado, usuario_id, fecha) VALUES (?, 'entregado', ?, ?)").bind(fila.id, yo.id, momento),
        env.DB.prepare("INSERT INTO pagos (pedido_id, tipo, valor, medio, fecha, usuario_id) VALUES (?, 'saldo', ?, ?, ?, ?)").bind(fila.id, pagoValor, medio, fecha, yo.id),
        ...(envioPagado ? [env.DB.prepare("INSERT INTO gastos (fecha, concepto, valor, pedido_id, usuario_id) VALUES (?,?,?,?,?)").bind(fecha, `Envío de la venta ${ref}`, envioPagado, fila.id, yo.id)] : []),
      ]);
      // El inventario se descuenta después de guardar los productos de la venta
      await env.DB.batch(await movimientoStock(env, { id: fila.id, stock_descontado: 0 }, "entregado"));
      return json({ ok: true, ref, subtotal, pagado: pagoValor }, 201);
    } catch (e) {
      if (!String(e.message).includes("UNIQUE")) throw e;
    }
  }
  falla(500, "No pudimos registrar la venta. Intenta de nuevo.");
}

/* ---------- Utilidad: ventas cerradas (entregadas + externas) menos costos, envíos regalados y gastos ---------- */
// Número de pedido consecutivo: SR-101, SR-102... (el siguiente al más alto que exista; empieza en 101)
async function siguienteRef(env) {
  const f = await env.DB.prepare(
    "SELECT MAX(CAST(substr(ref, 4) AS INTEGER)) AS m FROM pedidos WHERE ref GLOB 'SR-[0-9]*' AND ref NOT GLOB 'SR-*[^0-9]*'"
  ).first();
  return `SR-${Math.max(100, (f && f.m) || 0) + 1}`;
}

const fechaEntrega = "date(datetime((SELECT MAX(h.fecha) FROM pedido_historial h WHERE h.pedido_id = p.id AND h.estado = 'entregado'), '-5 hours'))";

async function ventasCerradas(env, desde, hasta) {
  const { results } = await env.DB.prepare(
    `SELECT p.id, p.ref, p.canal, p.cliente_nombre, p.subtotal, p.envio, ${fechaEntrega} AS fecha,
            (SELECT GROUP_CONCAT(DISTINCT g.medio) FROM pagos g WHERE g.pedido_id = p.id) AS medios
     FROM pedidos p WHERE p.estado = 'entregado' AND ${fechaEntrega} BETWEEN ? AND ? ORDER BY fecha DESC, p.id DESC`
  ).bind(desde, hasta).all();
  if (!results.length) return [];
  const { results: items } = await env.DB.prepare(
    `SELECT pedido_id, codigo, marca, nombre, talla, precio, cantidad, costo FROM pedido_items WHERE pedido_id IN (${results.map(() => "?").join(",")})`
  ).bind(...results.map((r) => r.id)).all();
  const porPedido = new Map();
  for (const i of items) (porPedido.get(i.pedido_id) || porPedido.set(i.pedido_id, []).get(i.pedido_id)).push(i);
  const filas = [];
  for (const p of results) {
    const its = porPedido.get(p.id) || [];
    const bruto = its.reduce((s, i) => s + i.precio * i.cantidad, 0) || 1;
    for (const i of its) {
      const venta = Math.round((i.precio * i.cantidad * p.subtotal) / bruto); // reparte el descuento del pedido
      const costo = (i.costo || 0) * i.cantidad;
      filas.push({ fecha: p.fecha, ref: p.ref, canal: p.canal === "web" ? "Página web" : (CANALES[p.canal] || p.canal), cliente: p.cliente_nombre,
        producto: `${i.marca ? i.marca + " " : ""}${i.nombre}`, codigo: i.codigo ? `${i.codigo}-${i.talla}` : "", talla: i.talla, cantidad: i.cantidad,
        venta, costo, sinCosto: !i.costo, ganancia: venta - costo, medios: p.medios || "" });
    }
  }
  return filas;
}

async function gastosDe(env, desde, hasta) {
  const { results: manuales } = await env.DB.prepare("SELECT g.fecha, g.concepto, g.valor, p.ref FROM gastos g LEFT JOIN pedidos p ON p.id = g.pedido_id WHERE g.fecha BETWEEN ? AND ? ORDER BY g.fecha DESC, g.id DESC").bind(desde, hasta).all();
  const { results: gratis } = await env.DB.prepare(
    `SELECT p.ref, ${fechaEntrega} AS fecha FROM pedidos p WHERE p.estado = 'entregado' AND p.canal = 'web' AND p.envio = 0 AND ${fechaEntrega} BETWEEN ? AND ?`
  ).bind(desde, hasta).all();
  return [
    ...manuales.map((g) => ({ fecha: g.fecha, concepto: g.concepto, valor: g.valor, tipo: "Gasto", ref: g.ref || "" })),
    ...gratis.map((g) => ({ fecha: g.fecha, concepto: "Envío gratis asumido", valor: ENVIO_ASUMIDO, tipo: "Envío asumido", ref: g.ref })),
  ].sort((a, b) => b.fecha.localeCompare(a.fecha));
}

function resumenUtilidad(ventas, gastos) {
  const v = ventas.reduce((s, x) => s + x.venta, 0), c = ventas.reduce((s, x) => s + x.costo, 0);
  const g = gastos.filter((x) => x.tipo === "Gasto").reduce((s, x) => s + x.valor, 0);
  const e = gastos.filter((x) => x.tipo === "Envío asumido").reduce((s, x) => s + x.valor, 0);
  const bruta = v - c;
  return { ventas: v, costo: c, gananciaBruta: bruta, envios: e, gastos: g, utilidadNeta: bruta - e - g, margen: v ? Math.round(((bruta - e - g) / v) * 1000) / 10 : 0,
    unidades: ventas.reduce((s, x) => s + x.cantidad, 0), sinCosto: ventas.filter((x) => x.sinCosto).length };
}

// Dinero que entró en el periodo, por medio, separando ventas ya cerradas de abonos de pedidos que siguen en camino
async function dineroPorMedio(env, desde, hasta) {
  const { results } = await env.DB.prepare(
    "SELECT g.medio, g.valor, p.estado FROM pagos g JOIN pedidos p ON p.id = g.pedido_id WHERE g.fecha BETWEEN ? AND ? AND p.estado <> 'cancelado'"
  ).bind(desde, hasta).all();
  const t = {};
  for (const r of results) {
    const k = medioGrupo(r.medio);
    t[k] ||= { medio: k, ventasCerradas: 0, abonosPendientes: 0 };
    t[k][r.estado === "entregado" ? "ventasCerradas" : "abonosPendientes"] += r.valor;
  }
  return ["Bancolombia / Bre-B", "Efectivo", "Tarjeta / link de pago"].map((k) => t[k] || { medio: k, ventasCerradas: 0, abonosPendientes: 0 });
}

const fechaOk = (f, defecto) => (esFecha(f) ? f : defecto);
async function utilidadApi(env, url) {
  const desde = fechaOk(url.searchParams.get("desde"), hoy()), hasta = fechaOk(url.searchParams.get("hasta"), hoy());
  const [ventas, gastos, dinero] = await Promise.all([ventasCerradas(env, desde, hasta), gastosDe(env, desde, hasta), dineroPorMedio(env, desde, hasta)]);
  return json({ desde, hasta, resumen: resumenUtilidad(ventas, gastos), ventas, gastos, dinero, envioAsumido: ENVIO_ASUMIDO });
}

/* ---------- Reportes para Google Sheets (mismo enlace con clave del inventario) ---------- */
const csv = (filas) => filas.map((f) => f.map((v) => { const s = String(v ?? ""); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join("\r\n");
const sumaDias = (f, n) => { const d = new Date(`${f}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

async function reporteCsv(env, url) {
  const clave = url.searchParams.get("clave") || "";
  if (!env.INVENTARIO_CLAVE || clave.length !== env.INVENTARIO_CLAVE.length || (await sha256(clave)) !== (await sha256(env.INVENTARIO_CLAVE))) falla(403, "Clave no válida.");
  const tipo = url.searchParams.get("tipo") || "ventas";
  const h = hoy(), mes = h.slice(0, 7), inicioMes = `${mes}-01`, ultimo = new Date(Date.UTC(+h.slice(0, 4), +h.slice(5, 7), 0)).getUTCDate();
  const q = Number(h.slice(8)) <= 15 ? [inicioMes, `${mes}-15`] : [`${mes}-16`, `${mes}-${ultimo}`];
  const mesAnt = sumaDias(inicioMes, -1).slice(0, 7);
  let filas;
  if (tipo === "ventas") {
    const v = await ventasCerradas(env, "2000-01-01", "2999-12-31");
    filas = [["Fecha de entrega", "Pedido", "Canal", "Cliente", "Producto", "Código y talla", "Cantidad", "Venta", "Costo", "Ganancia", "Medio de pago"],
      ...v.map((x) => [x.fecha, x.ref, x.canal, x.cliente, x.producto, x.codigo, x.cantidad, x.venta, x.costo, x.ganancia, x.medios])];
  } else if (tipo === "gastos") {
    const g = await gastosDe(env, "2000-01-01", "2999-12-31");
    filas = [["Fecha", "Tipo", "Concepto", "Pedido", "Valor"], ...g.map((x) => [x.fecha, x.tipo, x.concepto, x.ref, x.valor])];
  } else {
    const periodos = [["Hoy", h, h], ["Esta quincena", q[0], q[1]], ["Este mes", inicioMes, `${mes}-${ultimo}`], ["Mes anterior", `${mesAnt}-01`, `${mesAnt}-31`]];
    filas = [["Periodo", "Ventas", "Costo de lo vendido", "Ganancia bruta", "Envíos gratis asumidos", "Otros gastos", "Utilidad neta", "Margen neto %", "Unidades vendidas"]];
    for (const [nombre, d, a] of periodos) {
      const [v, g] = await Promise.all([ventasCerradas(env, d, a), gastosDe(env, d, a)]);
      const r = resumenUtilidad(v, g);
      filas.push([nombre, r.ventas, r.costo, r.gananciaBruta, r.envios, r.gastos, r.utilidadNeta, r.margen, r.unidades]);
    }
    const din = await dineroPorMedio(env, inicioMes, `${mes}-${ultimo}`);
    filas.push([], ["Dinero que entró este mes", "Ventas ya entregadas", "Abonos de pedidos por entregar", "Total en la cuenta"]);
    for (const x of din) filas.push([x.medio, x.ventasCerradas, x.abonosPendientes, x.ventasCerradas + x.abonosPendientes]);
  }
  return new Response(csv(filas), { headers: { "content-type": "text/csv; charset=utf-8", "cache-control": "no-store" } });
}

/* ---------- Inventario para Google Sheets ----------
   Una fila por talla. Sheets lo lee con =IMPORTDATA("https://srselectshop.com/api/inventario.csv?clave=...") */
async function inventarioCsv(env, url) {
  const clave = url.searchParams.get("clave") || "";
  if (!env.INVENTARIO_CLAVE || clave.length !== env.INVENTARIO_CLAVE.length || (await sha256(clave)) !== (await sha256(env.INVENTARIO_CLAVE))) falla(403, "Clave no válida.");
  await asegurarCodigos(env);
  const productos = (await cargarProductos(env, false)).sort((a, b) => (a.codigo || "").localeCompare(b.codigo || ""));
  const ESTADO = { disponible: "En Colombia", encargo: "Por encargo", pronto: "Llega pronto" };
  const filas = [["Código", "Código y talla", "Producto", "Marca", "Categoría", "Color", "Para", "Talla", "Disponibilidad",
    "Unidades en Colombia", "Precio", "Costo", "Ganancia por unidad", "Valor en precio", "Valor en costo", "Ref. etiqueta", "Nota interna", "En la tienda"]];
  for (const p of productos) for (const t of p.tallas) {
    const uds = t.e === "disponible" ? t.stock : 0;
    filas.push([p.codigo, `${p.codigo}-${t.t}`, p.nombre, p.marca, p.categoria, p.color, p.genero, t.t, ESTADO[t.e] || t.e,
      uds, p.precio, p.costo || "", p.costo ? p.precio - p.costo : "", uds * p.precio, p.costo ? uds * p.costo : "",
      p.ref_marca, p.nota, p.publicado ? "Sí" : "Oculto"]);
  }
  const celda = (v) => { const s = String(v ?? ""); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const csv = filas.map((f) => f.map(celda).join(",")).join("\r\n");
  return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
}

/* ---------- Productos (panel) ---------- */
async function listarProductosPanel(env) {
  await asegurarCodigos(env);
  return json({ productos: await cargarProductos(env, false) });
}

function leerProducto(d) {
  const p = {
    nombre: texto(d.nombre, 120), marca: texto(d.marca, 60), categoria: texto(d.categoria, 60),
    genero: GENEROS.includes(d.genero) ? d.genero : falla(400, "Elige para quién es (mujer, hombre o unisex)."),
    precio: entero(d.precio), descripcion: texto(d.descripcion, 2000),
    color: texto(d.color, 40), ref_marca: texto(d.ref_marca, 60), nota: texto(d.nota, 500), costo: Math.max(0, entero(d.costo) || 0),
    destacado: d.destacado ? 1 : 0, publicado: d.publicado === false ? 0 : 1,
  };
  if (!p.nombre || !p.marca || !p.categoria) falla(400, "Completa nombre, marca y categoría.");
  if (!(p.precio > 0)) falla(400, "Escribe el precio.");
  const tallas = (Array.isArray(d.tallas) ? d.tallas : []).slice(0, 40).map((t) => ({
    t: texto(t.t, 20), e: ESTADOS_TALLA.includes(t.e) ? t.e : "encargo", stock: Math.max(0, entero(t.stock) || 0),
  })).filter((t) => t.t);
  if (!tallas.length) falla(400, "Escribe al menos una talla (por ejemplo Única).");
  if (new Set(tallas.map((t) => t.t.toLowerCase())).size !== tallas.length) falla(400, "Hay tallas repetidas.");
  const fotos = (Array.isArray(d.fotos) ? d.fotos : []).slice(0, 12).map((f) => texto(f, 500))
    .filter((f) => /^(https:\/\/|\/|assets\/)/.test(f));
  return { p, tallas, fotos };
}

// Marcas y categorías con una sola forma de escribirse. Si llega "hugo boss" o "camiseta", se guarda "Hugo Boss" / "Camisetas".
// (Misma lista en js/config.js y js/panel.js para las sugerencias.)
const MARCAS_BASE = ["Nike", "Adidas", "Michael Kors", "Karl Lagerfeld", "Coach", "Nautica", "Hugo Boss", "Calvin Klein", "Puma", "Guess", "Tommy Hilfiger", "Under Armour", "U.S. Polo Assn."];
const CATEGORIAS_BASE = ["Camisetas", "Polos", "Camisas", "Blusas", "Buzos", "Chaquetas", "Pantalones", "Jeans", "Shorts", "Sudaderas", "Vestidos", "Ropa interior", "Medias", "Tenis", "Zapatos", "Sandalias", "Gorras", "Bolsos", "Billeteras", "Cinturones", "Relojes", "Gafas", "Perfumes", "Accesorios", "Tecnología"];
const claveTexto = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, "")
  .split(" ").filter(Boolean).map((w) => (w.length > 3 ? w.replace(/(es|s|e)$/, "") : w)).join(" ");
async function unificar(env, campo, base, valor) {
  const k = claveTexto(valor);
  const enBase = base.find((x) => claveTexto(x) === k);
  if (enBase || !k) return enBase || valor;
  const { results } = await env.DB.prepare(`SELECT ${campo} AS v FROM productos GROUP BY ${campo} ORDER BY COUNT(*) DESC`).all();
  return results.find((r) => claveTexto(r.v) === k)?.v || valor[0].toUpperCase() + valor.slice(1);
}

async function guardarProducto(request, env, id) {
  const { p, tallas, fotos } = leerProducto(await cuerpo(request));
  p.marca = await unificar(env, "marca", MARCAS_BASE, p.marca);
  p.categoria = await unificar(env, "categoria", CATEGORIAS_BASE, p.categoria);
  if (id === null) {
    const fila = await env.DB.prepare(
      "INSERT INTO productos (nombre, marca, genero, categoria, precio, descripcion, destacado, publicado, color, ref_marca, nota, costo) VALUES (?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id"
    ).bind(p.nombre, p.marca, p.genero, p.categoria, p.precio, p.descripcion, p.destacado, p.publicado, p.color, p.ref_marca, p.nota, p.costo).first();
    id = fila.id;
    await ponerCodigo(env, id, p.marca);
  } else {
    const r = await env.DB.prepare(
      "UPDATE productos SET nombre=?, marca=?, genero=?, categoria=?, precio=?, descripcion=?, destacado=?, publicado=?, color=?, ref_marca=?, nota=?, costo=?, actualizado=? WHERE id=?"
    ).bind(p.nombre, p.marca, p.genero, p.categoria, p.precio, p.descripcion, p.destacado, p.publicado, p.color, p.ref_marca, p.nota, p.costo, ahora(), id).run();
    if (!r.meta.changes) falla(404, "Producto no encontrado.");
  }
  await env.DB.batch([
    env.DB.prepare("DELETE FROM producto_tallas WHERE producto_id = ?").bind(id),
    env.DB.prepare("DELETE FROM producto_fotos WHERE producto_id = ?").bind(id),
    ...tallas.map((t, i) => env.DB.prepare("INSERT INTO producto_tallas (producto_id, talla, estado, stock, orden) VALUES (?,?,?,?,?)")
      .bind(id, t.t, t.e, t.stock, i)),
    ...fotos.map((f, i) => env.DB.prepare("INSERT INTO producto_fotos (producto_id, url, orden) VALUES (?,?,?)").bind(id, f, i)),
  ]);
  const todos = await cargarProductos(env, false);
  return json({ producto: todos.find((x) => x.id === id) }, 201);
}

// No se borra: se oculta de la tienda para no perder el historial de pedidos
async function ocultarProducto(env, id) {
  const r = await env.DB.prepare("UPDATE productos SET publicado = 0, actualizado = ? WHERE id = ?").bind(ahora(), id).run();
  if (!r.meta.changes) falla(404, "Producto no encontrado.");
  return json({ ok: true });
}

// Borrar un producto del todo (solo el Jefe). Los pedidos viejos conservan el nombre y el precio.
async function borrarProducto(env, id) {
  const { results: fotos } = await env.DB.prepare("SELECT url FROM producto_fotos WHERE producto_id = ?").bind(id).all();
  const [, , , r] = await env.DB.batch([
    env.DB.prepare("UPDATE pedido_items SET producto_id = NULL WHERE producto_id = ?").bind(id),
    env.DB.prepare("DELETE FROM producto_tallas WHERE producto_id = ?").bind(id),
    env.DB.prepare("DELETE FROM producto_fotos WHERE producto_id = ?").bind(id),
    env.DB.prepare("DELETE FROM productos WHERE id = ?").bind(id),
  ]);
  if (!r.meta.changes) falla(404, "Producto no encontrado.");
  for (const f of fotos) if (f.url.startsWith("/fotos/")) { try { await env.FOTOS.delete(f.url.slice(7)); } catch (e) {} }
  return json({ ok: true });
}

/* ---------- Fotos (R2) ---------- */
const TIPOS_FOTO = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const TIPOS_VIDEO = { "video/mp4": "mp4", "video/quicktime": "mov" };
const MAX_FOTO = 6 * 1024 * 1024;
const MAX_VIDEO = 90 * 1024 * 1024;

async function subirFoto(request, env, video = false) {
  const TIPOS = video ? { ...TIPOS_FOTO, ...TIPOS_VIDEO } : TIPOS_FOTO;
  const max = video ? MAX_VIDEO : MAX_FOTO;
  const pesado = `El archivo es muy pesado (máximo ${max / 1024 / 1024} MB).`;
  const tipo = (request.headers.get("content-type") || "").split(";")[0].trim();
  if (!TIPOS[tipo]) falla(415, video ? "El archivo debe ser foto (JPG, PNG, WebP) o video (MP4, MOV)." : "La foto debe ser JPG, PNG o WebP.");
  if (Number(request.headers.get("content-length") || 0) > max) falla(413, pesado);
  const datos = await request.arrayBuffer();
  if (!datos.byteLength) falla(400, "No llegó el archivo.");
  if (datos.byteLength > max) falla(413, pesado);
  const id = [...aleatorio(8)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const clave = `${Date.now().toString(36)}-${id}.${TIPOS[tipo]}`;
  await env.FOTOS.put(clave, datos, { httpMetadata: { contentType: tipo, cacheControl: "public, max-age=31536000, immutable" } });
  return json({ url: `/fotos/${clave}` }, 201);
}

// Sirve fotos y videos guardados en R2. Los videos se piden por partes (Range), sobre todo en iPhone.
async function servirFoto(request, env, clave) {
  if (!/^[a-z0-9]+-[a-f0-9]{16}\.(jpg|png|webp|mp4|mov)$/.test(clave)) return new Response("No encontrado", { status: 404 });
  const rango = request.headers.has("range");
  const obj = await env.FOTOS.get(clave, { onlyIf: request.headers, range: rango ? request.headers : undefined });
  if (!obj) return new Response("No encontrado", { status: 404 });
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("etag", obj.httpEtag);
  headers.set("accept-ranges", "bytes");
  if (!("body" in obj) || !obj.body) return new Response(null, { status: 304, headers });
  if (rango && obj.range) {
    const inicio = obj.range.offset ?? 0;
    const largo = obj.range.length ?? obj.size - inicio;
    headers.set("content-range", `bytes ${inicio}-${inicio + largo - 1}/${obj.size}`);
    headers.set("content-length", String(largo));
    return new Response(obj.body, { status: 206, headers });
  }
  headers.set("content-length", String(obj.size));
  return new Response(obj.body, { headers });
}

/* ---------- Portada, campañas y anuncios (panel, solo dueño) ---------- */
const CONFIG_EDITABLE = ["anuncios", "hero", "campanas", "favoritos", "videos"];
const CAMPOS_ARCHIVO = new Set(["imagen", "video"]);

// Limpia lo que llega del panel: solo texto corto, números, listas y objetos simples
function limpiarConfig(v, campo = "", nivel = 0) {
  if (nivel > 5) falla(400, "Datos no válidos.");
  if (typeof v === "string") {
    const t = v.trim().slice(0, 300);
    if (CAMPOS_ARCHIVO.has(campo)) return /^(\/fotos\/|assets\/|https:\/\/)[^"'<>\s]*$/.test(t) ? t : "";
    return t;
  }
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (typeof v === "boolean" || v === null) return v;
  if (Array.isArray(v)) return v.slice(0, 30).map((x) => limpiarConfig(x, campo, nivel + 1));
  if (typeof v === "object") {
    return Object.fromEntries(Object.entries(v).slice(0, 30)
      .filter(([k]) => /^[a-zA-Z]{1,30}$/.test(k))
      .map(([k, x]) => [k, limpiarConfig(x, k, nivel + 1)]));
  }
  return "";
}

async function guardarConfig(request, env, clave) {
  if (!CONFIG_EDITABLE.includes(clave)) falla(404, "No encontrado.");
  const d = await cuerpo(request);
  const valor = JSON.stringify(limpiarConfig(d.valor, clave));
  if (valor.length > 40000) falla(413, "Demasiado contenido.");
  await env.DB.prepare(`INSERT INTO configuracion (clave, valor, actualizado) VALUES (?, ?, ?)
    ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado = excluded.actualizado`).bind(clave, valor, ahora()).run();
  return json({ ok: true, valor: JSON.parse(valor) });
}

/* ---------- Finanzas (panel, solo dueño) ---------- */
async function finanzas(env, url) {
  const mes = /^\d{4}-\d{2}$/.test(url.searchParams.get("mes") || "") ? url.searchParams.get("mes") : hoy().slice(0, 7);
  const desde = `${mes}-01`, hasta = `${mes}-31`;
  const [ventas, pagos, gastos, porCobrar, retenidos] = await env.DB.batch([
    env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(total),0) AS total FROM pedidos WHERE estado NOT IN ('pendiente','cancelado') AND substr(creado,1,7) = ?").bind(mes),
    env.DB.prepare("SELECT g.*, p.ref, (p.estado = 'cancelado') AS anulado, p.anticipo_retenido AS retenido FROM pagos g JOIN pedidos p ON p.id = g.pedido_id WHERE g.fecha BETWEEN ? AND ? ORDER BY g.fecha DESC, g.id DESC").bind(desde, hasta),
    env.DB.prepare("SELECT g.*, p.ref FROM gastos g LEFT JOIN pedidos p ON p.id = g.pedido_id WHERE g.fecha BETWEEN ? AND ? ORDER BY g.fecha DESC, g.id DESC").bind(desde, hasta),
    env.DB.prepare(`SELECT COALESCE(SUM(p.total - COALESCE((SELECT SUM(valor) FROM pagos WHERE pedido_id = p.id),0)),0) AS saldo
                    FROM pedidos p WHERE p.estado NOT IN ('pendiente','cancelado','entregado')`),
    // Anticipos de pedidos cancelados con los que se quedó el negocio, según el mes en que se canceló
    env.DB.prepare(`SELECT p.anticipo_retenido AS valor,
                      substr(datetime((SELECT MAX(h.fecha) FROM pedido_historial h WHERE h.pedido_id = p.id AND h.estado = 'cancelado'), '-5 hours'),1,7) AS mes
                    FROM pedidos p WHERE p.estado = 'cancelado' AND p.anticipo_retenido > 0`),
  ]);
  const suma = (l) => l.reduce((s, x) => s + x.valor, 0);
  return json({
    mes,
    ventas: ventas.results[0],
    recibido: suma(pagos.results.filter((x) => !x.anulado)), // los pagos de pedidos cancelados no cuentan
    gastado: suma(gastos.results),
    porCobrar: porCobrar.results[0].saldo,
    retenido: { mes: suma(retenidos.results.filter((x) => x.mes === mes)), n: retenidos.results.filter((x) => x.mes === mes).length, total: suma(retenidos.results) },
    pagos: pagos.results,
    gastos: gastos.results,
  });
}

async function crearGasto(request, env, yo) {
  const d = await cuerpo(request);
  const concepto = texto(d.concepto, 200);
  const valor = entero(d.valor);
  if (!concepto) falla(400, "Escribe en qué se gastó.");
  if (!(valor > 0)) falla(400, "Escribe el valor del gasto.");
  let pedidoId = null;
  if (d.ref) {
    const p = await env.DB.prepare("SELECT id FROM pedidos WHERE ref = ?").bind(texto(d.ref, 30)).first();
    if (!p) falla(404, "No existe ese número de pedido.");
    pedidoId = p.id;
  }
  const g = await env.DB.prepare("INSERT INTO gastos (fecha, concepto, valor, pedido_id, usuario_id) VALUES (?,?,?,?,?) RETURNING *")
    .bind(esFecha(d.fecha) ? d.fecha : hoy(), concepto, valor, pedidoId, yo.id).first();
  return json({ gasto: g }, 201);
}

async function borrarGasto(env, id) {
  const r = await env.DB.prepare("DELETE FROM gastos WHERE id = ?").bind(id).run();
  if (!r.meta.changes) falla(404, "Gasto no encontrado.");
  return json({ ok: true });
}

/* ---------- Equipo (panel, solo dueño) ---------- */
async function listarEquipo(env) {
  const { results } = await env.DB.prepare("SELECT id, usuario, nombre, rol, socio, activo, debe_cambiar, creado FROM usuarios ORDER BY id").all();
  return json({ equipo: results.map(conRol).map(({ socio, ...u }) => ({ ...u, activo: !!u.activo, debe_cambiar: !!u.debe_cambiar })) });
}

// La persona nueva entra con una contraseña temporal y el sistema le pide cambiarla
async function crearPersona(request, env) {
  const d = await cuerpo(request);
  const nombre = texto(d.nombre, 80);
  const usuario = texto(d.usuario, 30).toLowerCase();
  if (!nombre) falla(400, "Escribe el nombre.");
  if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) falla(400, "El usuario debe tener de 3 a 30 letras o números, sin espacios.");
  if (!Object.hasOwn(PERMISOS, d.rol)) falla(400, "Rol no válido.");
  validarClave(d.clave);
  const { sal, hash } = await nuevaClave(d.clave);
  try {
    await env.DB.prepare("INSERT INTO usuarios (usuario, nombre, rol, socio, clave_hash, clave_sal, debe_cambiar) VALUES (?,?,?,?,?,?,1)")
      .bind(usuario, nombre, ...rolBase(d.rol), hash, sal).run();
  } catch (e) {
    if (String(e.message).includes("UNIQUE")) falla(409, "Ese usuario ya existe.");
    throw e;
  }
  return listarEquipo(env);
}

async function editarPersona(request, env, yo, id) {
  const d = await cuerpo(request);
  if (id === yo.id && (d.rol !== undefined || d.activo !== undefined)) falla(400, "No puedes cambiar tu propio rol ni quitarte el acceso.");
  const u = await env.DB.prepare("SELECT id FROM usuarios WHERE id = ?").bind(id).first();
  if (!u) falla(404, "Persona no encontrada.");
  const ops = [];
  if (d.rol !== undefined) {
    if (!Object.hasOwn(PERMISOS, d.rol)) falla(400, "Rol no válido.");
    ops.push(env.DB.prepare("UPDATE usuarios SET rol = ?, socio = ? WHERE id = ?").bind(...rolBase(d.rol), id));
  }
  if (d.activo !== undefined) {
    ops.push(env.DB.prepare("UPDATE usuarios SET activo = ? WHERE id = ?").bind(d.activo ? 1 : 0, id));
    if (!d.activo) ops.push(env.DB.prepare("DELETE FROM sesiones WHERE usuario_id = ?").bind(id));
  }
  if (d.clave !== undefined) { // restablecer contraseña: la persona deberá cambiarla al entrar
    validarClave(d.clave);
    const { sal, hash } = await nuevaClave(d.clave);
    ops.push(env.DB.prepare("UPDATE usuarios SET clave_hash = ?, clave_sal = ?, debe_cambiar = 1, intentos = 0, bloqueado_hasta = NULL WHERE id = ?").bind(hash, sal, id));
    ops.push(env.DB.prepare("DELETE FROM sesiones WHERE usuario_id = ?").bind(id));
  }
  if (ops.length) await env.DB.batch(ops);
  return listarEquipo(env);
}
