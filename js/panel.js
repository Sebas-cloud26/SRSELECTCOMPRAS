/* =========================================================
   SR SELECT SHOP · PANEL DEL EQUIPO
   Trabaja con la base de datos a través de /api/panel/...
   El servidor revisa la sesión y los permisos de cada rol.
   ========================================================= */
(function () {
  "use strict";
  const C = window.SR_CONFIG;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const app = $("#app");

  const pesos = (n) => "$" + Math.round(n || 0).toLocaleString("es-CO");
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const numero = (v) => Number(String(v ?? "").replace(/\D/g, "")) || 0;
  const hoy = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
  const fechaCorta = (f) => new Date(f.length === 10 ? f + "T12:00:00" : f)
    .toLocaleDateString("es-CO", { day: "numeric", month: "short", timeZone: "America/Bogota" });
  const fechaHora = (f) => new Date(f).toLocaleString("es-CO", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" });

  function aviso(txt) {
    const a = $("#aviso");
    a.textContent = txt;
    a.classList.add("ver");
    clearTimeout(aviso.t);
    aviso.t = setTimeout(() => a.classList.remove("ver"), 2800);
  }

  /* ---------- Conexión con el servidor ---------- */
  async function api(ruta, metodo = "GET", datos) {
    const op = { method: metodo, headers: {}, credentials: "same-origin" };
    if (datos !== undefined) { op.headers["content-type"] = "application/json"; op.body = JSON.stringify(datos); }
    let r;
    try { r = await fetch("/api/panel/" + ruta, op); }
    catch (e) { throw new Error("Sin conexión. Revisa tu internet e intenta de nuevo."); }
    const res = await r.json().catch(() => ({}));
    if (r.status === 401 && ruta !== "entrar" && ruta !== "clave") { sesion = null; render(); }
    if (!r.ok) throw new Error(res.error || "Ocurrió un error. Intenta de nuevo.");
    return res;
  }

  /* ---------- Roles y secciones ---------- */
  const ROLES = { dueno: "Dueño", socio: "Socio", vendedor: "Ventas", bodega: "Bodega" };
  const SECCIONES = {
    resumen: { nombre: "Resumen", permiso: "productos", icono: '<path d="M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-4H4zM14 4v4h6V4z"/>' },
    pedidos: { nombre: "Pedidos", permiso: "pedidos", icono: '<path d="M6 7h12l-1 13H7L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/>' },
    inventario: { nombre: "Inventario", permiso: "productos", icono: '<path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7"/><path d="M12 11v10"/>' },
    portada: { nombre: "Portada y campañas", permiso: "portada:ver", icono: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 15l5-5 4 4 3-3 6 6"/>' },
    cupones: { nombre: "Cupones", permiso: "portada:ver", icono: '<path d="M3 9a2 2 0 0 0 0 6v3h18v-3a2 2 0 0 1 0-6V6H3z"/><path d="M14 6v12" stroke-dasharray="2 2"/>' },
    utilidad: { nombre: "Utilidad", permiso: "finanzas", icono: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>' },
    finanzas: { nombre: "Finanzas", permiso: "finanzas", icono: '<path d="M12 3v18"/><path d="M17 7H9.5a3 3 0 0 0 0 6h5a3 3 0 0 1 0 6H6"/>' },
    equipo: { nombre: "Equipo y roles", permiso: "equipo:ver", icono: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>' },
  };
  const QUE_VE = { dueno: "Todo (incluye portada, finanzas y equipo)", socio: "Ve todo. Registra ventas, pagos y gastos; no cancela, no borra ni cambia portada, cupones o equipo", vendedor: "Resumen, pedidos e inventario", bodega: "Resumen e inventario" };

  const ESTADOS = [
    { id: "pendiente", nombre: "Esperando abono", tono: "pendiente" },
    { id: "abonado", nombre: "Abono recibido", tono: "abonado" },
    { id: "comprado", nombre: "Comprado en USA", tono: "comprado" },
    { id: "camino", nombre: "En camino a Colombia", tono: "camino" },
    { id: "listo", nombre: "Saldo pagado, listo para despacho", tono: "listo" },
    { id: "entregado", nombre: "Entregado", tono: "entregado" },
    { id: "cancelado", nombre: "Cancelado", tono: "cancelado" },
  ];
  const estadoPor = (id) => ESTADOS.find((e) => e.id === id) || ESTADOS[0];
  const etiqueta = (estado) => { const e = estadoPor(estado); return `<span class="eti-est eti-est--${e.tono}">${esc(e.nombre)}</span>`; };
  const ESTADO_TALLA = { disponible: "Entrega inmediata", pronto: "Llega pronto", encargo: "Por encargo" };
  const ESTADO_TALLA_PANEL = { disponible: "En Colombia", encargo: "Por encargo", pronto: "Llega pronto" };
  const TALLAS_RAPIDAS = ["Única", "XS", "S", "M", "L", "XL", "XXL"];

  let sesion = null;      // { usuario, permisos }
  let D = {};              // datos cargados del servidor por sección
  const puede = (p) => sesion?.permisos.includes(p);
  const esJefe = () => sesion?.usuario.rol === "dueno";
  const secciones = () => Object.keys(SECCIONES).filter((s) => puede(SECCIONES[s].permiso));

  /* ---------- Inicio de sesión ---------- */
  function vLogin() {
    return `<main class="login">
      <form class="login__caja" id="formLogin" novalidate>
        <img src="assets/logo-mark.png" alt="" width="72" height="57" class="login__logo">
        <h1 class="login__tit">Panel del equipo</h1>
        <p class="login__sub">${esc(C.nombre)}</p>
        <div class="campo"><label for="usuario">Usuario</label><input id="usuario" autocomplete="username" autocapitalize="none" spellcheck="false" required></div>
        <div class="campo"><label for="clave">Contraseña</label>
          <div class="clave"><input id="clave" type="password" autocomplete="current-password" required>
          <button type="button" class="clave__ver" data-ver="clave" aria-label="Mostrar contraseña">Ver</button></div></div>
        <p class="error" id="errLogin" hidden></p>
        <button class="btn btn--negro btn--ancho" type="submit">Ingresar</button>
        <a class="login__volver" href="index.html">← Volver a la tienda</a>
      </form>
    </main>`;
  }

  function enlazarVer() {
    $$("[data-ver]").forEach((b) => b.addEventListener("click", () => {
      const c = $("#" + b.dataset.ver);
      const ver = c.type === "password";
      c.type = ver ? "text" : "password";
      b.textContent = ver ? "Ocultar" : "Ver";
    }));
  }

  // Envía un formulario: bloquea el botón mientras espera y muestra el error si lo hay
  async function enviando(form, errSel, tarea) {
    const boton = $('button[type="submit"]', form);
    const err = $(errSel, form.closest(".modal") || document);
    if (boton.disabled) return;
    boton.disabled = true;
    err.hidden = true;
    try { await tarea(); }
    catch (e) { err.textContent = e.message; err.hidden = false; }
    finally { boton.disabled = false; }
  }

  function enlazarLogin() {
    const f = $("#formLogin");
    $("#usuario").focus();
    enlazarVer();
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      enviando(f, "#errLogin", async () => {
        const usuario = f.usuario.value.trim(), clave = f.clave.value;
        if (!usuario || !clave) throw new Error("Escribe tu usuario y tu contraseña.");
        sesion = await api("entrar", "POST", { usuario, clave });
        D = {};
        if (!location.hash) location.hash = "resumen";
        render();
      });
    });
  }

  function vCambiarClave(obligatorio) {
    return `<main class="login">
      <form class="login__caja" id="formClave" novalidate>
        <img src="assets/logo-mark.png" alt="" width="72" height="57" class="login__logo">
        <h1 class="login__tit">${obligatorio ? "Crea tu contraseña" : "Cambiar contraseña"}</h1>
        <p class="login__sub">${obligatorio ? "Por seguridad, cambia la contraseña temporal antes de seguir." : esc(sesion.usuario.nombre)}</p>
        <div class="campo"><label for="actual">Contraseña ${obligatorio ? "temporal" : "actual"}</label><input id="actual" type="password" autocomplete="current-password" required></div>
        <div class="campo"><label for="nueva">Contraseña nueva (mínimo 10 caracteres)</label>
          <div class="clave"><input id="nueva" type="password" autocomplete="new-password" minlength="10" required>
          <button type="button" class="clave__ver" data-ver="nueva" aria-label="Mostrar contraseña">Ver</button></div></div>
        <div class="campo"><label for="repite">Repite la contraseña nueva</label><input id="repite" type="password" autocomplete="new-password" required></div>
        <p class="error" id="errClave" hidden></p>
        <button class="btn btn--negro btn--ancho" type="submit">Guardar contraseña</button>
        ${obligatorio ? `<button type="button" class="login__volver" id="salirClave" style="background:none;border:0;cursor:pointer">Cerrar sesión</button>`
          : `<a class="login__volver" href="#resumen" id="cancelarClave">← Volver al panel</a>`}
      </form>
    </main>`;
  }

  function enlazarCambiarClave() {
    const f = $("#formClave");
    $("#actual").focus();
    enlazarVer();
    $("#salirClave")?.addEventListener("click", salir);
    $("#cancelarClave")?.addEventListener("click", () => { cambiandoClave = false; });
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      enviando(f, "#errClave", async () => {
        if (f.nueva.value.length < 10) throw new Error("La contraseña nueva debe tener al menos 10 caracteres.");
        if (f.nueva.value !== f.repite.value) throw new Error("Las contraseñas nuevas no coinciden.");
        await api("clave", "POST", { actual: f.actual.value, nueva: f.nueva.value });
        sesion.usuario.debeCambiar = false;
        cambiandoClave = false;
        location.hash = "resumen";
        render();
        aviso("Contraseña guardada");
      });
    });
  }

  async function salir() {
    try { await api("salir", "POST", {}); } catch (e) {}
    sesion = null; D = {};
    history.replaceState(null, "", location.pathname);
    render();
  }

  /* ---------- Estructura del panel ---------- */
  const icono = (s) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SECCIONES[s].icono}</svg>`;

  function marco(seccion, contenido) {
    return `<div class="pnl">
      <aside class="pnl__lado">
        <a class="pnl__marca" href="#resumen"><img src="assets/logo-mark.png" alt="" width="40" height="32"><span>SR SELECT<small>Panel del equipo</small></span></a>
        <nav class="pnl__nav" aria-label="Secciones del panel">
          ${secciones().map((s) => `<a href="#${s}" class="${s === seccion ? "on" : ""}" ${s === seccion ? 'aria-current="page"' : ""}>${icono(s)}<span>${SECCIONES[s].nombre}</span></a>`).join("")}
        </nav>
        <div class="pnl__yo">
          <div><b>${esc(sesion.usuario.nombre)}</b><span>${esc(ROLES[sesion.usuario.rol])}</span></div>
          <a href="index.html" target="_blank" rel="noopener">Ver tienda</a>
          <a href="#clave">Cambiar contraseña</a>
          <button id="salir">Cerrar sesión</button>
        </div>
      </aside>
      <main class="pnl__main">${contenido}</main>
    </div>`;
  }

  const cabeza = (titulo, sub, accion = "") =>
    `<header class="pnl__cab"><div><h1>${titulo}</h1>${sub ? `<p>${sub}</p>` : ""}</div>${accion}</header>`;
  const cargando = (t) => cabeza(t, "Cargando…");
  const falloCarga = (t, e) => cabeza(t, "") + `<p class="error">${esc(e.message)}</p><p><button class="btn btn--linea" id="reintentar">Reintentar</button></p>`;

  function abrirModal(html) {
    const modal = document.createElement("div");
    modal.className = "modal";
    modal.innerHTML = html;
    // Que ningún bloque se encoja cuando el contenido es más alto que la ventana
    $$(".modal__caja > *", modal).forEach((x) => { x.style.flexShrink = "0"; });
    document.body.appendChild(modal);
    document.body.classList.add("sin-scroll");
    const cerrar = () => { modal.remove(); if (!$(".modal")) document.body.classList.remove("sin-scroll"); };
    $(".modal__x", modal)?.addEventListener("click", cerrar);
    modal.addEventListener("click", (e) => { if (e.target === modal) cerrar(); });
    return { modal, cerrar };
  }

  /* ---------- Carga de datos ---------- */
  const CARGAS = {
    pedidos: async () => { D.pedidos = (await api("pedidos")).pedidos; },
    productos: async () => { D.productos = (await api("productos")).productos; },
    finanzas: async () => { D.finanzas = await api("finanzas?mes=" + (D.mes || hoy().slice(0, 7))); },
    equipo: async () => { D.equipo = (await api("equipo")).equipo; },
    cupones: async () => { D.cupones = (await api("cupones")).cupones; },
    utilidad: async () => { const [d, h] = rangoUtil(); D.utilidad = await api(`utilidad?desde=${d}&hasta=${h}`); },
    portada: async () => {
      const r = await fetch("/api/tienda", { cache: "no-store" });
      if (!r.ok) throw new Error("No se pudo cargar la portada.");
      const cfg = (await r.json()).config || {};
      if (!D.portada) {
        const base = JSON.parse(JSON.stringify(C));
        D.portada = Object.fromEntries(["anuncios", "hero", "campanas", "favoritos", "videos"].map((k) => [k, k in cfg ? cfg[k] : base[k]]));
      }
    },
  };
  const NECESITA = { resumen: ["productos"], pedidos: ["pedidos", "productos"], inventario: ["productos"], portada: ["portada", "productos"], cupones: ["cupones"], utilidad: ["utilidad"], finanzas: ["finanzas"], equipo: ["equipo"] };

  /* ---------- Resumen ---------- */
  function vResumen() {
    const pedidos = D.pedidos || [];
    const activos = pedidos.filter((p) => !["entregado", "cancelado"].includes(p.estado));
    const sinAbono = pedidos.filter((p) => p.estado === "pendiente");
    const unidades = D.productos.reduce((s, p) => s + p.tallas.reduce((a, t) => a + (t.e === "disponible" ? t.stock : 0), 0), 0);
    const publicados = D.productos.filter((p) => p.publicado).length;
    const kpi = (t, v, n) => `<div class="kpi"><span>${t}</span><b>${v}</b>${n ? `<small>${n}</small>` : ""}</div>`;
    const conPedidos = puede("pedidos");
    return cabeza(`Hola, ${esc(sesion.usuario.nombre)}`, "Así va la tienda hoy") +
      `<div class="kpis">
        ${conPedidos ? kpi("Pedidos activos", activos.length, `${sinAbono.length} esperando abono`) : ""}
        ${conPedidos ? kpi("Por cobrar", pesos(activos.filter((p) => p.estado !== "pendiente").reduce((s, p) => s + Math.max(0, p.total - p.pagado), 0)), "Saldos de pedidos con abono") : ""}
        ${kpi("Unidades en Colombia", unidades, "Entrega inmediata")}
        ${kpi("Productos publicados", publicados, "En la tienda")}
      </div>
      ${conPedidos ? `<section class="caja">
        <div class="caja__cab"><h2>Por hacer</h2><a href="#pedidos">Ver pedidos</a></div>
        ${activos.length ? `<ul class="tareas">
          ${sinAbono.map((p) => `<li><span class="punto punto--gris"></span>Confirmar abono de <b>${esc(p.ref)}</b> · ${pesos(p.abono)} · ${esc(p.cliente_nombre)}</li>`).join("")}
          ${pedidos.filter((p) => p.estado === "abonado").map((p) => `<li><span class="punto punto--oro"></span>Comprar en USA el pedido <b>${esc(p.ref)}</b></li>`).join("")}
          ${pedidos.filter((p) => p.estado === "listo").map((p) => `<li><span class="punto punto--negro"></span>Despachar <b>${esc(p.ref)}</b> a ${esc(p.ciudad)}</li>`).join("")}
        </ul>` : `<p class="vacio">No hay pedidos pendientes.</p>`}
      </section>
      <section class="caja"><div class="caja__cab"><h2>Últimos pedidos</h2></div>${tablaPedidos(pedidos.slice(0, 5), false)}</section>` : ""}`;
  }

  /* ---------- Pedidos ---------- */
  let filtroPedidos = "";
  let buscarPed = "";
  function tablaPedidos(lista, editable) {
    if (!lista.length) return `<p class="vacio">No hay pedidos${editable && (filtroPedidos || buscarPed) ? " con ese filtro" : " todavía"}.</p>`;
    return `<div class="tabla-envoltura"><table class="tabla">
      <thead><tr><th>Pedido</th><th>Cliente</th><th>Productos</th><th class="num">Total</th><th class="num">Pagado</th><th>Estado</th></tr></thead>
      <tbody>${lista.map((p) => `<tr>
          <td data-t="Pedido"><a href="#pedido-${esc(p.ref)}" data-ver-pedido="${esc(p.ref)}"><b>${esc(p.ref)}</b></a><small>${fechaCorta(p.creado)}</small></td>
          <td data-t="Cliente">${esc(p.cliente_nombre)}<small>${esc(p.ciudad)}</small></td>
          <td data-t="Productos">${p.items.map((i) => `<div>${i.cantidad} × ${i.codigo ? `<b class="codigo">${esc(i.codigo + "-" + i.talla)}</b> ` : ""}${esc(i.marca + " " + i.nombre)} <small>Talla ${esc(i.talla)} · ${esc(ESTADO_TALLA[i.estado] || i.estado)}</small></div>`).join("")}</td>
          <td data-t="Total" class="num">${pesos(p.total)}<small>Abono ${pesos(p.abono)}</small></td>
          <td data-t="Pagado" class="num">${pesos(p.pagado)}</td>
          <td data-t="Estado">${editable && puede("pedidos:editar")
            ? `<select class="sel-est sel-est--${p.estado}" data-ref="${esc(p.ref)}" aria-label="Estado de ${esc(p.ref)}">${ESTADOS.filter((e) => esJefe() || e.id !== "cancelado" || p.estado === "cancelado").map((e) => `<option value="${e.id}" ${e.id === p.estado ? "selected" : ""}>${esc(e.nombre)}</option>`).join("")}</select>`
            : etiqueta(p.estado)}</td>
        </tr>`).join("")}</tbody></table></div>`;
  }

  function vPedidos() {
    const q = buscarPed.toLowerCase();
    const lista = D.pedidos.filter((p) => (!filtroPedidos || p.estado === filtroPedidos) &&
      (!q || `${p.ref} ${p.cliente_nombre} ${p.cliente_cedula} ${p.cliente_celular} ${p.ciudad}`.toLowerCase().includes(q)));
    const n = (id) => D.pedidos.filter((p) => p.estado === id).length;
    return cabeza("Pedidos", "Llegan solos cuando un cliente confirma en la tienda", `${puede("pedidos:editar") ? `<button class="btn btn--negro" id="ventaExt">+ Registrar venta externa</button> ` : ""}<button class="btn btn--linea" id="recargar">Actualizar</button>`) +
      `<div class="buscar-p"><input type="search" id="buscarPed" placeholder="Buscar por número, cliente, cédula, celular o ciudad" value="${esc(buscarPed)}" aria-label="Buscar pedido"></div>
      <div class="filtros-p">
        <button data-f="" class="${!filtroPedidos ? "on" : ""}">Todos <span>${D.pedidos.length}</span></button>
        ${ESTADOS.map((e) => `<button data-f="${e.id}" class="fil-est fil-est--${e.id} ${filtroPedidos === e.id ? "on" : ""}">${esc(e.nombre)} <span>${n(e.id)}</span></button>`).join("")}
      </div>
      <section class="caja">${tablaPedidos(lista, true)}</section>
      <p class="pista">Toca el número del pedido para ver los datos del cliente, registrar pagos, la guía y las notas.</p>`;
  }

  function enlazarPedidos() {
    $("#recargar").addEventListener("click", () => recargar());
    $("#ventaExt")?.addEventListener("click", abrirVentaExterna);
    const b = $("#buscarPed");
    b.addEventListener("input", () => {
      buscarPed = b.value;
      const pos = b.selectionStart;
      dibujar("pedidos");
      const n = $("#buscarPed"); n.focus(); n.setSelectionRange(pos, pos);
    });
    $$(".filtros-p button").forEach((x) => x.addEventListener("click", () => { filtroPedidos = x.dataset.f; dibujar("pedidos"); }));
    $$("select[data-ref]").forEach((s) => s.addEventListener("change", async () => {
      const p = D.pedidos.find((x) => x.ref === s.dataset.ref);
      const antes = p.estado;
      s.disabled = true;
      try {
        const datos = { estado: s.value };
        if (s.value === "cancelado" && p.pagado > 0) {
          datos.retenido = await preguntarAnticipo(p.ref, p.pagado);
          if (datos.retenido === null) { s.value = antes; s.disabled = false; return; }
        }
        await api("pedidos/" + p.ref, "PATCH", datos);
        p.estado = s.value;
        s.className = "sel-est sel-est--" + p.estado;
        aviso(`${p.ref}: ${estadoPor(p.estado).nombre}`);
      } catch (e) { s.value = antes; aviso(e.message); }
      s.disabled = false;
    }));
  }

  // Al cancelar un pedido con pagos: ¿cuánto se devolvió? Entrega el valor con el que se queda el negocio (null = se arrepintió)
  function preguntarAnticipo(ref, pagado, actual = 0) {
    return new Promise((listo) => {
      const { modal, cerrar } = abrirModal(`<form class="modal__caja" novalidate>
        <div class="modal__cab"><h2>¿Qué pasó con el dinero?</h2><button type="button" class="modal__x" aria-label="Cerrar">×</button></div>
        <p>El cliente del pedido <b>${esc(ref)}</b> había pagado <b>${pesos(pagado)}</b>.</p>
        <div class="campo"><label for="reQue">Dinero del cliente</label><select id="reQue">
          <option value="0">Se lo devolví todo</option><option value="todo">Me quedé con todo</option><option value="parte">Me quedé con una parte</option></select></div>
        <div class="campo" id="reCampo" hidden><label for="reValor">¿Con cuánto me quedé? (COP)</label><input id="reValor" inputmode="numeric"></div>
        <p class="pista">Lo que te quedes se ve en Finanzas, en la casilla <b>Abonos de cancelados</b>.</p>
        <p class="error" id="errRe" hidden></p>
        <div class="modal__pie"><button class="btn btn--negro" type="submit">Confirmar</button></div>
      </form>`);
      const que = $("#reQue", modal), campo = $("#reCampo", modal), err = $("#errRe", modal);
      const ver = () => { campo.hidden = que.value !== "parte"; };
      que.value = !actual ? "0" : actual >= pagado ? "todo" : "parte";
      if (que.value === "parte") $("#reValor", modal).value = actual;
      ver();
      que.addEventListener("change", ver);
      // Si cierra la ventana sin confirmar, no se cambia nada
      const salir = (v) => { cerrar(); listo(v); };
      $(".modal__x", modal).addEventListener("click", () => listo(null));
      modal.addEventListener("click", (e) => { if (e.target === modal) listo(null); });
      $("form", modal).addEventListener("submit", (e) => {
        e.preventDefault();
        const v = que.value === "0" ? 0 : que.value === "todo" ? pagado : numero($("#reValor", modal).value);
        if (que.value === "parte" && !(v > 0 && v <= pagado)) { err.textContent = `Escribe un valor entre $1 y ${pesos(pagado)}.`; err.hidden = false; return; }
        salir(v);
      });
    });
  }

  function enlazarVerPedido() {
    $$("[data-ver-pedido]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); abrirPedido(a.dataset.verPedido); }));
  }

  async function abrirPedido(ref) {
    let p;
    try { p = (await api("pedidos/" + ref)).pedido; } catch (e) { return aviso(e.message); }
    const pagado = p.pagos.reduce((s, x) => s + x.valor, 0);
    const cel = p.cliente_celular.replace(/\D/g, "");
    const wa = `https://wa.me/${cel.length === 10 ? "57" + cel : cel}?text=${encodeURIComponent(`Hola ${p.cliente_nombre.split(" ")[0]}, te escribimos de ${C.nombre} sobre tu pedido ${p.ref}.`)}`;
    const editar = puede("pedidos:editar");
    const { modal, cerrar } = abrirModal(`<div class="modal__caja">
      <div class="modal__cab"><h2>Pedido ${esc(p.ref)}</h2><button type="button" class="modal__x" aria-label="Cerrar">×</button></div>
      <p>${etiqueta(p.estado)} <small>· ${fechaHora(p.creado)}${p.canal && p.canal !== "web" ? " · Venta por " + esc({ whatsapp: "WhatsApp", instagram: "Instagram", tienda: "en persona", otro: "otro canal" }[p.canal] || p.canal) : ""}</small></p>
      <div class="rejilla-2">
        <div><b>${esc(p.cliente_nombre)}</b><br>Cédula ${esc(p.cliente_cedula)}<br>${esc(p.cliente_correo)}<br>
          <a href="${wa}" target="_blank" rel="noopener">${esc(p.cliente_celular)} · WhatsApp</a></div>
        <div>${esc(p.direccion)}<br>${esc(p.ciudad)}</div>
      </div>
      <div class="tabla-envoltura"><table class="tabla"><thead><tr><th>Producto</th><th>Talla</th><th class="num">Cant.</th><th class="num">Valor</th></tr></thead>
        <tbody>${p.items.map((i) => `<tr><td data-t="Producto">${i.codigo ? `<b class="codigo">${esc(i.codigo + "-" + i.talla)}</b> ` : ""}${esc(i.marca + " " + i.nombre)}<small>${esc(ESTADO_TALLA[i.estado] || i.estado)}</small></td><td data-t="Talla">${esc(i.talla)}</td>
          <td data-t="Cant." class="num">${i.cantidad}</td><td data-t="Valor" class="num">${pesos(i.precio * i.cantidad)}</td></tr>`).join("")}
        <tr><td colspan="3">Envío</td><td class="num">${p.envio ? pesos(p.envio) : "Gratis"}</td></tr>
        <tr><td colspan="3"><b>Total</b> · abono ${p.abono_porcentaje}% ${pesos(p.abono)}</td><td class="num"><b>${pesos(p.total)}</b></td></tr>
        <tr><td colspan="3">Pagado</td><td class="num">${pesos(pagado)}</td></tr>
        ${p.estado === "cancelado" ? `<tr><td colspan="3"><b>Me quedé con (cancelado)</b></td><td class="num"><b>${pesos(p.anticipo_retenido || 0)}</b></td></tr>`
          : `<tr><td colspan="3"><b>Saldo</b></td><td class="num"><b>${pesos(Math.max(0, p.total - pagado))}</b></td></tr>`}</tbody></table></div>

      <h3>Pagos recibidos</h3>
      ${p.pagos.length ? `<ul class="tareas">${p.pagos.map((x) => `<li>${fechaCorta(x.fecha)} · ${esc(x.tipo)} · <b>${pesos(x.valor)}</b> ${x.medio ? "· " + esc(x.medio) : ""}</li>`).join("")}</ul>` : `<p class="vacio">Aún no hay pagos registrados.</p>`}
      ${puede("finanzas") ? `<form id="formPago" class="rejilla-2" novalidate>
        <div class="campo"><label for="pgTipo">Tipo</label><select id="pgTipo"><option value="abono">Abono</option><option value="saldo">Saldo</option><option value="otro">Otro</option></select></div>
        <div class="campo"><label for="pgValor">Valor (COP)</label><input id="pgValor" inputmode="numeric" value="${pagado ? Math.max(0, p.total - pagado) : p.abono}"></div>
        <div class="campo"><label for="pgMedio">Medio</label><select id="pgMedio">${[...C.mediosAbono, "Efectivo"].map((m) => `<option>${esc(m)}</option>`).join("")}</select></div>
        <div class="campo"><label for="pgFecha">Fecha</label><input id="pgFecha" type="date" value="${hoy()}"></div>
        <p class="error" id="errPago" hidden></p>
        <button class="btn btn--negro" type="submit">Registrar pago</button>
      </form>` : ""}

      ${editar ? `<form id="formDatos" novalidate>
        <h3>Despacho y notas</h3>
        <div class="campo"><label for="pdGuia">Número de guía</label><input id="pdGuia" value="${esc(p.guia || "")}" placeholder="Interrapidísimo / Servientrega"></div>
        <div class="campo"><label for="pdNotas">Notas internas (el cliente no las ve)</label><textarea id="pdNotas" rows="3" style="padding:10px 12px">${esc(p.notas)}</textarea></div>
        <p class="error" id="errDatos" hidden></p>
        <div class="modal__pie"><button class="btn btn--negro" type="submit">Guardar</button></div>
      </form>` : ""}

      ${esJefe() ? `<div class="jefe-acc"><h3>Solo para el Jefe</h3>
        <p class="pista">Si el cliente se arrepintió o devolvió el producto, usa <b>Cancelar</b> o <b>Devolución</b> (el pedido queda guardado y las unidades vuelven al inventario). <b>Borrar</b> lo elimina para siempre.</p>
        <div class="jefe-acc__bt">
          ${p.estado !== "cancelado" ? `<button type="button" class="btn btn--linea" id="pdCancelar">Cancelar pedido</button><button type="button" class="btn btn--linea" id="pdDevolucion">Registrar devolución</button>` : pagado ? `<button type="button" class="btn btn--linea" id="pdAnticipo">Cambiar anticipo</button>` : ""}
          <button type="button" class="btn btn--peligro" id="pdBorrar">Borrar pedido</button>
        </div></div>` : ""}

      <h3>Historial</h3>
      <ul class="tareas">${p.historial.map((h) => `<li>${fechaHora(h.fecha)} · ${esc(estadoPor(h.estado).nombre)}${h.quien ? " · " + esc(h.quien) : " · Cliente en la tienda"}</li>`).join("")}</ul>
    </div>`);

    $("#formPago", modal)?.addEventListener("submit", (e) => {
      e.preventDefault();
      enviando(e.target, "#errPago", async () => {
        await api(`pedidos/${p.ref}/pagos`, "POST", { tipo: $("#pgTipo", modal).value, valor: numero($("#pgValor", modal).value), medio: $("#pgMedio", modal).value, fecha: $("#pgFecha", modal).value });
        cerrar(); aviso("Pago registrado"); await recargar(); abrirPedido(p.ref);
      });
    });
    const accion = (id, texto, hacer, exito) => $(id, modal)?.addEventListener("click", async () => {
      if (!confirm(texto)) return;
      try { if (await hacer() === false) return; cerrar(); aviso(exito); await recargar(); } catch (e) { aviso(e.message); }
    });
    const nota = (t) => ((p.notas ? p.notas + "\n" : "") + `[${t} · ${hoy()}]`);
    const cancelar = async (t) => {
      const retenido = pagado ? await preguntarAnticipo(p.ref, pagado) : 0;
      return retenido === null ? false : api("pedidos/" + p.ref, "PATCH", { estado: "cancelado", notas: nota(t), retenido });
    };
    $("#pdAnticipo", modal)?.addEventListener("click", async () => {
      const retenido = await preguntarAnticipo(p.ref, pagado, p.anticipo_retenido);
      if (retenido === null) return;
      try { await api("pedidos/" + p.ref, "PATCH", { retenido }); cerrar(); aviso("Anticipo actualizado"); await recargar(); } catch (e) { aviso(e.message); }
    });
    accion("#pdCancelar", `¿Cancelar el pedido ${p.ref}? Las unidades de entrega inmediata vuelven al inventario y sus pagos dejan de contar en Finanzas y Utilidad.`,
      () => cancelar("CANCELADO"), "Pedido cancelado");
    accion("#pdDevolucion", `¿Registrar la devolución del pedido ${p.ref}? Queda como cancelado y las unidades vuelven al inventario. Sus pagos dejan de contar en Finanzas y Utilidad, así que no registres el reembolso como gasto.`,
      () => cancelar("DEVOLUCIÓN"), "Devolución registrada");
    accion("#pdBorrar", `¿BORRAR el pedido ${p.ref} para siempre? Se eliminan también sus pagos y su historial. Esto no se puede deshacer.`,
      () => api("pedidos/" + p.ref, "DELETE"), "Pedido borrado");
    $("#formDatos", modal)?.addEventListener("submit", (e) => {
      e.preventDefault();
      enviando(e.target, "#errDatos", async () => {
        await api("pedidos/" + p.ref, "PATCH", { guia: $("#pdGuia", modal).value, notas: $("#pdNotas", modal).value });
        cerrar(); aviso("Pedido actualizado"); recargar();
      });
    });
  }

  /* ---------- Buscador visual de productos (para la venta externa) ---------- */
  // Raíz de la palabra: "negra", "negro" y "negras" se buscan igual
  const raiz = (w) => (w.length > 3 ? w.replace(/(as|os|es|a|o|s|e)$/, "") : w);
  const detalle = (p) => [p.marca, esTec(p) ? "" : { mujer: "Mujer", hombre: "Hombre", unisex: "Unisex" }[p.genero], p.color].filter(Boolean).join(" · ");
  function elegirProducto(alElegir) {
    const { modal, cerrar } = abrirModal(`<div class="modal__caja elige">
      <div class="modal__cab"><h2>¿Qué vendiste?</h2><button type="button" class="modal__x" aria-label="Cerrar">×</button></div>
      <div class="elige__filtros">
        <input type="search" id="elBuscar" placeholder="Ej. puma negra mujer" aria-label="Buscar producto" autocomplete="off" autocorrect="off">
        <div class="elige__chips" id="elChips"></div>
      </div>
      <div id="elLista"></div>
      <p><button type="button" class="btn btn--linea" id="elLibre">No está en el inventario</button></p>
    </div>`);
    const hay = (p) => p.tallas.filter((t) => t.e !== "disponible" || t.stock > 0);
    const todos = D.productos.filter((p) => hay(p).length);
    const f = { genero: "", marca: "" };
    const marcas = [...new Set(todos.map((p) => p.marca))].sort((a, b) => a.localeCompare(b, "es"));
    const pintar = () => {
      const q = sinTilde($("#elBuscar", modal).value).split(" ").filter((w) => w && !["de", "para", "talla"].includes(w));
      $("#elChips", modal).innerHTML = [["genero", "mujer", "Mujer"], ["genero", "hombre", "Hombre"], ...marcas.map((m) => ["marca", m, m])]
        .map(([k, v, t]) => `<button type="button" data-k="${k}" data-v="${esc(v)}" aria-pressed="${f[k] === v}">${esc(t)}</button>`).join("");
      const lista = todos.filter((p) => {
        const palabras = sinTilde(`${p.codigo || ""} ${p.nombre} ${p.marca} ${p.categoria} ${p.color || ""} ${esTec(p) ? "" : p.genero}`).split(" ");
        const tallas = hay(p).map((t) => sinTilde(t.t));
        return (!f.genero || (!esTec(p) && (p.genero === f.genero || p.genero === "unisex"))) && (!f.marca || p.marca === f.marca) &&
          q.every((w) => palabras.some((x) => x.startsWith(raiz(w))) || tallas.includes(w));
      });
      $("#elLista", modal).innerHTML = lista.map((p) => `<article class="elige__p">
          <div class="elige__foto">${p.fotos[0] ? `<img src="${esc(p.fotos[0])}" alt="" loading="lazy">` : esc(p.marca)}</div>
          <div class="elige__info"><b>${esc(p.nombre)}</b><span>${esc(detalle(p))}</span><small>${pesos(p.precio)} · ${esc(p.codigo || "")}</small>
            <div class="elige__tallas">${hay(p).map((t) => `<button type="button" data-id="${p.id}" data-t="${esc(t.t)}"><b>${esc(t.t)}</b><small>${t.e === "disponible" ? `${t.stock} ${t.stock === 1 ? "unidad" : "unidades"}` : esc(ESTADO_TALLA[t.e])}</small></button>`).join("")}</div></div>
        </article>`).join("") || `<p class="vacio">No encontramos productos con unidades. Prueba con otra palabra.</p>`;
    };
    $("#elBuscar", modal).addEventListener("input", pintar);
    $("#elChips", modal).addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; const { k, v } = b.dataset; f[k] = f[k] === v ? "" : v; pintar(); });
    $("#elLista", modal).addEventListener("click", (e) => {
      const b = e.target.closest("[data-id]"); if (!b) return;
      cerrar(); alElegir(D.productos.find((p) => p.id === Number(b.dataset.id)), b.dataset.t);
    });
    $("#elLibre", modal).addEventListener("click", () => { cerrar(); alElegir(null); });
    pintar();
  }

  /* ---------- Venta externa (WhatsApp, Instagram, en persona) ---------- */
  function abrirVentaExterna() {
    const medios = [...C.mediosAbono, "Efectivo"];
    const { modal, cerrar } = abrirModal(`<form class="modal__caja" novalidate>
      <div class="modal__cab"><h2>Registrar venta externa</h2><button type="button" class="modal__x" aria-label="Cerrar">×</button></div>
      <p class="pista">Para lo que vendes por WhatsApp, Instagram o en persona. Queda como <b>entregada</b>, descuenta el inventario y suma a tu utilidad.</p>
      <div id="vLineas"></div>
      <p><button type="button" class="btn btn--linea" id="vMas">+ Otro producto</button></p>
      <div class="rejilla-2">
        <div class="campo"><label for="vCanal">¿Por dónde vendiste?</label><select id="vCanal"><option value="whatsapp">WhatsApp</option><option value="instagram">Instagram</option><option value="tienda">En persona</option><option value="otro">Otro</option></select></div>
        <div class="campo"><label for="vMedio">¿Cómo te pagaron?</label><select id="vMedio">${medios.map((m) => `<option>${esc(m)}</option>`).join("")}</select></div>
        <div class="campo"><label for="vCliente">Cliente (opcional)</label><input id="vCliente" placeholder="Nombre"></div>
        <div class="campo"><label for="vFecha">Fecha</label><input id="vFecha" type="date" value="${hoy()}"></div>
        <div class="campo"><label for="vEnvio">Envío que pagaste tú (opcional)</label><input id="vEnvio" inputmode="numeric" placeholder="0"></div>
      </div>
      <p class="pista" id="vResumen"></p>
      <p class="error" id="errVenta" hidden></p>
      <div class="modal__pie"><button class="btn btn--negro" type="submit">Registrar venta</button></div>
    </form>`);
    const cont = $("#vLineas", modal);
    const linea = () => {
      const d = document.createElement("div");
      d.className = "v-linea";
      d.innerHTML = `<div class="v-elegido"></div>
        <div class="v-libre" hidden><div class="campo"><label>Nombre del producto</label><input class="v-nombre"></div><div class="campo"><label>Costo (COP)</label><input class="v-costo" inputmode="numeric"></div></div>
        <div class="rejilla-2"><div class="campo"><label>Cantidad</label><input class="v-cant" inputmode="numeric" value="1"></div>
        <div class="campo"><label>Precio de venta por unidad</label><input class="v-precio" inputmode="numeric"></div></div>
        <button type="button" class="btn btn--linea v-quitar">Quitar</button>`;
      // d.sel: null (sin elegir) | "libre" | { p, t }
      d.sel = null;
      const pintar = () => {
        const x = d.sel;
        $(".v-elegido", d).innerHTML = !x ? `<button type="button" class="btn btn--negro v-abrir">Elegir producto</button>` :
          x === "libre" ? `<div class="v-ficha"><div><b>Producto fuera del inventario</b></div><button type="button" class="v-abrir">Cambiar</button></div>` :
          `<div class="v-ficha">${x.p.fotos[0] ? `<img src="${esc(x.p.fotos[0])}" alt="">` : ""}<div><b>${esc(x.p.nombre)}</b><span>${esc(detalle(x.p))}</span><span>Talla <b>${esc(x.t)}</b> <small>· ${esc(x.p.codigo || "")}</small></span></div><button type="button" class="v-abrir">Cambiar</button></div>`;
        $(".v-libre", d).hidden = x !== "libre";
        $(".v-abrir", d).addEventListener("click", abrir);
      };
      const abrir = () => elegirProducto((p, t) => { d.sel = p ? { p, t } : "libre"; if (p) $(".v-precio", d).value = p.precio; pintar(); total(); });
      pintar();
      $(".v-quitar", d).addEventListener("click", () => { if ($$(".v-linea", modal).length > 1) { d.remove(); total(); } });
      d.addEventListener("input", total);
      cont.appendChild(d);
    };
    const leer = () => $$(".v-linea", modal).map((d) => {
      const v = d.sel;
      const base = { cant: numero($(".v-cant", d).value), precio: numero($(".v-precio", d).value) };
      if (v === "libre") return { ...base, nombre: $(".v-nombre", d).value.trim(), costo: numero($(".v-costo", d).value) };
      if (!v) return null;
      return { ...base, producto_id: v.p.id, talla: v.t };
    });
    const total = () => {
      const l = leer().filter(Boolean);
      const t = l.reduce((s, x) => s + x.cant * x.precio, 0);
      $("#vResumen", modal).innerHTML = t ? `Total de la venta: <b>${pesos(t)}</b>${/tarjeta|link/i.test($("#vMedio", modal).value) ? ` · el cliente paga <b>${pesos(Math.round(t * 1.05))}</b> con el 5% de la tarjeta` : ""}` : "";
    };
    $("#vMedio", modal).addEventListener("change", total);
    $("#vMas", modal).addEventListener("click", linea);
    linea();
    $("form", modal).addEventListener("submit", (e) => {
      e.preventDefault();
      enviando(e.target, "#errVenta", async () => {
        const items = leer();
        if (items.some((x) => !x)) throw new Error("Elige el producto en cada línea (o quita la línea vacía).");
        const r = await api("ventas", "POST", { items, canal: $("#vCanal", modal).value, medio: $("#vMedio", modal).value, cliente: $("#vCliente", modal).value, fecha: $("#vFecha", modal).value, envioPagado: numero($("#vEnvio", modal).value) });
        cerrar(); aviso(`Venta registrada (${r.ref}). Inventario actualizado.`); recargar();
      });
    });
  }

  /* ---------- Inventario ---------- */
  let buscarInv = "";
  const miniFoto = (p) => p.fotos && p.fotos[0]
    ? `<img src="${esc(p.fotos[0])}" alt="">`
    : `<span class="mini-ph">${esc(p.marca.slice(0, 2))}</span>`;

  // Valor de lo que hay en Colombia (solo quien ve finanzas). Cuenta todo el inventario, no lo filtrado.
  function valorInventario() {
    if (!puede("finanzas")) return "";
    let uds = 0, costo = 0, venta = 0, sinCosto = 0;
    for (const p of D.productos) {
      const n = p.tallas.reduce((a, t) => a + (t.e === "disponible" ? t.stock : 0), 0);
      uds += n; costo += n * (p.costo || 0); venta += n * p.precio;
      if (n && !p.costo) sinCosto++;
    }
    return `<p class="valor-inv"><span>Valor del inventario <b>${pesos(costo)}</b></span><span>${uds} ${uds === 1 ? "unidad" : "unidades"}</span><span>Si vendes todo: ${pesos(venta)}</span>${sinCosto ? `<span class="neg">${sinCosto} sin costo</span>` : ""}</p>`;
  }

  function vInventario() {
    const q = buscarInv.toLowerCase();
    const lista = D.productos.filter((p) => !q || `${p.codigo || ""} ${p.nombre} ${p.marca} ${p.categoria} ${p.color || ""} ${p.ref_marca || ""}`.toLowerCase().includes(q));
    const editar = puede("productos:editar");
    return cabeza("Inventario", "Lo que guardes aquí se ve de inmediato en la tienda", editar ? `<button class="btn btn--negro" id="nuevoProd">+ Agregar producto</button>` : "") + valorInventario() +
      `<div class="buscar-p"><input type="search" id="buscarInv" placeholder="Buscar por código, nombre, marca o color" value="${esc(buscarInv)}" aria-label="Buscar producto"></div>
      <div class="inv">${lista.map((p) => {
        const uds = p.tallas.reduce((a, t) => a + (t.e === "disponible" ? t.stock : 0), 0);
        return `<article class="inv__item" ${p.publicado ? "" : 'style="opacity:.55"'}>
          <div class="inv__foto">${miniFoto(p)}</div>
          <div class="inv__info"><small><b class="codigo">${esc(p.codigo || "")}</b> ${esc(p.marca)} · ${esc(p.categoria)}${p.color ? " · " + esc(p.color) : ""}${p.publicado ? "" : " · OCULTO"}</small><b>${esc(p.nombre)}</b><span>${pesos(p.precio)}${p.costo ? ` <small>· costo ${pesos(p.costo)}</small>` : ""}</span></div>
          <div class="inv__tallas">${p.tallas.map((t) => `<span class="talla-p talla-p--${t.e}" title="${esc(ESTADO_TALLA[t.e])}">${esc(t.t)}${t.e === "disponible" ? ` · ${t.stock}` : ""}</span>`).join("")}</div>
          <div class="inv__uds"><b>${uds}</b><small>en Colombia</small></div>
          ${editar ? `<button class="btn btn--linea inv__edit" data-edit="${p.id}">Editar</button>` : ""}
        </article>`;
      }).join("") || `<p class="vacio">No encontramos productos.</p>`}</div>
      <p class="pista">Leyenda de tallas: <span class="talla-p talla-p--disponible">Entrega inmediata · unidades</span> <span class="talla-p talla-p--pronto">Llega pronto</span> <span class="talla-p talla-p--encargo">Por encargo</span></p>`;
  }

  function enlazarInventario() {
    const b = $("#buscarInv");
    b.addEventListener("input", () => {
      buscarInv = b.value;
      const pos = b.selectionStart;
      dibujar("inventario");
      const n = $("#buscarInv"); n.focus(); n.setSelectionRange(pos, pos);
    });
    $("#nuevoProd")?.addEventListener("click", () => abrirFicha(null));
    $$("[data-edit]").forEach((x) => x.addEventListener("click", () => abrirFicha(D.productos.find((p) => p.id === Number(x.dataset.edit)))));
  }

  // Memoria al escribir: sugiere lo que ya existe y corrige mayúsculas, tildes y singular/plural
  const CATEGORIAS = ["Camisetas", "Polos", "Camisas", "Blusas", "Buzos", "Chaquetas", "Pantalones", "Jeans", "Shorts", "Sudaderas", "Vestidos", "Ropa interior", "Medias", "Tenis", "Zapatos", "Sandalias", "Gorras", "Bolsos", "Billeteras", "Cinturones", "Relojes", "Gafas", "Perfumes", "Accesorios"];
  const COLORES = ["Blanco", "Negro", "Azul oscuro", "Azul", "Gris", "Beige", "Café", "Verde", "Verde militar", "Rojo", "Rosado"];
  const TEC = "Tecnología";
  const sinTilde = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
  const claveTexto = (t) => sinTilde(t).split(" ").map((w) => (w.length > 3 ? w.replace(/(es|s|e)$/, "") : w)).join(" ");
  const esTec = (p) => sinTilde(p.categoria).startsWith("tecnolog");
  function memoria(base, campo) {
    const m = new Map();
    [...base, ...D.productos.map((p) => p[campo])].forEach((v) => { const k = claveTexto(v); if (k && !m.has(k)) m.set(k, v); });
    return [...m.values()];
  }
  // corrige: al salir de la casilla, cambia lo escrito por la forma ya guardada
  function sugerir(input, lista, { corrige = true, nuevo = "" } = {}) {
    const caja = document.createElement("div");
    caja.className = "sug"; caja.hidden = true;
    input.setAttribute("autocomplete", "off"); input.setAttribute("autocorrect", "off");
    input.after(caja);
    const cerrar = () => { caja.hidden = true; };
    const elegir = (v) => { input.value = v; cerrar(); };
    const ver = () => {
      const q = sinTilde(input.value);
      const hay = !q ? [] : lista.filter((v) => sinTilde(v).split(" ").some((w, i, a) => a.slice(i).join(" ").startsWith(q)))
        .sort((a, b) => sinTilde(b).startsWith(q) - sinTilde(a).startsWith(q)).slice(0, 5);
      const igual = lista.some((v) => claveTexto(v) === claveTexto(q));
      if (!q || (hay.length === 1 && hay[0] === input.value)) return cerrar();
      caja.innerHTML = hay.map((v) => `<button type="button" tabindex="-1" data-v="${esc(v)}">${esc(v)}</button>`).join("") +
        (nuevo && !igual && !hay.length ? `<small>${nuevo}</small>` : "");
      caja.hidden = !caja.innerHTML;
    };
    input.addEventListener("input", ver);
    input.addEventListener("focus", ver);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") cerrar();
      if (e.key === "Enter" && !caja.hidden) { e.preventDefault(); const b = $("button", caja); if (b) elegir(b.dataset.v); else cerrar(); }
    });
    input.addEventListener("blur", () => {
      cerrar();
      if (corrige) input.value = lista.find((v) => claveTexto(v) === claveTexto(input.value)) || input.value.trim().replace(/^./, (c) => c.toUpperCase());
    });
    caja.addEventListener("pointerdown", (e) => e.preventDefault()); // que la casilla no pierda el foco antes de elegir
    caja.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) elegir(b.dataset.v); });
  }

  function abrirFicha(p) {
    const nuevo = !p;
    const d = p || { nombre: "", marca: "", categoria: "", genero: "mujer", precio: "", costo: "", color: "", ref_marca: "", nota: "", descripcion: "", tallas: [], fotos: [], destacado: false, publicado: true };
    const { modal, cerrar } = abrirModal(`<form class="modal__caja" novalidate>
      <div class="modal__cab"><h2>${nuevo ? "Agregar producto" : "Editar producto"}${!nuevo && d.codigo ? ` <span class="codigo">${esc(d.codigo)}</span>` : ""}</h2><button type="button" class="modal__x" aria-label="Cerrar">×</button></div>
      <div class="tipo-p" role="group" aria-label="Tipo de producto"><button type="button" data-tipo="ropa">Ropa y accesorios</button><button type="button" data-tipo="tec">Tecnología</button></div>
      <div class="rejilla-2">
        <div class="campo"><label for="pNombre">Nombre</label><input id="pNombre" value="${esc(d.nombre)}" required></div>
        <div class="campo"><label for="pMarca">Marca</label><input id="pMarca" value="${esc(d.marca)}" required></div>
        <div class="campo" data-ropa><label for="pCat">Categoría</label><input id="pCat" value="${esc(esTec(d) ? "" : d.categoria)}" placeholder="Camisetas, Polos, Gorras…" required></div>
        <div class="campo" data-ropa><label for="pGen">Para</label><select id="pGen">${["mujer", "hombre", "unisex"].map((g) => `<option ${g === d.genero ? "selected" : ""}>${g}</option>`).join("")}</select></div>
        <div class="campo" data-ropa><label for="pColor">Color</label><input id="pColor" value="${esc(d.color || "")}" placeholder="Blanco"></div>
        <div class="campo" data-tec><label for="pDispo">Disponibilidad</label><select id="pDispo">${Object.entries(ESTADO_TALLA_PANEL).map(([k, v]) => `<option value="${k}"${k === (d.tallas[0]?.e || "disponible") ? " selected" : ""}>${v}</option>`).join("")}</select></div>
        <div class="campo" data-tec id="campoUds"><label for="pUds">Unidades en Colombia</label><input id="pUds" inputmode="numeric" value="${esTec(d) ? d.tallas.reduce((a, t) => a + (t.e === "disponible" ? t.stock : 0), 0) || 1 : 1}"></div>
        <div class="campo"><label for="pPrecio">Precio de venta (COP)</label><input id="pPrecio" inputmode="numeric" value="${esc(d.precio)}" required></div>
        <div class="campo"><label for="pCosto">Costo por unidad (COP) <small>· interno</small></label><input id="pCosto" inputmode="numeric" value="${esc(d.costo || "")}" placeholder="Opcional"></div>
        <div class="campo"><label for="pRef">Ref. de la etiqueta <small>· interno</small></label><input id="pRef" value="${esc(d.ref_marca || "")}" placeholder="Opcional"></div>
        <div class="campo" style="grid-column:1/-1"><label for="pDesc">Descripción del producto <small>· la ve el cliente en la ficha (material, ajuste, detalles)</small></label><textarea id="pDesc" rows="5" maxlength="2000" placeholder="Ej. Camiseta en algodón suave, corte regular, logo bordado en el pecho.">${esc(d.descripcion || "")}</textarea></div>
        <div class="campo"><label for="pNota">Nota interna <small>· el cliente no la ve</small></label><input id="pNota" value="${esc(d.nota || "")}" placeholder="Ej. cuello V, logo bordado"></div>
      </div>
      <p class="pista">${nuevo ? "El código interno (ej. HB001) se crea solo al guardar." : `Código interno: <b>${esc(d.codigo || "")}</b>. ${esTec(d) ? "" : `Cada talla se identifica como ${esc(d.codigo || "")}-TALLA (ej. ${esc(d.codigo || "")}-M).`}`}</p>
      <fieldset class="tallas-ed" data-ropa>
        <legend>Tallas</legend>
        <div class="tallas-ed__rapidas" aria-label="Agregar talla">${TALLAS_RAPIDAS.map((t) => `<button type="button" data-rapida="${esc(t)}">${esc(t)}</button>`).join("")}<button type="button" data-rapida="">+ Otra</button></div>
        <div id="tallasFilas"></div>
        <p class="pista">Toca una talla para agregarla. Elige <b>En Colombia</b> y las unidades, o <b>Por encargo</b>.</p>
      </fieldset>
      <div class="fotos-p" id="fotosP"></div>
      <p class="pista" id="pistaFotos">Toca <b>+ Fotos</b> para subir desde el celular o el computador. La primera es la principal; toca una foto para quitarla.</p>
      <label class="interr"><input type="checkbox" id="pDest" ${d.destacado ? "checked" : ""}><span>Destacado (aparece primero)</span></label>
      <label class="interr"><input type="checkbox" id="pPub" ${d.publicado ? "checked" : ""}><span>Publicado en la tienda</span></label>
      <p class="error" id="errFicha" hidden></p>
      <div class="modal__pie">
        <button class="btn btn--negro" type="submit">${nuevo ? "Publicar producto" : "Guardar cambios"}</button>
        ${!nuevo && esJefe() ? `<button type="button" class="btn btn--peligro" id="pBorrar">Borrar producto</button>` : ""}
      </div>
    </form>`);
    $("#pBorrar", modal)?.addEventListener("click", async () => {
      if (!confirm(`¿Borrar "${p.nombre}" para siempre? Desaparece de la tienda y del inventario (los pedidos viejos conservan su nombre). Si solo quieres quitarlo de la tienda, desmarca "Publicado".`)) return;
      try { await api("productos/" + p.id + "?definitivo=1", "DELETE"); cerrar(); aviso("Producto borrado"); recargar(); } catch (e) { aviso(e.message); }
    });
    // Ropa o tecnología: tecnología no pide categoría, para quién, color ni tallas
    let tec = esTec(d);
    const pintarTipo = () => {
      $$("[data-tipo]", modal).forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.tipo === "tec") === tec)));
      $$("[data-ropa]", modal).forEach((x) => { x.hidden = tec; });
      $$("[data-tec]", modal).forEach((x) => { x.hidden = !tec; });
      $("#campoUds", modal).hidden = !tec || $("#pDispo", modal).value !== "disponible";
    };
    $$("[data-tipo]", modal).forEach((b) => b.addEventListener("click", () => { tec = b.dataset.tipo === "tec"; pintarTipo(); }));
    $("#pDispo", modal).addEventListener("change", pintarTipo);
    pintarTipo();
    sugerir($("#pNombre", modal), memoria([], "nombre"), { corrige: false });
    sugerir($("#pMarca", modal), memoria(C.marcas, "marca"), { nuevo: "Marca nueva: se creará al guardar" });
    sugerir($("#pCat", modal), memoria(CATEGORIAS, "categoria").filter((c) => !esTec({ categoria: c })), { nuevo: "Categoría nueva: se creará al guardar" });
    sugerir($("#pColor", modal), memoria(COLORES, "color"));
    $("#pNombre", modal).focus();

    let fotos = [...d.fotos];
    let subiendo = 0;
    const pintarFotos = () => {
      $("#fotosP", modal).innerHTML = fotos.map((f, i) => `<img src="${esc(f)}" alt="Foto ${i + 1}" data-quitar="${i}" title="Quitar foto" style="cursor:pointer">`).join("") +
        `<label class="fotos-p__mas"><input type="file" accept="image/*" multiple hidden id="subirFoto"><span>${subiendo ? "Subiendo…" : "+ Fotos"}</span></label>`;
      $$("[data-quitar]", modal).forEach((img) => img.addEventListener("click", () => {
        if (confirm("¿Quitar esta foto del producto?")) { fotos.splice(Number(img.dataset.quitar), 1); pintarFotos(); }
      }));
      $("#subirFoto", modal).addEventListener("change", (e) => {
        [...e.target.files].slice(0, 12 - fotos.length).forEach(async (file) => {
          subiendo++; pintarFotos();
          try { fotos.push(await subirFoto(file)); }
          catch (x) { aviso(x.message); }
          subiendo--; pintarFotos();
        });
      });
    };
    pintarFotos();

    // Tallas: una fila por talla (talla · disponibilidad · unidades)
    const tallas = d.tallas.map((t) => ({ t: t.t, e: t.e, stock: t.e === "disponible" ? (t.stock || 1) : 1 }));
    const filas = $("#tallasFilas", modal);
    const pintarTallas = () => {
      filas.innerHTML = tallas.length ? tallas.map((t, i) => `<div class="talla-fila" data-i="${i}">
          <input class="talla-fila__t" value="${esc(t.t)}" placeholder="Talla" aria-label="Talla" maxlength="20">
          <select class="talla-fila__e" aria-label="Disponibilidad">${Object.entries(ESTADO_TALLA_PANEL).map(([k, v]) => `<option value="${k}"${k === t.e ? " selected" : ""}>${v}</option>`).join("")}</select>
          <span class="talla-fila__n"${t.e === "disponible" ? "" : " hidden"}>
            <button type="button" data-n="-1" aria-label="Una unidad menos">−</button><input type="number" min="1" max="999" inputmode="numeric" value="${t.stock}" aria-label="Unidades"><button type="button" data-n="1" aria-label="Una unidad más">+</button>
          </span>
          <button type="button" class="talla-fila__x" aria-label="Quitar talla">×</button>
        </div>`).join("") : `<p class="pista" style="margin:0">Aún no hay tallas. Si es talla única, toca <b>Única</b>.</p>`;
      $$(".talla-fila", filas).forEach((fila) => {
        const t = tallas[Number(fila.dataset.i)];
        $(".talla-fila__t", fila).addEventListener("input", (e) => { t.t = e.target.value; });
        $(".talla-fila__e", fila).addEventListener("change", (e) => { t.e = e.target.value; $(".talla-fila__n", fila).hidden = t.e !== "disponible"; });
        const n = $(".talla-fila__n input", fila);
        n.addEventListener("input", () => { t.stock = Math.max(1, Math.floor(Number(n.value)) || 1); });
        $$("[data-n]", fila).forEach((b) => b.addEventListener("click", () => { t.stock = Math.max(1, t.stock + Number(b.dataset.n)); n.value = t.stock; }));
        $(".talla-fila__x", fila).addEventListener("click", () => { tallas.splice(Number(fila.dataset.i), 1); pintarTallas(); });
      });
    };
    $$("[data-rapida]", modal).forEach((b) => b.addEventListener("click", () => {
      const t = b.dataset.rapida;
      if (t && tallas.some((x) => x.t.trim().toLowerCase() === t.toLowerCase())) return aviso(`La talla ${t} ya está en la lista.`);
      tallas.push({ t, e: "disponible", stock: 1 });
      pintarTallas();
      if (!t) $$(".talla-fila__t", filas).pop().focus();
    }));
    pintarTallas();

    $("form", modal).addEventListener("submit", (e) => {
      e.preventDefault();
      enviando(e.target, "#errFicha", async () => {
        const val = (id) => $(id, modal).value.trim();
        if (!tec && tallas.some((t) => !t.t.trim())) throw new Error("Escribe el nombre de cada talla o quita la fila vacía.");
        const uds = numero(val("#pUds")), dispo = $("#pDispo", modal).value;
        if (tec && dispo === "disponible" && !(uds > 0)) throw new Error("Escribe cuántas unidades hay en Colombia.");
        const listas = tec ? [{ t: "Única", e: dispo, stock: dispo === "disponible" ? uds : 0 }] : tallas.map((t) => ({ t: t.t.trim(), e: t.e, stock: t.e === "disponible" ? t.stock : 0 }));
        if (new Set(listas.map((t) => t.t.toLowerCase())).size !== listas.length) throw new Error("Hay tallas repetidas.");
        const datos = {
          nombre: val("#pNombre"), marca: val("#pMarca"), categoria: tec ? TEC : val("#pCat"), genero: tec ? "unisex" : $("#pGen", modal).value,
          precio: numero(val("#pPrecio")), costo: numero(val("#pCosto")) || 0, color: tec ? "" : val("#pColor"), ref_marca: val("#pRef"), nota: val("#pNota"),
          descripcion: $("#pDesc", modal).value, tallas: listas,
          fotos,
          destacado: $("#pDest", modal).checked, publicado: $("#pPub", modal).checked,
        };
        if (!datos.nombre || !datos.marca || !datos.categoria) throw new Error(tec ? "Completa nombre y marca." : "Completa nombre, marca y categoría.");
        if (!datos.precio) throw new Error("Escribe el precio.");
        if (!listas.length) throw new Error("Agrega al menos una talla (si es talla única, toca Única).");
        if (subiendo) throw new Error("Espera a que terminen de subir las fotos.");
        await api(nuevo ? "productos" : "productos/" + p.id, nuevo ? "POST" : "PUT", datos);
        cerrar();
        aviso(nuevo ? "Producto publicado" : "Cambios guardados");
        recargar();
      });
    });
  }

  // Reduce la foto (máx. 1600 px) y la sube al servidor. Devuelve su dirección.
  async function subirFoto(file) {
    const img = await new Promise((ok, mal) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => mal(new Error("No se pudo leer la foto."));
      i.src = URL.createObjectURL(file);
    });
    const k = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(img.src);
    const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.85));
    let r;
    try { r = await fetch("/api/panel/fotos", { method: "POST", headers: { "content-type": "image/jpeg" }, body: blob, credentials: "same-origin" }); }
    catch (e) { throw new Error("Sin conexión. No se subió la foto."); }
    const res = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(res.error || "No se pudo subir la foto.");
    return res.url;
  }

  /* ---------- Portada y campañas ---------- */
  // Sube foto (reducida) o video (tal cual) y devuelve su dirección
  async function subirArchivo(file) {
    if (file.type.startsWith("image/")) return subirFoto(file);
    if (!/^video\/(mp4|quicktime)$/.test(file.type)) throw new Error("El video debe ser MP4 o MOV.");
    if (file.size > 90 * 1024 * 1024) throw new Error("El video pesa más de 90 MB. Recórtalo o comprímelo.");
    let r;
    try { r = await fetch("/api/panel/videos", { method: "POST", headers: { "content-type": file.type }, body: file, credentials: "same-origin" }); }
    catch (e) { throw new Error("Sin conexión. No se subió el video."); }
    const res = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(res.error || "No se pudo subir el video.");
    return res.url;
  }

  const DESTINOS = { inmediata: "Catálogo de entrega inmediata", encargos: "Cómo funcionan los encargos", cotizar: "Cotizar por WhatsApp" };
  const TIPOS_IR = { todo: "Todo el catálogo", marca: "Una marca", genero: "Mujer / Hombre / Tecnología", categoria: "Una categoría" };
  const irTipo = (ir) => (ir?.marca ? "marca" : ir?.genero ? "genero" : ir?.categoria ? "categoria" : "todo");
  const campoTxt = (lab, k, v, extra = "") => `<div class="campo"><label>${lab}</label><input data-k="${k}" value="${esc(v ?? "")}" ${extra}></div>`;
  const archivo = (lab, k, url, acepta) => `<div class="campo"><label>${lab}</label>
    <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
      ${url ? (/\.(mp4|mov)$/i.test(url) ? `<video src="${esc(url)}" muted playsinline style="width:72px;height:96px;object-fit:cover;border-radius:6px;background:#222"></video>`
        : `<img src="${esc(url)}" alt="" style="width:72px;height:96px;object-fit:cover;border-radius:6px">`) : `<span class="mini-ph">—</span>`}
      <label class="btn btn--linea">${url ? "Cambiar" : "Subir"}<input type="file" accept="${acepta}" hidden data-archivo="${k}"></label>
      ${url ? `<button type="button" class="btn btn--linea" data-quitar-archivo="${k}">Quitar</button>` : ""}
    </div></div>`;

  function vPortada() {
    const P = D.portada;
    const caja = (id, titulo, sub, cuerpo) => `<section class="caja" data-bloque="${id}">
      <div class="caja__cab"><h2>${titulo}</h2><button class="btn btn--negro" data-guardar="${id}">Guardar</button></div>
      ${sub ? `<p class="pista" style="margin-top:0">${sub}</p>` : ""}${cuerpo}</section>`;
    const quitarItem = (lista, i, min) => (lista.length > min ? `<button type="button" class="btn btn--linea" data-quitar-item="${lista}|${i}">Quitar</button>` : "");
    const mover = (lista, i, n) => `${i > 0 ? `<button type="button" class="btn btn--linea" data-subir="${lista}|${i}" aria-label="Subir">↑</button>` : ""}${i < n - 1 ? `<button type="button" class="btn btn--linea" data-bajar="${lista}|${i}" aria-label="Bajar">↓</button>` : ""}`;
    const marcasCats = (tipo) => tipo === "marca" ? C.marcas : tipo === "genero" ? ["mujer", "hombre", "tecnologia"] : [...new Set(D.productos.map((p) => p.categoria))].sort();

    return cabeza("Portada y campañas", "Lo que guardes aquí se ve de inmediato en la página de inicio") +
      caja("anuncios", "Barra de anuncios", "Un mensaje por línea. Van rotando arriba de la tienda.",
        `<div class="campo"><textarea id="anuncios" rows="4" style="padding:10px 12px">${esc(P.anuncios.join("\n"))}</textarea></div>`) +

      caja("hero", "Portada (videos grandes)", "Usa videos verticales de celular. La foto se ve mientras carga el video.",
        P.hero.map((h, i) => `<div class="camp" data-item="hero|${i}" style="display:block;padding:14px;border:1px solid var(--gris-2);border-radius:10px;margin-bottom:12px">
          <b>Lámina ${i + 1}</b>
          <div class="rejilla-2">${archivo("Video", "video", h.video, "video/mp4,video/quicktime")}${archivo("Foto", "imagen", h.imagen, "image/*")}
            ${campoTxt("Texto pequeño", "eyebrow", h.eyebrow)}${campoTxt("Título", "titulo", h.titulo)}
            ${campoTxt("Título en dorado", "acento", h.acento)}${campoTxt("Botón", "boton", h.boton)}</div>
          ${campoTxt("Descripción", "texto", h.texto)}
          <div class="campo"><label>El botón lleva a</label><select data-k="destino">${Object.entries(DESTINOS).map(([k, v]) => `<option value="${k}" ${k === h.destino ? "selected" : ""}>${v}</option>`).join("")}</select></div>
          <div class="modal__pie">${mover("hero", i, P.hero.length)}${quitarItem("hero", i, 1)}</div></div>`).join("") +
        `<button type="button" class="btn btn--linea" data-agregar="hero">+ Agregar lámina</button>`) +

      caja("campanas", "Banners de campaña", "Temporadas, promociones o colecciones. Foto vertical.",
        P.campanas.map((c, i) => { const t = irTipo(c.ir); return `<div class="camp" data-item="campanas|${i}" style="display:block;padding:14px;border:1px solid var(--gris-2);border-radius:10px;margin-bottom:12px">
          <b>Banner ${i + 1}</b>
          <div class="rejilla-2">${archivo("Foto", "imagen", c.imagen, "image/*")}
            ${campoTxt("Marca o sección (arriba)", "marca", c.marca)}${campoTxt("Palabra en cursiva", "cursiva", c.cursiva)}
            ${campoTxt("Título", "titulo", c.titulo)}${campoTxt("Botón", "boton", c.boton)}
            <div class="campo"><label>El botón lleva a</label><select data-ir-tipo>${Object.entries(TIPOS_IR).map(([k, v]) => `<option value="${k}" ${k === t ? "selected" : ""}>${v}</option>`).join("")}</select></div>
            ${t === "todo" ? "" : `<div class="campo"><label>¿Cuál?</label><select data-ir-valor>${marcasCats(t).map((v) => `<option ${v === c.ir[t] ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></div>`}
          </div>
          <div class="modal__pie">${mover("campanas", i, P.campanas.length)}${quitarItem("campanas", i, 0)}</div></div>`; }).join("") +
        `<button type="button" class="btn btn--linea" data-agregar="campanas">+ Agregar banner</button>`) +

      caja("videos", "Videos de secciones", "",
        `<div class="rejilla-2">${[["mujer", "Mujer"], ["hombre", "Hombre"], ["presentacion", "Quién está detrás"]].map(([k, n]) => `<div data-item="videos|${k}" style="padding:14px;border:1px solid var(--gris-2);border-radius:10px">
          <b>${n}</b>${archivo("Video", "video", P.videos[k]?.video, "video/mp4,video/quicktime")}${archivo("Foto", "imagen", P.videos[k]?.imagen, "image/*")}</div>`).join("")}</div>`) +

      caja("favoritos", "Favoritos de la semana", "Marca los productos que quieres mostrar (en ese orden de la lista).",
        `<div class="rejilla-2" data-item="favoritos|0">${campoTxt("Título", "titulo", P.favoritos.titulo)}${campoTxt("Subtítulo", "subtitulo", P.favoritos.subtitulo)}</div>
        <div class="tareas" style="columns:2;margin-top:10px">${D.productos.filter((p) => p.publicado).map((p) => `<label class="interr" style="display:flex;break-inside:avoid"><input type="checkbox" data-fav="${p.id}" ${P.favoritos.productos.includes(p.id) ? "checked" : ""}><span>${esc(p.marca + " · " + p.nombre)}</span></label>`).join("")}</div>`);
  }

  function enlazarPortada() {
    const P = D.portada;
    const blanco = { hero: { eyebrow: "", titulo: "", acento: "", texto: "", boton: "Ver catálogo", destino: "inmediata", imagen: "", video: "" },
      campanas: { imagen: "", marca: "", titulo: "", cursiva: "", boton: "Ver más", ir: {} } };
    const objeto = (ref) => { const [l, i] = ref.split("|"); return l === "favoritos" ? P.favoritos : l === "videos" ? (P.videos[i] = P.videos[i] || {}) : P[l][Number(i)]; };
    const redibujar = () => dibujar("portada");

    $$("[data-item] input[data-k], [data-item] select[data-k]").forEach((x) => x.addEventListener("input", () => { objeto(x.closest("[data-item]").dataset.item)[x.dataset.k] = x.value; }));
    $("#anuncios").addEventListener("input", (e) => { P.anuncios = e.target.value.split("\n").map((t) => t.trim()).filter(Boolean); });
    $$("[data-ir-tipo]").forEach((x) => x.addEventListener("change", () => {
      const o = objeto(x.closest("[data-item]").dataset.item);
      o.ir = x.value === "todo" ? {} : { [x.value]: x.value === "marca" ? C.marcas[0] : x.value === "genero" ? "mujer" : (D.productos[0]?.categoria || "") };
      redibujar();
    }));
    $$("[data-ir-valor]").forEach((x) => x.addEventListener("change", () => { const o = objeto(x.closest("[data-item]").dataset.item); o.ir = { [irTipo(o.ir)]: x.value }; }));
    $$("[data-fav]").forEach((x) => x.addEventListener("change", () => {
      const id = Number(x.dataset.fav);
      P.favoritos.productos = x.checked ? [...P.favoritos.productos, id] : P.favoritos.productos.filter((n) => n !== id);
    }));
    $$("[data-archivo]").forEach((inp) => inp.addEventListener("change", async () => {
      const f = inp.files[0];
      if (!f) return;
      const etiqueta = inp.parentElement;
      etiqueta.firstChild.textContent = "Subiendo…";
      try { objeto(inp.closest("[data-item]").dataset.item)[inp.dataset.archivo] = await subirArchivo(f); aviso("Archivo subido. Recuerda tocar Guardar."); redibujar(); }
      catch (e) { aviso(e.message); etiqueta.firstChild.textContent = "Subir"; }
    }));
    $$("[data-quitar-archivo]").forEach((b) => b.addEventListener("click", () => { objeto(b.closest("[data-item]").dataset.item)[b.dataset.quitarArchivo] = ""; redibujar(); }));
    $$("[data-agregar]").forEach((b) => b.addEventListener("click", () => { P[b.dataset.agregar].push(JSON.parse(JSON.stringify(blanco[b.dataset.agregar]))); redibujar(); }));
    $$("[data-quitar-item]").forEach((b) => b.addEventListener("click", () => {
      if (!confirm("¿Quitar este bloque? (Se aplica al tocar Guardar)")) return;
      const [l, i] = b.dataset.quitarItem.split("|"); P[l].splice(Number(i), 1); redibujar();
    }));
    const intercambiar = (ref, d) => { const [l, i] = ref.split("|"); const a = P[l], n = Number(i); [a[n], a[n + d]] = [a[n + d], a[n]]; redibujar(); };
    $$("[data-subir]").forEach((b) => b.addEventListener("click", () => intercambiar(b.dataset.subir, -1)));
    $$("[data-bajar]").forEach((b) => b.addEventListener("click", () => intercambiar(b.dataset.bajar, 1)));

    $$("[data-guardar]").forEach((b) => b.addEventListener("click", async () => {
      const k = b.dataset.guardar;
      if (k === "anuncios" && !P.anuncios.length) return aviso("Escribe al menos un anuncio.");
      if (k === "hero" && P.hero.some((h) => !h.titulo || (!h.video && !h.imagen))) return aviso("Cada lámina necesita título y una foto o video.");
      if (k === "campanas" && P.campanas.some((c) => !c.titulo || !c.imagen)) return aviso("Cada banner necesita título y foto.");
      b.disabled = true;
      try { P[k] = (await api("config/" + k, "PUT", { valor: P[k] })).valor; aviso("Guardado. Ya se ve en la tienda."); }
      catch (e) { aviso(e.message); }
      b.disabled = false;
    }));
  }

  /* ---------- Utilidad ---------- */
  let per = { tipo: "quincena", ref: null };
  const sumarDias = (f, n) => { const d = new Date(f + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  function rangoUtil() {
    const ref = per.ref || hoy();
    const [a, m, d] = ref.split("-").map(Number);
    const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
    const mm = String(m).padStart(2, "0");
    if (per.tipo === "dia") return [ref, ref];
    if (per.tipo === "mes") return [`${a}-${mm}-01`, `${a}-${mm}-${ultimo}`];
    return d <= 15 ? [`${a}-${mm}-01`, `${a}-${mm}-15`] : [`${a}-${mm}-16`, `${a}-${mm}-${ultimo}`];
  }
  function moverPer(sentido) {
    const [d, h] = rangoUtil();
    per.ref = sentido < 0 ? sumarDias(d, -1) : sumarDias(h, 1);
  }
  function etiquetaPer() {
    const [d, h] = rangoUtil();
    const f = (x) => new Date(x + "T12:00:00").toLocaleDateString("es-CO", { day: "numeric", month: "short" });
    if (per.tipo === "dia") return new Date(d + "T12:00:00").toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" });
    if (per.tipo === "mes") return new Date(d + "T12:00:00").toLocaleDateString("es-CO", { month: "long", year: "numeric" });
    return `Del ${f(d)} al ${f(h)}`;
  }
  function vUtilidad() {
    const u = D.utilidad, r = u.resumen;
    const kpi = (t, v, n, cls = "") => `<div class="kpi ${cls}"><span>${t}</span><b>${v}</b>${n ? `<small>${n}</small>` : ""}</div>`;
    return cabeza("Utilidad", `¿Cuánto me queda de verdad? · ${esc(etiquetaPer())}`, `<button class="btn btn--linea" id="utGasto">+ Registrar gasto</button>`) +
      `<div class="per-sel">
        <div class="filtros-p">${[["dia", "Día"], ["quincena", "Quincena"], ["mes", "Mes"]].map(([k, n]) => `<button data-per="${k}" class="${per.tipo === k ? "on" : ""}">${n}</button>`).join("")}</div>
        <div class="per-nav"><button class="btn btn--linea" id="perAnt" aria-label="Anterior">‹</button><button class="btn btn--linea" id="perHoy">Hoy</button><button class="btn btn--linea" id="perSig" aria-label="Siguiente">›</button></div>
      </div>
      <div class="kpis">
        ${kpi("Ventas", pesos(r.ventas), `${r.unidades} unidad${r.unidades === 1 ? "" : "es"} entregadas`)}
        ${kpi("Costo de lo vendido", "−" + pesos(r.costo), "Lo que costó la mercancía")}
        ${kpi("Ganancia bruta", pesos(r.gananciaBruta), "Ventas menos costo")}
        ${kpi("Envíos gratis asumidos", "−" + pesos(r.envios), `A ${pesos(u.envioAsumido)} cada envío gratis`)}
        ${kpi("Otros gastos", "−" + pesos(r.gastos), "Guías, empaques, publicidad…")}
        ${kpi("UTILIDAD NETA", pesos(r.utilidadNeta), `Margen neto ${String(r.margen).replace(".", ",")}% de las ventas`, "kpi--oro")}
      </div>
      ${r.sinCosto ? `<p class="error">Hay ${r.sinCosto} venta${r.sinCosto === 1 ? "" : "s"} de productos sin costo: la utilidad real es menor. Agrega el costo al producto en Inventario.</p>` : ""}
      <section class="caja"><div class="caja__cab"><h2>Dinero que entró en el periodo</h2></div>
        <div class="tabla-envoltura"><table class="tabla"><thead><tr><th>Medio</th><th class="num">Ventas entregadas</th><th class="num">Abonos por entregar</th><th class="num">Total</th></tr></thead>
        <tbody>${u.dinero.map((x) => `<tr><td data-t="Medio">${esc(x.medio)}</td><td data-t="Ventas ya entregadas" class="num">${pesos(x.ventasCerradas)}</td><td data-t="Abonos" class="num">${pesos(x.abonosPendientes)}</td><td data-t="Total" class="num"><b>${pesos(x.ventasCerradas + x.abonosPendientes)}</b></td></tr>`).join("")}</tbody></table></div>
        <p class="pista">Bancolombia y Bre-B van a la misma cuenta. La tarjeta incluye el 5% de recargo que cobra Bold.</p></section>
      <section class="caja"><div class="caja__cab"><h2>Ventas cerradas</h2></div>
        ${u.ventas.length ? `<div class="tabla-envoltura"><table class="tabla"><thead><tr><th>Entrega</th><th>Producto</th><th>Canal</th><th class="num">Venta</th><th class="num">Costo</th><th class="num">Ganancia</th></tr></thead>
        <tbody>${u.ventas.map((x) => `<tr><td data-t="Entrega">${fechaCorta(x.fecha)}<small>${esc(x.ref)}</small></td><td data-t="Producto">${x.cantidad} × ${esc(x.producto)}${x.codigo ? `<small>${esc(x.codigo)}</small>` : ""}</td><td data-t="Canal">${esc(x.canal)}</td>
          <td data-t="Venta" class="num">${pesos(x.venta)}</td><td data-t="Costo" class="num">${x.sinCosto ? "—" : pesos(x.costo)}</td><td data-t="Ganancia" class="num pos">${pesos(x.ganancia)}</td></tr>`).join("")}</tbody></table></div>` : `<p class="vacio">No hay ventas entregadas en este periodo.</p>`}</section>
      <section class="caja"><div class="caja__cab"><h2>Gastos del periodo</h2></div>
        ${u.gastos.length ? `<div class="tabla-envoltura"><table class="tabla"><thead><tr><th>Fecha</th><th>Concepto</th><th class="num">Valor</th></tr></thead>
        <tbody>${u.gastos.map((x) => `<tr><td data-t="Fecha">${fechaCorta(x.fecha)}</td><td data-t="Concepto">${esc(x.concepto)}${x.ref ? `<small>${esc(x.ref)}</small>` : ""}</td><td data-t="Valor" class="num neg">−${pesos(x.valor)}</td></tr>`).join("")}</tbody></table></div>` : `<p class="vacio">No hay gastos en este periodo.</p>`}</section>
      <p class="pista">Cuenta como venta lo que está <b>Entregado</b> (web) o registrado como <b>venta externa</b>. Un envío gratis de la web se descuenta automáticamente a ${pesos(u.envioAsumido)}.</p>`;
  }
  function enlazarUtilidad() {
    $$("[data-per]").forEach((b) => b.addEventListener("click", () => { per.tipo = b.dataset.per; recargar(); }));
    $("#perAnt").addEventListener("click", () => { moverPer(-1); recargar(); });
    $("#perSig").addEventListener("click", () => { moverPer(1); recargar(); });
    $("#perHoy").addEventListener("click", () => { per.ref = null; recargar(); });
    $("#utGasto").addEventListener("click", abrirGasto);
  }

  /* ---------- Cupones ---------- */
  // Sección de solo lectura: el navegador desactiva todo lo que haya dentro
  const soloVer = (permiso, html) => (puede(permiso) ? html : `<p class="pista">Solo lectura: los cambios los hace el Jefe.</p><fieldset class="solo-ver" disabled>${html}</fieldset>`);

  function vCupones() {
    const fila = (c, i) => `<div class="cup-fila" data-i="${i}">
      <div class="campo"><label>Código</label><input class="cup-cod" value="${esc(c.codigo)}" maxlength="20" placeholder="Ej. ANA10" autocapitalize="characters"></div>
      <div class="campo"><label>Descuento %</label><input class="cup-pct" inputmode="numeric" value="${esc(c.porcentaje)}" maxlength="2"></div>
      <label class="interr"><input type="checkbox" class="cup-act" ${c.activo ? "checked" : ""}><span>Activo</span></label>
      <small class="cup-usos">${c.usos != null ? `${c.usos} pedido${c.usos === 1 ? "" : "s"}` : "nuevo"}</small>
      <button type="button" class="btn btn--linea cup-x" aria-label="Quitar">Quitar</button></div>`;
    return cabeza("Cupones", "Códigos de descuento para influencers y campañas", `<button class="btn btn--negro" id="cupGuardar">Guardar</button>`) +
      `<section class="caja"><div id="cupLista">${D.cupones.map(fila).join("") || `<p class="vacio">Aún no hay cupones.</p>`}</div>
        <p><button class="btn btn--linea" id="cupNuevo">+ Agregar cupón</button></p></section>
      <p class="pista">El cliente escribe el código al pagar. El cupón <b>no se suma</b> al 10% por 3 prendas: se aplica el descuento más alto. Para pausar un código, desmarca <b>Activo</b>. Los pedidos con cupón quedan marcados en la dirección ("[CUPÓN CÓDIGO]") y aquí ves cuántos lleva cada uno. Recuerda tocar <b>Guardar</b>.</p>`;
  }
  function enlazarCupones() {
    const leerFilas = () => $$(".cup-fila").map((f) => ({ codigo: $(".cup-cod", f).value.trim().toUpperCase(), porcentaje: Number($(".cup-pct", f).value), activo: $(".cup-act", f).checked, usos: D.cupones[Number(f.dataset.i)]?.usos }));
    $("#cupNuevo").addEventListener("click", () => { D.cupones = [...leerFilas(), { codigo: "", porcentaje: 10, activo: true }]; dibujar("cupones"); });
    $$(".cup-x").forEach((b) => b.addEventListener("click", () => { const i = Number(b.closest(".cup-fila").dataset.i); const l = leerFilas(); l.splice(i, 1); D.cupones = l; dibujar("cupones"); }));
    $("#cupGuardar").addEventListener("click", async (e) => {
      e.target.disabled = true;
      try { D.cupones = (await api("cupones", "PUT", { cupones: leerFilas() })).cupones; aviso("Cupones guardados"); dibujar("cupones"); }
      catch (x) { aviso(x.message); e.target.disabled = false; }
    });
  }

  /* ---------- Finanzas ---------- */
  function vFinanzas() {
    const f = D.finanzas;
    const [a, m] = f.mes.split("-").map(Number);
    const nombreMes = new Date(a, m - 1, 15).toLocaleDateString("es-CO", { month: "long", year: "numeric" });
    const kpi = (t, v, n, cls = "") => `<div class="kpi ${cls}"><span>${t}</span><b>${v}</b>${n ? `<small>${n}</small>` : ""}</div>`;
    const movs = [
      ...f.pagos.map((x) => ({ fecha: x.fecha, concepto: `${x.tipo === "abono" ? "Abono" : x.tipo === "saldo" ? "Saldo" : "Pago"} ${x.ref}${x.medio ? " · " + x.medio : ""}`, valor: x.valor, anulado: !!x.anulado, retenido: x.retenido })),
      ...f.gastos.map((g) => ({ fecha: g.fecha, concepto: g.concepto + (g.ref ? ` (${g.ref})` : ""), valor: -g.valor, id: g.id })),
    ].sort((x, y) => y.fecha.localeCompare(x.fecha));
    return cabeza("Finanzas", `<input type="month" id="mes" value="${f.mes}" aria-label="Mes" style="min-height:36px"> · ${esc(nombreMes)}`, `<button class="btn btn--negro" id="nuevoGasto">+ Registrar gasto</button>`) +
      `<div class="kpis">
        ${kpi("Ventas del mes", pesos(f.ventas.total), `${f.ventas.n} pedidos con abono`)}
        ${kpi("Dinero recibido", pesos(f.recibido), "Pagos registrados en el mes")}
        ${kpi("Gastos", pesos(f.gastado), "Registrados en el mes")}
        ${kpi("Recibido menos gastos", pesos(f.recibido - f.gastado), "Caja del mes", "kpi--oro")}
        ${kpi("Saldos por cobrar", pesos(f.porCobrar), "Todos los pedidos activos")}
        ${kpi("Abonos de cancelados", pesos(f.retenido.mes), `${f.retenido.n} ${f.retenido.n === 1 ? "pedido" : "pedidos"} este mes · total histórico ${pesos(f.retenido.total)}`)}
      </div>
      <section class="caja"><div class="caja__cab"><h2>Movimientos</h2></div>
        ${movs.length ? `<div class="tabla-envoltura"><table class="tabla tabla--movs"><thead><tr><th>Fecha</th><th>Concepto</th><th class="num">Valor</th><th></th></tr></thead>
        <tbody>${movs.map((x) => `<tr><td data-t="Fecha">${fechaCorta(x.fecha)}</td><td data-t="Concepto">${esc(x.concepto)}${x.anulado ? `<small>Pedido cancelado · ${x.retenido ? "me quedé con " + pesos(x.retenido) + " (casilla aparte)" : "no suma"}</small>` : ""}</td>
          <td data-t="Valor" class="num ${x.anulado ? "anulado" : x.valor < 0 ? "neg" : "pos"}">${x.valor < 0 ? "−" : "+"}${pesos(Math.abs(x.valor))}</td>
          <td>${x.id && esJefe() ? `<button class="btn btn--linea" data-borrar-gasto="${x.id}" aria-label="Borrar gasto">Borrar</button>` : ""}</td></tr>`).join("")}</tbody></table></div>`
          : `<p class="vacio">No hay movimientos en este mes.</p>`}
      </section>
      <p class="pista">Los abonos y saldos se registran desde cada pedido (toca el número del pedido).</p>`;
  }

  function abrirGasto() {
      const { modal, cerrar } = abrirModal(`<form class="modal__caja" novalidate>
        <div class="modal__cab"><h2>Registrar gasto</h2><button type="button" class="modal__x" aria-label="Cerrar">×</button></div>
        <div class="campo"><label for="gConcepto">¿En qué se gastó?</label><input id="gConcepto" placeholder="Guías, cajas de regalo, publicidad, empaques…" required></div>
        <div class="rejilla-2">
          <div class="campo"><label for="gValor">Valor (COP)</label><input id="gValor" inputmode="numeric" required></div>
          <div class="campo"><label for="gFecha">Fecha</label><input id="gFecha" type="date" value="${hoy()}"></div>
          <div class="campo"><label for="gRef">Pedido (opcional)</label><input id="gRef" placeholder="SR-101"></div>
        </div>
        <p class="pista">No registres aquí la compra de la mercancía: ya se cuenta con el <b>costo</b> de cada producto al venderlo.</p>
        <p class="error" id="errGasto" hidden></p>
        <div class="modal__pie"><button class="btn btn--negro" type="submit">Guardar gasto</button></div>
      </form>`);
      $("#gConcepto", modal).focus();
      $("form", modal).addEventListener("submit", (e) => {
        e.preventDefault();
        enviando(e.target, "#errGasto", async () => {
          const ref = $("#gRef", modal).value.trim().toUpperCase();
          await api("gastos", "POST", { concepto: $("#gConcepto", modal).value, valor: numero($("#gValor", modal).value), fecha: $("#gFecha", modal).value, ref: ref || undefined });
          cerrar(); aviso("Gasto registrado"); recargar();
        });
      });
  }

  function enlazarFinanzas() {
    $("#mes").addEventListener("change", (e) => { if (e.target.value) { D.mes = e.target.value; recargar(); } });
    $$("[data-borrar-gasto]").forEach((b) => b.addEventListener("click", async () => {
      if (!confirm("¿Borrar este gasto?")) return;
      try { await api("gastos/" + b.dataset.borrarGasto, "DELETE"); aviso("Gasto borrado"); recargar(); } catch (e) { aviso(e.message); }
    }));
    $("#nuevoGasto").addEventListener("click", abrirGasto);
  }

  /* ---------- Equipo y roles ---------- */
  const claveTemporal = () => {
    const l = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    return [...crypto.getRandomValues(new Uint8Array(12))].map((n) => l[n % l.length]).join("");
  };
  function mostrarClave(nombre, usuario, clave) {
    abrirModal(`<div class="modal__caja">
      <div class="modal__cab"><h2>Datos de ingreso</h2><button type="button" class="modal__x" aria-label="Cerrar">×</button></div>
      <p>Envíale esto a <b>${esc(nombre)}</b>. Al entrar, el panel le pedirá crear su propia contraseña.</p>
      <p>Panel: <b>${esc(location.origin)}/panel.html</b><br>Usuario: <b>${esc(usuario)}</b><br>Contraseña temporal: <b style="font-family:monospace;font-size:18px">${esc(clave)}</b></p>
      <p class="pista">Esta contraseña no se vuelve a mostrar.</p>
    </div>`);
  }

  function vEquipo() {
    return cabeza("Equipo y roles", "Quién entra al panel y qué puede ver", `<button class="btn btn--negro" id="invitar">+ Agregar persona</button>`) +
      `<section class="caja"><div class="tabla-envoltura"><table class="tabla">
        <thead><tr><th>Persona</th><th>Usuario</th><th>Rol</th><th>Acceso</th><th></th></tr></thead>
        <tbody>${D.equipo.map((u) => {
          const yo = u.id === sesion.usuario.id;
          return `<tr><td data-t="Persona"><b>${esc(u.nombre)}</b>${u.debe_cambiar ? "<small>Aún no crea su contraseña</small>" : ""}</td><td data-t="Usuario">${esc(u.usuario)}</td>
          <td data-t="Rol"><select data-rol="${u.id}" ${yo ? "disabled" : ""} aria-label="Rol de ${esc(u.nombre)}">${Object.entries(ROLES).map(([k, r]) => `<option value="${k}" ${k === u.rol ? "selected" : ""}>${r}</option>`).join("")}</select></td>
          <td data-t="Acceso"><label class="interr"><input type="checkbox" data-activo="${u.id}" ${u.activo ? "checked" : ""} ${yo ? "disabled" : ""}><span>${u.activo ? "Activo" : "Sin acceso"}</span></label></td>
          <td>${yo ? "" : `<button class="btn btn--linea" data-reset="${u.id}">Nueva contraseña</button>`}</td></tr>`;
        }).join("")}</tbody>
      </table></div></section>
      <section class="caja"><div class="caja__cab"><h2>Qué ve cada rol</h2></div>
        <ul class="tareas">${Object.entries(ROLES).map(([k, r]) => `<li><b>${r}:</b> ${QUE_VE[k]}</li>`).join("")}</ul></section>`;
  }

  function enlazarEquipo() {
    const persona = (id) => D.equipo.find((u) => u.id === Number(id));
    const cambiar = async (id, datos, msg) => {
      try { D.equipo = (await api("equipo/" + id, "PATCH", datos)).equipo; aviso(msg); } catch (e) { aviso(e.message); }
      dibujar("equipo");
    };
    $$("[data-rol]").forEach((s) => s.addEventListener("change", () => cambiar(s.dataset.rol, { rol: s.value }, "Rol actualizado")));
    $$("[data-activo]").forEach((c) => c.addEventListener("change", () => cambiar(c.dataset.activo, { activo: c.checked }, c.checked ? "Acceso activado" : "Acceso quitado")));
    $$("[data-reset]").forEach((b) => b.addEventListener("click", async () => {
      const u = persona(b.dataset.reset);
      if (!confirm(`¿Crear una contraseña temporal nueva para ${u.nombre}? La actual dejará de servir.`)) return;
      const clave = claveTemporal();
      try { D.equipo = (await api("equipo/" + u.id, "PATCH", { clave })).equipo; dibujar("equipo"); mostrarClave(u.nombre, u.usuario, clave); } catch (e) { aviso(e.message); }
    }));
    $("#invitar").addEventListener("click", () => {
      const { modal, cerrar } = abrirModal(`<form class="modal__caja" novalidate>
        <div class="modal__cab"><h2>Agregar persona</h2><button type="button" class="modal__x" aria-label="Cerrar">×</button></div>
        <div class="rejilla-2">
          <div class="campo"><label for="eNombre">Nombre</label><input id="eNombre" required></div>
          <div class="campo"><label for="eUsuario">Usuario (sin espacios)</label><input id="eUsuario" autocapitalize="none" spellcheck="false" required></div>
          <div class="campo"><label for="eRol">Rol</label><select id="eRol">${Object.entries(ROLES).map(([k, r]) => `<option value="${k}" ${k === "vendedor" ? "selected" : ""}>${r}</option>`).join("")}</select></div>
        </div>
        <p class="error" id="errPersona" hidden></p>
        <div class="modal__pie"><button class="btn btn--negro" type="submit">Crear acceso</button></div>
      </form>`);
      const nom = $("#eNombre", modal), usu = $("#eUsuario", modal);
      nom.focus();
      nom.addEventListener("input", () => { if (!usu.dataset.tocado) usu.value = nom.value.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "").slice(0, 20); });
      usu.addEventListener("input", () => { usu.dataset.tocado = "1"; });
      $("form", modal).addEventListener("submit", (e) => {
        e.preventDefault();
        enviando(e.target, "#errPersona", async () => {
          const clave = claveTemporal();
          const datos = { nombre: nom.value.trim(), usuario: usu.value.trim().toLowerCase(), rol: $("#eRol", modal).value, clave };
          D.equipo = (await api("equipo", "POST", datos)).equipo;
          cerrar(); dibujar("equipo"); mostrarClave(datos.nombre, datos.usuario, clave);
        });
      });
    });
  }

  /* ---------- Enrutador ---------- */
  const VISTAS = {
    resumen: [vResumen, enlazarVerPedido], pedidos: [vPedidos, () => { enlazarPedidos(); enlazarVerPedido(); }],
    inventario: [vInventario, enlazarInventario], portada: [() => soloVer("portada", vPortada()), enlazarPortada], cupones: [() => soloVer("portada", vCupones()), enlazarCupones], utilidad: [vUtilidad, enlazarUtilidad], finanzas: [vFinanzas, enlazarFinanzas], equipo: [() => soloVer("equipo", vEquipo()), enlazarEquipo],
  };
  let cambiandoClave = false;
  let pidiendo = 0;

  function seccionActual() {
    const s = location.hash.slice(1);
    return secciones().includes(s) ? s : secciones()[0];
  }

  // Trae del servidor lo que necesita la sección y vuelve a dibujar
  async function recargar() {
    const s = seccionActual();
    const turno = ++pidiendo;
    const lista = [...NECESITA[s], ...(s === "resumen" && puede("pedidos") ? ["pedidos"] : [])];
    try {
      await Promise.all(lista.map((k) => CARGAS[k]()));
      if (turno === pidiendo) dibujar(s);
    } catch (e) {
      if (turno !== pidiendo || !sesion) return;
      app.innerHTML = marco(s, falloCarga(SECCIONES[s].nombre, e));
      enlazarMarco();
      $("#reintentar").addEventListener("click", recargar);
    }
  }

  function enlazarMarco() {
    $("#salir").addEventListener("click", salir);
  }

  function dibujar(s) {
    const [vista, enlazar] = VISTAS[s];
    const y = window.scrollY;
    const mismo = dibujar.ultima === s;
    app.innerHTML = marco(s, vista());
    dibujar.ultima = s;
    document.title = `${SECCIONES[s].nombre} · Panel`;
    enlazar();
    enlazarMarco();
    window.scrollTo(0, mismo ? y : 0);
    $(".pnl__nav .on")?.scrollIntoView({ block: "nearest", inline: "center" });
  }

  function render() {
    if (!sesion) {
      app.innerHTML = vLogin();
      document.title = `Panel · ${C.nombre}`;
      enlazarLogin();
      return;
    }
    if (location.hash === "#clave") cambiandoClave = true;
    if (sesion.usuario.debeCambiar || cambiandoClave) {
      app.innerHTML = vCambiarClave(sesion.usuario.debeCambiar);
      document.title = "Contraseña · Panel";
      enlazarCambiarClave();
      return;
    }
    const s = seccionActual();
    const hay = NECESITA[s].every((k) => (k === "productos" ? D.productos : D[k])) && (s !== "resumen" || !puede("pedidos") || D.pedidos);
    if (hay) dibujar(s);
    else { app.innerHTML = marco(s, cargando(SECCIONES[s].nombre)); enlazarMarco(); }
    recargar();
  }

  window.addEventListener("hashchange", () => {
    cambiandoClave = location.hash === "#clave";
    render();
  });

  // ¿Ya hay una sesión abierta?
  app.innerHTML = `<main class="login"><p class="login__sub">Cargando…</p></main>`;
  fetch("/api/panel/yo", { credentials: "same-origin" })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null)
    .then((yo) => { sesion = yo; render(); });
})();
