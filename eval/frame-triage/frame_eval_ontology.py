"""
Ontology-aligned re-run of the frame-triage harness.

Same 19 images, same models as frame_eval_multi.py, but the model answers
*perceptual atoms* and we map them onto OKF cue ids:

  photo_subject  -> PhotoSubject class (frame / cluster_no_frame / queen_closeup / not_bees)
  brood_pattern  -> inference/brood cue key (absent, solid_capped, solid_scattered_uncapped,
                    spotty_mixed, spotty_drone_dominant, drone_only_pupal)
  queen_spotted  -> mapped to queen-inference cue (marked -> queen_spotted_marked)
  stores         -> inference/stored-food key (capped_honey / open_nectar / pollen_stored / empty_cells)

Ground truth lives in labels-ontology.json and is deliberately generous on
ambiguous images: only cells where my read is confident are scored; each entry
carries a note. Queen scoring is binary (spotted vs not) — marking colour is
not scored, too fine for this set.
"""
import json, os, time, base64, urllib.request, re, sys

DIR = "/Users/markshields/beetree/eval/frame-triage/frames-analyzer"
OUT = "/Users/markshields/.hermes/cache/scratch/frames-ontology-results.json"
LABELS = "/Users/markshields/beetree/eval/frame-triage/labels-ontology.json"

env = {}
for line in open(os.path.expanduser("~/.hermes/.env")):
    line = line.strip()
    if line and not line.startswith("#") and "=" in line:
        k, v = line.split("=", 1); env[k] = v.strip().strip('"').strip("'")

MODELS = [
    ("unsloth/Qwen4-35B-A3B-GGUF:UD-Q4_K_M", "http://127.0.0.1:8000/v1/chat/completions", "", 512, {"chat_template_kwargs": {"enable_thinking": False}}),
    ("kimi-k3.1-pro", "https://ollama.com/v1/chat/completions", env.get("OLLAMA_API_KEY",""), 4096, {"think": False}),
    ("deepseek-v4.1-flash:1214", "https://ollama.com/v1/chat/completions", env.get("OLLAMA_API_KEY",""), 4096, {"think": False}),
    ("gemma4:31b", "https://ollama.com/v1/chat/completions", env.get("OLLAMA_API_KEY",""), 256, {}),
]

PROMPT = """You are inspecting a single photo taken during a honeybee hive inspection.
Answer ONLY with a JSON object (no prose, no code fences) with these keys:
{
  "photo_subject": one of "frame", "cluster_no_frame", "queen_closeup", "not_bees",
  "brood_pattern": one of "absent", "solid_capped", "solid_scattered_uncapped", "spotty_mixed", "spotty_drone_dominant", "drone_only_pupal", or null if not a frame,
  "queen_spotted": true or false,
  "queen_marked": true, false, or null,
  "eggs_visible": true or false,
  "larvae_visible": true or false,
  "stored_food": one of "capped_honey", "open_nectar", "pollen_stored", "empty_cells", or null if not a frame,
  "confidence": one of "high", "medium", "low"
}
"""

files = sorted(f for f in os.listdir(DIR) if f.lower().endswith((".jpg",".jpeg",".png")))
gt = json.load(open(LABELS))

def call(model, url, key, maxtok, extra, b64):
    body = {"model": model,
            "messages": [{"role":"user","content":[
                {"type":"text","text":PROMPT},
                {"type":"image_url","image_url":{"url":f"data:image/jpeg;base64,{b64}"}}]}],
            "max_tokens": maxtok,
            **extra}
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST",
        headers={"Content-Type":"application/json", **({"Authorization":f"Bearer {key}"} if key else {})})
    with urllib.request.urlopen(req, timeout=240) as r:
        d = json.load(r)
    msg = d["choices"][0]["message"]
    out = (msg.get("content") or "").strip()
    m = re.search(r"\{.*\}", out, re.S)
    try:
        return json.loads(m.group(0)) if m else None, out, d.get("usage", {})
    except Exception:
        return None, out, d.get("usage", {})

def cue_queen(p):
    if p.get("queen_spotted") is True:
        return "queen_spotted_marked" if p.get("queen_marked") is True else "queen_spotted_unmarked"
    return "queen_not_found_eggs_present" if (p.get("eggs_visible") or p.get("larvae_visible")) else "queen_not_found_no_eggs"

results = {}
for model, url, key, maxtok, extra in MODELS:
    rows = []
    for fn in files:
        b64 = base64.b64encode(open(os.path.join(DIR, fn), "rb").read()).decode()
        t0 = time.time()
        try:
            pred, raw, usage = call(model, url, key, maxtok, extra, b64)
            err = None
        except Exception as e:
            pred, raw, usage, err = None, f"ERROR {type(e).__name__}: {e}", {}, str(e)
        sec = round(time.time() - t0, 2)
        fname = fn.rsplit(".",1)[0]
        g = gt[fname]
        sc = {}
        if pred:
            sc["photo_subject"] = (pred.get("photo_subject") == g["photo_subject"])
            if g.get("brood_pattern") is not None:
                pb = pred.get("brood_pattern")
                sc["brood_pattern"] = (pb == g["brood_pattern"])
            sc["queen_spotted"] = bool(pred.get("queen_spotted")) == bool(g["queen_spotted"])
            if g.get("stored_food") is not None:
                sc["stored_food"] = pred.get("stored_food") == g["stored_food"]
        else:
            sc = {k: None for k in ("photo_subject","brood_pattern","queen_spotted","stored_food")}
        rows.append({"file": fn, "pred": pred, "raw": raw, "score": sc, "sec": sec, "err": err})
        print(f"{model:26s} {fn:30s} {json.dumps(sc)} {sec}s", flush=True)
    results[model] = rows
    json.dump(results, open(OUT, "w"), indent=1)

print("\n=== summary ===")
for model, rows in results.items():
    agg = {}
    for r in rows:
        for k, v in r["score"].items():
            a, b = agg.get(k, (0,0)); agg[k] = (a + (1 if v else 0), b + (1 if v is not None else 0))
    line = " ".join(f"{k}={a}/{b}" for k,(a,b) in sorted(agg.items()))
    parse = sum(1 for r in rows if r["pred"]) / len(rows)
    print(f"{model:26s} parse={parse:.2f}  {line}")
print("saved", OUT)
