// Side-by-side table: typesafe and Jev arms (lab/data/bench-v1-results.json) vs Laya arms.
//   node compare.mjs [laya-results.json]
import { readFileSync } from 'node:fs';
const base = JSON.parse(readFileSync(new URL('../../lab/data/bench-v1-results.json', import.meta.url), 'utf8'));
const laya = JSON.parse(readFileSync(process.argv[2] || new URL('./laya-bench-v1-results.json', import.meta.url), 'utf8'));
const arms = { ...base.arms, ...laya.arms };
const pct = (x) => (x == null ? '—' : (100 * x).toFixed(1) + '%');
const lines = ['| Arm | Council | Severity | High-danger caught | Deadline (AUROC) | Overall | p50 ms |', '|---|---|---|---|---|---|---|'];
for (const [name, a] of Object.entries(arms)) {
  const t = a.tasks; const sev = t.severity?.metrics; const hi = t.severity?.rows?.filter((r) => r.label === 2) ?? [];
  const caught = hi.filter((r) => r.ans?.pred === 2).length;
  const p50 = Math.round(Object.values(t).map((x) => x.metrics.p50_ms).reduce((s, v) => s + v, 0) / Object.keys(t).length);
  lines.push(`| ${name} | ${pct(t.council?.metrics.accuracy)} | ${pct(sev?.accuracy)} | ${caught} of ${hi.length} | ${pct(t.deadline?.metrics.accuracy)} (${t.deadline?.metrics.auroc?.toFixed(3) ?? '—'}) | ${pct(a.overall_accuracy)} | ${p50} |`);
}
console.log(lines.join('\n'));
