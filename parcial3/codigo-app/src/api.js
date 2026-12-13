// tienda-web: la aplicacion real del cliente. Cada accion del usuario (registro, compra, pago...)
// se convierte en un EVENTO con prioridad y se publica en RabbitMQ con amqplib.
const os = require('os'), http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { cfg, log, conectar } = require('./comun');
const PORT = Number(process.env.PORT || 8080);
const leer = f => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');
const paginas = { '/': leer('index.html'), '/panel': leer('panel.html') };   // tienda (clientes) y panel de operacion
let ch = null, publicados = 0;
const json = (res, code, d) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(d)); };
const cuerpo = req => new Promise(ok => { let b = ''; req.on('data', c => b += c); req.on('end', () => { try { ok(b ? JSON.parse(b) : {}); } catch { ok({}); } }); });

function publicarEvento(tipo, datos) {
  const prioridad = cfg.eventos[tipo];
  const ev = { id: `${cfg.tenant}-${tipo}-${crypto.randomUUID().slice(0, 8)}`, tipo, prioridad,
               tenant: cfg.tenant, cliente: datos.cliente || 'anonimo', monto: datos.monto || null, detalle: datos.detalle || null, creado: Date.now() };
  // 1) nombre de la cola  2) cuerpo del mensaje  3) prioridad
  ch.sendToQueue(cfg.cola, Buffer.from(JSON.stringify(ev)),
    { priority: prioridad, persistent: true, messageId: ev.id, contentType: 'application/json', headers: { tenant: cfg.tenant, tipo } });
  publicados++;
  return ev;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (req.method === 'GET' && paginas[url.pathname]) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(paginas[url.pathname].replace(/__TENANT__/g, cfg.tenant).replace('__EVENTOS__', JSON.stringify(cfg.eventos)));
    }
    if (url.pathname === '/healthz') return json(res, ch ? 200 : 503, { ok: !!ch });
    if (url.pathname === '/api/info') return json(res, 200, { tenant: cfg.tenant, cola: cfg.cola, eventos: cfg.eventos, pod: os.hostname(),
      namespace: process.env.NAMESPACE, plan: process.env.PLAN, sla: process.env.SLA, keda: process.env.KEDA, cuota: process.env.CUOTA });
    if (url.pathname === '/api/catalogo') return json(res, 200, { tenant: cfg.tenant, cola: cfg.cola, eventos: cfg.eventos });
    if (url.pathname === '/api/estado') {
      const q = await ch.checkQueue(cfg.cola);
      return json(res, 200, { tenant: cfg.tenant, cola: cfg.cola, mensajes: q.messageCount, consumidores: q.consumerCount, publicados });
    }
    const m = url.pathname.match(/^\/api\/eventos\/([a-z_]+)$/);   // POST /api/eventos/<tipo>
    if (req.method === 'POST' && m) {
      if (!(m[1] in cfg.eventos)) return json(res, 404, { error: `evento desconocido: ${m[1]}`, eventos: cfg.eventos });
      const ev = publicarEvento(m[1], await cuerpo(req));
      log(`evento publicado id=${ev.id} tipo=${ev.tipo} prioridad=${ev.prioridad}`);
      return json(res, 202, ev);
    }
    const im = url.pathname.match(/^\/img\/([a-z0-9_-]+\.jpg)$/);   // fotos de productos (public/img)
    if (req.method === 'GET' && im) {
      const f = path.join(__dirname, '..', 'public', 'img', im[1]);
      if (!fs.existsSync(f)) return json(res, 404, { error: 'sin imagen' });
      res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=86400' });
      return res.end(fs.readFileSync(f));
    }
    json(res, 404, { error: 'ruta no encontrada' });
  } catch (e) { log('error:', e.message); json(res, 500, { error: e.message }); }
});
(async () => { ({ ch } = await conectar()); server.listen(PORT, () => log(`tienda-web en :${PORT} eventos=${JSON.stringify(cfg.eventos)}`)); })();
process.on('SIGTERM', () => server.close(() => process.exit(0)));
