import json, os, time, base64, urllib.request

D = "/Users/markshields/beetree/eval/frame-triage/frames-analyzer"
OUT = "/Users/markshields/.hermes/cache/scratch/frames-analyzer-results.json"

PROMPT = ("You are triaging a single photo from a honeybee hive inspection. "
          "Reply in ONE line, nothing else: a single letter for the dominant content, then a space and one word confidence (high/medium/low). "
          "A=capped brood, B=capped honey, C=open brood or eggs/larvae, D=pollen/bee bread, E=empty comb, "
          "F=a bee but not an in-hive frame, G=not related to bees. Example: 'A high'")

results = []
for fn in sorted(os.listdir(D)):
    if not fn.lower().endswith((".jpg", ".jpeg", ".png")):
        continue
    p = os.path.join(D, fn)
    b64 = base64.b64encode(open(p, "rb").read()).decode()
    body = {
        "model": "unsloth/Qwen4-35B-A3B-GGUF:UD-Q4_K_M",
        "messages": [{"role":"user","content":[
            {"type":"text","text":PROMPT},
            {"type":"image_url","image_url":{"url":f"data:image/jpeg;base64,{b64}"}}]}],
        "max_tokens": 12,
        "chat_template_kwargs": {"enable_thinking": False},
    }
    t0 = time.time()
    req = urllib.request.Request("http://127.0.0.1:8000/v1/chat/completions",
                                 data=json.dumps(body).encode(),
                                 headers={"Content-Type":"application/json"})
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            d = json.load(r)
        content = d["choices"][0]["message"]["content"].strip()
        u = d.get("usage", {})
        rec = {"file": fn, "answer": content, "sec": round(time.time()-t0, 2), "prompt_tokens": u.get("prompt_tokens")}
    except Exception as e:
        rec = {"file": fn, "answer": f"ERROR {e}", "sec": round(time.time()-t0, 2), "prompt_tokens": None}
    print(f"{rec['file']:32s} | {rec['answer']:20s} {rec['sec']:.2f}s", flush=True)
    results.append(rec)
json.dump(results, open(OUT, "w"), indent=1)
