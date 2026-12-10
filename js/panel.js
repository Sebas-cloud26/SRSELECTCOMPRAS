/* =========================================================
   SR SELECT SHOP · PANEL DEL EQUIPO (versión de prueba)
   Sirve para ver cómo se verá el panel. Todo funciona dentro del navegador
   con datos de ejemplo: no hay servidor, no se guardan datos reales y
   los cambios no se publican en la tienda.
   La versión real (fase 1) tendrá inicio de sesión seguro en el servidor.
   ========================================================= */
(function () {
  "use strict";
  const C = window.SR_CONFIG;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const app = $("#app");

  const pesos = (n) => "$" + Math.round(n).toLocaleString("es-CO");
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const leer = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } };

  function aviso(txt) {
    const a = $("#aviso");
    a.textContent = txt;
    a.classList.add("ver");
    clearTimeout(aviso.t);
    aviso.t = setTimeout(() => a.classList.remove("ver"), 2600);
  }

  /* ---------- Usuarios de prueba ----------
     Solo para probar cómo se ve. En la versión real las contraseñas
     se guardan cifradas en el servidor, nunca dentro de la página. */
  const USUARIOS_DEMO = {
    jefe: { clave: "SRselect2026", nombre: "Jefe", rol: "dueno" },
    ventas: { clave: "ventas2026", nombre: "Vendedor de prueba", rol: "vendedor" },
  };

  const ROLES = {
    dueno: { nombre: "Dueño", secciones: ["resumen", "pedidos", "inventario", "portada", "finanzas", "equipo"] },
    vendedor: { nombre: "Ventas", secciones: ["resumen", "pedidos", "inventario"] },
    bodega: { nombre: "Bodega", secciones: ["inventario"] },
  };

  const SECCIONES = {
    resumen: { nombre: "Resumen", icono: '<path d="M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-4H4zM14 4v4h6V4z"/>' },
    pedidos: { nombre: "Pedidos", icono: '<path d="M6 7h12l-1 13H7L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/>' },
    inventario: { nombre: "Inventario", icono: '<path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7"/><path d="M12 11v10"/>' },
    portada: { nombre: "Portada y campañas", icono: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 15l5-5 4 4 3-3 6 6"/>' },
    finanzas: { nombre: "Finanzas", icono: '<path d="M12 3v18"/><path d="M17 7H9.5a3 3 0 0 0 0 6h5a3 3 0 0 1 0 6H6"/>' },
    equipo: { nombre: "Equipo y roles", icono: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>' },
  };

  /* ---------- Estados de un pedido ---------- */
  const ESTADOS = [
    { id: "pendiente", nombre: "Esperando abono", tono: "gris" },
    { id: "abonado", nombre: "Abono recibido", tono: "oro" },
    { id: "comprado", nombre: "Comprado en USA", tono: "oro" },
    { id: "camino", nombre: "En camino a Colombia", tono: "oro" },
    { id: "listo", nombre: "Saldo pagado, listo para despacho", tono: "negro" },
    { id: "entregado", nombre: "Entregado", tono: "ok" },
  ];
  const estadoPor = (id) => ESTADOS.find((e) => e.id === id) || ESTADOS[0];

  /* ---------- Datos de ejemplo (inventados, solo para ver el diseño) ---------- */
  const PEDIDOS_EJEMPLO = [
    { ref: "SR-2026-4821", fecha: "2026-12-09", cliente: "Cliente de ejemplo 1", ciudad: "Medellín", items: [{ id: 2, cant: 1, talla: "Única" }], estado: "pendiente" },
    { ref: "SR-2026-4790", fecha: "2026-12-08", cliente: "Cliente de ejemplo 2", ciudad: "Bogotá", items: [{ id: 6, cant: 1, talla: "41" }, { id: 9, cant: 1, talla: "Única" }], estado: "abonado" },
    { ref: "SR-2026-4733", fecha: "2026-12-05", cliente: "Cliente de ejemplo 3", ciudad: "Cali", items: [{ id: 4, cant: 1, talla: "Única" }], estado: "comprado" },
    { ref: "SR-2026-4702", fecha: "2026-12-02", cliente: "Cliente de ejemplo 4", ciudad: "Barranquilla", items: [{ id: 5, cant: 2, talla: "M" }], estado: "camino" },
    { ref: "SR-2026-4655", fecha: "2026-11-28", cliente: "Cliente de ejemplo 5", ciudad: "Pereira", items: [{ id: 1, cant: 1, talla: "40" }], estado: "listo" },
    { ref: "SR-2026-4610", fecha: "2026-11-24", cliente: "Cliente de ejemplo 6", ciudad: "Bucaramanga", items: [{ id: 7, cant: 1, talla: "S" }, { id: 3, cant: 1, talla: "M" }], estado: "entregado" },
  ];

  const GASTOS_EJEMPLO = [
    { fecha: "2026-12-06", concepto: "Compra en tienda USA (pedido SR-2026-4733)", valor: 820000 },
    { fecha: "2026-12-03", concepto: "Casillero y envío USA → Colombia", valor: 185000 },
    { fecha: "2026-11-29", concepto: "Compra en tienda USA (pedido SR-2026-4702)", valor: 290000 },
    { fecha: "2026-11-25", concepto: "Guías transportadora nacional", valor: 45000 },
  ];

  const EQUIPO_EJEMPLO = [
    { nombre: "Jefe", usuario: "jefe", rol: "dueno", activo: true },
    { nombre: "Vendedor de prueba", usuario: "ventas", rol: "vendedor", activo: true },
    { nombre: "Persona de bodega (ejemplo)", usuario: "bodega", rol: "bodega", activo: false },
  ];

  const copia = (x) => JSON.parse(JSON.stringify(x));
  let D = leer("sr_panel_demo", null);
  function datosIniciales() {
    return {
      pedidos: copia(PEDIDOS_EJEMPLO),
      gastos: copia(GASTOS_EJEMPLO),
      equipo: copia(EQUIPO_EJEMPLO),
      productos: copia(window.SR_PRODUCTOS || []).map((p) => ({ ...p, stock: Object.fromEntries(p.tallas.map((t) => [t.t, t.e === "disponible" ? 2 : 0])) })),
      campanas: copia(C.campanas || []),
    };
  }
  if (!D || !D.pedidos) D = datosIniciales();
  const salvar = () => guardar("sr_panel_demo", D);

  const prodPor = (id) => D.productos.find((p) => p.id === Number(id));
  const totalPedido = (pd) => pd.items.reduce((s, i) => s + (prodPor(i.id)?.precio || 0) * i.cant, 0);
  const abonoDe = (n) => Math.round((n * C.abonoPorcentaje) / 100);
  const fechaCorta = (f) => new Date(f + "T12:00:00").toLocaleDateString("es-CO", { day: "numeric", month: "short" });

  /* ---------- Sesión ---------- */
  let sesion = null;
  try { sesion = JSON.parse(sessionStorage.getItem("sr_panel_sesion")); } catch (e) {}

  function vLogin(error) {
    return `<main class="login">
      <form class="login__caja" id="formLogin" novalidate>
        <img src="assets/logo-mark.png" alt="" width="72" height="57" class="login__logo">
        <h1 class="login__tit">Panel del equipo</h1>
        <p class="login__sub">${esc(C.nombre)}</p>
        <div class="campo"><label for="usuario">Usuario</label><input id="usuario" autocomplete="username" autocapitalize="none" spellcheck="false" required></div>
        <div class="campo"><label for="clave">Contraseña</label>
          <div class="clave"><input id="clave" type="password" autocomplete="current-password" required>
          <button type="button" class="clave__ver" id="verClave" aria-label="Mostrar contraseña">Ver</button></div></div>
        <p class="error" id="errLogin" ${error ? "" : "hidden"}>${esc(error || "")}</p>
        <button class="btn btn--negro btn--ancho" type="submit">Ingresar</button>
        <p class="login__nota">Versión de prueba con datos de ejemplo. Nada de lo que hagas aquí cambia la tienda.</p>
        <a class="login__volver" href="index.html">← Volver a la tienda</a>
      </form>
    </main>`;
  }

  function enlazarLogin() {
    const f = $("#formLogin");
    $("#usuario").focus();
    $("#verClave").addEventListener("click", (e) => {
      const c = $("#clave");
      const ver = c.type === "password";
      c.type = ver ? "text" : "password";
      e.target.textContent = ver ? "Ocultar" : "Ver";
    });
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      const u = f.usuario.value.trim().toLowerCase();
      const k = f.clave.value;
      const quien = USUARIOS_DEMO[u];
      if (!u || !k) return mostrarError("Escribe tu usuario y tu contraseña.");
      if (!quien || quien.clave !== k) return mostrarError("Usuario o contraseña incorrectos.");
      sesion = { usuario: u, nombre: quien.nombre, rol: quien.rol };
      try { sessionStorage.setItem("sr_panel_sesion", JSON.stringify(sesion)); } catch (err) {}
      location.hash = "resumen";
      render();
    });
    function mostrarError(t) { const p = $("#errLogin"); p.textContent = t; p.hidden = false; }
  }

  /* ---------- Estructura del panel ---------- */
  const icono = (s) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SECCIONES[s].icono}</svg>`;

  function marco(seccion, contenido) {
    const permitidas = ROLES[sesion.rol].secciones;
    return `<div class="pnl">
      <aside class="pnl__lado">
        <a class="pnl__marca" href="#resumen"><img src="assets/logo-mark.png" alt="" width="40" height="32"><span>SR SELECT<small>Panel del equipo</small></span></a>
        <nav class="pnl__nav" aria-label="Secciones del panel">
          ${permitidas.map((s) => `<a href="#${s}" class="${s === seccion ? "on" : ""}" ${s === seccion ? 'aria-current="page"' : ""}>${icono(s)}<span>${SECCIONES[s].nombre}</span></a>`).join("")}
        </nav>
        <div class="pnl__yo">
          <div><b>${esc(sesion.nombre)}</b><span>${esc(ROLES[sesion.rol].nombre)}</span></div>
          <a href="index.html" target="_blank" rel="noopener">Ver tienda</a>
          <button id="salir">Cerrar sesión</button>
        </div>
      </aside>
      <main class="pnl__main">
        <div class="pnl__demo">Versión de prueba · datos de ejemplo · los cambios solo se ven en este dispositivo
          <button id="reiniciar">Restablecer ejemplo</button></div>
        ${contenido}
      </main>
    </div>`;
  }

  const cabeza = (titulo, sub, accion = "") =>
    `<header class="pnl__cab"><div><h1>${titulo}</h1>${sub ? `<p>${sub}</p>` : ""}</div>${accion}</header>`;

  const etiqueta = (estado) => { const e = estadoPor(estado); return `<span class="eti-est eti-est--${e.tono}">${esc(e.nombre)}</span>`; };

  /* ---------- Resumen ---------- */
  function vResumen() {
    const activos = D.pedidos.filter((p) => p.estado !== "entregado");
    const sinAbono = D.pedidos.filter((p) => p.estado === "pendiente");
    const vendido = D.pedidos.filter((p) => p.estado !== "pendiente").reduce((s, p) => s + totalPedido(p), 0);
    const unidades = D.productos.reduce((s, p) => s + Object.values(p.stock).reduce((a, b) => a + b, 0), 0);
    const kpi = (t, v, n) => `<div class="kpi"><span>${t}</span><b>${v}</b>${n ? `<small>${n}</small>` : ""}</div>`;
    return cabeza(`Hola, ${esc(sesion.nombre)}`, "Así va la tienda hoy") +
      `<div class="kpis">
        ${kpi("Pedidos activos", activos.length, `${sinAbono.length} esperando abono`)}
        ${kpi("Ventas con abono", pesos(vendido), "Pedidos con abono recibido")}
        ${kpi("Unidades en Colombia", unidades, "Entrega inmediata")}
        ${kpi("Productos publicados", D.productos.length, "En el catálogo")}
      </div>
      <section class="caja">
        <div class="caja__cab"><h2>Por hacer</h2><a href="#pedidos">Ver pedidos</a></div>
        <ul class="tareas">
          ${sinAbono.map((p) => `<li><span class="punto punto--gris"></span>Confirmar abono de <b>${esc(p.ref)}</b> · ${pesos(abonoDe(totalPedido(p)))}</li>`).join("")}
          ${D.pedidos.filter((p) => p.estado === "abonado").map((p) => `<li><span class="punto punto--oro"></span>Comprar en USA el pedido <b>${esc(p.ref)}</b></li>`).join("")}
          ${D.pedidos.filter((p) => p.estado === "listo").map((p) => `<li><span class="punto punto--negro"></span>Despachar <b>${esc(p.ref)}</b> a ${esc(p.ciudad)}</li>`).join("")}
        </ul>
      </section>
      <section class="caja">
        <div class="caja__cab"><h2>Últimos pedidos</h2></div>
        ${tablaPedidos(D.pedidos.slice(0, 4), false)}
      </section>`;
  }

  /* ---------- Pedidos ---------- */
  let filtroPedidos = "";
  function tablaPedidos(lista, editable) {
    if (!lista.length) return `<p class="vacio">No hay pedidos con ese estado.</p>`;
    return `<div class="tabla-envoltura"><table class="tabla">
      <thead><tr><th>Pedido</th><th>Cliente</th><th>Productos</th><th class="num">Total</th><th class="num">Abono 50%</th><th>Estado</th></tr></thead>
      <tbody>${lista.map((p) => {
        const t = totalPedido(p);
        return `<tr>
          <td data-t="Pedido"><b>${esc(p.ref)}</b><small>${fechaCorta(p.fecha)}</small></td>
          <td data-t="Cliente">${esc(p.cliente)}<small>${esc(p.ciudad)}</small></td>
          <td data-t="Productos">${p.items.map((i) => { const pr = prodPor(i.id); return `<div>${i.cant} × ${esc(pr ? pr.marca + " " + pr.nombre : "Producto")} <small>Talla ${esc(i.talla)}</small></div>`; }).join("")}</td>
          <td data-t="Total" class="num">${pesos(t)}</td>
          <td data-t="Abono" class="num">${pesos(abonoDe(t))}</td>
          <td data-t="Estado">${editable
            ? `<select data-ref="${esc(p.ref)}" aria-label="Estado de ${esc(p.ref)}">${ESTADOS.map((e) => `<option value="${e.id}" ${e.id === p.estado ? "selected" : ""}>${esc(e.nombre)}</option>`).join("")}</select>`
            : etiqueta(p.estado)}</td>
        </tr>`;
      }).join("")}</tbody></table></div>`;
  }

  function vPedidos() {
    const lista = filtroPedidos ? D.pedidos.filter((p) => p.estado === filtroPedidos) : D.pedidos;
    const n = (id) => D.pedidos.filter((p) => p.estado === id).length;
    return cabeza("Pedidos", "Cambia el estado de cada pedido a medida que avanza") +
      `<div class="filtros-p">
        <button data-f="" class="${!filtroPedidos ? "on" : ""}">Todos <span>${D.pedidos.length}</span></button>
        ${ESTADOS.map((e) => `<button data-f="${e.id}" class="${filtroPedidos === e.id ? "on" : ""}">${esc(e.nombre)} <span>${n(e.id)}</span></button>`).join("")}
      </div>
      <section class="caja">${tablaPedidos(lista, true)}</section>
      <p class="pista">En la versión real, los pedidos llegan aquí solos cuando un cliente confirma en la tienda, y al cambiar el estado se le puede avisar por WhatsApp.</p>`;
  }

  function enlazarPedidos() {
    $$(".filtros-p button").forEach((b) => b.addEventListener("click", () => { filtroPedidos = b.dataset.f; render(); }));
    $$("select[data-ref]").forEach((s) => s.addEventListener("change", () => {
      const p = D.pedidos.find((x) => x.ref === s.dataset.ref);
      p.estado = s.value;
      salvar();
      aviso(`${p.ref}: ${estadoPor(p.estado).nombre}`);
    }));
  }

  /* ---------- Inventario ---------- */
  let buscarInv = "";
  const miniFoto = (p) => p.fotos && p.fotos[0]
    ? `<img src="${esc(p.fotos[0])}" alt="">`
    : `<span class="mini-ph">${esc(p.marca.slice(0, 2))}</span>`;

  function vInventario() {
    const q = buscarInv.toLowerCase();
    const lista = D.productos.filter((p) => !q || `${p.nombre} ${p.marca} ${p.categoria}`.toLowerCase().includes(q));
    return cabeza("Inventario", "Productos, precios, tallas y fotos", `<button class="btn btn--negro" id="nuevoProd">+ Agregar producto</button>`) +
      `<div class="buscar-p"><input type="search" id="buscarInv" placeholder="Buscar por nombre, marca o categoría" value="${esc(buscarInv)}" aria-label="Buscar producto"></div>
      <div class="inv">${lista.map((p) => {
        const uds = Object.values(p.stock).reduce((a, b) => a + b, 0);
        return `<article class="inv__item">
          <div class="inv__foto">${miniFoto(p)}</div>
          <div class="inv__info"><small>${esc(p.marca)} · ${esc(p.categoria)}</small><b>${esc(p.nombre)}</b><span>${pesos(p.precio)}</span></div>
          <div class="inv__tallas">${p.tallas.map((t) => `<span class="talla-p talla-p--${t.e}" title="${esc(t.e)}">${esc(t.t)}${p.stock[t.t] ? ` · ${p.stock[t.t]}` : ""}</span>`).join("")}</div>
          <div class="inv__uds"><b>${uds}</b><small>en Colombia</small></div>
          <button class="btn btn--linea inv__edit" data-edit="${p.id}">Editar</button>
        </article>`;
      }).join("") || `<p class="vacio">No encontramos productos con esa búsqueda.</p>`}</div>
      <p class="pista">Leyenda de tallas: <span class="talla-p talla-p--disponible">Entrega inmediata</span> <span class="talla-p talla-p--pronto">Llega pronto</span> <span class="talla-p talla-p--encargo">Por encargo</span></p>`;
  }

  function enlazarInventario() {
    const b = $("#buscarInv");
    b.addEventListener("input", () => {
      buscarInv = b.value;
      const pos = b.selectionStart;
      render();
      const n = $("#buscarInv");
      n.focus();
      n.setSelectionRange(pos, pos);
    });
    $("#nuevoProd").addEventListener("click", () => abrirFicha(null));
    $$("[data-edit]").forEach((x) => x.addEventListener("click", () => abrirFicha(prodPor(x.dataset.edit))));
  }

  function abrirFicha(p) {
    const nuevo = !p;
    const d = p || { nombre: "", marca: "", categoria: "", genero: "mujer", precio: "", tallas: [], stock: {}, fotos: [] };
    const tallasTxt = d.tallas.map((t) => `${t.t}:${t.e === "disponible" ? d.stock[t.t] || 1 : t.e}`).join(", ");
    const modal = document.createElement("div");
    modal.className = "modal";
    modal.innerHTML = `<form class="modal__caja" novalidate>
      <div class="modal__cab"><h2>${nuevo ? "Agregar producto" : "Editar producto"}</h2><button type="button" class="modal__x" aria-label="Cerrar">×</button></div>
      <div class="fotos-p" id="fotosP">${(d.fotos || []).map((f) => `<img src="${esc(f)}" alt="">`).join("")}
        <label class="fotos-p__mas"><input type="file" accept="image/*" multiple hidden id="subirFoto"><span>+ Fotos</span></label></div>
      <div class="rejilla-2">
        <div class="campo"><label for="pNombre">Nombre</label><input id="pNombre" value="${esc(d.nombre)}" required></div>
        <div class="campo"><label for="pMarca">Marca</label><input id="pMarca" list="listaMarcas" value="${esc(d.marca)}" required>
          <datalist id="listaMarcas">${C.marcas.map((m) => `<option value="${esc(m)}">`).join("")}</datalist></div>
        <div class="campo"><label for="pCat">Categoría</label><input id="pCat" value="${esc(d.categoria)}" required></div>
        <div class="campo"><label for="pGen">Para</label><select id="pGen">${["mujer", "hombre", "unisex"].map((g) => `<option ${g === d.genero ? "selected" : ""}>${g}</option>`).join("")}</select></div>
        <div class="campo"><label for="pPrecio">Precio (COP)</label><input id="pPrecio" inputmode="numeric" value="${esc(d.precio)}" required></div>
        <div class="campo"><label for="pTallas">Tallas</label><input id="pTallas" value="${esc(tallasTxt)}" placeholder="S:2, M:1, L:encargo"></div>
      </div>
      <p class="pista">Tallas: escribe la talla y cuántas unidades tienes en Colombia (S:2). Si no hay, escribe <b>encargo</b> o <b>pronto</b> (L:encargo).</p>
      <p class="error" id="errFicha" hidden></p>
      <div class="modal__pie">
        ${nuevo ? "" : `<button type="button" class="btn btn--linea modal__borrar">Quitar del catálogo</button>`}
        <button class="btn btn--negro" type="submit">${nuevo ? "Publicar producto" : "Guardar cambios"}</button>
      </div>
    </form>`;
    document.body.appendChild(modal);
    document.body.classList.add("sin-scroll");
    const cerrar = () => { modal.remove(); document.body.classList.remove("sin-scroll"); };
    let fotos = [...(d.fotos || [])];
    $(".modal__x", modal).addEventListener("click", cerrar);
    modal.addEventListener("click", (e) => { if (e.target === modal) cerrar(); });
    $("#pNombre", modal).focus();

    $("#subirFoto", modal).addEventListener("change", (e) => {
      [...e.target.files].slice(0, 6).forEach((file) => reducirFoto(file, (url) => {
        fotos.push(url);
        const img = document.createElement("img");
        img.src = url;
        img.alt = "";
        $("#fotosP", modal).insertBefore(img, $(".fotos-p__mas", modal));
      }));
    });

    $(".modal__borrar", modal)?.addEventListener("click", () => {
      D.productos = D.productos.filter((x) => x.id !== p.id);
      salvar(); cerrar(); render(); aviso("Producto quitado del catálogo de prueba");
    });

    $("form", modal).addEventListener("submit", (e) => {
      e.preventDefault();
      const val = (id) => $(id, modal).value.trim();
      const precio = Number(val("#pPrecio").replace(/\D/g, ""));
      const err = $("#errFicha", modal);
      const tallas = [], stock = {};
      val("#pTallas").split(",").map((x) => x.trim()).filter(Boolean).forEach((x) => {
        const [t, v = "1"] = x.split(":").map((y) => y.trim());
        const n = Number(v);
        if (!Number.isNaN(n) && n > 0) { tallas.push({ t, e: "disponible" }); stock[t] = n; }
        else { tallas.push({ t, e: /pronto/i.test(v) ? "pronto" : "encargo" }); stock[t] = 0; }
      });
      let msg = "";
      if (!val("#pNombre") || !val("#pMarca") || !val("#pCat")) msg = "Completa nombre, marca y categoría.";
      else if (!precio) msg = "Escribe el precio.";
      else if (!tallas.length) msg = "Escribe al menos una talla (por ejemplo Única:1).";
      err.hidden = !msg; err.textContent = msg;
      if (msg) return;
      const datos = { nombre: val("#pNombre"), marca: val("#pMarca"), categoria: val("#pCat"), genero: $("#pGen", modal).value, precio, tallas, stock, fotos };
      if (nuevo) D.productos.unshift({ id: Math.max(0, ...D.productos.map((x) => x.id)) + 1, destacado: false, ...datos });
      else Object.assign(p, datos);
      try { salvar(); } catch (x) {}
      cerrar(); render();
      aviso(nuevo ? "Producto agregado (solo en la prueba)" : "Cambios guardados (solo en la prueba)");
    });
  }

  // Reduce la foto antes de mostrarla, para que el navegador no se llene.
  function reducirFoto(file, listo) {
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 900, k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        listo(c.toDataURL("image/jpeg", 0.8));
      };
      img.src = r.result;
    };
    r.readAsDataURL(file);
  }

  /* ---------- Portada y campañas ---------- */
  function vPortada() {
    const videos = [
      ...C.hero.map((h, i) => ({ nombre: `Portada · video ${i + 1}`, img: h.imagen })),
      { nombre: "Sección Mujer", img: C.videos?.mujer?.imagen },
      { nombre: "Sección Hombre", img: C.videos?.hombre?.imagen },
    ];
    return cabeza("Portada y campañas", "Cambia los videos de inicio y los banners de temporada") +
      `<section class="caja"><div class="caja__cab"><h2>Videos</h2></div>
        <div class="vids">${videos.map((v) => `<div class="vid"><div class="vid__img">${v.img ? `<img src="${esc(v.img)}" alt="" loading="lazy">` : ""}</div>
          <b>${esc(v.nombre)}</b><button class="btn btn--linea" data-demo="Aquí eliges el video nuevo desde tu celular">Cambiar video</button></div>`).join("")}
          <div class="vid vid--fijo"><div class="vid__img">${C.videos?.presentacion?.imagen ? `<img src="${esc(C.videos.presentacion.imagen)}" alt="" loading="lazy">` : ""}</div>
          <b>Quién está detrás</b><small>Video fijo</small></div>
        </div></section>
      <section class="caja"><div class="caja__cab"><h2>Banners de campaña</h2><span class="pista" style="margin:0">Edita los textos y mira cómo queda</span></div>
        <div class="camps">${D.campanas.map((c, i) => `<div class="camp">
          <div class="camp__ver" style="background-image:url('${esc(c.imagen)}')">
            <div class="camp__txt"><small>${esc(c.marca)}</small><em>${esc(c.cursiva)}</em><span>${esc(c.titulo)}</span></div></div>
          <div class="camp__form">
            <div class="campo"><label>Marca o sección</label><input data-c="${i}" data-k="marca" value="${esc(c.marca)}"></div>
            <div class="campo"><label>Palabra en cursiva</label><input data-c="${i}" data-k="cursiva" value="${esc(c.cursiva)}"></div>
            <div class="campo"><label>Subtítulo</label><input data-c="${i}" data-k="titulo" value="${esc(c.titulo)}"></div>
            <label class="btn btn--linea camp__foto">Cambiar foto<input type="file" accept="image/*" hidden data-foto="${i}"></label>
          </div></div>`).join("")}</div>
      </section>`;
  }

  function enlazarPortada() {
    $$("[data-demo]").forEach((b) => b.addEventListener("click", () => aviso(b.dataset.demo + " (disponible en la versión real)")));
    $$("[data-c]").forEach((inp) => inp.addEventListener("input", () => {
      const c = D.campanas[inp.dataset.c];
      c[inp.dataset.k] = inp.value;
      const t = inp.closest(".camp").querySelector(".camp__txt");
      t.innerHTML = `<small>${esc(c.marca)}</small><em>${esc(c.cursiva)}</em><span>${esc(c.titulo)}</span>`;
      salvar();
    }));
    $$("[data-foto]").forEach((inp) => inp.addEventListener("change", () => {
      const f = inp.files[0];
      if (!f) return;
      reducirFoto(f, (url) => {
        D.campanas[inp.dataset.foto].imagen = url;
        inp.closest(".camp").querySelector(".camp__ver").style.backgroundImage = `url('${url}')`;
        try { salvar(); } catch (e) {}
      });
    }));
  }

  /* ---------- Finanzas ---------- */
  function vFinanzas() {
    const conAbono = D.pedidos.filter((p) => p.estado !== "pendiente");
    const ventas = conAbono.reduce((s, p) => s + totalPedido(p), 0);
    const cobrado = conAbono.reduce((s, p) => s + (["listo", "entregado"].includes(p.estado) ? totalPedido(p) : abonoDe(totalPedido(p))), 0);
    const porCobrar = ventas - cobrado;
    const gastos = D.gastos.reduce((s, g) => s + g.valor, 0);
    const kpi = (t, v, n, cls = "") => `<div class="kpi ${cls}"><span>${t}</span><b>${v}</b>${n ? `<small>${n}</small>` : ""}</div>`;
    const movs = [
      ...conAbono.map((p) => ({ fecha: p.fecha, concepto: `${["listo", "entregado"].includes(p.estado) ? "Pago total" : "Abono"} ${p.ref}`, valor: ["listo", "entregado"].includes(p.estado) ? totalPedido(p) : abonoDe(totalPedido(p)) })),
      ...D.gastos.map((g) => ({ ...g, valor: -g.valor })),
    ].sort((a, b) => b.fecha.localeCompare(a.fecha));
    return cabeza("Finanzas", "Diciembre 2026 · cifras de ejemplo", `<button class="btn btn--negro" id="nuevoGasto">+ Registrar gasto</button>`) +
      `<div class="kpis">
        ${kpi("Ventas del mes", pesos(ventas), "Pedidos con abono")}
        ${kpi("Dinero recibido", pesos(cobrado), "Abonos y saldos pagados")}
        ${kpi("Saldos por cobrar", pesos(porCobrar), "Antes de despachar")}
        ${kpi("Gastos", pesos(gastos), "Compras USA y envíos")}
        ${kpi("Utilidad estimada", pesos(ventas - gastos), "Ventas menos gastos", "kpi--oro")}
      </div>
      <section class="caja"><div class="caja__cab"><h2>Movimientos</h2></div>
        <div class="tabla-envoltura"><table class="tabla tabla--movs"><thead><tr><th>Fecha</th><th>Concepto</th><th class="num">Valor</th></tr></thead>
        <tbody>${movs.map((m) => `<tr><td data-t="Fecha">${fechaCorta(m.fecha)}</td><td data-t="Concepto">${esc(m.concepto)}</td>
          <td data-t="Valor" class="num ${m.valor < 0 ? "neg" : "pos"}">${m.valor < 0 ? "−" : "+"}${pesos(Math.abs(m.valor))}</td></tr>`).join("")}</tbody></table></div>
      </section>
      <p class="pista">Aquí también pasarán los datos de su archivo de finanzas actual cuando hagamos la migración.</p>`;
  }

  function enlazarFinanzas() {
    $("#nuevoGasto").addEventListener("click", () => {
      const concepto = prompt("¿En qué se gastó? (por ejemplo: Compra en Macy's)");
      if (!concepto) return;
      const valor = Number((prompt("¿Cuánto? (en pesos)") || "").replace(/\D/g, ""));
      if (!valor) return;
      D.gastos.unshift({ fecha: new Date().toISOString().slice(0, 10), concepto, valor });
      salvar(); render(); aviso("Gasto registrado (solo en la prueba)");
    });
  }

  /* ---------- Equipo y roles ---------- */
  function vEquipo() {
    const sec = Object.keys(SECCIONES);
    return cabeza("Equipo y roles", "Quién entra al panel y qué puede ver", `<button class="btn btn--negro" id="invitar">+ Agregar persona</button>`) +
      `<section class="caja"><div class="tabla-envoltura"><table class="tabla">
        <thead><tr><th>Persona</th><th>Usuario</th><th>Rol</th><th>Acceso</th></tr></thead>
        <tbody>${D.equipo.map((u, i) => `<tr><td data-t="Persona"><b>${esc(u.nombre)}</b></td><td data-t="Usuario">${esc(u.usuario)}</td>
          <td data-t="Rol"><select data-rol="${i}" ${u.usuario === "jefe" ? "disabled" : ""} aria-label="Rol de ${esc(u.nombre)}">${Object.entries(ROLES).map(([k, r]) => `<option value="${k}" ${k === u.rol ? "selected" : ""}>${r.nombre}</option>`).join("")}</select></td>
          <td data-t="Acceso"><label class="interr"><input type="checkbox" data-activo="${i}" ${u.activo ? "checked" : ""} ${u.usuario === "jefe" ? "disabled" : ""}><span>${u.activo ? "Activo" : "Sin acceso"}</span></label></td></tr>`).join("")}</tbody>
      </table></div></section>
      <section class="caja"><div class="caja__cab"><h2>Qué ve cada rol</h2></div>
        <div class="tabla-envoltura"><table class="tabla tabla--roles"><thead><tr><th>Sección</th>${Object.values(ROLES).map((r) => `<th>${r.nombre}</th>`).join("")}</tr></thead>
        <tbody>${sec.map((s) => `<tr><td>${SECCIONES[s].nombre}</td>${Object.values(ROLES).map((r) => `<td>${r.secciones.includes(s) ? '<span class="si">✓</span>' : '<span class="no">—</span>'}</td>`).join("")}</tr>`).join("")}</tbody>
        </table></div></section>
      <p class="pista">Prueba: cierra sesión y entra con el usuario de ventas. Verás que no aparecen Finanzas, Portada ni Equipo.</p>`;
  }

  function enlazarEquipo() {
    $$("[data-rol]").forEach((s) => s.addEventListener("change", () => { D.equipo[s.dataset.rol].rol = s.value; salvar(); aviso("Rol actualizado (solo en la prueba)"); }));
    $$("[data-activo]").forEach((c) => c.addEventListener("change", () => { D.equipo[c.dataset.activo].activo = c.checked; salvar(); render(); }));
    $("#invitar").addEventListener("click", () => {
      const nombre = prompt("Nombre de la persona");
      if (!nombre) return;
      const usuario = nombre.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "").slice(0, 12) || "nuevo";
      D.equipo.push({ nombre, usuario, rol: "vendedor", activo: true });
      salvar(); render();
      aviso("Persona agregada. En la versión real le llega un enlace para crear su contraseña.");
    });
  }

  /* ---------- Enrutador ---------- */
  const VISTAS = {
    resumen: [vResumen, () => {}], pedidos: [vPedidos, enlazarPedidos], inventario: [vInventario, enlazarInventario],
    portada: [vPortada, enlazarPortada], finanzas: [vFinanzas, enlazarFinanzas], equipo: [vEquipo, enlazarEquipo],
  };

  function render() {
    if (!sesion || !ROLES[sesion.rol]) {
      app.innerHTML = vLogin();
      document.title = `Panel · ${C.nombre}`;
      enlazarLogin();
      return;
    }
    const permitidas = ROLES[sesion.rol].secciones;
    let s = location.hash.slice(1);
    if (!permitidas.includes(s)) s = permitidas[0];
    const [vista, enlazar] = VISTAS[s];
    const y = window.scrollY;
    const mismo = render.ultima === s;
    app.innerHTML = marco(s, vista());
    render.ultima = s;
    document.title = `${SECCIONES[s].nombre} · Panel`;
    enlazar();
    $("#salir").addEventListener("click", () => {
      sesion = null;
      try { sessionStorage.removeItem("sr_panel_sesion"); } catch (e) {}
      history.replaceState(null, "", location.pathname);
      render();
    });
    $("#reiniciar").addEventListener("click", () => {
      if (!confirm("¿Volver a los datos de ejemplo originales?")) return;
      D = datosIniciales(); salvar(); render(); aviso("Datos de ejemplo restablecidos");
    });
    window.scrollTo(0, mismo ? y : 0);
    $(".pnl__nav .on")?.scrollIntoView({ block: "nearest", inline: "center" });
  }

  window.addEventListener("hashchange", render);
  render();
})();
