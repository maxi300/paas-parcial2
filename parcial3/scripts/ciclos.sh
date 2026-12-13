#!/bin/bash
# Mide los ciclos de KEDA en Alpha: activacion 0->1 (pollingInterval 15 s) y apagado 1->0 (cooldownPeriod 20 s)
URL=http://tienda.alpha.paas.local
reps(){ kubectl get deploy worker-app -n portal-clientes -o jsonpath='{.spec.replicas}'; }
cola(){ curl -s $URL/api/estado | grep -o '"mensajes":[0-9]*' | cut -d: -f2; }
echo "$(date +%T) replicas=$(reps). Un usuario hace 5 registros en la tienda..."
for i in 1 2 3 4 5; do curl -s -X POST $URL/api/eventos/registro -H 'content-type: application/json' -d '{"cliente":"ciclo"}' >/dev/null; done
T=$(date +%s)
while [ "$(reps)" = "0" ]; do sleep 1; done
echo "$(date +%T) KEDA activo el worker a los $(( $(date +%s)-T )) s  (pollingInterval=15 -> debe ser <= 15 s)"
while [ "$(cola)" != "0" ]; do sleep 1; done
T2=$(date +%s); echo "$(date +%T) cola vacia"
while [ "$(reps)" != "0" ]; do sleep 1; done
echo "$(date +%T) worker apagado a los $(( $(date +%s)-T2 )) s de vaciar la cola  (cooldownPeriod=20 + hasta 15 s del siguiente sondeo)"
