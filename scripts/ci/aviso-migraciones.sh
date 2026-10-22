#!/usr/bin/env bash
# Aviso de migraciones en un PR.
#
# Uso: scripts/ci/aviso-migraciones.sh <commit-base> <commit-del-pr> <archivo-de-salida>
#
# Compara el PR contra su base y, si trae cambios en prisma/migrations/, escribe en
# <archivo-de-salida> el comentario en Markdown para el PR e imprime anotaciones
# ::warning para GitHub Actions. Si no hay migraciones, no crea el archivo.
# Nunca falla por encontrar migraciones: es un aviso, no un bloqueo.
#
# Por qué existe: el build de Vercel no aplica migraciones. El 22 de octubre de 2026
# se integró el PR #10 antes de migrar y producción respondió 500 durante 5 minutos.
set -euo pipefail

base="$1"; pr="$2"; salida="$3"
dir="prisma/migrations"

# Cada línea: <estado> <carpeta de la migración>. A = nueva, M = editada, D = borrada.
cambios="$(git diff --name-status --no-renames "$base...$pr" -- "$dir/" \
  | awk -v d="$dir/" '{ ruta = $2; sub(d, "", ruta); split(ruta, p, "/"); print substr($1, 1, 1), p[1] }' \
  | sort -u)"

[ -z "$cambios" ] && exit 0

nuevas="$(awk '$1 == "A" { print $2 }' <<<"$cambios" | sort -u)"
# Una carpeta nueva también aparece como "A" en todos sus archivos; sólo cuenta como
# editada si existía en la base.
editadas="$(awk '$1 == "M" { print $2 }' <<<"$cambios" | sort -u)"
borradas="$(awk '$1 == "D" { print $2 }' <<<"$cambios" | sort -u)"

# Migraciones nuevas que cambian o borran datos que ya existen.
con_datos=""
for m in $nuevas; do
  sql="$dir/$m/migration.sql"
  if git show "$pr:$sql" 2>/dev/null \
      | sed 's/--.*$//' \
      | grep -qiE '^[[:space:]]*(UPDATE|DELETE|TRUNCATE|DROP)[[:space:]]|DROP[[:space:]]+COLUMN|ALTER[[:space:]]+COLUMN[^;]*TYPE'; then
    con_datos="$con_datos $m"
  fi
done

lista() { for m in $1; do echo "- \`$m\`"; done; }

{
  echo "<!-- aviso-migraciones -->"
  echo "### ⚠️ Este PR trae migraciones de base de datos"
  echo
  if [ -n "$nuevas" ]; then
    echo "**Nuevas:**"
    lista "$nuevas"
    echo
  fi
  if [ -n "${con_datos// /}" ]; then
    echo "**Cambian o borran datos que ya existen en producción:**"
    lista "$con_datos"
    echo
    echo "Revisa el SQL y confirma cuántas filas toca antes de aplicarla."
    echo
  fi
  if [ -n "$editadas" ] || [ -n "$borradas" ]; then
    echo "**🛑 Migraciones que ya existían y este PR edita o borra:**"
    lista "$editadas $borradas"
    echo
    echo "Una migración ya aplicada no se edita ni se borra: Prisma detecta el cambio y \`migrate deploy\` falla en producción. Crea una migración nueva."
    echo
  fi
  cat <<'PASOS'
**Antes de integrar este PR:**

1. Respaldar la base en `~/respaldos-brujula/`.
2. Aplicar la migración en producción desde esta rama: `pnpm exec prisma migrate deploy`.
3. Confirmar que no queda nada pendiente: `pnpm exec prisma migrate status`.
4. Integrar el PR.

El build de Vercel no aplica migraciones. Si el código se publica antes que la migración, producción pide columnas que no existen y responde 500, como pasó con el PR #10 el 22 de octubre de 2026.
PASOS
} > "$salida"

for m in $nuevas; do echo "::warning title=Migración nueva::$m se debe aplicar en producción antes de integrar este PR."; done
for m in $con_datos; do echo "::warning title=Migración con cambios de datos::$m cambia o borra datos existentes."; done
for m in $editadas $borradas; do echo "::warning title=Migración existente modificada::$m ya existía; editarla o borrarla hace fallar migrate deploy."; done
exit 0
