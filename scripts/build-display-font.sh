#!/usr/bin/env bash
# Gera public/fonts/bricolage-display.woff2 a partir da Bricolage Grotesque variável (Google Fonts / Fontsource).
# Requer: pip install fonttools brotli
# Uso: scripts/build-display-font.sh caminho/para/bricolage-grotesque-latin-standard-normal.woff2
set -euo pipefail
src="${1:?informe o .woff2 variável da Bricolage Grotesque}"
tmp="$(mktemp -d)"
python3 -m fontTools.varLib.instancer "$src" opsz=96 wght=600:800 wdth=75:100 -o "$tmp/instanced.ttf"
python3 -m fontTools.subset "$tmp/instanced.ttf" \
  --unicodes="U+0020-007E,U+00A0-00FF,U+2013-2014,U+2018-201D,U+2022,U+2026,U+20AC,U+2122,U+2190-2193" \
  --layout-features='*' --flavor=woff2 --output-file="public/fonts/bricolage-display.woff2"
echo "ok: public/fonts/bricolage-display.woff2"
