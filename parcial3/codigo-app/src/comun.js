// Configuracion compartida. Todo llega por variables de entorno (ConfigMap de cada tenant).
const amqp = require('amqplib');
const cfg = {
  tenant: process.env.TENANT || 'alpha',
  cola: process.env.QUEUE || 'cola-alpha',
  rabbitUrl: process.env.RABBIT_URL || 'amqp://guest:guest@rabbitmq-service:5672',
  maxPrioridad: Number(process.env.MAX_PRIORITY || 10),
  procesoMs: Number(process.env.PROCESS_MS || 1000),
  // Catalogo de eventos del cliente: "tipo:prioridad,tipo:prioridad"
  eventos: Object.fromEntries((process.env.EVENTOS || 'registro:1,pago:10')
    .split(',').map(p => p.trim().split(':')).map(([t, p]) => [t, Number(p)])),
};
function log(...a) { console.log(new Date().toISOString(), `[tenant=${cfg.tenant}]`, ...a); }
// Conecta con reintentos y declara la cola con prioridad (si RabbitMQ se reinicia, la cola se vuelve a crear sola)
async function conectar() {
  for (let i = 1; ; i++) {
    try {
      const conn = await amqp.connect(cfg.rabbitUrl);
      const ch = await conn.createChannel();
      await ch.assertQueue(cfg.cola, { durable: true, arguments: { 'x-max-priority': cfg.maxPrioridad } });
      log(`conectado a RabbitMQ, cola=${cfg.cola} (x-max-priority=${cfg.maxPrioridad})`);
      return { conn, ch };
    } catch (e) {
      log(`RabbitMQ no disponible (intento ${i}): ${e.message}`);
      await new Promise(r => setTimeout(r, Math.min(1000 * i, 5000)));
    }
  }
}
module.exports = { cfg, log, conectar };
