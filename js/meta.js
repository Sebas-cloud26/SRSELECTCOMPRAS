/* =========================================================
   SR SELECT SHOP · Píxel de Meta (Facebook / Instagram)
   - Solo se activa si el cliente pulsa "Aceptar" en el aviso (Ley 1581 de 2012).
   - No envía cédula, dirección ni cuentas: solo qué producto ve, agrega o pide.
   - El ID del píxel está en js/config.js (metaPixelId).
   ========================================================= */
(function () {
  "use strict";
  const C = window.SR_CONFIG || {};
  const ID = String(C.metaPixelId || "").trim();
  const CLAVE = "sr_consent_meta";
  const leer = () => { try { return localStorage.getItem(CLAVE); } catch (e) { return null; } };
  const guardar = (v) => { try { localStorage.setItem(CLAVE, v); } catch (e) {} };
  let activo = false;

  function cargar() {
    if (activo || !/^\d{10,20}$/.test(ID)) return;
    activo = true;
    /* Código oficial de Meta */
    !function (f, b, e, v, n, t, s) {
      if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = "2.0"; n.queue = [];
      t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
    }(window, document, "script", "https://connect.facebook.net/en_US/fbevents.js");
    window.fbq("init", ID);
    /* La visita (PageView) la manda la tienda en cada pantalla, vía SR_META.pagina() */
  }

  function evento(nombre, datos) {
    if (!activo || !window.fbq) return;
    window.fbq("track", nombre, datos || {});
  }

  const contenido = (p, cant) => ({
    content_ids: [String(p.id)], content_type: "product", content_name: `${p.marca} ${p.nombre}`,
    content_category: p.categoria, value: p.precio * (cant || 1), currency: "COP", num_items: cant || 1,
  });

  window.SR_META = {
    pagina() { if (activo && window.fbq) window.fbq("track", "PageView"); },
    verProducto: (p) => evento("ViewContent", contenido(p, 1)),
    agregar: (p, cant) => evento("AddToCart", contenido(p, cant)),
    iniciarPedido(items, valor) {
      evento("InitiateCheckout", { content_ids: items.map((i) => String(i.id)), content_type: "product", num_items: items.reduce((s, i) => s + i.cant, 0), value: valor, currency: "COP" });
    },
    pedido(items, valor) {
      evento("Lead", { content_ids: items.map((i) => String(i.id)), content_type: "product", num_items: items.reduce((s, i) => s + i.cant, 0), value: valor, currency: "COP" });
    },
    contacto: () => evento("Contact"),
    preferencias: aviso,
  };

  /* Clic en cualquier botón de WhatsApp */
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest('a[href*="wa.me"]');
    if (a) evento("Contact");
  });

  /* Aviso de permiso */
  function aviso() {
    if (!/^\d{10,20}$/.test(ID)) return;
    document.getElementById("avisoCookies")?.remove();
    const d = document.createElement("div");
    d.id = "avisoCookies";
    d.className = "cookies";
    d.setAttribute("role", "dialog");
    d.setAttribute("aria-label", "Permiso de cookies");
    d.innerHTML = `<p>Usamos cookies de Meta para saber qué productos te interesan y mostrarte nuestros anuncios.
      No usamos tu cédula, dirección ni datos de pago. <a href="#politicas">Más información</a></p>
      <div class="cookies__b"><button class="btn btn--linea" data-r>Rechazar</button><button class="btn btn--oro" data-a>Aceptar</button></div>`;
    document.body.appendChild(d);
    d.querySelector("[data-a]").addEventListener("click", () => { guardar("si"); d.remove(); cargar(); window.SR_META.pagina(); });
    d.querySelector("[data-r]").addEventListener("click", () => {
      guardar("no"); d.remove();
      if (activo) location.reload(); // apaga el píxel ya cargado
    });
  }

  if (leer() === "si") cargar();
  else if (leer() !== "no") window.addEventListener("load", () => setTimeout(aviso, 1200));
  document.getElementById("pieCookies")?.addEventListener("click", (e) => { e.preventDefault(); aviso(); });
})();
