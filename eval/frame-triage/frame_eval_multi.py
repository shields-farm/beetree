import json, os, time, base64, urllib.request, urllib.error, re, sys

DIR = "/Users/markshields/beetree/eval/frame-triage/frames-analyzer"
OUT = "/Users/markshields/.hermes/cache/scratch/frames-analyzer-multi.json"
env = {}
for line in open(os.path.expanduser("~/.hermes/.env")):
    line = line.strip()
    if line and not line.startswith("#") and "=" in line:
        k, v = line.split("=", 1); env[k] = v.strip().strip('"').strip("'")

MODELS = [
    ("kimi-k3.1-pro", "https://ollama.com/v1/chat/completions", env.get("OLLAMA_API_KEY",""), 2048),
    ("deepseek-v4.1-flash:1214", "https://ollama.com/v1/chat/completions", env.get("OLLAMA_API_KEY",""), 2048),
    ("gemma4:31b", "https://ollama.com/v1/chat/completions", env.get("OLLAMA_API_KEY",""), 64),
    ("subq-savant-1.4", "https://api.subq.ai/v1/chat/completions", env.get("SUBQ_API_KEY",""), 64),
]
PROMPT = ("You are triaging a single photo from a honeybee hive inspection. "
          "Reply in ONE line, nothing else: a single letter for the dominant content, then a space and one word confidence (high/medium/low). "
          "A=capped brood, B=capped honey, C=open brood or eggs/larvae, D=pollen/bee bread, E=empty comb, "
          "F=a bee but not an in-hive frame, G=not related to bees. Example: 'A high'")

files = sorted(f for f in os.listdir(DIR) if f.lower().endswith((".jpg",".jpeg",".png")))
results = {}
for model, url, key, maxtok in MODELS:
    rows = []
    for fn in files:
        b64 = base64.b64encode(open(os.path.join(DIR, fn), "rb").read()).decode()
        body = {"model": model,
                "messages": [{"role":"user","content":[
                    {"type":"text","text":PROMPT},
                    {"type":"image_url","image_url":{"url":f"data:image/jpeg;base64,{b64}"}}]}],
                "max_tokens": maxtok}
        req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST",
            headers={"Content-Type":"application/json","Authorization":f"Bearer {key}"})
        t0 = time.time()
        try:
            with urllib.request.urlopen(req, timeout=240) as r:
                d = json.load(r)
            msg = d["choices"][0]["message"]
            content = (msg.get("content") or "").strip()
            u = d.get("usage", {})
            row = {"file": fn, "raw": content, "sec": round(time.time()-t0, 2),
                   "prompt_tokens": u.get("prompt_tokens"), "completion_tokens": u.get("completion_tokens")}
        except Exception as e:
            row = {"file": fn, "raw": f"ERROR {type(e).__name__}: {e}", "sec": round(time.time()-t0, 2)}
        m = re.search(r"\b([A-G])\b", row["raw"])
        row["letter"] = m.group(1) if m else None
        print(f"{model:26s} {fn:32s} {row['letter'] or '?'} {row['sec']:6.1f}s  | {row['raw'][:70]}", flush=True)
        rows.append(row)
    results[model] = rows
    json.dump(results, open(OUT, "w"), indent=1)
print("saved", OUT)
