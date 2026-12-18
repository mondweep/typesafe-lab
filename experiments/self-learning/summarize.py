"""Aggregate results/ into results/summary.json and print the headline tables."""
import json, glob, statistics as st, os
R = os.path.join(os.path.dirname(__file__), "results")
arms = ["exact", "pgvector", "ruvector", "ruvector-sona"]
summ = {"racing": {}, "clinc": {}}
def ci(xs):
    m = st.mean(xs); s = st.stdev(xs) if len(xs) > 1 else 0
    return m, 1.96 * s / len(xs) ** 0.5
print("RACING: mean lap fraction over 8 seeds (95% CI), train circuits / unseen circuits")
for a in arms:
    runs = [json.load(open(f)) for f in sorted(glob.glob(f"{R}/racing/{a}-s[0-9]*.json"))]
    eps = [e["episode"] for e in runs[0]["evals"]]
    rows = []
    for j, ep in enumerate(eps):
        tr = [r["evals"][j]["trainLap"] for r in runs]; ho = [r["evals"][j]["heldOutLap"] for r in runs]
        fin = [r["evals"][j]["finished"] for r in runs]; p50 = [r["evals"][j]["knnMsP50"] or 0 for r in runs]
        mem = st.mean(r["evals"][j]["memSize"] for r in runs)
        rows.append({"episode": ep, "memSize": mem, "train": ci(tr), "unseen": ci(ho), "lapsFinishedOf18": st.mean(fin), "knnMsP50": st.mean(p50)})
    # late-training average (episodes 200-300) per seed, to compare arms
    late = lambda key: [st.mean(e[key] for e in r["evals"] if e["episode"] >= 200) for r in runs]
    summ["racing"][a] = {"seeds": len(runs), "curve": rows, "late": {"train": ci(late("trainLap")), "unseen": ci(late("heldOutLap"))},
                         "sonaDrift": runs[0]["evals"][-1].get("sonaDrift"), "wall": st.mean(r["wallSeconds"] for r in runs)}
    print(f"\n{a}  (n={len(runs)}, mean wall {summ['racing'][a]['wall']:.0f}s)")
    for r in rows:
        print(f"  ep {r['episode']:3d} mem {r['memSize']:7.0f}  train {r['train'][0]:.2f}±{r['train'][1]:.2f}  unseen {r['unseen'][0]:.2f}±{r['unseen'][1]:.2f}  laps {r['lapsFinishedOf18']:.1f}/18  knn {r['knnMsP50']:.3f}ms")
    L = summ["racing"][a]["late"]; print(f"  late (ep>=200): train {L['train'][0]:.3f}±{L['train'][1]:.3f} unseen {L['unseen'][0]:.3f}±{L['unseen'][1]:.3f}  sona drift {summ['racing'][a]['sonaDrift']}")
print("\nCLINC150 stream: test accuracy by feedback items")
for f in sorted(glob.glob(f"{R}/clinc/*-s1.json")) + [f"{R}/clinc/logreg.json"]:
    d = json.load(open(f)); summ["clinc"][d["kind"]] = d["curve"]
    print(f"  {d['kind']:14s}", " ".join(f"{c['feedbackItems']}:{c['testAccuracy']*100:.1f}" for c in d["curve"]))
summ["ann"] = json.load(open(f"{R}/clinc/ann-repeat.json"))
json.dump(summ, open(f"{R}/summary.json", "w"), indent=1)
