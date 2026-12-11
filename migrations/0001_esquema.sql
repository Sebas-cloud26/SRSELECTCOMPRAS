-- =========================================================
-- SR SELECT SHOP · base de datos (Cloudflare D1 / SQLite)
-- Dinero siempre en pesos colombianos enteros (sin decimales).
-- Fechas en texto ISO (UTC): 2026-12-11T14:05:00Z
-- =========================================================

-- Equipo que entra al panel. Las contraseñas se guardan cifradas (PBKDF2), nunca en texto.
CREATE TABLE usuarios (
  id              INTEGER PRIMARY KEY,
  usuario         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  nombre          TEXT NOT NULL,
  rol             TEXT NOT NULL CHECK (rol IN ('dueno', 'vendedor', 'bodega')),
  clave_hash      TEXT NOT NULL,
  clave_sal       TEXT NOT NULL,
  debe_cambiar    INTEGER NOT NULL DEFAULT 1,     -- 1 = pedir contraseña nueva al entrar
  activo          INTEGER NOT NULL DEFAULT 1,
  intentos        INTEGER NOT NULL DEFAULT 0,     -- intentos fallidos seguidos
  bloqueado_hasta TEXT,
  creado          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Sesiones abiertas del panel. Se guarda solo la huella (SHA-256) del token de la cookie.
CREATE TABLE sesiones (
  token_hash TEXT PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  expira     TEXT NOT NULL,
  creado     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX sesiones_usuario ON sesiones(usuario_id);

-- Catálogo
CREATE TABLE productos (
  id          INTEGER PRIMARY KEY,
  nombre      TEXT NOT NULL,
  marca       TEXT NOT NULL,
  genero      TEXT NOT NULL CHECK (genero IN ('mujer', 'hombre', 'unisex')),
  categoria   TEXT NOT NULL,
  precio      INTEGER NOT NULL CHECK (precio > 0),
  descripcion TEXT NOT NULL DEFAULT '',
  destacado   INTEGER NOT NULL DEFAULT 0,
  publicado   INTEGER NOT NULL DEFAULT 1,         -- 0 = oculto en la tienda (no se borra)
  creado      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  actualizado TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX productos_publicados ON productos(publicado, marca, categoria);

-- Tallas de cada producto. estado: disponible (en Colombia) | encargo | pronto (llega pronto)
CREATE TABLE producto_tallas (
  id          INTEGER PRIMARY KEY,
  producto_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
  talla       TEXT NOT NULL,
  estado      TEXT NOT NULL CHECK (estado IN ('disponible', 'encargo', 'pronto')),
  stock       INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),  -- unidades en Colombia
  orden       INTEGER NOT NULL DEFAULT 0,
  UNIQUE (producto_id, talla)
);

-- Fotos de cada producto (dirección pública; en R2 cuando se active)
CREATE TABLE producto_fotos (
  id          INTEGER PRIMARY KEY,
  producto_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
  url         TEXT NOT NULL,
  orden       INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX producto_fotos_prod ON producto_fotos(producto_id, orden);

-- Pedidos que hacen los clientes en la tienda
CREATE TABLE pedidos (
  id               INTEGER PRIMARY KEY,
  ref              TEXT NOT NULL UNIQUE,           -- SR-2026-48213
  estado           TEXT NOT NULL DEFAULT 'pendiente'
                   CHECK (estado IN ('pendiente', 'abonado', 'comprado', 'camino', 'listo', 'entregado', 'cancelado')),
  cliente_nombre   TEXT NOT NULL,
  cliente_cedula   TEXT NOT NULL,
  cliente_correo   TEXT NOT NULL,
  cliente_celular  TEXT NOT NULL,
  ciudad           TEXT NOT NULL,
  direccion        TEXT NOT NULL,
  subtotal         INTEGER NOT NULL,
  envio            INTEGER NOT NULL,
  abono            INTEGER NOT NULL,
  abono_porcentaje INTEGER NOT NULL,
  total            INTEGER NOT NULL,               -- subtotal + envío
  acepto_terminos  TEXT NOT NULL,                  -- fecha en que aceptó términos y datos (Ley 1581)
  guia             TEXT,                           -- número de guía de la transportadora
  notas            TEXT NOT NULL DEFAULT '',       -- notas internas del equipo
  creado           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  actualizado      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX pedidos_estado ON pedidos(estado, creado);
CREATE INDEX pedidos_cedula ON pedidos(cliente_cedula);

-- Productos de cada pedido: se copian nombre y precio del momento de la compra
CREATE TABLE pedido_items (
  id          INTEGER PRIMARY KEY,
  pedido_id   INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  producto_id INTEGER REFERENCES productos(id) ON DELETE SET NULL,
  marca       TEXT NOT NULL,
  nombre      TEXT NOT NULL,
  talla       TEXT NOT NULL,
  estado      TEXT NOT NULL,                       -- disponible | encargo | pronto, al momento del pedido
  precio      INTEGER NOT NULL,                    -- precio unitario
  cantidad    INTEGER NOT NULL CHECK (cantidad > 0)
);
CREATE INDEX pedido_items_pedido ON pedido_items(pedido_id);

-- Quién cambió el estado de un pedido y cuándo
CREATE TABLE pedido_historial (
  id         INTEGER PRIMARY KEY,
  pedido_id  INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  estado     TEXT NOT NULL,
  usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  fecha      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX pedido_historial_pedido ON pedido_historial(pedido_id);

-- Dinero recibido de los clientes (abonos y saldos)
CREATE TABLE pagos (
  id         INTEGER PRIMARY KEY,
  pedido_id  INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  tipo       TEXT NOT NULL CHECK (tipo IN ('abono', 'saldo', 'otro')),
  valor      INTEGER NOT NULL CHECK (valor > 0),
  medio      TEXT NOT NULL DEFAULT '',
  fecha      TEXT NOT NULL,                        -- AAAA-MM-DD
  usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  creado     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX pagos_fecha ON pagos(fecha);

-- Gastos del negocio (compras USA, casillero, guías, etc.)
CREATE TABLE gastos (
  id         INTEGER PRIMARY KEY,
  fecha      TEXT NOT NULL,                        -- AAAA-MM-DD
  concepto   TEXT NOT NULL,
  valor      INTEGER NOT NULL CHECK (valor > 0),
  pedido_id  INTEGER REFERENCES pedidos(id) ON DELETE SET NULL,
  usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  creado     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX gastos_fecha ON gastos(fecha);

-- Ajustes de la tienda que el panel puede cambiar (valor en JSON)
CREATE TABLE configuracion (
  clave       TEXT PRIMARY KEY,
  valor       TEXT NOT NULL,
  actualizado TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

INSERT INTO configuracion (clave, valor) VALUES
  ('abonoPorcentaje', '50'),
  ('envio', '15000'),
  ('envioGratisDesde', '500000'),
  ('maxUnidades', '10');
