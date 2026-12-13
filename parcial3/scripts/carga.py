#!/usr/bin/env python3
"""Simula usuarios reales: envia peticiones POST a la tienda web del tenant (por el Ingress).
La APP convierte cada peticion en un evento con prioridad y lo publica en RabbitMQ.
Uso:  python3 carga.py <alpha|beta> <evento:cantidad> [<evento:cantidad> ...]
Ej.:  python3 carga.py beta registro:20 pago:5     (20 rutinarios e inmediatamente 5 criticos)
Al final cronometra cuanto tarda la cola en vaciarse y lo compara con el SLA del plan."""
import sys, json, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
SLA = {"alpha": ("Bronce", 60), "beta": ("Oro", 15)}
args = sys.argv[1:]
if len(args) < 2 or args[0] not in SLA:
    sys.exit(__doc__)
tenant, lotes = args[0], [(e.split(":")[0], int(e.split(":")[1])) for e in args[1:]]
base, (plan, meta) = f"http://tienda.{tenant}.paas.local", SLA[tenant]

def post(tipo, i):
    body = json.dumps({"cliente": f"usuario{i}"}).encode()
    req = urllib.request.Request(f"{base}/api/eventos/{tipo}", data=body, headers={"content-type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())
def estado():
    for _ in range(5):                      # si la VM esta ocupada, reintenta en vez de caerse
        try:
            with urllib.request.urlopen(f"{base}/api/estado", timeout=30) as r:
                return json.loads(r.read())
        except Exception as ex:
            print(f"  (estado no respondio: {ex}; reintentando)")
            time.sleep(1)
    raise SystemExit("la tienda no responde")

t0, total = time.time(), 0
for tipo, n in lotes:                       # los lotes se envian en orden, uno tras otro
    with ThreadPoolExecutor(10) as ex:      # 10 usuarios a la vez
        res = list(ex.map(lambda i: post(tipo, i), range(1, n + 1)))
    total += len(res)
    print(f"[{tenant}] {len(res)} usuarios hicieron '{tipo}' (prioridad {res[0]['prioridad']}) a los {time.time()-t0:.1f}s")
print(f"[{tenant}] {total} eventos en cola. Cronometrando SLA {plan} (meta: vaciar en < {meta}s)")
while True:
    e, t = estado(), time.time() - t0
    print(f"  t={t:5.1f}s  mensajes en cola={e['mensajes']:3d}  workers conectados={e['consumidores']}")
    if e["mensajes"] == 0:
        break
    time.sleep(1)
print(f"[{tenant}] SLA {plan}: {total} mensajes vaciados en {t:.1f}s (meta < {meta}s) -> {'CUMPLE' if t < meta else 'NO CUMPLE'}")
