#!/bin/bash
# Descarga las fotos de productos (Unsplash, licencia gratuita) a codigo-app/public/img.
# Si alguna falla, la tienda muestra el icono del producto: nunca queda una imagen rota.
cd "$(dirname "$0")/../codigo-app/public" && mkdir -p img
while read -r nombre id; do
  [ -z "$nombre" ] && continue
  if [ -s "img/$nombre.jpg" ]; then echo "ya existe  $nombre"; continue; fi
  curl -sL --max-time 40 -o "img/$nombre.jpg" "https://unsplash.com/photos/$id/download?force=true&w=640"
  if [ "$(head -c 3 "img/$nombre.jpg" | od -An -tx1 | tr -d ' ')" = "ffd8ff" ]; then
    echo "OK         $nombre  ($(du -k "img/$nombre.jpg" | cut -f1) KB)"
  else
    rm -f "img/$nombre.jpg"; echo "FALLO      $nombre (se usara el icono)"
  fi
done <<'LISTA'
cafetera 1Ccl6SBgoQ4
batidora TpDFsRWfNsw
sarten j5tFG39qYKw
lampara SbGLQAtv8Gk
toallas s9zGsWDiFO4
planta QRjCIDTRrHI
sabanas 3dNh2Kbp0Z4
aspiradora PPOKwxqWOY0
laptop _Z3cXy3rqa0
telefono kLmt1mpGJVg
audifonos btxp7v1WNCo
monitor iXGcQmb4oJs
teclado 6iO7QDtg5tU
reloj N1zRvlXf-IM
tableta gYVNvRygCUw
control qOCnQXxwWiQ
LISTA
ls img | wc -l | xargs echo "fotos listas:"
