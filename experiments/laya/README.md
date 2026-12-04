# Laya cross-evaluation

Adds **[Laya](https://huggingface.co/convaiinnovations/laya)** as a third contender beside @ruvector/typesafe and Jev,
run through **[@receptron/laya](https://github.com/receptron/laya)** (Node.js, ONNX Runtime, CPU).

## Why Laya fits this lab

- It is an open-source (Apache 2.0 weights, MIT runtime) *System 1* decision model with the **same request and
  response shape as Jev's `system_one`**: `choice`, `score` and `noul` questions over a state.
- That makes it the missing middle option: **Jev-style instruction following, but local** like typesafe.
  If it lands close to Jev, the cascade's last stage (and the data-leaving-the-building risk) could move in-house.

## The questions this branch answers

1. **Accuracy vs Jev and typesafe** on bench-v1 (council routing, safety severity, deadline), using the same items,
   questions, metrics and train-split threshold tuning as `lab/run-bench.mjs`.
2. **Does it read the question?** typesafe ignores question wording and barely registers negation; Jev does not.
   Re-run the negation and question-sensitivity probes against Laya.
3. **Safety:** how many of the 15 high-danger items does it catch (Jev 15, trained typesafe 6)?
4. **Calibration:** ECE of `answer_confidence`, which is what a cascade gates on.
5. **Cost of running locally:** load time, p50/p95 latency per item, RAM (README budgets ~2 GB).
6. **Cascade role:** as stage 4 replacing Jev, or as a stage between the re-reader and Jev.
7. Later: the ticket set (8 departments) and the CFPB / FixMyStreet graph-cascade sets. FixMyStreet's median of
   69 options per council exceeds Laya's advice of fewer than about 20 options and its 192-token option budget,
   so it needs a two-step or shortlisted setup.

## Arms on bench-v1

| Arm | What Laya sees | Compare with |
|---|---|---|
| `laya_zero` | criteria only | `jev_zero`, `ts_zero` |
| `laya_fewshot` | 3 labelled train examples per option in the state | Jev's "3 examples per option" ticket setup |
| `laya_data` | the whole train split in the state | `jev_data` |

`laya_data` is kept for parity, but Laya truncates the state to 512 tokens, so most examples are cut;
`mean_tokens` in the results shows how much it actually read.

The lab reads `confidence` as the calibrated confidence. Laya's `confidence` is 1 − normalised entropy, so the runner
maps Laya's `answer_confidence` (max probability) into that slot.

## Run

```bash
cd experiments/laya
npm install
node run-laya-bench.mjs            # first run downloads ~1.7 GB of ONNX weights from Hugging Face
node compare.mjs                   # table of typesafe, Jev and Laya arms side by side
ARMS=laya_zero node run-laya-bench.mjs /tmp/zero.json   # one arm only
```

Pin `LAYA_REVISION=<commit>` for reproducible results; `LAYA_MODEL_DIR=./onnx` uses a local bundle.
Behind a proxy on Node 22+, set `NODE_USE_ENV_PROXY=1`.

## Status

- Runner and comparison script are ready and use the lab's shared `bench-core.mjs`.
- **Not yet run:** the cloud environment used to set this branch up cannot reach huggingface.co, so the weights
  could not be downloaded there. Run it on a machine with Hugging Face access and commit
  `laya-bench-v1-results.json`.
