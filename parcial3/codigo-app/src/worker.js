// worker-app: consumidor real. prefetch(1) = toma 1 mensaje a la vez, asi RabbitMQ entrega
// siempre primero el de mayor prioridad. Procesa 1 s y confirma con ACK.
const os = require('os');
const { cfg, log, conectar } = require('./comun');
let enCurso = 0, cerrando = false, total = 0;
(async () => {
  const { conn, ch } = await conectar();
  const conc = Number(process.env.CONCURRENCIA || 1);   // Bronce=1, Oro=3 mensajes a la vez por pod
  await ch.prefetch(conc);
  const { consumerTag } = await ch.consume(cfg.cola, async (msg) => {
    if (!msg) return;
    enCurso++;
    let ev = {};
    try { ev = JSON.parse(msg.content.toString()); } catch { ev = { id: msg.properties.messageId }; }
    const prioridad = msg.properties.priority ?? 0;
    const espera = ev.creado ? Date.now() - ev.creado : 0;
    log(`pod=${os.hostname()} INICIA id=${ev.id} evento=${ev.tipo} prioridad=${prioridad} espera_en_cola=${espera}ms`);
    await new Promise(r => setTimeout(r, cfg.procesoMs));   // procesamiento controlado
    ch.ack(msg);
    total++;
    log(`pod=${os.hostname()} ACK     id=${ev.id} evento=${ev.tipo} prioridad=${prioridad} procesados=${total}`);
    enCurso--;
  }, { noAck: false });
  require('fs').writeFileSync('/tmp/listo', 'ok');   // readinessProbe: listo solo cuando ya consume la cola
  log(`pod=${os.hostname()} worker listo, consumiendo ${cfg.cola} (${cfg.procesoMs} ms por mensaje)`);
  // Apagado ordenado (KEDA o rollout): deja de recibir y termina el mensaje en curso
  const apagar = async (sig) => {
    if (cerrando) return; cerrando = true;
    log(`pod=${os.hostname()} ${sig}: termina ${enCurso} mensaje(s) en curso y se apaga`);
    try { await ch.cancel(consumerTag); } catch {}
    while (enCurso > 0) await new Promise(r => setTimeout(r, 100));
    try { await ch.close(); await conn.close(); } catch {}
    log(`pod=${os.hostname()} apagado limpio, total procesados=${total}`);
    process.exit(0);
  };
  process.on('SIGTERM', () => apagar('SIGTERM'));
  conn.on('close', () => { if (!cerrando) process.exit(1); });
})();
