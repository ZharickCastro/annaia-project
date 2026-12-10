const servidor = process.env.ANNA_SERVIDOR ?? '192.168.68.60:3100';
const destino = servidor.startsWith('http') ? servidor : `http://${servidor}`;

console.log(`[proxy] /api y /health -> ${destino}`);

const ruta = { target: destino, secure: false, changeOrigin: true };

export default {
  '/api': ruta,
  '/health': ruta,
};
