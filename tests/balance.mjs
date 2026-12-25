// Plays many runs and prints how they went.
// Run with: npm run balance -- [runs] [careful|normal|casual|hasty] [token 1-5] [map, or all]
import { BUILDS, CROWNS, MAPS, RARITY, newRun, tokenOf } from '../js/rules.js';
import { dice, play } from './bot.mjs';

const [runs = '100', how = 'casual', token = '1', where = 'classic'] = process.argv.slice(2);
const N = Number(runs);
const percent = (a, b) => `${((100 * (a || 0)) / (b || 1)).toFixed(0)}%`;
const held = {};
const t0 = Date.now();

for (const map of MAPS.filter((m) => where === 'all' || m.id === where)) {
  const ends = {};
  let [wins, hearts, blocks, pops] = [0, 0, 0, 0];
  for (let k = 0; k < N; k++) {
    const seed = `balance${k}`;
    const run = newRun({ seed, map: map.id, token: Number(token) });
    const won = play(run, how, dice(seed)) === 'won';
    if (won) { wins++; hearts += run.hearts; } else ends[run.fights[run.n].at] = (ends[run.fights[run.n].at] || 0) + 1;
    blocks += run.stats.blocks;
    pops = Math.max(pops, run.stats.best);
    for (const { id } of run.crowns) { const row = (held[id] ||= { n: 0, won: 0 }); row.n++; if (won) row.won++; }
  }
  const lost = Object.entries(ends).sort().map(([at, n]) => `${at}: ${n}`).join('  ') || 'nowhere';
  console.log(`${map.name.padEnd(11)} ${tokenOf({ token: Number(token) }).name}, ${how}: ${percent(wins, N)} of ${N} won with ${(hearts / (wins || 1)).toFixed(1)} hearts left, ${Math.round(blocks / N)} blocks a run, biggest pop ${pops}. Lost at  ${lost}`);
}

console.log('\nCrowns held at the end, by how often those runs were won');
for (const [id, { n, won }] of Object.entries(held).filter(([, h]) => h.n >= Math.max(3, N / 40)).sort((a, b) => b[1].won / b[1].n - a[1].won / a[1].n)) {
  const { name, build, rar } = CROWNS[id];
  console.log(`  ${percent(won, n).padStart(4)}  ${String(n).padStart(4)} runs  ${name}, ${BUILDS[build].name}, ${RARITY[rar].name || RARITY[rar]}`);
}
console.log(`\n${((Date.now() - t0) / 1000).toFixed(0)} s`);
