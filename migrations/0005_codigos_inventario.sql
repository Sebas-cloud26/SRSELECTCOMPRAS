-- Código interno de cada referencia (ej. HB001) y datos internos del inventario
ALTER TABLE productos ADD COLUMN codigo TEXT;                        -- 2 letras de la marca + número (HB001)
ALTER TABLE productos ADD COLUMN color TEXT NOT NULL DEFAULT '';
ALTER TABLE productos ADD COLUMN ref_marca TEXT NOT NULL DEFAULT '';  -- referencia de la etiqueta original
ALTER TABLE productos ADD COLUMN nota TEXT NOT NULL DEFAULT '';       -- nota interna (no la ve el cliente)
ALTER TABLE productos ADD COLUMN costo INTEGER NOT NULL DEFAULT 0;    -- costo por unidad en COP
CREATE UNIQUE INDEX productos_codigo ON productos(codigo);
ALTER TABLE pedido_items ADD COLUMN codigo TEXT;                      -- código del producto al momento del pedido
