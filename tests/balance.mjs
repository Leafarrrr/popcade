// Plays many runs and prints how they went. Run with: npm run balance -- [runs] [casual|careful] [difficulty] [kit]
import { playRun } from './bot.mjs';
import { BOSSES, TILES, goalFor } from '../js/content.js';

const [runs = '200', skill = 'casual', difficulty = '1', kit = 'classic'] = process.argv.slice(2);
const N = Number(runs);
const careful = skill === 'careful';

const median = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const percent = (a, b) => `${((100 * (a || 0)) / b).toFixed(0)}%`;

const at = {};          // one row per level
const bosses = {};
const withTile = {};
const plays = {};
let wins = 0;
let lines = 0;
let levels = 0;
const t0 = Date.now();

for (let i = 0; i < N; i++) {
  const run = playRun({ seed: `bal${i}`, difficulty: Number(difficulty), kit }, {
    careful,
    onLevel(r) {
      const f = r.level;
      const row = (at[`${r.stage}-${r.round + 1}`] ||= { reached: 0, cleared: 0, superpops: 0, score: [], spare: [], coins: [], powers: [] });
      row.reached++;
      row.score.push(f.score / f.goal);
      row.coins.push(r.coins);
      row.powers.push(Object.values(r.powers).reduce((a, b) => a + b, 0));
      levels++;
      const won = r.phase === 'cleared';
      if (won) {
        row.cleared++;
        row.spare.push(f.trayMax - f.trayNo);
        if (f.superpop) row.superpops++;
      }
      if (r.round === 2) for (const q of f.quirks) { bosses[q] ||= [0, 0]; bosses[q][0]++; if (!won) bosses[q][1]++; }
    },
  });
  if (run.won) wins++;
  lines += run.stats.lines;
  for (const [k, n] of Object.entries(run.stats.plays)) plays[k] = (plays[k] || 0) + n;
  for (const t of run.tiles) {
    const row = (withTile[t.id] ||= { n: 0, stage: 0 });
    row.n++;
    row.stage += run.stage;
  }
}

console.log(`${N} ${skill} runs, difficulty ${difficulty}, ${kit}: ${wins} won (${((100 * wins) / N).toFixed(1)}%)  ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log(`lines per level ${(lines / levels).toFixed(1)}   patterns ${Object.entries(plays).map(([k, n]) => `${k} ${n}`).join('  ')}`);
console.log('\nlevel      goal  got there  passed  score/goal  spare trays  superpop  coins  powers');
for (let stage = 1; stage <= 7; stage++) {
  for (let round = 0; round < 3; round++) {
    const k = `${stage}-${round + 1}`;
    const row = at[k];
    if (!row) continue;
    console.log(`${k.padEnd(5)}${String(goalFor(stage, round, Number(difficulty))).padStart(10)}${String(row.reached).padStart(11)}${percent(row.cleared, row.reached).padStart(8)}`
      + `${median(row.score).toFixed(2).padStart(12)}${String(median(row.spare)).padStart(13)}${percent(row.superpops, row.reached).padStart(10)}${String(median(row.coins)).padStart(7)}${String(median(row.powers)).padStart(8)}`);
  }
}
console.log('\nhow often each boss wins');
console.log(BOSSES.filter((b) => bosses[b.id]).map((b) => `${b.id} ${percent(bosses[b.id][1], bosses[b.id][0])}`).join('   '));
console.log('\naverage last stage while holding each tile');
console.log(TILES.filter((t) => withTile[t.id]).map((t) => ({ id: t.id, s: withTile[t.id].stage / withTile[t.id].n, n: withTile[t.id].n })).sort((a, b) => b.s - a.s).map((x) => `${x.id} ${x.s.toFixed(1)}(${x.n})`).join('  '));
