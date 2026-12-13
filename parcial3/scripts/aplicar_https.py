import re
for f, host in [('manifiestos-k8s/tenant-alpha/03-tienda-web.yaml', 'tienda.alpha.paas.local'), ('manifiestos-k8s/tenant-beta/04-tienda-web.yaml', 'tienda.beta.paas.local')]:
    s = open(f).read()
    s = re.sub(r'kind: Ingress\nmetadata: \{name: tienda-web, namespace: ([a-z-]+)\}',
               r'kind: Ingress\nmetadata:\n  name: tienda-web\n  namespace: \1\n  annotations: {nginx.ingress.kubernetes.io/ssl-redirect: "false"}   # HTTPS para el navegador; HTTP sigue activo para carga.py', s)
    s = s.replace('  ingressClassName: nginx\n', f'  ingressClassName: nginx\n  tls: [{{hosts: [{host}], secretName: tienda-tls}}]   # certificado firmado por la CA NubePaaS\n', 1)
    s = s.replace('nubepaas-eventos:v4', 'nubepaas-eventos:v6')
    open(f, 'w').write(s); print('ok', f)
