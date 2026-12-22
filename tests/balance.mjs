// Plays many runs and prints how they went. Run with: npm run balance -- [runs] [casual|careful] [token] [map]
import { playRun, seen } from './bot.mjs';
import { BOSSES, LAST_STAGE, goalFor } from '../js/content.js';
import { BUILDS, TIERS, TILES } from '../js/tiles.js';

const [runs = '200', skill = 'casual', difficulty = '1', map = 'classic'] = process.argv.slice(2);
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
  const held = new Set();
  const run = playRun({ seed: `bal${i}`, difficulty: Number(difficulty), map }, {
    careful,
    check(r) { for (const t of r.tiles) held.add(t.id); },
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
  // Every crown the run held at some point, not just the ones it ended with.
  for (const id of held) {
    const row = (withTile[id] ||= { n: 0, stage: 0, won: 0 });
    row.n++;
    row.stage += run.stage;
    if (run.won) row.won++;
  }
}

console.log(`${N} ${skill} runs, token ${difficulty}, ${map}: ${wins} won (${((100 * wins) / N).toFixed(1)}%)  ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log(`lines per level ${(lines / levels).toFixed(1)}   patterns ${Object.entries(plays).map(([k, n]) => `${k} ${n}`).join('  ')}`);
console.log('\nlevel      goal  got there  passed  score/goal  spare trays  superpop  coins  powers');
for (let stage = 1; stage <= LAST_STAGE; stage++) {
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
// For each crown: how often the bot took it when it was offered, how many runs held it, and how
// far those runs got. Grouped by build; a duo shows up under both of its builds.
const avgStage = withTile && Object.values(withTile).reduce((a, r) => a + r.stage, 0) / Math.max(1, Object.values(withTile).reduce((a, r) => a + r.n, 0));
console.log(`\ncrowns: taken/offered, runs that held it, their average last stage (all crowns: ${avgStage.toFixed(1)}), and wins`);
for (const group of [...BUILDS.map((b) => ({ name: b.name, list: TILES.filter((t) => t.builds.includes(b.id)) })), { name: 'Wild', list: TILES.filter((t) => !t.builds.length) }]) {
  const cells = group.list.map((t) => {
    const r = withTile[t.id] || { n: 0, stage: 0, won: 0 };
    const o = seen[t.id] || { shown: 0, took: 0 };
    return `${t.id}[${TIERS[t.tier][0]}] ${o.took}/${o.shown + o.took} ${r.n} ${r.n ? (r.stage / r.n).toFixed(1) : '-'} ${r.won}`;
  });
  console.log(`${group.name.padEnd(8)} ${cells.join('  ')}`);
}
