// Laya on bench-v1: the same 150 test items, questions and metrics as lab/run-bench.mjs.
//   npm install && node run-laya-bench.mjs [out.json]
// Arms (Laya takes Jev's system_one request shape, so the Jev request builders are reused as-is):
//   laya_zero    criteria only                                 (cf. jev_zero)
//   laya_fewshot 3 labelled train examples per option in state  (fits Laya's 512-token state window)
//   laya_data    the whole train split in state                 (cf. jev_data; Laya truncates the state
//                to 512 tokens, so most examples are cut: kept to show what that costs)
// Env: ARMS=laya_zero,laya_fewshot  LAYA_MODEL_DIR=./onnx (optional local bundle)  LAYA_REVISION=<hf commit>
import { readFileSync, writeFileSync } from 'node:fs';
import { Laya } from '@receptron/laya';
import * as B from '../../lab/bench-core.mjs';

const bench = JSON.parse(readFileSync(new URL('../../lab/data/bench-v1.json', import.meta.url), 'utf8'));
const TASKS = Object.keys(bench.questions);
const t0load = performance.now();
const laya = await Laya.load({
  ...(process.env.LAYA_MODEL_DIR ? { modelDir: process.env.LAYA_MODEL_DIR } : {}),
  ...(process.env.LAYA_REVISION ? { revision: process.env.LAYA_REVISION } : {}),
});
const loadMs = performance.now() - t0load;
console.log(`Laya loaded in ${(loadMs / 1000).toFixed(1)} s`);

// k examples per label, deterministic (first k in file order), excluding the item itself
function fewshotRequest(task, text, excludeId, k = 3) {
  const full = B.jevWithDataRequest(bench, task, text, excludeId);
  const seen = {};
  full.state.labelled_examples = full.state.labelled_examples.filter((e) => ((seen[e.label] = (seen[e.label] || 0) + 1) <= k));
  return full;
}
// Laya's `confidence` on choice/score is 1 - normalised entropy; `answer_confidence` (max p) is the
// calibrated quantity and matches what the lab reads as Jev's `confidence`. Use it for ECE.
const norm = (a) => (a ? { ...a, confidence: a.answer_confidence ?? a.confidence } : a);
async function run(req, task) {
  const t0 = performance.now();
  const r = await laya.systemOne(req.state, req.questions);
  return { ms: performance.now() - t0, a: norm(r.answers[task]), tokens: r.usage?.input_tokens };
}
const arms = {
  laya_zero: (task, item) => run(B.jevNoDataRequest(bench, task, item.text), task),
  laya_fewshot: (task, item) => run(fewshotRequest(task, item.text, item.id), task),
  laya_data: (task, item) => run(B.jevWithDataRequest(bench, task, item.text, item.id), task),
};

const result = { dataset: bench.name, generated: new Date().toISOString(), model: 'convaiinnovations/laya via @receptron/laya 0.2.0 (ONNX, CPU)', load_ms: Math.round(loadMs), arms: {} };
const only = process.env.ARMS ? process.env.ARMS.split(',') : null;
for (const [arm, fn] of Object.entries(arms)) {
  if (only && !only.includes(arm)) continue;
  result.arms[arm] = { tasks: {} };
  for (const task of TASKS) {
    let thr = 0.5; // noul threshold tuned on the train split, as for the other arms
    if (task === 'deadline') {
      const tr = []; for (const it of bench.train[task]) tr.push(await fn(task, it));
      thr = B.bestThreshold(tr.map((x) => x.a.noul), bench.train[task].map((x) => x.label)).thr;
    }
    const raw = []; for (const it of bench.test[task]) raw.push(await fn(task, it));
    const rows = bench.test[task].map((it, i) => ({ id: it.id, label: it.label, tag: it.tag, ms: +raw[i].ms.toFixed(1), tokens: raw[i].tokens, ans: B.readAnswer(task, raw[i].a), raw: raw[i].a }));
    const lat = rows.map((r) => r.ms).sort((a, b) => a - b);
    result.arms[arm].tasks[task] = { metrics: { ...B.metrics(task, rows, thr), p50_ms: lat[Math.floor(lat.length / 2)], p95_ms: lat[Math.floor(0.95 * (lat.length - 1))], mean_tokens: rows.reduce((s, r) => s + (r.tokens || 0), 0) / rows.length }, rows };
    console.log(arm, task, JSON.stringify(result.arms[arm].tasks[task].metrics));
  }
  const byTag = {};
  for (const task of TASKS) { const T = result.arms[arm].tasks[task]; for (const r of T.rows) { const c = B.correct(task, r, T.metrics.threshold ?? 0.5); (byTag[r.tag] ??= { n: 0, ok: 0 }); byTag[r.tag].n++; byTag[r.tag].ok += c ? 1 : 0; } }
  result.arms[arm].by_tag = Object.fromEntries(Object.entries(byTag).map(([k, v]) => [k, { n: v.n, accuracy: v.ok / v.n }]));
  const all = Object.values(byTag).reduce((s, v) => ({ n: s.n + v.n, ok: s.ok + v.ok }), { n: 0, ok: 0 });
  result.arms[arm].overall_accuracy = all.ok / all.n;
  console.log(arm, 'overall', result.arms[arm].overall_accuracy.toFixed(3));
}
await laya.close();
writeFileSync(process.argv[2] || new URL('./laya-bench-v1-results.json', import.meta.url).pathname, JSON.stringify(result, null, 1));
