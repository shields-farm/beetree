import json, os, time, base64, urllib.request, concurrent.futures, sys

D = "/Users/markshields/.hermes/cache/scratch/frames-raw"
FRAME_IDX = [1,3,4,5,6,7,8,9,10,11,12,13,14,17,29,35,36,37,49,50,55,56,57,58,59,
             60,61,62,63,64,65,66,70,74,82,83,84,85,86,87,90,91,92,93,94,95,96,97,98,99,100,101,102,103,104,105,106,107,108,109]
CONTROL_IDX = [0,2,38,42,45,68,110,111]

def path(i):
    for f in os.listdir(D):
        if f.startswith(f"{i:03d}_"):
            return os.path.join(D,f)
    return None

PROMPT = ("You are triaging a single photo from a honeybee hive inspection. "
          "Reply in ONE line, nothing else: a single letter for the dominant content, then a space and one word confidence (high/medium/low). "
          "A=capped brood, B=capped honey, C=open brood or eggs/larvae, D=pollen/bee bread, E=empty comb, "
          "F=a bee but not an in-hive frame, G=not related to bees. Example: 'A high'")

def run(i):
    p = path(i)
    with open(p,"rb") as f:
        b64 = base64.b64encode(f.read()).decode()
    body = {
        "model": "unsloth/Qwen4-35B-A3B-GGUF:UD-Q4_K_M",
        "messages": [{"role":"user","content":[
            {"type":"text","text":PROMPT},
            {"type":"image_url","image_url":{"url":f"data:image/jpeg;base64,{b64}"}}]}],
        "max_tokens": 12,
        "chat_template_kwargs": {"enable_thinking": False},
    }
    t0=time.time()
    req = urllib.request.Request("http://127.0.0.1:8000/v1/chat/completions",
                                 data=json.dumps(body).encode(),
                                 headers={"Content-Type":"application/json"})
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            d = json.load(r)
        u=d.get("usage",{}); return i, d["choices"][0]["message"]["content"].strip(), time.time()-t0, u.get("prompt_tokens")
    except Exception as e:
        return i, f"ERROR {e}", time.time()-t0, None

jobs = [(i,"frame") for i in FRAME_IDX] + [(i,"control") for i in CONTROL_IDX]
results=[]
for i,kind in jobs:
    r = run(i)
    print(kind, r[0], "|", r[1], f"{r[2]:.2f}s", "prompt=%s"%r[3])
    results.append({"idx":i,"kind":kind,"answer":r[1],"sec":round(r[2],2),"prompt_tokens":r[3]})
json.dump(results, open("/Users/markshields/.hermes/cache/scratch/frames-eval-results.json","w"), indent=1)
