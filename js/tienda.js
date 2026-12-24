/* =========================================================
   SR SELECT SHOP · tienda
   Lee el catálogo de la base de datos (/api/tienda) y guarda los pedidos en ella (/api/pedidos).
   Si el servidor no responde, usa js/productos.js y el pedido sigue por WhatsApp.
   Vistas por #: inicio, catalogo, producto-ID, checkout, pedido, politicas (el panel del equipo está en panel.html)
   ========================================================= */
(function () {
  "use strict";
  const C = window.SR_CONFIG;
  let P = window.SR_PRODUCTOS || [];
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const vista = $("#vista");

  const ESTADOS = {
    disponible: { chip: "Entrega inmediata", talla: "Disponible" },
    encargo: { chip: "Por encargo", talla: "Por encargo" },
    pronto: { chip: "Llega pronto", talla: "Llega pronto" },
  };

  /* ---------- Utilidades ---------- */
  const pesos = (n) => "$" + Math.round(n).toLocaleString("es-CO");
  const abono = (n) => Math.round((n * C.abonoPorcentaje) / 100);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const waLink = (msg) => `https://wa.me/${C.whatsapp}?text=${encodeURIComponent(msg)}`;
  const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const leer = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } };
  // @usuario de Instagram con las rayas al piso pegadas (sin espacio entre ellas)
  const igUsuario = () => "@" + esc(C.instagram).replace(/_+/g, (r) => `<span class="raya">${r}</span>`);
  const porId = (id) => P.find((p) => p.id === Number(id));
  const estadoProducto = (p) =>
    p.tallas.some((t) => t.e === "disponible") ? "disponible" : p.tallas.some((t) => t.e === "pronto") ? "pronto" : "encargo";
  // Tecnología es una sección propia: no se divide en Mujer / Hombre
  const esTec = (p) => /^tecnolog/i.test(p.categoria);
  const deGenero = (p, g) => !esTec(p) && (p.genero === g || p.genero === "unisex");
  const categoriasDe = (g) => [...new Set(P.filter((p) => deGenero(p, g)).map((p) => p.categoria))].sort();
  // Comparar sin importar mayúsculas, tildes ni espacios de más
  const norm = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  const marcasTodas = () => [...new Map([...P.map((p) => p.marca), ...C.marcas].map((m) => [norm(m), m])).values()].sort((a, b) => a.localeCompare(b, "es"));
  // "Calzado" reúne tenis, zapatos, sandalias, botas...
  const CALZADO = /^(calzado|tenis|zapat|sandalia|bota|botin|tacon|mocasin|chancla|baleta|zueco)/;
  const deCategoria = (p, c) => (norm(c) === "calzado" ? CALZADO.test(norm(p.categoria)) : norm(p.categoria) === norm(c));
  // Búsqueda: todas las palabras deben aparecer, en cualquier orden y en singular o plural ("polo negro hombre")
  const coincide = (p, q) => {
    const en = norm(`${p.nombre} ${p.color || ""} ${p.marca} ${p.categoria} ${esTec(p) ? "" : p.genero === "unisex" ? "unisex hombre mujer" : p.genero} ${CALZADO.test(norm(p.categoria)) ? "calzado zapatos" : ""}`);
    return norm(q).split(" ").filter((w) => !["de", "para", "la", "el", "en", "y"].includes(w)).every((w) => en.includes(w.length > 4 ? w.replace(/(as|os|es|a|o|s)$/, "") : w));
  };
  // Nombre con su color: "Camiseta Hugo · Verde militar" (si el nombre ya trae el color, no se repite)
  const colorDe = (p) => (p.color && !norm(p.nombre).includes(norm(p.color)) ? p.color : "");
  const nombreColor = (p) => p.nombre + (colorDe(p) ? ` · ${p.color}` : "");
  const lineaColor = (p) => (colorDe(p) ? `<span class="color-p">${esc(p.color)}</span>` : "");
  const esUnica = (t) => norm(t) === "unica";

  function aviso(txt) {
    const a = $("#aviso");
    a.textContent = txt;
    a.classList.add("ver");
    clearTimeout(aviso.t);
    aviso.t = setTimeout(() => a.classList.remove("ver"), 2600);
  }

  function foto(p, ancho) {
    if (p.fotos && p.fotos[0]) return `<img src="${esc(p.fotos[0])}" alt="${esc(nombreColor(p))}" loading="lazy" width="${ancho}">`;
    return `<div class="ph"><div class="ph__m"><div class="ph__marca">${esc(p.marca)}</div><div class="ph__cat">${esc(p.categoria)}</div></div></div>`;
  }

  function tarjeta(p) {
    const e = estadoProducto(p);
    return `<a class="prod" href="#producto-${p.id}">
      <div class="prod__foto">${foto(p, 400)}<span class="chip chip--${e}">${ESTADOS[e].chip}</span>
        <span class="prod__vista" role="button" tabindex="0" data-vista="${p.id}">Vista rápida</span></div>
      <div class="prod__info">
        <span class="prod__marca">${esc(p.marca)}</span>
        <h3 class="prod__nom">${esc(p.nombre)}</h3>${lineaColor(p)}
        <span class="prod__precio">${pesos(p.precio)}</span>
        ${e !== "disponible" ? `<span class="prod__abono">Sepáralo con ${pesos(abono(p.precio))}</span>` : ""}
      </div></a>`;
  }

  /* ---------- Filtros del catálogo ---------- */
  const FILTRO_VACIO = { genero: "", marca: "", categoria: "", disp: "", q: "" };
  let filtro = { ...FILTRO_VACIO };
  let seccion = { ...FILTRO_VACIO }; // por dónde entró el cliente (menú, marca, búsqueda)

  function irCatalogo(f) {
    filtro = { ...FILTRO_VACIO, ...f };
    seccion = { ...filtro };
    if (location.hash === "#catalogo") render();
    else location.hash = "catalogo";
  }

  /* ---------- Carrito ---------- */
  let carrito = leer("sr_carrito", []);
  const totalUnidades = () => carrito.reduce((s, i) => s + i.cant, 0);
  // 3 prendas o más = 10% de descuento (el servidor calcula lo mismo)
  const DESC_DESDE = 3, DESC_PCT = 10;
  let cuponActual = leer("sr_cupon", null); // { codigo, porcentaje } validado con el servidor
  // El cupón no se suma al descuento por 3 prendas: se aplica el más alto
  const valores = (items, cup = cuponActual) => {
    const bruto = items.reduce((s, i) => s + (porId(i.id)?.precio || 0) * i.cant, 0);
    const uds = items.reduce((s, i) => s + i.cant, 0);
    const vol = uds >= DESC_DESDE ? Math.round((bruto * DESC_PCT) / 100) : 0;
    const cp = cup ? Math.round((bruto * cup.porcentaje) / 100) : 0;
    const conCupon = cp > 0 && cp >= vol;
    const desc = conCupon ? cp : vol;
    const etiqueta = conCupon ? `Cupón ${cup.codigo} (${cup.porcentaje}%)` : `Descuento ${DESC_PCT}% (${DESC_DESDE}+ prendas)`;
    return { bruto, desc, sub: bruto - desc, uds, etiqueta };
  };
  const subtotal = () => valores(carrito).sub;
  const REGALO = C.regaloValor || 9900;
  let regalo = leer("sr_regalo", false) === true;
  let modalidad = leer("sr_modalidad", "50-50") === "total" ? "total" : "50-50";
  // Todo el cálculo del pedido: descuento, envío, regalo y pago (50-50 o total)
  const calc = (items, o = {}) => {
    const v = valores(items, "cupon" in o ? o.cupon : cuponActual);
    const envio = o.envio ?? costoEnvio(v.sub, o.ciudad ?? leer("sr_cliente", {}).ciudad);
    const reg = o.regalo ? REGALO : 0;
    const total = v.sub + envio + reg;
    const modo = o.modalidad === "total" ? "total" : "50-50";
    const ab = modo === "total" ? total : abono(v.sub);
    return { ...v, envio, reg, total, modo, ab, saldo: total - ab };
  };
  const esBogota = (c) => /^bogota\b/.test(String(c || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase());
  // Gratis en Bogotá y en compras superiores a $500.000; al resto del país, tarifa fija
  const costoEnvio = (sub, ciudad) => (esBogota(ciudad) || (C.envioGratisDesde && sub > C.envioGratisDesde) ? 0 : C.envio);

  function agregar(id, talla, estado, cant) {
    const item = carrito.find((i) => i.id === id && i.talla === talla);
    if (item) item.cant = Math.min(C.maxUnidades, item.cant + cant);
    else carrito.push({ id, talla, estado, cant: Math.min(C.maxUnidades, cant) });
    actualizarCarrito();
    const b = $("#abrirCarrito");
    b.classList.remove("salta"); void b.offsetWidth; b.classList.add("salta");
  }

  let gratisPrev = null;
  function premioEnvio() {
    $(".premio")?.remove();
    const el = document.createElement("div");
    el.className = "premio";
    el.setAttribute("role", "status");
    el.innerHTML = `<span class="premio__ico">🎁</span><span><b>¡Ganaste envío gratis!</b><small>Tu compra superó ${pesos(C.envioGratisDesde)}</small></span>`;
    document.body.appendChild(el);
    setTimeout(() => el.classList.add("sale"), 3200);
    setTimeout(() => el.remove(), 3700);
  }

  function actualizarCarrito() {
    carrito = carrito.filter((i) => porId(i.id) && i.cant > 0);
    guardar("sr_carrito", carrito);
    $("#contador").textContent = totalUnidades();
    const items = $("#carritoItems"), pie = $("#carritoPie");
    if (!carrito.length) {
      items.innerHTML = `<div class="carrito-vacio"><p>Tu carrito está vacío.</p><a class="btn btn--negro" href="#catalogo" data-cerrar>Ver productos</a></div>`;
      pie.innerHTML = "";
      return;
    }
    const v0 = valores(carrito), meta = C.envioGratisDesde;
    const faltaEnvio = meta ? Math.max(1, meta - v0.sub) : 0;
    const gratis = !meta || v0.sub > meta;
    const barra = meta ? `<div class="envbar"><p>${gratis ? "🎉 ¡Tienes <b>envío gratis</b>!" : `Te faltan <b>${pesos(faltaEnvio)}</b> para tu <b>envío gratis</b>`}</p>
      <div class="envbar__t" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100, Math.round((v0.sub / meta) * 100))}"><i style="width:${Math.min(100, (v0.sub / meta) * 100)}%"></i></div></div>` : "";
    if (gratisPrev === false && gratis && meta) premioEnvio();
    gratisPrev = gratis;
    items.innerHTML = barra + carrito.map((i, n) => {
      const p = porId(i.id);
      return `<div class="c-item">
        <div class="c-item__foto">${foto(p, 72)}</div>
        <div><h3>${esc(nombreColor(p))}</h3><small>${esc(p.marca)}${esUnica(i.talla) ? "" : ` · Talla ${esc(i.talla)}`}</small><small>${ESTADOS[i.estado].talla}</small>
          <div class="cantidad"><button data-cant="${n}" data-d="-1" aria-label="Quitar uno">−</button><output>${i.cant}</output><button data-cant="${n}" data-d="1" aria-label="Agregar uno">+</button></div></div>
        <div class="c-item__der">${pesos(p.precio * i.cant)}<br><button data-quitar="${n}">Quitar</button></div>
      </div>`;
    }).join("");
    const v = valores(carrito), sub = v.sub;
    const falta = DESC_DESDE - v.uds;
    pie.innerHTML = `
      <div class="regalo"><svg class="regalo__ico" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="9" width="17" height="11" rx="1.5"/><path d="M3.5 13h17M12 9v11"/><path d="M12 9c-1.2-3.8-5.5-4.2-5.5-1.8 0 1.6 2.4 1.8 5.5 1.8zm0 0c1.2-3.8 5.5-4.2 5.5-1.8 0 1.6-2.4 1.8-5.5 1.8z"/></svg><div><b>¿Es para regalo? ${pesos(REGALO)}</b><small>Lo empacamos como regalo</small></div>
        <button class="btn btn--linea" data-regalo>${regalo ? "Quitar" : "+ Añadir"}</button></div>
      ${regalo ? `<div class="linea"><span>Empaque de regalo</span><span>${pesos(REGALO)}</span></div>` : ""}
      ${v.desc ? `<div class="linea linea--desc"><span>${esc(v.etiqueta)}</span><span>−${pesos(v.desc)}</span></div>`
        : `<p class="c-pista">Agrega ${falta} prenda${falta > 1 ? "s" : ""} más y recibe ${DESC_PCT}% de descuento.</p>`}
      <div class="linea"><span>Subtotal</span><span>${pesos(sub)}</span></div>
      <div class="linea linea--abono"><span>Pago 50-50: hoy ${C.abonoPorcentaje}%</span><span>${pesos(abono(sub))}</span></div>
      <p class="c-pista c-pista--gris">El envío se calcula al finalizar (gratis en Bogotá). También puedes pagar el total.</p>
      <a class="btn btn--oro btn--ancho" href="#checkout" data-cerrar>Continuar</a>`;
  }

  $("#carrito").addEventListener("click", (ev) => {
    const c = ev.target.closest("[data-cant]"), q = ev.target.closest("[data-quitar]");
    if (ev.target.closest("[data-regalo]")) { regalo = !regalo; guardar("sr_regalo", regalo); actualizarCarrito(); if (location.hash === "#checkout") render(); return; }
    if (c) {
      const i = carrito[c.dataset.cant];
      i.cant = Math.max(0, Math.min(C.maxUnidades, i.cant + Number(c.dataset.d)));
      if (i.cant === C.maxUnidades && c.dataset.d === "1") aviso(`Máximo ${C.maxUnidades} unidades por producto`);
    }
    if (q) carrito.splice(Number(q.dataset.quitar), 1);
    if (c || q) { actualizarCarrito(); if (location.hash === "#checkout") render(); }
  });

  /* ---------- Cajones ---------- */
  function abrir(id) {
    cerrarTodo();
    const el = $(id);
    el.classList.add("abierto");
    el.setAttribute("aria-hidden", "false");
    $("#velo").hidden = false;
    document.body.style.overflow = "hidden";
    setTimeout(() => $("[data-cerrar]", el)?.focus(), 50);
  }
  function cerrarTodo() {
    $$(".cajon").forEach((c) => { c.classList.remove("abierto"); c.setAttribute("aria-hidden", "true"); });
    $("#velo").hidden = true;
    document.body.style.overflow = "";
  }
  $("#abrirCarrito").addEventListener("click", () => abrir("#carrito"));
  $("#abrirMenu").addEventListener("click", () => abrir("#menuMovil"));
  $("#velo").addEventListener("click", cerrarTodo);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") cerrarTodo(); });
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-cerrar]")) cerrarTodo();
    const ir = e.target.closest("[data-ir]");
    if (ir) { e.preventDefault(); cerrarTodo(); irCatalogo(JSON.parse(ir.dataset.ir)); }
  });

  /* ---------- Buscador ---------- */
  $("#abrirBuscar").addEventListener("click", () => {
    const f = $("#buscar");
    f.hidden = !f.hidden;
    if (!f.hidden) $("#buscarTxt").focus();
  });
  $("#buscar").addEventListener("submit", (e) => {
    e.preventDefault();
    $("#buscar").hidden = true;
    irCatalogo({ q: $("#buscarTxt").value.trim() });
  });

  /* ---------- Menús (escritorio y celular) ---------- */
  const ir = (f) => esc(JSON.stringify(f));
  function armarMenus() {
  $("#menuMarcas").innerHTML = marcasTodas().map((m) => `<a href="#catalogo" data-ir="${ir({ marca: m })}">${esc(m)}</a>`).join("");
  ["mujer", "hombre"].forEach((g) => {
    $(`[data-menu-genero="${g}"]`).innerHTML =
      `<a href="#catalogo" data-ir="${ir({ genero: g })}">Ver todo</a>` +
      categoriasDe(g).map((c) => `<a href="#catalogo" data-ir="${ir({ genero: g, categoria: c })}">${esc(c)}</a>`).join("");
  });
  const grupo = (titulo, enlaces) => `<details><summary>${titulo} <span class="flecha"></span></summary>${enlaces}</details>`;
  $("#menuMovilNav").innerHTML =
    `<a href="#inicio" data-cerrar>Inicio</a>` +
    grupo("Marcas", $("#menuMarcas").innerHTML) +
    grupo("Mujer", $('[data-menu-genero="mujer"]').innerHTML) +
    grupo("Hombre", $('[data-menu-genero="hombre"]').innerHTML) +
    `<a href="#catalogo" data-ir="${ir({ categoria: "Calzado" })}">Calzado</a>` +
    `<a href="#catalogo" data-ir="${ir({ genero: "tecnologia" })}">Tecnología</a>` +
    `<a href="#catalogo" data-ir="${ir({ disp: "disponible" })}">Entrega inmediata</a>` +
    `<a href="#encargos" class="oro" data-cerrar>Encargos USA</a>`;
  }
  armarMenus();

  /* ---------- Datos fijos de pie y WhatsApp ---------- */
  const MSG_GENERAL = `Hola ${C.nombre}, quiero información sobre sus productos.`;
  const MSG_COTIZAR = `Hola ${C.nombre}, quiero cotizar un producto de Estados Unidos. Te envío la foto o el link:`;
  $$('[data-wa="general"]').forEach((a) => { a.href = waLink(MSG_GENERAL); a.target = "_blank"; a.rel = "noopener"; });
  $("#pieWa").textContent = C.whatsappVisible;
  $("#pieCorreo").textContent = C.correo;
  $("#pieIg").href = `https://instagram.com/${C.instagram}`;
  $("#pieIg").innerHTML = "Instagram " + igUsuario();
  $("#anio").textContent = new Date().getFullYear();

  /* ---------- Barra de anuncios ---------- */
  let nAnuncio = 0;
  const mensajesBarra = () => [
    `Compra ${DESC_DESDE} prendas y recibe ${DESC_PCT}% de descuento`,
    `Envío gratis en Bogotá y en compras superiores a ${pesos(C.envioGratisDesde || 500000)}`,
    ...(C.anuncios || []).filter((t) => !/env[ií]o gratis|descuento/i.test(t)),
  ];
  const anuncio = () => { const m = mensajesBarra(); $("#anuncio").innerHTML = `<span>${esc(m[nAnuncio % m.length])}</span>`; nAnuncio++; };
  anuncio();
  setInterval(anuncio, 4500);


  /* ---------- Logos del carrusel: cada uno con un tamaño equilibrado según su forma ---------- */
  function medirLogo(img) {
    if (!img.naturalWidth) return;
    const r = img.naturalWidth / img.naturalHeight;            // ancho ÷ alto
    img.style.setProperty("--h", Math.min(r < 0.8 ? 66 : 54, Math.max(16, Math.sqrt(4200 / r))).toFixed(1));
  }
  document.addEventListener("load", (e) => { if (e.target.matches?.(".marcas__pista img")) medirLogo(e.target); }, true);

  /* =========================================================
     VISTAS
     ========================================================= */
  const ICONOS = {
    check: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6l-8-3Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/></svg>',
    avion: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M21 15.5 13.5 11V5a1.5 1.5 0 0 0-3 0v6L3 15.5v2l7.5-2.5v4L8 20.5V22l4-1 4 1v-1.5L13.5 19v-4l7.5 2.5v-2Z"/></svg>',
    caja: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5v-9Z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/></svg>',
  };

  let temporizadorHero = null;

  function vInicio() {
    const destacados = (P.some((p) => p.destacado) ? P.filter((p) => p.destacado) : P).slice(0, 8);
    const slides = C.hero.map((h, i) => {
      const media = h.video
        ? `<div class="hero__clip"><video src="${esc(h.video)}" poster="${esc(h.imagen || "")}" muted playsinline preload="${i === 0 ? "auto" : "metadata"}"></video></div>`
        : h.imagen ? `<div class="hero__clip"><img src="${esc(h.imagen)}" alt=""></div>`
        : `<div class="hero__logo"><img src="assets/logo-sr-select.png" alt="" width="360" height="300"></div>`;
      const accion = h.destino === "cotizar"
        ? `<a class="btn btn--oro" href="${waLink(MSG_COTIZAR)}" target="_blank" rel="noopener">${esc(h.boton)}</a>`
        : h.destino === "encargos"
          ? `<a class="btn btn--oro" href="#encargos">${esc(h.boton)}</a>`
          : `<a class="btn btn--oro" href="#catalogo" data-ir="${ir({ disp: "disponible" })}">${esc(h.boton)}</a>`;
      return `<div class="hero__lam${i === 0 ? " activa" : ""}" data-lam="${i}">
        <div class="hero__fondo"></div>
        <div class="hero__in">
          <div>
            <p class="eti">${esc(h.eyebrow)}</p>
            <h1>${esc(h.titulo)} <em>${esc(h.acento)}</em></h1>
            <p class="hero__txt">${esc(h.texto)}</p>
            <div class="hero__acc">${accion}<a class="btn btn--linea" href="#catalogo" data-ir="${ir({})}">Ver catálogo</a></div>
          </div>
          ${media}
        </div></div>`;
    }).join("");
    const marcas = marcasTodas().filter((m) => C.marcas.includes(m));
    const pista = [...marcas, ...marcas].map((m, i) =>
      `<button data-ir="${ir({ marca: m })}"${i >= marcas.length ? ' aria-hidden="true" tabindex="-1"' : ""}>${
        (C.logosMarcas || {})[m] ? `<img src="${esc(C.logosMarcas[m])}" alt="${esc(m)}">` : `<span>${esc(m)}</span>`}</button>`).join("");
    const camp = C.campanas || [];
    const campanas = camp.length ? `
      <section class="campanas" aria-label="Campañas">
        <div class="campanas__pista" id="campPista">${camp.map((c, i) => `
          <a class="banner" href="#catalogo" data-ir="${ir(c.ir || {})}" aria-label="${esc(c.titulo)}">
            <img src="${esc(c.imagen)}" alt="" loading="${i < 2 ? "eager" : "lazy"}" width="1080" height="1350">
            <div class="banner__txt">
              <span class="banner__marca">${esc(c.marca || "")}</span>
              ${c.cursiva ? `<em>${esc(c.cursiva)}</em>` : ""}
              <h3>${esc(c.titulo)}</h3>
              <span class="banner__btn">${esc(c.boton || "Ver más")}</span>
            </div>
          </a>`).join("")}
        </div>
        <div class="campanas__nav">
          <button class="flechita" data-camp="-1" aria-label="Anterior">‹</button>
          <div class="campanas__puntos">${camp.map((_, i) => `<span${i === 0 ? ' class="on"' : ""}></span>`).join("")}</div>
          <button class="flechita" data-camp="1" aria-label="Siguiente">›</button>
        </div>
      </section>` : "";
    const F = C.favoritos;
    const favs = F ? F.productos.map(porId).filter(Boolean) : [];
    const favoritos = favs.length ? `
      <section class="sec fav"><div class="in fav__in">
        <div class="fav__cab">
          <p class="eti">Selección SR</p>
          <h2 class="fav__titulo">${esc(F.titulo)}</h2>
          <p class="sub">${esc(F.subtitulo || "")}</p>
          <a class="btn btn--negro" href="#catalogo" data-ir="${ir(F.ir || {})}">${esc(F.boton || "Ver catálogo")}</a>
        </div>
        <div class="fav__lado">
          <div class="fav__pista" id="favPista">${favs.map(tarjeta).join("")}</div>
          <div class="campanas__nav">
            <button class="flechita" data-fav="-1" aria-label="Anterior">‹</button>
            <span class="fav__cont" id="favCont">1/${favs.length}</span>
            <button class="flechita" data-fav="1" aria-label="Siguiente">›</button>
          </div>
        </div>
      </div></section>` : "";
    const V = C.videos || {};
    const fondoVideo = (v) => v ? `<video class="genero__vid" src="${esc(v.video)}" poster="${esc(v.imagen)}" muted loop playsinline autoplay preload="metadata"></video>` : "";
    const conoce = V.presentacion ? `
      <section class="sec sec--negra conoce"><div class="in conoce__in">
        <div class="conoce__video">
          <video id="videoPresentacion" src="${esc(V.presentacion.video)}" poster="${esc(V.presentacion.imagen)}" playsinline preload="none"></video>
          <button class="conoce__play" id="playPresentacion" aria-label="Ver video de presentación con sonido">
            <svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg></button>
        </div>
        <div>
          <p class="eti">Quién está detrás</p>
          <h2 class="titulo">Tu personal shopper en Estados Unidos</h2>
          <p class="sub" style="color:var(--gris-4)">Recorro las tiendas oficiales por ti, te muestro los productos por videollamada y te los traigo a Colombia. Sin riesgos: siempre el producto correcto y 100% original.</p>
          <div class="hero__acc" style="margin-top:28px">
            <a class="btn btn--oro" href="${waLink(MSG_GENERAL)}" target="_blank" rel="noopener">Escríbeme por WhatsApp</a>
            <a class="btn btn--linea" style="color:var(--oro-claro)" href="#encargos">Cómo funciona</a>
          </div>
        </div>
      </div></section>` : "";
    const testis = C.testimonios.length ? `
      <section class="sec sec--gris"><div class="in">
        <div class="sec__cab"><div><p class="eti">Clientes</p><h2 class="titulo">Lo que dicen</h2></div></div>
        <div class="testis">${C.testimonios.map((t) => `<figure class="testi"><p>“${esc(t.texto)}”</p><b>${esc(t.nombre)}</b> · ${esc(t.ciudad)}</figure>`).join("")}</div>
      </div></section>` : "";

    return `
      <section class="hero" aria-roledescription="carrusel" aria-label="Destacados">${slides}
        <div class="hero__puntos">${C.hero.map((_, i) => `<button aria-label="Lámina ${i + 1}" aria-current="${i === 0}" data-punto="${i}"></button>`).join("")}</div>
      </section>
      <section class="garantias" aria-label="Por qué comprar con nosotros"><ul>
        <li>${ICONOS.check}<span>Productos 100% originales</span></li>
        <li>${ICONOS.avion}<span>Encargos USA en ${esc(C.diasEncargo)}</span></li>
        <li>${ICONOS.caja}<span>${C.envioGratisDesde ? "Envío gratis en Bogotá y sobre " + pesos(C.envioGratisDesde) : "Envíos a toda Colombia"}</span></li>
      </ul></section>
      <section class="marcas" aria-label="Marcas"><div class="marcas__pista">${pista}</div></section>
      ${campanas}

      ${destacados.length ? `<section class="sec"><div class="in">
        <div class="sec__cab"><div><p class="eti">Listo para enviar</p><h2 class="titulo">Entrega inmediata</h2>
          <p class="sub">Productos en Colombia, listos para despachar. Los marcados “Por encargo” los traemos para ti.</p></div>
          <a href="#catalogo" data-ir="${ir({})}">Ver todo</a></div>
        <div class="rejilla">${destacados.map(tarjeta).join("")}</div>
      </div></section>` : ""}
      ${conoce}
      ${favoritos}

      <section class="sec sec--gris"><div class="in">
        <div class="generos">
          <a class="genero" href="#catalogo" data-ir="${ir({ genero: "mujer" })}">${fondoVideo(V.mujer)}<div><h3>Mujer</h3><p>Bolsos, tenis, ropa y accesorios</p><span>Explorar</span></div></a>
          <a class="genero" href="#catalogo" data-ir="${ir({ genero: "hombre" })}">${fondoVideo(V.hombre)}<div><h3>Hombre</h3><p>Tenis, polos, relojes y más</p><span>Explorar</span></div></a>
        </div>
      </div></section>

      <section class="sec sec--negra" id="encargos"><div class="in">
        <div class="sec__cab"><div><p class="eti">Encargos USA</p><h2 class="titulo">Así funciona tu encargo</h2>
          <p class="sub" style="color:var(--gris-4)">Lo compramos por ti en Estados Unidos y te lo entregamos en Colombia.</p></div></div>
        <ol class="pasos">
          <li><b>01</b><h3>Eliges</h3><p>Escoge un producto “Por encargo” o envíanos la foto o el link de lo que quieres. Si quieres, lo revisas en vivo por <strong>videollamada</strong> antes de confirmar.</p></li>
          <li><b>02</b><h3>Separas</h3><p>Pago 50-50 (o pago total): abonas <strong>el ${C.abonoPorcentaje}% de anticipo</strong> por transferencia, Bre-B o tarjeta.</p></li>
          <li><b>03</b><h3>Lo traemos</h3><p>Llega en <strong>${esc(C.diasEncargo)}</strong>. Te avisamos en cada paso.</p></li>
          <li><b>04</b><h3>Lo recibes</h3><p>Te lo despachamos a tu ciudad con número de guía y pagas el <strong>50% restante contra entrega</strong>.</p></li>
        </ol>
        <div class="cotizar">
          <div><h3>¿No encuentras lo que buscas?</h3><p>Envíanos una foto o el link de tu producto y te lo cotizamos.</p></div>
          <a class="btn btn--oro" href="${waLink(MSG_COTIZAR)}" target="_blank" rel="noopener">Cotizar por WhatsApp</a>
        </div>
      </div></section>
      ${testis}
      <section class="sec ig"><div class="in">
        <p class="eti">Síguenos</p>
        <a class="usuario" href="https://instagram.com/${esc(C.instagram)}" target="_blank" rel="noopener">${igUsuario()}</a>
        <p class="sub" style="margin-inline:auto">Novedades, llegadas y encargos todas las semanas.</p>
      </div></section>`;
  }

  function iniciarHero() {
    clearTimeout(temporizadorHero);
    const lams = $$(".hero__lam"), puntos = $$("[data-punto]");
    const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let n = 0;
    // Cada lámina dura lo que dura su video (o 7 s si no tiene); si el video no arranca, pasa igual.
    const ver = (i) => {
      n = (i + lams.length) % lams.length;
      clearTimeout(temporizadorHero);
      lams.forEach((l, k) => {
        l.classList.toggle("activa", k === n);
        const v = $("video", l);
        if (v && k !== n) v.pause();
      });
      puntos.forEach((p, k) => p.setAttribute("aria-current", String(k === n)));
      const v = $("video", lams[n]);
      if (quieto) return;
      if (v) {
        v.currentTime = 0;
        v.play().catch(() => {});
        const dur = (isFinite(v.duration) && v.duration > 0 ? v.duration : 8) * 1000;
        temporizadorHero = setTimeout(siguiente, Math.max(6000, dur + 300));
      } else temporizadorHero = setTimeout(siguiente, 7000);
    };
    const siguiente = () => { if (document.body.contains(lams[0])) ver(lams.length > 1 ? n + 1 : n); };
    lams.forEach((l) => { const v = $("video", l); if (v) v.addEventListener("loadedmetadata", () => { if (l.classList.contains("activa") && !quieto) { clearTimeout(temporizadorHero); temporizadorHero = setTimeout(siguiente, Math.max(6000, (v.duration - v.currentTime) * 1000 + 300)); } }); });
    puntos.forEach((p) => p.addEventListener("click", () => ver(Number(p.dataset.punto))));
    ver(0);

    // Video de presentación: se reproduce con sonido solo cuando la persona toca el botón
    const vp = $("#videoPresentacion"), bp = $("#playPresentacion");
    if (vp && bp) {
      bp.addEventListener("click", () => { vp.controls = true; vp.play().catch(() => {}); bp.hidden = true; });
      vp.addEventListener("ended", () => { vp.controls = false; bp.hidden = false; });
    }
    // Carruseles deslizables (campañas y favoritos): flechas + puntos/contador
    const carrusel = (pista, attr, alMover) => {
      if (!pista) return;
      const paso = () => { const h = pista.firstElementChild; return h ? h.getBoundingClientRect().width + parseFloat(getComputedStyle(pista).columnGap || 0) : 300; };
      $$(`[${attr}]`).forEach((b) => b.addEventListener("click", () => pista.scrollBy({ left: paso() * Number(b.getAttribute(attr)), behavior: "smooth" })));
      const actual = () => alMover(Math.round(pista.scrollLeft / paso()), pista.children.length, pista.scrollLeft + pista.clientWidth >= pista.scrollWidth - 4);
      pista.addEventListener("scroll", () => { cancelAnimationFrame(pista._r); pista._r = requestAnimationFrame(actual); }, { passive: true });
      actual();
    };
    carrusel($("#campPista"), "data-camp", (i, n, fin) => $$(".campanas__puntos span").forEach((p, k) => p.classList.toggle("on", k === (fin ? n - 1 : i))));
    carrusel($("#favPista"), "data-fav", (i, n, fin) => { const c = $("#favCont"); if (c) c.textContent = `${fin ? n : i + 1}/${n}`; });
    if (quieto) $$(".genero__vid").forEach((v) => { v.removeAttribute("autoplay"); v.pause(); });
  }

  const pasa = (p, f) =>
    (!f.genero || (f.genero === "tecnologia" ? esTec(p) : deGenero(p, f.genero))) &&
    (!f.marca || norm(p.marca) === norm(f.marca)) &&
    (!f.categoria || deCategoria(p, f.categoria)) &&
    (!f.disp || p.tallas.some((t) => t.e === f.disp)) &&
    (!f.q || coincide(p, f.q));

  function vCatalogo() {
    const titulo = seccion.marca || (seccion.q ? `Resultados para "${seccion.q}"` : "") || seccion.categoria ||
      ({ mujer: "Mujer", hombre: "Hombre", tecnologia: "Tecnología" }[seccion.genero] || "") ||
      (seccion.disp === "disponible" ? "Entrega inmediata" : "Catálogo");
    const deQuien = seccion.categoria && ({ mujer: "Mujer", hombre: "Hombre" }[seccion.genero] || "");
    return `
      <div class="cat-cab"><div class="in"><div class="miga"><a href="#inicio">Inicio</a> / Catálogo${deQuien ? " / " + deQuien : ""}</div>
        <h1 class="titulo">${esc(titulo)}</h1><p class="sub">Entrega inmediata o por encargo. Pago 50-50: ${C.abonoPorcentaje}% de anticipo y ${100 - C.abonoPorcentaje}% contra entrega.</p></div></div>
      <div class="in">
        <div class="filtros" id="filtros" role="group" aria-label="Filtros"></div>
        <div class="rejilla" id="resultados" style="padding-bottom:90px"></div>
      </div>`;
  }

  // Solo se muestran los filtros que sirven en cada sección (seccion = por dónde entró el cliente):
  // Mujer / Hombre → solo marca · Marca → hombre/mujer y categoría · Categoría → hombre/mujer y marca · Tecnología → solo marca.
  // Cada lista trae únicamente opciones que sí tienen productos.
  function pintarFiltros(total) {
    const con = (campo) => P.filter((p) => pasa(p, { ...filtro, [campo]: "" }));
    const lista = (campo, todas, valores, texto = (v) => v) => {
      const minimo = campo === "marca" && seccion.genero ? 1 : 2; // en Mujer / Hombre / Tecnología la marca siempre se ve
      if (valores.length < minimo && !filtro[campo]) return "";
      const actual = filtro[campo];
      return `<label class="f-lista${actual ? " f-lista--on" : ""}"><span>${esc(actual ? texto(actual) : todas)}</span>
        <select data-f="${campo}" aria-label="${todas}"><option value="">${todas === "Marca" ? "Todas las marcas" : todas === "Categoría" ? "Todas las categorías" : "Todo"}</option>
        ${valores.map((v) => `<option value="${esc(v)}"${v === actual ? " selected" : ""}>${esc(texto(v))}</option>`).join("")}</select></label>`;
    };
    const unicos = (l) => [...new Set(l)].sort((a, b) => a.localeCompare(b, "es"));
    const ropa = con("genero").filter((p) => !esTec(p));
    const genero = seccion.genero || !ropa.length ? "" : `<div class="f-genero">${[["mujer", "Mujer"], ["hombre", "Hombre"]].map(([g, t]) =>
      `<button type="button" data-g="${g}" aria-pressed="${filtro.genero === g}"${filtro.genero === g || ropa.some((p) => deGenero(p, g)) ? "" : " disabled"}>${t}</button>`).join("")}</div>`;
    const estados = Object.keys(ESTADOS).filter((k) => con("disp").some((p) => p.tallas.some((t) => t.e === k)));
    $("#filtros").innerHTML = genero +
      (seccion.marca ? "" : lista("marca", "Marca", unicos(con("marca").map((p) => p.marca)))) +
      (seccion.genero || seccion.categoria ? "" : lista("categoria", "Categoría", unicos(con("categoria").map((p) => p.categoria)))) +
      (seccion.disp ? "" : lista("disp", "Entrega", estados, (k) => ESTADOS[k].chip)) +
      `<span class="conteo">${total} producto${total === 1 ? "" : "s"}</span>`;
    $$("#filtros select").forEach((x) => x.addEventListener("change", () => { filtro[x.dataset.f] = x.value; pintarResultados(); }));
    $$("#filtros [data-g]").forEach((b) => b.addEventListener("click", () => { filtro.genero = filtro.genero === b.dataset.g ? "" : b.dataset.g; pintarResultados(); }));
  }

  function pintarResultados() {
    const marcaVacia = seccion.marca && !P.some((p) => norm(p.marca) === norm(seccion.marca));
    $("#filtros").hidden = !!marcaVacia;
    if (marcaVacia) { $("#resultados").innerHTML = proximamente(seccion.marca); return; }
    const lista = P.filter((p) => pasa(p, filtro));
    pintarFiltros(lista.length);
    $("#resultados").innerHTML = lista.length ? lista.map(tarjeta).join("") :
      `<div class="vacio"><p>No encontramos productos en esta sección.</p>
       <p>¿Lo quieres de Estados Unidos? <a href="${waLink(MSG_COTIZAR)}" target="_blank" rel="noopener">Te lo cotizamos por WhatsApp</a>.</p></div>`;
  }

  // Aviso para marcas que todavía no tienen mercancía publicada
  function proximamente(marca) {
    const logo = (C.logosMarcas || {})[marca];
    return `<div class="pronto">
      ${logo ? `<img class="pronto__logo" src="${esc(logo)}" alt="${esc(marca)}">` : `<p class="pronto__marca">${esc(marca)}</p>`}
      <p class="eti">Próximamente</p>
      <h2 class="titulo">Muy pronto disponible</h2>
      <p>Estamos preparando la nueva colección de ${esc(marca)}. Mientras tanto, te la traemos por encargo desde Estados Unidos.</p>
      <div class="pronto__acc">
        <a class="btn btn--negro" href="${waLink(`Hola ${C.nombre}, me interesa algo de ${marca}. ¿Me lo pueden cotizar?`)}" target="_blank" rel="noopener">Cotizar por WhatsApp</a>
        <a class="btn btn--linea" href="#catalogo" data-ir="${ir({})}">Ver lo disponible</a>
      </div>
    </div>`;
  }

  function enlazarCatalogo() { pintarResultados(); }

  /* ---------- Bloque de compra (ficha y vista rápida) ---------- */
  function bloqueCompra(p) {
    return `<div class="compra">
      <div${p.tallas.length === 1 && esUnica(p.tallas[0].t) ? " hidden" : ""}><div class="tallas__lab">Talla</div>
        <div class="tallas">${p.tallas.map((t, i) =>
          `<button class="talla talla--${t.e}" data-talla="${i}" aria-pressed="false"><b>${esc(t.t)}</b><small>${t.q ? `Quedan ${t.q}` : ESTADOS[t.e].talla}</small></button>`).join("")}</div></div>
      <div class="c-estado"></div>
      <div><div class="tallas__lab">Cantidad</div>
        <div class="cantidad"><button data-q="-1" aria-label="Menos">−</button><output class="c-cant">1</output><button data-q="1" aria-label="Más">+</button></div></div>
      <div class="ficha__acc">
        <button class="btn btn--negro btn--ancho c-agregar">Agregar al carrito</button>
        <button class="btn btn--oro btn--ancho c-comprar">Comprar ahora</button>
      </div>
      <p class="error c-err" hidden>Elige una talla para continuar.</p>
    </div>`;
  }

  function enlazarCompra(p, raiz, alAgregar) {
    let talla = p.tallas.length === 1 ? 0 : null, cant = 1;
    const q = (s) => $(s, raiz);
    const pintar = () => {
      $$("[data-talla]", raiz).forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.talla) === talla)));
      q(".c-cant").textContent = cant;
      const t = p.tallas[talla];
      q(".c-estado").innerHTML = !t ? "" :
        (t.q ? `<div class="ultimas">¡Últimas unidades! Solo ${t.q === 1 ? "queda" : "quedan"} ${t.q}${esUnica(t.t) ? "" : ` en talla ${esc(t.t)}`}.</div>` : "") +
        (t.e === "disponible"
          ? `<div class="inmediata">Entrega inmediata: lo despachamos desde Colombia.</div>`
          : `<div class="separa"><p>${t.e === "pronto" ? "Llega pronto · sepáralo hoy con solo el" : "Por encargo · sepáralo hoy con solo el"} ${C.abonoPorcentaje}%</p>
             <b>${pesos(abono(p.precio * cant))}</b>
             <p>${t.e === "pronto" ? "Ya viene en camino a Colombia." : `Llega en ${esc(C.diasEncargo)}.`} El otro ${100 - C.abonoPorcentaje}% lo pagas contra entrega.</p></div>`);
    };
    $$("[data-talla]", raiz).forEach((b) => b.addEventListener("click", () => { talla = Number(b.dataset.talla); q(".c-err").hidden = true; pintar(); }));
    $$("[data-q]", raiz).forEach((b) => b.addEventListener("click", () => {
      cant = Math.max(1, Math.min(C.maxUnidades, cant + Number(b.dataset.q)));
      if (cant === C.maxUnidades && b.dataset.q === "1") aviso(`Máximo ${C.maxUnidades} unidades por producto`);
      pintar();
    }));
    const poner = () => {
      if (talla === null) { q(".c-err").hidden = false; q(".tallas").scrollIntoView({ block: "center", behavior: "smooth" }); return false; }
      agregar(p.id, p.tallas[talla].t, p.tallas[talla].e, cant);
      window.SR_META?.agregar(p, cant);
      return true;
    };
    q(".c-agregar").addEventListener("click", () => { if (poner()) { alAgregar?.(); abrir("#carrito"); } });
    q(".c-comprar").addEventListener("click", () => { if (poner()) { alAgregar?.(); cerrarTodo(); location.hash = "checkout"; } });
    pintar();
    return { agregarYa: () => { if (poner()) abrir("#carrito"); } };
  }

  /* ---------- Galería: foto principal, miniaturas, zoom ---------- */
  function galeria(p) {
    const fs = p.fotos || [];
    if (!fs.length) return `<div class="gal"><div class="gal__main">${foto(p, 700)}</div></div>`;
    return `<div class="gal" data-gal>
      <div class="gal__main" data-zoom title="Toca para ampliar"><img src="${esc(fs[0])}" alt="${esc(nombreColor(p))}" width="700" fetchpriority="high"><span class="gal__lupa" aria-hidden="true">＋ Ampliar</span></div>
      ${fs.length > 1 ? `<div class="gal__mini">${fs.map((u, i) => `<button class="gal__m" data-foto="${i}" aria-label="Ver foto ${i + 1}" aria-pressed="${i === 0}"><img src="${esc(u)}" alt="" loading="lazy" width="120"></button>`).join("")}</div>` : ""}
    </div>`;
  }

  function enlazarGaleria(p, raiz) {
    const fs = p.fotos || [];
    if (!fs.length) return;
    let n = 0;
    const main = $(".gal__main", raiz), img = $("img", main);
    const ver = (i) => {
      n = (i + fs.length) % fs.length;
      img.src = fs[n];
      $$(".gal__m", raiz).forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.foto) === n)));
    };
    $$(".gal__m", raiz).forEach((b) => b.addEventListener("click", () => ver(Number(b.dataset.foto))));
    // Escritorio: la foto se acerca siguiendo el mouse
    main.addEventListener("mousemove", (e) => {
      if (!matchMedia("(hover:hover)").matches) return;
      const r = main.getBoundingClientRect();
      img.style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`;
      main.classList.add("zoom");
    });
    main.addEventListener("mouseleave", () => main.classList.remove("zoom"));
    main.addEventListener("click", () => lightbox(fs, n, p.nombre, ver));
  }

  // Foto a pantalla completa: toca para acercar, arrastra para moverte
  function lightbox(fs, inicio, nombre, alCambiar) {
    let n = inicio;
    const lb = document.createElement("div");
    lb.className = "lb";
    lb.setAttribute("role", "dialog");
    lb.setAttribute("aria-label", "Fotos de " + nombre);
    lb.innerHTML = `<button class="lb__x" aria-label="Cerrar">✕</button>
      ${fs.length > 1 ? `<button class="lb__f lb__f--a" aria-label="Anterior">‹</button><button class="lb__f lb__f--s" aria-label="Siguiente">›</button>` : ""}
      <div class="lb__vista"><img alt="${esc(nombre)}"></div>
      <p class="lb__pie"><span class="lb__n"></span> · Toca la foto para acercar</p>`;
    document.body.appendChild(lb);
    document.body.style.overflow = "hidden";
    const im = $("img", lb), vistaEl = $(".lb__vista", lb);
    const pintar = () => { im.src = fs[n]; lb.classList.remove("ampliada"); vistaEl.scrollTo(0, 0); $(".lb__n", lb).textContent = `${n + 1} / ${fs.length}`; };
    const cerrar = () => { lb.remove(); document.body.style.overflow = ""; document.removeEventListener("keydown", tecla); alCambiar?.(n); };
    const mover = (d) => { n = (n + d + fs.length) % fs.length; pintar(); };
    const tecla = (e) => { if (e.key === "Escape") { e.stopImmediatePropagation(); cerrar(); } else if (e.key === "ArrowLeft") mover(-1); else if (e.key === "ArrowRight") mover(1); };
    document.addEventListener("keydown", tecla);
    $(".lb__x", lb).addEventListener("click", cerrar);
    $(".lb__f--a", lb)?.addEventListener("click", () => mover(-1));
    $(".lb__f--s", lb)?.addEventListener("click", () => mover(1));
    vistaEl.addEventListener("click", (e) => {
      if (lb.classList.toggle("ampliada")) {
        const r = im.getBoundingClientRect();
        requestAnimationFrame(() => {
          vistaEl.scrollLeft = ((e.clientX - r.left) / r.width) * vistaEl.scrollWidth - vistaEl.clientWidth / 2;
          vistaEl.scrollTop = ((e.clientY - r.top) / r.height) * vistaEl.scrollHeight - vistaEl.clientHeight / 2;
        });
      }
    });
    lb.addEventListener("click", (e) => { if (e.target === lb) cerrar(); });
    pintar();
    $(".lb__x", lb).focus();
  }

  /* ---------- Ficha de producto ---------- */
  const parrafos = (t) => esc(t).split(/\n{2,}/).map((x) => `<p>${x.replace(/\n/g, "<br>")}</p>`).join("");

  function recomendados(p) {
    const pts = (o) => (o.categoria === p.categoria ? 3 : 0) + (o.marca === p.marca ? 2 : 0) + (o.genero === p.genero ? 1 : 0);
    return P.filter((o) => o.id !== p.id).map((o) => ({ o, n: pts(o) })).filter((x) => x.n > 0)
      .sort((a, b) => b.n - a.n || b.o.id - a.o.id).slice(0, 8).map((x) => x.o);
  }

  function vProducto(p) {
    if (!p) return `<div class="pagina in"><h1 class="titulo">Producto no encontrado</h1><a class="volver" href="#catalogo">← Volver al catálogo</a></div>`;
    const rec = recomendados(p);
    return `<div class="in"><div class="miga" style="padding-top:24px"><a href="#inicio">Inicio</a> / <a href="#catalogo" data-ir="${ir({ marca: p.marca })}">${esc(p.marca)}</a> / ${esc(p.nombre)}</div>
      <div class="ficha">
        ${galeria(p)}
        <div class="ficha__info">
          <div><span class="prod__marca">${esc(p.marca)}</span><h1>${esc(p.nombre)}</h1>${lineaColor(p)}</div>
          <div class="ficha__precio">${pesos(p.precio)}</div>
          <p class="ficha__pago"><b>Pago 50-50 disponible:</b> ${C.abonoPorcentaje}% de anticipo y ${100 - C.abonoPorcentaje}% contra entrega. También puedes pagar el total.</p>
          <p class="ficha__promo">Lleva ${DESC_DESDE} prendas y recibe <b>${DESC_PCT}% de descuento</b>.</p>
          ${bloqueCompra(p)}
          <a class="ficha__wa" target="_blank" rel="noopener" href="${waLink(`Hola ${C.nombre}, tengo una pregunta sobre: ${p.marca} ${nombreColor(p)}`)}">¿Dudas? Pregúntanos por WhatsApp</a>
          <ul class="garantias">
            <li><b>Envíos a todo Colombia</b><span>Por ${esc(C.transportadoras.join(" o "))}</span></li>
            <li><b>100% original</b><span>Comprado directamente en Estados Unidos</span></li>
            <li><b>Sepáralo con el ${C.abonoPorcentaje}%</b><span>Pago 50-50: el otro ${100 - C.abonoPorcentaje}% contra entrega</span></li>
            <li><b>Pago seguro</b><span>Transferencia, Bre-B o link de pago</span></li>
          </ul>
          ${p.descripcion ? `<div class="desc"><h2>Descripción del producto</h2>${parrafos(p.descripcion)}</div>` : ""}
        </div>
      </div>
      ${rec.length ? `<section class="rec"><h2 class="titulo">Te puede interesar</h2><div class="fav__pista">${rec.map(tarjeta).join("")}</div></section>` : ""}
      <a class="volver" href="#catalogo" style="margin:0 0 80px">← Volver al catálogo</a>
      <div class="barra-fija" id="barraFija" aria-hidden="true"><div><b>${esc(p.nombre)}</b><span>${pesos(p.precio)}</span></div><button class="btn btn--negro" id="barraAgregar">Agregar</button></div></div>`;
  }

  function enlazarProducto(p) {
    if (!p) return;
    const raiz = $(".ficha");
    enlazarGaleria(p, raiz);
    const c = enlazarCompra(p, raiz);
    // Barra fija en el celular: aparece al pasar los botones de compra
    const barra = $("#barraFija");
    if (barra && "IntersectionObserver" in window) {
      const io = new IntersectionObserver(([en]) => {
        const abajo = en.boundingClientRect.top < 0;
        barra.classList.toggle("ver", !en.isIntersecting && abajo);
        document.body.classList.toggle("con-barra", !en.isIntersecting && abajo);
      });
      io.observe($(".c-agregar", raiz));
      vista.addEventListener("vista-cambia", () => { io.disconnect(); document.body.classList.remove("con-barra"); }, { once: true });
    }
    $("#barraAgregar")?.addEventListener("click", () => {
      if ($$("[data-talla][aria-pressed=true]", raiz).length) c.agregarYa();
      else { $(".c-err", raiz).hidden = false; $(".tallas", raiz).scrollIntoView({ block: "center", behavior: "smooth" }); }
    });
  }

  /* ---------- Vista rápida (desde las tarjetas) ---------- */
  function abrirVista(id) {
    const p = porId(id);
    if (!p) return;
    $(".vr")?.remove();
    const corta = (p.descripcion || "").replace(/\s+/g, " ").slice(0, 140);
    const m = document.createElement("div");
    m.className = "vr";
    m.setAttribute("role", "dialog");
    m.setAttribute("aria-label", "Vista rápida de " + p.nombre);
    m.innerHTML = `<div class="vr__caja">
      <button class="vr__x" aria-label="Cerrar">✕</button>
      <div class="vr__foto">${foto(p, 500)}</div>
      <div class="vr__info">
        <span class="prod__marca">${esc(p.marca)}</span><h2>${esc(p.nombre)}</h2>${lineaColor(p)}
        <div class="ficha__precio">${pesos(p.precio)}</div>
        ${corta ? `<p class="vr__desc">${esc(corta)}${(p.descripcion || "").length > 140 ? "…" : ""} <a href="#producto-${p.id}" class="vr__ver">Ver detalles</a></p>` : ""}
        ${bloqueCompra(p)}
        <a class="vr__ver vr__ver--b" href="#producto-${p.id}">Ver ficha completa →</a>
      </div></div>`;
    document.body.appendChild(m);
    document.body.style.overflow = "hidden";
    const cerrar = () => { m.remove(); document.body.style.overflow = ""; document.removeEventListener("keydown", tecla); };
    const tecla = (e) => { if (e.key === "Escape") { e.stopImmediatePropagation(); cerrar(); } };
    document.addEventListener("keydown", tecla);
    m.addEventListener("click", (e) => { if (e.target === m || e.target.closest(".vr__x") || e.target.closest("a")) cerrar(); });
    enlazarCompra(p, m, cerrar);
    $(".vr__x", m).focus();
  }
  document.addEventListener("click", (e) => {
    const v = e.target.closest("[data-vista]");
    if (v) { e.preventDefault(); e.stopPropagation(); abrirVista(v.dataset.vista); }
  }, true);
  document.addEventListener("keydown", (e) => {
    const v = e.target.closest?.("[data-vista]");
    if (v && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); abrirVista(v.dataset.vista); }
  });

  function resumenHTML(items, envio, o = {}) {
    const r = calc(items, { envio, regalo: o.regalo, modalidad: o.modalidad, ciudad: o.ciudad, ...("cupon" in o ? { cupon: o.cupon } : {}) });
    return `
      ${items.map((i) => { const p = porId(i.id); return `<div class="r-item"><span>${i.cant} × ${esc(nombreColor(p))}${esUnica(i.talla) ? "" : ` · ${esc(i.talla)}`}</span><span>${pesos(p.precio * i.cant)}</span></div>`; }).join("")}
      ${r.desc ? `<div class="linea linea--desc"><span>${esc(r.etiqueta)}</span><span>−${pesos(r.desc)}</span></div>` : ""}
      <div class="linea"><span>Productos</span><span>${pesos(r.sub)}</span></div>
      <div class="linea"><span>Envío nacional</span><span>${r.envio ? pesos(r.envio) : "Gratis"}</span></div>
      ${r.reg ? `<div class="linea"><span>Empaque de regalo</span><span>${pesos(r.reg)}</span></div>` : ""}
      <div class="linea linea--total"><span>Total</span><span>${pesos(r.total)}</span></div>
      <div class="linea linea--abono"><span>${r.modo === "total" ? "Pago total hoy" : `Anticipo hoy (${C.abonoPorcentaje}%)`}</span><span>${pesos(r.ab)}</span></div>
      ${r.saldo ? `<div class="linea"><span>Saldo contra entrega</span><span>${pesos(r.saldo)}</span></div>` : ""}`;
  }

  function vCheckout() {
    if (!carrito.length) return `<div class="pagina in"><h1 class="titulo">Tu carrito está vacío</h1><p class="sub">Agrega productos para hacer tu pedido.</p>
      <p><a class="btn btn--negro" href="#catalogo">Ver productos</a></p></div>`;
    const d = leer("sr_cliente", {});
    const campo = (id, lab, tipo = "text", extra = "") =>
      `<div class="campo"><label for="${id}">${lab}</label><input id="${id}" name="${id}" type="${tipo}" value="${esc(d[id] || "")}" required ${extra}></div>`;
    return `<div class="in"><div class="miga" style="padding-top:24px"><a href="#inicio">Inicio</a> / Finalizar pedido</div>
      <div class="pago">
        <form class="form" id="formPedido" novalidate>
          <h2 class="titulo" style="font-size:26px">Datos de entrega</h2>
          ${campo("nombre", "Nombre completo", "text", 'autocomplete="name"')}
          ${campo("cedula", "Cédula", "text", 'inputmode="numeric"')}
          ${campo("correo", "Correo", "email", 'autocomplete="email"')}
          ${campo("celular", "Celular (WhatsApp)", "tel", 'autocomplete="tel" inputmode="tel"')}
          ${campo("ciudad", "Ciudad", "text", 'autocomplete="address-level2"')}
          ${campo("direccion", "Dirección", "text", 'autocomplete="street-address"')}
          <fieldset class="modo ancho"><legend>¿Cómo quieres pagar?</legend>
            <label class="modo__op"><input type="radio" name="modo" value="50-50" ${modalidad === "50-50" ? "checked" : ""}><span><b>Pago 50-50</b><small>${C.abonoPorcentaje}% de anticipo hoy y ${100 - C.abonoPorcentaje}% contra entrega. Ideal para comprar con tranquilidad.</small></span></label>
            <label class="modo__op"><input type="radio" name="modo" value="total" ${modalidad === "total" ? "checked" : ""}><span><b>Pago total</b><small>Pagas todo hoy y listo.</small></span></label></fieldset>
          <div class="cupon ancho"><label for="cuponTxt">¿Tienes un cupón de descuento?</label>
            <div class="cupon__fila"><input id="cuponTxt" placeholder="Escribe tu código" autocapitalize="characters" autocomplete="off" value="${esc(cuponActual?.codigo || "")}"><button type="button" class="btn btn--linea" id="cuponBtn">${cuponActual ? "Quitar" : "Aplicar"}</button></div>
            <p class="cupon__msg" id="cuponMsg">${cuponActual ? `Cupón ${esc(cuponActual.codigo)}: ${cuponActual.porcentaje}% de descuento.` : ""}</p></div>
          <label class="check ancho"><input type="checkbox" id="regalo" ${regalo ? "checked" : ""}><span>Es un regalo: empacar como regalo (+${pesos(REGALO)})</span></label>
          <input name="web" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px">
          <label class="check ancho"><input type="checkbox" id="terminos" required><span>Acepto los <a href="#politicas" target="_blank">términos y condiciones</a> y la política de cambios.</span></label>
          <label class="check ancho"><input type="checkbox" id="datos" required><span>Autorizo el tratamiento de mis datos personales según la <a href="#politicas" target="_blank">política de privacidad</a> (Ley 1581 de 2012).</span></label>
          <p class="error ancho" id="errForm" hidden></p>
          <button class="btn btn--oro btn--ancho ancho" type="submit">Confirmar pedido</button>
          <p class="ancho" style="font-size:14px;color:var(--gris-6);margin:0">Al confirmar te damos un número de pedido y te llevamos a WhatsApp para enviar tu pago por transferencia Bancolombia, Bre-B o link de pago con tarjeta.</p>
        </form>
        <aside class="resumen"><h2>Tu pedido</h2><div id="resumenCuerpo">${resumenHTML(carrito, undefined, { regalo, modalidad })}</div></aside>
      </div></div>`;
  }

  function enlazarCheckout() {
    const f = $("#formPedido");
    if (!f) return;
    window.SR_META?.iniciarPedido(carrito, subtotal());
    const repintar = () => { $("#resumenCuerpo").innerHTML = resumenHTML(carrito, undefined, { regalo, modalidad, ciudad: f.ciudad.value }); actualizarCarrito(); };
    f.ciudad.addEventListener("input", repintar);
    repintar();
    const msg = $("#cuponMsg"), btn = $("#cuponBtn"), txt = $("#cuponTxt");
    btn.addEventListener("click", async () => {
      if (cuponActual) { cuponActual = null; guardar("sr_cupon", null); txt.value = ""; msg.textContent = ""; msg.className = "cupon__msg"; btn.textContent = "Aplicar"; return repintar(); }
      const codigo = txt.value.trim().toUpperCase();
      if (!codigo) return;
      btn.disabled = true; msg.className = "cupon__msg"; msg.textContent = "Revisando…";
      try {
        const r = await fetch("/api/cupon", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ codigo }) });
        const res = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(res.error || "No pudimos validar el cupón.");
        cuponActual = { codigo: res.codigo, porcentaje: res.porcentaje }; guardar("sr_cupon", cuponActual);
        txt.value = res.codigo; btn.textContent = "Quitar";
        msg.className = "cupon__msg cupon__msg--ok"; msg.textContent = `¡Listo! ${res.porcentaje}% de descuento con el cupón ${res.codigo}.`;
        repintar();
      } catch (e) { msg.className = "cupon__msg cupon__msg--mal"; msg.textContent = e.message; }
      btn.disabled = false;
    });
    $$('input[name="modo"]', f).forEach((r) => r.addEventListener("change", () => { modalidad = r.value; guardar("sr_modalidad", modalidad); repintar(); }));
    $("#regalo").addEventListener("change", (e) => { regalo = e.target.checked; guardar("sr_regalo", regalo); repintar(); });
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const boton = f.querySelector('button[type="submit"]');
      if (boton.disabled) return;
      const datos = Object.fromEntries(["nombre", "cedula", "correo", "celular", "ciudad", "direccion"].map((k) => [k, f[k].value.trim()]));
      let error = "";
      if (Object.values(datos).some((v) => !v)) error = "Completa todos los datos de entrega.";
      else if (!/^\S+@\S+\.\S+$/.test(datos.correo)) error = "Revisa el correo.";
      else if (datos.celular.replace(/\D/g, "").length < 10) error = "Revisa el celular (10 dígitos).";
      else if (!$("#terminos").checked || !$("#datos").checked) error = "Debes aceptar los términos y la autorización de datos.";
      const err = $("#errForm");
      err.hidden = !error;
      err.textContent = error;
      if (error) return;
      guardar("sr_cliente", datos);
      boton.disabled = true;
      boton.textContent = "Enviando pedido…";
      const pedido = {
        ref: "", fecha: new Date().toISOString(), cliente: datos, items: carrito.map((i) => ({ ...i })), envio: costoEnvio(subtotal(), datos.ciudad), regalo, modalidad, cupon: cuponActual,
      };
      // Guarda el pedido en la base. Si el servidor no responde, el pedido sigue por WhatsApp igual.
      try {
        const r = await fetch("/api/pedidos", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ cliente: datos, acepto: true, web: f.web.value, regalo, modalidad, cupon: cuponActual?.codigo || "", items: carrito.map(({ id, talla, cant }) => ({ id, talla, cant })) }),
          signal: AbortSignal.timeout(12000),
        });
        const res = await r.json().catch(() => ({}));
        if (r.ok && res.ref) { pedido.ref = res.ref; pedido.envio = res.envio; pedido.regalo = res.regalo; pedido.modalidad = res.modalidad; pedido.cupon = res.cupon; }
        else if (r.status >= 400 && r.status < 500 && res.error) {
          err.textContent = res.error; err.hidden = false;
          boton.disabled = false; boton.textContent = "Confirmar pedido";
          return;
        }
      } catch (x) { /* sin conexión con el servidor: número local */ }
      if (!pedido.ref) pedido.ref = `SR-${new Date().getFullYear()}-${String(Math.floor(10000 + Math.random() * 90000))}`;
      guardar("sr_ultimo_pedido", pedido);
      window.SR_META?.pedido(carrito, subtotal());
      carrito = [];
      regalo = false; guardar("sr_regalo", false);
      cuponActual = null; guardar("sr_cupon", null);
      actualizarCarrito();
      location.hash = "pedido";
    });
  }

  function mensajePedido(pd) {
    const r = calc(pd.items, { envio: pd.envio, regalo: pd.regalo, modalidad: pd.modalidad, cupon: pd.cupon || null });
    const lineas = pd.items.map((i) => { const p = porId(i.id); return `• ${i.cant} × ${p.marca} ${nombreColor(p)} (${esUnica(i.talla) ? "" : `talla ${i.talla}, `}${ESTADOS[i.estado].talla}) ${pesos(p.precio * i.cant)}`; });
    return [`Hola ${C.nombre}, hice el pedido *${pd.ref}*`, "", ...lineas, "",
      ...(r.desc ? [`${r.etiqueta}: −${pesos(r.desc)}`] : []),
      `Productos: ${pesos(r.sub)}`, `Envío: ${r.envio ? pesos(r.envio) : "Gratis"}`,
      ...(r.reg ? [`Empaque de regalo: ${pesos(r.reg)}`] : []),
      `Total: ${pesos(r.total)}`,
      r.modo === "total" ? `*Pago total hoy: ${pesos(r.ab)}*` : `*Anticipo 50-50 (${C.abonoPorcentaje}%): ${pesos(r.ab)}*`,
      ...(r.saldo ? [`Saldo contra entrega: ${pesos(r.saldo)}`] : []), "",
      `Nombre: ${pd.cliente.nombre}`, `Cédula: ${pd.cliente.cedula}`, `Celular: ${pd.cliente.celular}`,
      `Ciudad: ${pd.cliente.ciudad}`, `Dirección: ${pd.cliente.direccion}`, "", "Te envío el comprobante del pago."].join("\n");
  }

  function vPedido() {
    const pd = leer("sr_ultimo_pedido", null);
    if (!pd || !pd.items?.every((i) => porId(i.id))) return `<div class="pagina in"><h1 class="titulo">No hay un pedido reciente</h1><p><a class="btn btn--negro" href="#catalogo">Ver productos</a></p></div>`;
    const r = calc(pd.items, { envio: pd.envio, regalo: pd.regalo, modalidad: pd.modalidad, cupon: pd.cupon || null });
    return `<div class="in"><div class="ok">
      <div class="ok__sello">✓</div>
      <p class="eti">Pedido recibido</p>
      <div class="ok__num">${esc(pd.ref)}</div>
      <p class="sub" style="margin-inline:auto">Gracias, ${esc(pd.cliente.nombre.split(" ")[0])}. Para separar tu pedido envía el pago y el comprobante por WhatsApp.</p>
      <div class="ok__caja"><span>${r.modo === "total" ? "Pago total para separar" : `Anticipo para separar (${C.abonoPorcentaje}%)`}</span><b>${pesos(r.ab)}</b>
        <span style="color:var(--gris-4);font-size:14px">Puedes pagar por:</span>
        <ul class="cuentas">${C.cuentas.map((c) => `<li><span>${esc(c.medio)}</span><b>${esc(c.dato)}</b>${c.titular ? `<small>${esc(c.titular)}</small>` : ""}</li>`).join("")}
          <li><span>Tarjeta de crédito o débito</span><b>Link de pago</b><small>Con un incremento del ${C.recargoTarjeta}%. Pídelo por WhatsApp.</small></li></ul>
        <p style="color:var(--gris-4);font-size:14px;margin:12px 0 0">Envía el comprobante por WhatsApp para confirmar tu pedido.</p></div>
      <a class="btn btn--wa btn--ancho" href="${waLink(mensajePedido(pd))}" target="_blank" rel="noopener">Enviar pedido por WhatsApp</a>
      <div class="resumen" style="margin-top:26px"><h2>Resumen</h2>${resumenHTML(pd.items, pd.envio, { regalo: pd.regalo, modalidad: pd.modalidad, cupon: pd.cupon || null })}</div>
      <a class="volver" href="#inicio">← Seguir comprando</a>
    </div></div>`;
  }

  function vPoliticas() {
    const cuentas = C.cuentas.map((c) => `<li><b>${esc(c.medio)}:</b> ${esc(c.dato)}${c.titular ? ` · ${esc(c.titular)}` : ""}</li>`).join("");
    return `<div class="in pagina">
      <p class="eti">Ayuda</p><h1 class="titulo">Políticas de ${esc(C.nombre)}</h1>

      <h2>Cómo comprar</h2>
      <ol>
        <li><b>Escoge tu producto</b> en la tienda o envíanos la foto o captura del producto que te gustó.</li>
        <li><b>Programa tu compra</b> con un anticipo del ${C.abonoPorcentaje}%; el ${100 - C.abonoPorcentaje}% restante se paga contra entrega.</li>
        <li><b>Videollamada (opcional):</b> si quieres estar seguro de tu compra, revisa tu producto en vivo antes de confirmar.</li>
        <li><b>Rumbo a Colombia:</b> compramos y enviamos tu pedido desde Estados Unidos.</li>
        <li><b>Recíbelo:</b> entrega estimada en ${esc(C.diasEncargo)}.</li>
      </ol>

      <h2>Medios de pago</h2>
      <ul>${cuentas}
        <li><b>Tarjeta de crédito o débito</b> (datáfono) o <b>link de pago:</b> incremento del ${C.recargoTarjeta}%.</li></ul>

      <h2>Políticas de compra</h2>
      <ul>
        <li>Antes de confirmar tu pedido, verifica bien <b>referencia, talla y color</b>.</li>
        <li>Los productos por encargo se compran bajo pedido. Una vez confirmado y abonado, no hay cancelaciones ni cambios.</li>
        <li>${esc(C.nombre)} es tu intermediario con las tiendas en Estados Unidos. <b>No aplican cambios por gusto, talla o color.</b></li>
        <li>Los tiempos de entrega son estimados y pueden variar por transporte, aduanas o disponibilidad.</li>
        <li><b>Pago 50-50 (opcional):</b> pagas el ${C.abonoPorcentaje}% como anticipo para separar y el <b>${100 - C.abonoPorcentaje}% restante contra entrega</b> (el saldo incluye el envío). También puedes pagar el total desde el inicio.</li>
        <li>Cuando te avisemos que tu pedido está listo, coordinamos la entrega. Pasados ${C.diasPagoSaldo} días calendario sin recibirlo, el pedido se considera abandonado y el abono no es reembolsable.</li>
        <li>Al confirmar tu pedido aceptas estas políticas.</li>
        <li>Aplica el derecho de retracto de la Ley 1480 de 2011 para ventas a distancia en Colombia, en los casos que la ley establece.</li>
      </ul>

      <h2>Envíos</h2>
      <ul>
        <li><b>Las compras se realizan por ciclos:</b> te informamos las fechas de apertura y cierre de cada ciclo para recibir pedidos antes de comprar en Estados Unidos.</li>
        <li>Una vez se despacha tu pedido desde Estados Unidos, la entrega en Colombia toma aproximadamente ${esc(C.diasEncargo)}.</li>
        <li>Hacemos envíos nacionales a todo el país a través de ${esc(C.transportadoras.join(" o "))}. El envío cuesta ${pesos(C.envio)} a todo el país y es <b>gratis en Bogotá</b>${C.envioGratisDesde ? " y <b>gratis en compras superiores a " + pesos(C.envioGratisDesde) + "</b>" : ""}.</li>
        <li>Cuando tu pedido esté en camino dentro de Colombia, te compartimos el número de guía para que lo rastrees en tiempo real.</li>
        <li>Los tiempos son estimados y pueden variar por temporada alta, procesos aduaneros o disponibilidad del transportador.</li>
      </ul>

      <h2>Garantía de productos de tecnología</h2>
      <ul>
        <li>Los productos de tecnología (celulares, relojes, accesorios) cuentan con la <b>garantía original del fabricante</b> (Apple, Samsung, etc.), que aplica según las políticas de cada marca.</li>
        <li>${esc(C.nombre)} actúa como intermediario en la compra. Te acompañamos en el proceso de garantía ante el fabricante.</li>
        <li>Conserva la factura de compra que te entregamos: es el respaldo necesario para hacer válida la garantía ante el fabricante.</li>
        <li>Por tratarse de productos de alto valor, recomendamos asegurar el envío, tanto el internacional como el nacional, para evitar inconvenientes por pérdida o daño en el trayecto.</li>
      </ul>

      <h2>Privacidad</h2><p>Usamos tus datos solo para gestionar tus pedidos y, si lo autorizas, para enviarte novedades. Puedes pedir que los actualicemos o eliminemos escribiendo a ${esc(C.correo)}.</p>
      <h2>Cookies y publicidad</h2><p>Si lo autorizas, usamos el píxel de Meta (Facebook e Instagram) para medir qué productos se visitan y mostrarte nuestros anuncios. No enviamos tu cédula, dirección ni datos de pago. Puedes cambiar tu decisión en cualquier momento desde "Preferencias de cookies", al final de la página.</p>
      <h2>Peticiones, quejas y reclamos</h2><p>Escríbenos a ${esc(C.correo)} o por WhatsApp al ${esc(C.whatsappVisible)}. Respondemos en máximo 15 días hábiles.</p>
    </div>`;
  }

  /* ---------- Enrutador ---------- */
  function render() {
    clearTimeout(temporizadorHero);
    const h = location.hash.slice(1) || "inicio";
    let html, despues = () => {}, arriba = true;
    if (h === "catalogo") { html = vCatalogo(); despues = enlazarCatalogo; }
    else if (h.startsWith("producto-")) { const p = porId(h.slice(9)); html = vProducto(p); despues = () => enlazarProducto(p); }
    else if (h === "checkout") { html = vCheckout(); despues = enlazarCheckout; }
    else if (h === "pedido") html = vPedido();
    else if (h === "politicas") html = vPoliticas();
    else if (h === "equipo") { location.replace("panel.html"); return; }
    else { html = vInicio(); despues = () => { iniciarHero(); $$(".marcas__pista img").forEach((i) => i.complete && medirLogo(i)); }; arriba = h !== "encargos"; }
    vista.dispatchEvent(new Event("vista-cambia"));
    $(".vr")?.remove();
    vista.innerHTML = html;
    despues();
    window.SR_META?.pagina();
    if (h.startsWith("producto-")) { const pp = porId(h.slice(9)); if (pp) window.SR_META?.verProducto(pp); }
    document.title = h === "inicio" || h === "encargos" ? C.nombre : `${C.nombre} · ${h.split("-")[0][0].toUpperCase() + h.split("-")[0].slice(1)}`;
    if (arriba) window.scrollTo(0, 0);
    else requestAnimationFrame(() => $("#encargos")?.scrollIntoView());
  }

  // Catálogo y valores (abono, envío) desde la base de datos
  async function cargarTienda() {
    try {
      const r = await fetch("/api/tienda", { signal: AbortSignal.timeout(6000) });
      if (!r.ok) throw new Error(r.status);
      const d = await r.json();
      if (Array.isArray(d.productos)) P = d.productos;
      // Valores del negocio y lo que el panel cambió (portada, campañas, anuncios, favoritos, videos)
      for (const k of ["abonoPorcentaje", "envio", "envioGratisDesde", "maxUnidades", "anuncios", "hero", "campanas", "favoritos", "videos", "regaloValor"]) {
        if (d.config && k in d.config) C[k] = d.config[k];
      }
    } catch (e) { /* sin servidor: catálogo de js/productos.js */ }
  }

  window.addEventListener("hashchange", render);
  cargarTienda().then(() => { nAnuncio = 0; anuncio(); armarMenus(); actualizarCarrito(); render(); });
})();
