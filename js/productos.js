/* =========================================================
   CATÁLOGO DE EJEMPLO (los productos reales llegan con el panel)
   estado de cada talla: "disponible" (entrega inmediata) | "encargo" | "pronto" (llega pronto)
   ========================================================= */
window.SR_PRODUCTOS = [
  { id: 1,  nombre: "Tenis Samba OG", marca: "Adidas", genero: "unisex", categoria: "Tenis", precio: 320000, fotos: [], destacado: true,
    tallas: [{ t: "38", e: "disponible" }, { t: "40", e: "disponible" }, { t: "41", e: "encargo" }, { t: "42", e: "encargo" }] },
  { id: 2,  nombre: "Bolso Jet Set Tote", marca: "Michael Kors", genero: "mujer", categoria: "Bolsos", precio: 690000, fotos: [], destacado: true,
    tallas: [{ t: "Única", e: "disponible" }] },
  { id: 3,  nombre: "Camiseta Ikonik", marca: "Karl Lagerfeld", genero: "hombre", categoria: "Camisetas", precio: 289000, fotos: [], destacado: true,
    tallas: [{ t: "S", e: "disponible" }, { t: "M", e: "disponible" }, { t: "L", e: "encargo" }] },
  { id: 4,  nombre: "Bolso Tabby 26", marca: "Coach", genero: "mujer", categoria: "Bolsos", precio: 1450000, fotos: [], destacado: true,
    tallas: [{ t: "Única", e: "encargo" }] },
  { id: 5,  nombre: "Polo Classic Fit", marca: "Tommy Hilfiger", genero: "hombre", categoria: "Polos", precio: 259000, fotos: [], destacado: true,
    tallas: [{ t: "M", e: "disponible" }, { t: "L", e: "pronto" }, { t: "XL", e: "encargo" }] },
  { id: 6,  nombre: "Tenis Air Force 1 '07", marca: "Nike", genero: "hombre", categoria: "Tenis", precio: 560000, fotos: [], destacado: true,
    tallas: [{ t: "40", e: "pronto" }, { t: "41", e: "pronto" }, { t: "42", e: "encargo" }] },
  { id: 7,  nombre: "Buzo Monogram Logo", marca: "Calvin Klein", genero: "mujer", categoria: "Buzos", precio: 349000, fotos: [], destacado: true,
    tallas: [{ t: "XS", e: "disponible" }, { t: "S", e: "disponible" }, { t: "M", e: "encargo" }] },
  { id: 8,  nombre: "Reloj Hugo Boss Grand Prix", marca: "Hugo Boss", genero: "hombre", categoria: "Relojes", precio: 980000, fotos: [], destacado: true,
    tallas: [{ t: "Única", e: "encargo" }] },
  { id: 9,  nombre: "Gorra Logo Bordado", marca: "Nautica", genero: "unisex", categoria: "Gorras", precio: 149000, fotos: [], destacado: false,
    tallas: [{ t: "Única", e: "disponible" }] },
  { id: 10, nombre: "Tenis Suede Classic", marca: "Puma", genero: "mujer", categoria: "Tenis", precio: 379000, fotos: [], destacado: false,
    tallas: [{ t: "36", e: "disponible" }, { t: "37", e: "encargo" }, { t: "38", e: "encargo" }] },
  { id: 11, nombre: "Jean Slim Tapered", marca: "Guess", genero: "hombre", categoria: "Jeans", precio: 329000, fotos: [], destacado: false,
    tallas: [{ t: "30", e: "disponible" }, { t: "32", e: "disponible" }, { t: "34", e: "encargo" }] },
  { id: 12, nombre: "AirPods Pro (2.ª gen.)", marca: "Apple", genero: "unisex", categoria: "Tecnología", precio: 1190000, fotos: [], destacado: false,
    tallas: [{ t: "Única", e: "encargo" }] },
];
