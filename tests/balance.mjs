// Plays many runs and prints how they went. Run with: npm run balance -- [runs] [casual|careful] [year] [workshop]
import { playRun } from './bot.mjs';
import { PATRONS, TOOLS, targetFor } from '../js/content.js';

const [runs = '200', skill = 'casual', year = '1', workshop = 'corner'] = process.argv.slice(2);
const N = Number(runs);
const careful = skill === 'careful';

const median = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };

const reached = {};
const cleared = {};
const spare = {};
const heat = {};
const over = {};
const deaths = {};
const faced = {};
const withTool = {};
const coins = {};
let wins = 0;
let lines = 0;
let firings = 0;
const plays = {};
const t0 = Date.now();

for (let i = 0; i < N; i++) {
  const run = playRun({ seed: `bal${i}`, year: Number(year), workshop }, {
    careful,
    onFiring(r) {
      const key = `${r.day}.${r.slot + 1}`;
      const f = r.firing;
      reached[key] = (reached[key] || 0) + 1;
      (heat[key] ||= []).push(f.heat / f.target);
      (coins[key] ||= []).push(r.coins);
      firings++;
      if (r.slot === 2) for (const q of f.quirks) faced[q] = (faced[q] || 0) + 1;
      if (r.phase === 'sealed') {
        cleared[key] = (cleared[key] || 0) + 1;
        (spare[key] ||= []).push(f.trayMax - f.trayNo);
        if (f.overkiln) over[key] = (over[key] || 0) + 1;
      } else if (r.slot === 2) for (const q of f.quirks) deaths[q] = (deaths[q] || 0) + 1;
    },
  });
  if (run.won) wins++;
  lines += run.stats.lines;
  for (const [k, n] of Object.entries(run.stats.plays)) plays[k] = (plays[k] || 0) + n;
  for (const t of run.tools) {
    withTool[t.id] ||= { n: 0, won: 0, day: 0 };
    withTool[t.id].n++;
    withTool[t.id].day += run.day;
    if (run.won) withTool[t.id].won++;
  }
}

console.log(`${N} ${skill} runs, year ${year}, ${workshop}: ${wins} won (${((100 * wins) / N).toFixed(1)}%)  ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log(`lines per firing ${(lines / firings).toFixed(1)}   patterns ${Object.entries(plays).map(([k, n]) => `${k} ${n}`).join('  ')}`);
console.log('\nfiring   target   got there  passed   heat/target  spare trays  overkiln  coins');
for (let day = 1; day <= 7; day++) {
  for (let slot = 1; slot <= 3; slot++) {
    const k = `${day}.${slot}`;
    if (!reached[k]) continue;
    console.log(
      `${k.padEnd(6)}${String(targetFor(day, slot - 1, Number(year))).padStart(9)}${String(reached[k]).padStart(11)}`
      + `${`${((100 * (cleared[k] || 0)) / reached[k]).toFixed(0)}%`.padStart(9)}${median(heat[k]).toFixed(2).padStart(13)}`
      + `${String(median(spare[k] || [])).padStart(12)}${`${((100 * (over[k] || 0)) / reached[k]).toFixed(0)}%`.padStart(11)}${String(median(coins[k])).padStart(7)}`,
    );
  }
}
console.log('\npatron loss rate');
console.log(PATRONS.map((p) => `${p.id} ${faced[p.id] ? `${((100 * (deaths[p.id] || 0)) / faced[p.id]).toFixed(0)}%` : '-'}`).join('   '));
console.log('\naverage last day while holding each tool');
console.log(TOOLS.filter((t) => withTool[t.id]).map((t) => ({ id: t.id, d: withTool[t.id].day / withTool[t.id].n, n: withTool[t.id].n })).sort((a, b) => b.d - a.d).map((x) => `${x.id} ${x.d.toFixed(1)}(${x.n})`).join('  '));
