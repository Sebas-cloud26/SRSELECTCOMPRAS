-- Quitar el catálogo de ejemplo (0002). Solo borra los 12 productos de prueba
-- si siguen sin fotos y sin pedidos; los productos reales no se tocan.
DELETE FROM productos WHERE id BETWEEN 1 AND 12
  AND NOT EXISTS (SELECT 1 FROM producto_fotos f WHERE f.producto_id = productos.id)
  AND NOT EXISTS (SELECT 1 FROM pedido_items i WHERE i.producto_id = productos.id);
