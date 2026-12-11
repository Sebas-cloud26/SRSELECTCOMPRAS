// Crea (o reemplaza la contraseña de) una persona del equipo y muestra el SQL para la base.
// Uso: node scripts/crear-usuario.mjs <usuario> "<Nombre>" <dueno|vendedor|bodega> [contraseña]
// Si no se da contraseña, se genera una temporal. La persona deberá cambiarla al entrar.
import { webcrypto as crypto } from "node:crypto";

const [usuario, nombre, rol, claveDada] = process.argv.slice(2);
if (!usuario || !nombre || !["dueno", "vendedor", "bodega"].includes(rol)) {
  console.error('Uso: node scripts/crear-usuario.mjs <usuario> "<Nombre>" <dueno|vendedor|bodega> [contraseña]');
  process.exit(1);
}
const b64 = (b) => Buffer.from(b).toString("base64");
const letras = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
const clave = claveDada || [...crypto.getRandomValues(new Uint8Array(14))].map((n) => letras[n % letras.length]).join("");
const sal = crypto.getRandomValues(new Uint8Array(16));
const llave = await crypto.subtle.importKey("raw", new TextEncoder().encode(clave), "PBKDF2", false, ["deriveBits"]);
const hash = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: 100000 }, llave, 256);
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
console.log(`INSERT INTO usuarios (usuario, nombre, rol, clave_hash, clave_sal, debe_cambiar) VALUES (${q(usuario.toLowerCase())}, ${q(nombre)}, ${q(rol)}, ${q(b64(hash))}, ${q(b64(sal))}, 1)
ON CONFLICT(usuario) DO UPDATE SET clave_hash = excluded.clave_hash, clave_sal = excluded.clave_sal, debe_cambiar = 1, activo = 1, intentos = 0, bloqueado_hasta = NULL;`);
console.error(`\nContraseña temporal de ${usuario}: ${clave}\n`);
