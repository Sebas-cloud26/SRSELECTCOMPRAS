-- Pedidos cancelados: dinero del cliente con el que se quedó el negocio (0 = se devolvió todo)
ALTER TABLE pedidos ADD COLUMN anticipo_retenido INTEGER NOT NULL DEFAULT 0;
