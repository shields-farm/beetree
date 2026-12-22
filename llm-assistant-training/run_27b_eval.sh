#!/bin/bash
# Wait for Qwen3.8-27B to finish downloading and come up on 18085,
# run base + hard suites, then restore the daily-suite server (35B on 18080).
set -u
cd "$(dirname "$0")"

echo "waiting for 27B on :18085 ..."
for i in $(seq 1 360); do   # up to ~90 min
  code=$(curl -s -m 8 -o /tmp/m27b_probe.json -w "%{http_code}" \
    -X POST http://127.0.0.1:18085/v1/chat/completions \
    -H 'Content-Type: application/json' \
    -d '{"model":"mlx-community/Qwen3.8-27B-4bit","messages":[{"role":"user","content":"Say ok."}],"max_tokens":4}')
  if [ "$code" = "200" ]; then echo "27B is UP after ~$((i*15))s"; break; fi
  sleep 15
done
if [ "$code" != "200" ]; then
  echo "27B never came up; leaving 35B server OFF — restart it manually:"
  echo "nohup /Users/markshields/venvs/mlx-serve/bin/python -m mlx_vlm.server --model /Users/markshields/models/unbound-mlx-4bit --host 192.168.64.1 --port 18080 --max-tokens 2048 --log-level INFO >/tmp/unbound-35b.log 2>&1 &"
  exit 1
fi

python3 model_matrix.py --name qwen27b --endpoint http://127.0.0.1:18085/v1 --model mlx-community/Qwen3.8-27B-4bit
python3 model_matrix.py --suite hard --name qwen27b-hard --endpoint http://127.0.0.1:18085/v1 --model mlx-community/Qwen3.8-27B-4bit

# restore the 35B for the daily suite
pkill -f "mlx_lm server.*18085" || true
nohup /Users/markshields/venvs/mlx-serve/bin/python -m mlx_vlm.server --model /Users/markshields/models/unbound-mlx-4bit --host 192.168.64.1 --port 18080 --max-tokens 2048 --log-level INFO >/tmp/unbound-35b.log 2>&1 &
echo "35B restart issued (pid $!)"
exit 0
