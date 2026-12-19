#!/usr/bin/env bash
# Mikiri（Miai の推論エンジン、MIT）の WebAssembly 版を作り、vendor/mikiri/ に置く。
# 元は mikiri の bindings/web/build_wasm.sh。変更点:
#   - emcc ではなく em++ でリンクする（Emscripten 4 以降は emcc で C++ の標準ライブラリを自動で付けない）
#   - mikiri.json を fetch せず埋め込む（CSP の connect-src を増やさず、Node でも動くように）
#   - ブラウザ（Worker）と Node の両方で読み込めるようにする（Node は自動対局 scripts/selfplay.ts 用）
#   - 使う関数だけを公開する
#
# 使い方（Emscripten の環境を読み込んでから）:
#   git clone --branch v2612 https://github.com/nanomena/mikiri.git ../mikiri
#   bash scripts/build-mikiri-wasm.sh ../mikiri vendor/mikiri
set -euo pipefail

MIKIRI_ROOT="$(cd "$1" && pwd)"
OUT_DIR="$2"
mkdir -p "${OUT_DIR}"

EXPORTED_FUNCTIONS='["_malloc","_free","_mikiri_last_error","_mikiri_model_load_bytes","_mikiri_model_destroy","_mikiri_session_create_v2","_mikiri_session_destroy","_mikiri_session_reset_hand","_mikiri_session_feed_json","_mikiri_session_probe_json"]'

em++ -std=c++17 -O3 -msimd128 -fexceptions -fno-rtti \
  -I"${MIKIRI_ROOT}/src" \
  "${MIKIRI_ROOT}/src/mikiri/core/model.cpp" \
  "${MIKIRI_ROOT}/src/mikiri/core/sha256.cpp" \
  "${MIKIRI_ROOT}/src/mikiri/core/gemm.cpp" \
  "${MIKIRI_ROOT}/src/mikiri/core/runtime.cpp" \
  "${MIKIRI_ROOT}/src/mikiri/core/c_api.cpp" \
  "${MIKIRI_ROOT}/src/mikiri/riichi/dp_distance.cpp" \
  "${MIKIRI_ROOT}/src/mikiri/riichi/projection.cpp" \
  "${MIKIRI_ROOT}/src/mikiri/riichi/bots.cpp" \
  "${MIKIRI_ROOT}/src/mikiri/riichi/mjai_session.cpp" \
  "${MIKIRI_ROOT}/src/mikiri/riichi/session_cache.cpp" \
  "${MIKIRI_ROOT}/src/mikiri/riichi/session_c_api.cpp" \
  "${MIKIRI_ROOT}/bindings/web/src/wasm_exports.cpp" \
  --embed-file "${MIKIRI_ROOT}/mikiri.json@/mikiri.json" \
  -sMODULARIZE=1 \
  -sEXPORT_ES6=1 \
  -sENVIRONMENT=web,worker,node \
  -sALLOW_MEMORY_GROWTH=1 \
  -sINITIAL_MEMORY=67108864 \
  -sMAXIMUM_MEMORY=1073741824 \
  -sEXPORTED_FUNCTIONS="${EXPORTED_FUNCTIONS}" \
  -sEXPORTED_RUNTIME_METHODS='["UTF8ToString","stringToUTF8","lengthBytesUTF8","HEAPU8"]' \
  -o "${OUT_DIR}/mikiri.mjs"

cp "${MIKIRI_ROOT}/LICENSE" "${OUT_DIR}/LICENSE"
echo "Built ${OUT_DIR}/mikiri.mjs"
