#!/bin/bash
# Run the BeeTree copilot matrix against NVIDIA Dory 2.0 4B (GGUF, Q4_K_M).
#
# Requires a llama.cpp build with Dory2 support (PR ggml-org/llama.cpp#32766,
# branch shan18:nemotron-academia; merged support not yet in releases):
#   git clone --depth 1 -b nemotron-academia https://github.com/shan18/llama.cpp.git ~/llama.cpp-dory
#   cmake -B ~/llama.cpp-dory/build -G Ninja -DCMAKE_BUILD_TYPE=Release -DGGML_METAL=ON -S ~/llama.cpp-dory
#   cmake --build ~/llama.cpp-dory/build --target llama-server -j
#
# Model: ai-laboratories/Dory2.0-4B-GGUF (community quant of nvidia/NVIDIA-Nemotron-Labs-Dory2.0-4B-GGUF).
#   sha256(Dory2.0-4B-Q4_K_M.gguf) = 33983d7eaee7fb9617af05f98b6cad81e636153d6cb4bd12c90c115f014ddd99
# Loop count is a GGUF metadata override, not a server flag:
#   --override-kv dory2.num_loops=int:2   (or int:4 — 4 is the recommended hard-suite operating point)
set -eu
cd "$(dirname "$0")"

LOOPS="${1:-4}"
MODEL="${DORY_MODEL:-$HOME/models/dory2/dory2.0-4b-q4_k_m.gguf}"
PORT="${DORY_PORT:-18099}"
BIN="${DORY_LLAMA_SERVER:-$HOME/llama.cpp-dory/build/bin/llama-server}"

echo "starting Dory 2.0 Q4_K_M, ${LOOPS} loop(s), on :$PORT ..."
"$BIN" -m "$MODEL" --override-kv "dory2.num_loops=int:${LOOPS}" \
  --host 127.0.0.1 --port "$PORT" -c 8192 -ngl 99 >/tmp/dory-server-${LOOPS}loop.log 2>&1 &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null || true' EXIT

for i in $(seq 1 60); do
  if curl -s -m 2 "http://127.0.0.1:${PORT}/health" | grep -q ok; then echo "up after ~${i}s"; break; fi
  sleep 2
done

python3 model_matrix.py --name "dory2-q4km-${LOOPS}loop" --endpoint "http://127.0.0.1:${PORT}/v1" --model "$MODEL" --no-think
python3 model_matrix.py --suite hard --name "dory2-q4km-${LOOPS}loop-hard" --endpoint "http://127.0.0.1:${PORT}/v1" --model "$MODEL" --no-think

echo "done; server logs at /tmp/dory-server-${LOOPS}loop.log"
