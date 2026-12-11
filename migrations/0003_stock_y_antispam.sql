-- Stock automático y protección anti-spam de pedidos
ALTER TABLE pedidos ADD COLUMN stock_descontado INTEGER NOT NULL DEFAULT 0;  -- 1 = ya se restaron las unidades de entrega inmediata
ALTER TABLE pedidos ADD COLUMN ip_hash TEXT;                                -- huella de la conexión (no se guarda la IP)
CREATE INDEX pedidos_ip ON pedidos(ip_hash, creado);
