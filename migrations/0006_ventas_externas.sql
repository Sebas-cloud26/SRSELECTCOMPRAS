-- Ventas por WhatsApp/Instagram (canal) y costo de cada prenda al momento de la venta (para la utilidad)
ALTER TABLE pedidos ADD COLUMN canal TEXT NOT NULL DEFAULT 'web';
ALTER TABLE pedido_items ADD COLUMN costo INTEGER;
UPDATE pedido_items SET costo = (SELECT costo FROM productos WHERE productos.id = pedido_items.producto_id) WHERE costo IS NULL AND producto_id IS NOT NULL;
