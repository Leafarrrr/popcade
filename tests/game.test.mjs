// What the game keeps and shows around the fights, checked one by one: records, achievements, locked crowns, saves from
// older versions, the test panel, and the files a phone keeps to play offline. Run it with node.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import * as G from '../js/rules.js';
import * as M from '../js/market.js';
import { PACKS } from '../js/goods.js';
import * as B from './bot.mjs';
import { FEATS, FEAT_GROUPS, check as checkFeats, earned } from '../js/feats.js';
import { DEEDS, check as checkCrowns, isLocked, lockText, lockedIds } from '../js/unlocks.js';
import { KITS } from '../js/kits.js';
import { GAME_VERSION } from '../js/content.js';

let good = 0;
const bad = [];
async function test(name, fn) { try { await fn(); good++; } catch (e) { bad.push(`${name}\n    ${String(e.stack).split('\n').slice(0, 7).join('\n    ')}`); } }
const at = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => readFileSync(at(path), 'utf8').replace(/\r/g, '');

// ---------------------------------------------------------------- a phone's storage, and the records in it

let kept = {};
globalThis.localStorage = { getItem: (k) => (k in kept ? kept[k] : null), setItem: (k, v) => { kept[k] = String(v); }, removeItem: (k) => { delete kept[k]; } };
let opened = 0;
/** The game's records as they are when it starts with this in the storage. */
const start = async (was = {}) => { kept = Object.fromEntries(Object.entries(was).map(([k, v]) => [`popcade.${k}`, JSON.stringify(v)])); return import(`../js/store.js?${++opened}`); };
const fresh = async (more = {}) => Object.assign((await start()).meta, more);
/** A fight that is about to be won. */
const winning = (n = 0, more = {}) => { const run = G.newRun({ seed: 'win', map: 'classic', token: 1, ...more }); run.n = n; G.start(run); run.fight.bar = G.sizesOf(run).length - 1; run.fight.left = 1; run.fight.board.fill(null); for (let c = 1; c < 8; c++) run.fight.board[56 + c] = { c: 1 }; run.fight.tray = [{ s: 'dot', c: 0 }, { s: 'dot', c: 0 }, { s: 'dot', c: 0 }]; run.fight.need = 3; run.fight.marks = null; return run; };
const win = (run) => G.place(run, 0, 7, 0);

await test('a run leaves its records: crowns, bosses, the biggest pop, the stage and what it opened', async () => {
  const S = await start(); const { meta } = S;
  const run = winning(2); run.crowns = [G.fresh('duck')]; win(run); assert.deepEqual(S.record(run).map((m) => m.id), ['zigzag']); // the second stage is reached, which opens a map
  assert.deepEqual([meta.tiles, meta.bosses, meta.best.stage, meta.wins], [['duck'], [run.fights[2].id], 2, 0]); assert.equal(meta.best.pop, run.stats.best); assert.ok(meta.best.pop > 0);
  const last = winning(8); win(last); assert.equal(S.hasWon(last), true); assert.deepEqual(S.record(last).map((m) => m.id).sort(), ['jackpot', 'jumbo']); assert.deepEqual([meta.wins, meta.won, last.opened, last.won], [1, { classic: 1 }, 2, true]);
  S.record(last); assert.equal(meta.wins, 1, 'a win counts once'); assert.equal(S.topToken('classic'), 2); assert.equal(S.topToken('donut'), 1);
});
await test('a run is kept and found again, and one that these rules don’t know is not', async () => {
  const S = await start(); const run = G.newRun({ seed: 'kept', map: 'heart', token: 1 }); G.start(run); S.saveRun('run', run); assert.deepEqual(S.loadRun('run'), JSON.parse(JSON.stringify(run)));
  for (const spoil of [{ v: 5 }, { map: 'nowhere' }, { crowns: [{ id: 'abacus' }] }, { boosters: ['nothing'] }]) { S.saveRun('run', { ...run, ...spoil }); assert.equal(S.loadRun('run'), null, JSON.stringify(spoil)); }
});
await test('the daily is the same for everybody, with every crown but the two nobody has heard of', () => {
  const locked = G.LIST.filter((d) => d.hidden).map((d) => d.id); const make = () => G.newRun({ seed: 'daily-2026-12-25', map: 'donut', token: 1, locked }); assert.deepEqual(make(), make()); assert.deepEqual(locked, ['whiteglove', 'playertwo']);
});
await test('a daily that is sent opens as that daily, and nothing else does', async () => {
  const S = await start(); const lost = (at) => ({ at, won: false }); const all = { at: '3-3', won: true };
  for (const r of [lost('1-1'), lost('2-3'), lost('11-2'), all]) { const got = S.sentDaily(S.dailyLink('2026-12-25', r)); assert.deepEqual([got.date, got.won, S.further(r, got)], ['2026-12-25', r.won, 0]); if (!r.won) assert.equal(got.at, r.at); }
  for (const no of ['', '?sw', '?daily=2026-12-25', '?daily=2026-12-25&to=<b>', '?daily=2026-12-25&to=2-4', '?daily=today&to=2-3', '?to=2-3']) assert.equal(S.sentDaily(no), null, no);
  const order = [...['1-1', '1-3', '2-1', '2-3', '3-1', '3-3', '4-1'].map(lost), all]; order.forEach((a, i) => order.forEach((b, j) => assert.equal(S.further(a, b) + 0, Math.sign(i - j) + 0, `${i} against ${j}`)));
});

// ---------------------------------------------------------------- saves from before 3.0

/** What 2.15 kept for somebody who had played a good deal. */
const OLD = { tiles: ['duck', 'abacus', 'claw'], bosses: ['sticky', 'king'], best: { score: 90000, clear: 40000, stage: 5 }, runs: 12, wins: 1, lines: 4, won: { heart: 2 }, daily: { '2026-12-20': { won: true } }, seen: { drag: true }, feats: { king: '2026-12-01' }, fresh: ['king'], freed: ['slinky'], tokens: 5, count: { lines: 700 }, settings: { volume: 40, music: 0, shake: 50, speed: 2, calm: true, buzz: false, symbols: true }, story: { met: 3, won: 1, lost: 2, said: { a: 1 }, proto: true }, bossCrowns: true, last: { map: 'heart', difficulty: 2 } };
await test('a save from before the new rules keeps its maps, tokens, crowns, achievements, settings and story', async () => {
  const S = await start({ meta: OLD, run: { v: 5, map: 'heart' }, daily: { v: 5 } }); const { meta } = S;
  for (const k of ['tiles', 'bosses', 'runs', 'wins', 'lines', 'won', 'feats', 'fresh', 'count', 'settings', 'story', 'last']) assert.deepEqual(meta[k], OLD[k], k);
  assert.deepEqual(G.MAPS.filter(S.isOpen).map((m) => m.id), G.MAPS.map((m) => m.id)); assert.deepEqual(['heart', 'classic'].map(S.topToken), [3, 1]);
  assert.deepEqual([S.returned, S.loadRun('run'), S.loadRun('daily'), meta.daily, meta.best.pop], ['run', null, null, {}, 0]);
  for (const id of ['slinky', 'claw', 'bulldozer', 'record', 'teddy', 'gluepot', 'scepter', 'whiteglove']) assert.equal(isLocked(meta, id), false, id); assert.equal(isLocked(meta, 'locket'), true);
  const again = await start(Object.fromEntries(Object.entries(kept).map(([k, v]) => [k.slice(8), JSON.parse(v)]))); assert.deepEqual(again.meta, JSON.parse(JSON.stringify(meta)), 'and that happens once');
});
await test('no map or token that was open closes, whatever stage somebody had reached', async () => {
  const before = { zigzag: 4, jumbo: 5 }; for (let stage = 0; stage <= 9; stage++) { const S = await start({ meta: { ...OLD, wins: 0, lines: 1, best: { stage } } }); for (const [id, need] of Object.entries(before)) assert.equal(S.isOpen(G.MAP[id]), stage >= need, `${id} at ${stage}`); }
});
await test('older saves still count their tokens out of 8, their sound as on or off, and their tokens in one row', async () => {
  const S = await start({ meta: { runs: 3, won: { donut: 8, tower: 3 }, last: { map: 'donut', difficulty: 8 }, settings: { sound: false, fast: true } } }); assert.deepEqual([S.meta.won, S.meta.last.difficulty], [{ donut: 5, tower: 2 }, 5]); assert.deepEqual([S.meta.settings.volume, S.meta.settings.music, S.meta.settings.speed], [0, 0, 2]); assert.equal((await start({ meta: { runs: 1, difficulty: 4 } })).meta.won.classic > 0, true);
});
await test('a fight that was saved before 3.2 goes on by the rules of today', async () => {
  const S = await start(); const back = (id, bar, marks = null) => { const run = G.newRun({ seed: 'old', map: 'classic', token: 3, fights: [id] }); G.start(run); const f = run.fight; Object.assign(f, { bar, left: G.phaseOf(run, bar).size, marks, moves: marks && [], board: f.board.map(() => null) }); for (const k of ['twice', 'knock', 'fuse', 'lamp', 'duo', 'spin', 'his', 'guest', 'paw']) delete f[k]; S.saveRun('run', run); return S.loadRun('run'); };
  const king = back('king', 4, [18, 19, 26, 27].map((i) => ({ i, g: 0, way: 'stomp' }))); assert.deepEqual([king.fight.marks, king.fight.wait], [null, 1], 'he used to jump another way'); assert.equal(back('double', 0).fight.twice, true); assert.equal(back('dizzy', 0).fight.twice, false);
  for (const run of [king, back('double', 1), back('dizzy', 2)]) { assert.equal(run.fight.knock, 0); G.look(run); const rand = B.dice(run.fight.id); for (let n = 0; run.fight.phase === 'play' && n < 400; n++) B.move(run, 'casual', rand); assert.notEqual(run.fight.phase, 'play', `${run.fight.id} ends`); }
});
await test('a fight that was saved before 3.3 goes on with the new tricks', async () => {
  const S = await start(); const HAD = { rivet: ['foot'], mouse: ['bite', 'one'], sweetheart: ['gum'], stoplight: ['light', 'one'], twins: ['splat', 'one'], mochi: ['nap', 'one'], bandit: ['one'], demo: ['play', 'one'] };
  for (const [id, ways] of Object.entries(HAD)) for (const bar of [0, 2, 4]) {
    const run = G.newRun({ seed: `was${id}${bar}`, map: 'classic', token: 2, fights: [id], hearts: 9 }); G.start(run); const f = run.fight; const { size } = G.phaseOf(run, bar);
    Object.assign(f, { bar, left: size - 300, frozen: id === 'stoplight' ? { rows: [3, 4], cols: [] } : { rows: [], cols: [] }, marks: ways.map((way, g) => ({ i: 20 + 3 * g, g, way })), moves: id === 'stoplight' ? [{ k: 'light', rows: [1, 2], cols: [] }] : [] });
    for (const k of ['fuse', 'lamp', 'duo', 'spin', 'his', 'guest', 'paw']) delete f[k];
    S.saveRun('run', run); const now = S.loadRun('run'); const g = now.fight; const { trick } = G.phaseOf(now);
    assert.deepEqual([!!g.lamp, !!g.duo, !!g.his, g.guest, g.spin, g.fuse, g.frozen], [!!trick.lamp, !!trick.duo, !!trick.turn, null, null, 1, { rows: [], cols: [] }], id);
    if (g.duo) assert.equal(g.duo.left[0] + g.duo.left[1], g.left);
    G.look(now); const rand = B.dice(id + bar); for (let n = 0; g.phase === 'play' && n < 600; n++) B.move(now, 'careful', rand); assert.notEqual(g.phase, 'play', `${id} ends`);
  }
});
await test('a fight that was saved before 3.7 goes on with the new rules, and what lies there from before does no harm', async () => {
  const S = await start(); const HAD = { sticky: ['gum', 'one'], slimeball: ['ooze'], speedy: ['one'], thief: ['grab', 'one'], blockhead: ['clump'], bigshot: ['gold', 'one'], frame: ['light', 'one'], leaky: ['drip', 'one'], giant: ['foot', 'one'], taxman: ['bill', 'one'], pooper: ['dust', 'one'], snatcher: ['snatch', 'one'] };
  const NEW = ['glue', 'slip', 'runner', 'loot', 'vault', 'water', 'stomp', 'tread', 'tax', 'party', 'easy'];
  for (const [id, ways] of Object.entries(HAD)) for (const bar of [0, 1, 2]) {
    const run = G.newRun({ seed: `six${id}${bar}`, map: 'classic', token: 2, fights: [id], hearts: 9 }); G.start(run); run.coins = 5; const f = run.fight;
    Object.assign(f, { bar, left: 99999, frozen: id === 'frame' ? { rows: [0], cols: [7] } : { rows: [], cols: [] }, marks: ways.filter((way) => way !== 'light').map((way, g) => ({ i: 20 + 3 * g, g, way })), moves: id === 'frame' ? [{ k: 'light', rows: [7], cols: [] }] : [], wait: 0 });
    f.board.fill(null); ['gold', 'bill', 'slime'].forEach((s, k) => { f.board[9 + 2 * k] = { c: -1, k: 'stone', hp: s === 'gold' ? 2 : 1, s, ...(s === 'gold' ? { pay: 1 } : {}) }; });
    for (const k of NEW) delete f[k];
    S.saveRun('run', run); const now = S.loadRun('run'); const g = now.fight; const { size, trick } = G.phaseOf(now);
    assert.ok(NEW.every((k) => k in g), id); assert.deepEqual([g.left, now.coins, g.frozen], [size, 6, { rows: [], cols: [] }], id); assert.deepEqual([!!g.slip, !!g.stomp], [!!trick.slip, !!trick.stomp], id);
    assert.deepEqual([9, 11, 13].map((i) => g.board[i]), [9, 11, 13].map(() => ({ c: -1, k: 'stone', hp: 1 })), id);
    if (id === 'speedy') assert.equal(g.marks.length, 1); else assert.deepEqual([g.marks, g.wait], [null, 1], `${id} does something else now`);
    G.look(now); const rand = B.dice(id + bar); for (let n = 0; g.phase === 'play' && n < 600; n++) B.move(now, 'careful', rand); assert.notEqual(g.phase, 'play', `${id} ends`);
  }
  const won = winning(); win(won); won.fight.board[0] = { c: -1, k: 'stone', hp: 1, s: 'bill' }; S.saveRun('run', won); assert.equal(S.loadRun('run').fight.board[0].s, undefined, 'also when the fight is over');
});
await test('somebody new hears nothing about new rules', async () => { const S = await start(); assert.deepEqual([S.returned, S.meta.runs, S.meta.returned], ['', 0, undefined]); });

// ---------------------------------------------------------------- achievements

await test('every achievement has a name, a group and a picture that exists', () => {
  const groups = new Set(FEAT_GROUPS.map(([id]) => id)); const file = (path) => existsSync(at(path)); assert.equal(new Set(FEATS.map((f) => f.id)).size, 40);
  for (const f of FEATS) {
    assert.ok(groups.has(f.group) && f.name && f.text.endsWith('.'), f.id); const [kind, id] = f.pic;
    const ok = { icon: () => file(`img/icons/${id}.webp`), boss: () => file(`img/bosses/${id}.webp`), booster: () => file(`img/boosters/${id}.webp`), power: () => file(`img/powers/${id}.webp`), pack: () => file(`img/packs/${id}.webp`), block: () => id >= 0 && id < 5, pattern: () => !!G.PATTERN[id], token: () => id >= 1 && id <= G.TOKENS.length }[kind];
    assert.ok(ok && ok(), `${f.id}: ${kind} ${id}`);
  }
});
await test('achievements come from what a move did, each of them once', async () => {
  const meta = await fresh(); const run = G.newRun({ seed: 'feat', map: 'classic', token: 1 }); run.n = 2; G.start(run); const pop = (more) => ({ t: 'pop', n: 1, combo: 1, gain: 100, rows: [7], cols: [], ...more });
  assert.deepEqual(checkFeats(meta, run, [pop({ n: 5, combo: 6, gain: 1200 })]), ['firstpop', 'superpop', 'quad', 'megapop', 'showoff', 'fever', 'clear10k']); assert.deepEqual(checkFeats(meta, run, [pop({ combo: 11 }), { t: 'sweep' }]), ['onfire', 'sweep']); assert.equal(meta.count.lines, 6);
  assert.deepEqual(checkFeats(meta, run, [{ t: 'coin', heads: false }, { t: 'coin', heads: true }, { t: 'use' }, { t: 'use' }]), ['tails', 'heads', 'powerup']); assert.deepEqual(checkFeats(meta, run, [pop({ n: 5, combo: 11, gain: 1200 })]), []);
  assert.equal(meta.fresh.length, earned(meta)); const plain = await fresh(); run.n = 0; G.start(run); assert.ok(!checkFeats(plain, run, [pop({ n: 5 })]).includes('showoff'), 'a level is no boss');
});
await test('achievements come from the run as it stands, and from the records', async () => {
  const build = G.LIST.filter((d) => d.build === 'smash').slice(0, 4).map((d) => d.id); const run = (more) => { const r = G.newRun({ seed: 'st', map: 'classic', token: 1 }); G.start(r); return Object.assign(r, more); };
  assert.ok(checkFeats(await fresh(), run({ crowns: build.map(G.fresh) })).includes('build')); assert.ok(checkFeats(await fresh(), run({ crowns: [G.fresh('volcano')], coins: 20 })).join() === 'monument,loaded');
  assert.ok(checkFeats(await fresh(), run({ crowns: [G.fresh('duck')], won: true, daily: '2026-12-25' })).join() === 'bricks,dailywin,daily'); assert.ok(!checkFeats(await fresh(), run({ won: true })).includes('bricks'), 'no crowns at all is not Brick by Brick');
  const got = checkFeats(await fresh({ wins: 2, bosses: ['king'], best: { pop: 3000, stage: 6 }, lines: 5, won: { classic: 5 }, count: { lines: 1000 } }), null, [], { open: () => true, when: 'x' }); for (const id of ['firstpop', 'goal', 'boss', 'king', 'superpop', 'quad', 'megapop', 'clear10k', 'clear100k', 'lines', 'explorer', 'endless', 'green', 'purple', 'gold']) assert.ok(got.includes(id), id); assert.ok(!got.includes('clear1m') && !got.includes('knock'));
});
await test('beating him earns the secrets, and a run from the test panel earns nothing else', async () => {
  const run = winning(8, { token: 5 }); assert.equal(run.fight.id, G.LAST); run.meeting = 1; run.test = {}; run.fight.shaken = true; const ev = win(run); assert.ok(ev.some((e) => e.t === 'won'));  assert.deepEqual(checkFeats(await fresh(), run, ev), ['knock']);
  assert.ok(checkFeats(await fresh({ story: { won: 1, beaten: 1 } }), null, []).includes('playerone')); assert.ok(FEATS.filter((f) => f.group === 'secret').every((f) => f.hidden));
});

// ---------------------------------------------------------------- locked crowns

await test('a locked crown never turns up, and its deed opens it once', async () => {
  const meta = await fresh(); const locked = lockedIds(meta); assert.equal(locked.length, Object.keys(DEEDS).length + 27); for (const id of locked) assert.ok(lockText(id).length > 8, id);
  for (let k = 0; k < 30; k++) { const run = G.newRun({ seed: `lock${k}`, map: 'classic', token: 1, locked }); M.welcome(run); run.n = 1; G.start(run); run.fight.phase = 'won'; M.settle(run); const seen = [...run.gift?.cards || [], ...run.shop.offers.filter((o) => o.kind === 'crown').map((o) => o.id)]; assert.ok(seen.every((id) => !locked.includes(id)), seen.join()); }
  const run = winning(2); const pop = { t: 'pop', n: 4, combo: 1, rows: [1, 2], cols: [1, 2], top: 12, full: 0.85, how: {} }; assert.deepEqual(checkCrowns(meta, run, [pop]).sort(), ['colorbomb', 'kaleido', 'safetynet', 'volcano']); assert.deepEqual(checkCrowns(meta, run, [pop]), []); assert.equal(isLocked(meta, 'volcano'), false);
  assert.ok(!checkCrowns(await fresh(), { ...run, test: {} }, [pop]).length, 'not in a test run');
});
await test('a beaten boss opens its crown, which is the first one in the shop', async () => {
  const S = await start(); const run = G.newRun({ seed: 'boss', map: 'classic', token: 1, locked: lockedIds(S.meta) }); checkCrowns(S.meta, run, []); run.n = 2; G.start(run); const { id } = run.fight; const mine = G.LIST.find((d) => d.boss === id).id; assert.ok(run.locked.includes(mine)); run.fight.phase = 'won'; S.record(run); assert.deepEqual(checkCrowns(S.meta, run, []), [mine]); M.settle(run); run.gift = null; assert.equal(run.shop.offers[0].id, mine); assert.ok(!run.locked.includes(mine));
});

// ---------------------------------------------------------------- going on after a win

await test('a won run goes on for as long as it lasts, each stage harder than the one before', () => {
  const run = G.newRun({ seed: 'on', map: 'tower', token: 1 }); let was = 0;
  for (let stage = 4; stage <= 9; stage++) { run.n = run.fights.length - 1; G.start(run); run.fight.phase = 'won'; assert.equal(G.goOn(run), true); const more = run.fights.slice(-3); assert.deepEqual(more.map((f) => f.at), [1, 2, 3].map((k) => `${stage}-${k}`)); run.n = run.fights.length - 3; G.start(run); const size = G.sizesOf(run)[0] / (G.FIGHTS[run.fights[run.n].id].tune || 1); assert.ok(size > was); was = size; const { does, every } = G.phaseOf(run); assert.ok(every >= 1 && does.length > 5 && !/undefined|NaN/.test(does), does); assert.equal(G.goOn(run), false, 'not in the middle'); }
  assert.equal(run.fights[17].id, 'rivet', 'the champion of the map ends every third stage');
});

// ---------------------------------------------------------------- the test panel

await test('a test run starts where it was asked to, with what a run has by then', () => {
  assert.equal(KITS.length, 10); for (const kit of KITS) { assert.equal(kit.length, 9); for (const [n, k] of kit.entries()) { const run = G.newRun({ seed: 'rig', map: 'classic', token: 3 }); G.rig(run, { n, kit: k }); G.start(run); assert.equal(run.n, n); assert.ok(run.crowns.length <= G.shelfOf(run) && run.boosters.every((id) => G.BOOSTER[id]) && Object.keys(run.powers).every((id) => G.POWER[id])); } }
  for (const id of [...G.BOSSES[1], ...G.BOSSES[2], ...G.CHAMPS]) { const run = G.newRun({ seed: 'rig', map: 'classic', token: 5 }); run.test = { tiny: true }; G.rig(run, { n: 8, boss: id }); G.start(run); assert.deepEqual([G.actorOf(run), run.n], [id, 8]); assert.ok(G.sizesOf(run).every((s) => s >= 50 && s < 2000)); }
});
await test('its menu breaks a bar, wins, loses, attacks, deals and heals, and only in a test run', () => {
  const make = () => { const run = G.newRun({ seed: 'cheat', map: 'classic', token: 1 }); run.test = {}; G.rig(run, { n: 2 }); G.start(run); return run; }; const does = (what, run = make()) => [run, G.cheat(run, what)];
  assert.equal(does('bar')[0].fight.bar, 1); assert.equal(does('win')[0].fight.phase, 'won'); assert.equal(does('lose')[0].fight.phase, 'lost'); assert.ok(does('mark')[0].fight.marks); assert.ok(does('tray')[1].some((e) => e.t === 'deal')); const hurt = make(); hurt.hearts = 1; assert.equal(does('hearts', hurt)[0].hearts, 3);
  const real = make(); delete real.test; assert.equal(G.cheat(real, 'win'), null);
});

// ---------------------------------------------------------------- the files

await test('the version is the same everywhere, and every script, style and picture is kept for offline', () => {
  const sw = read('sw.js'); const version = sw.match(/const VERSION = '([^']+)'/)[1]; assert.deepEqual([GAME_VERSION, JSON.parse(read('package.json')).version], [version, version]);
  const all = new Set(); const first = new Set(); const walk = (f, later) => { if ((later ? all : first).has(f)) return; all.add(f); if (!later) first.add(f); const s = read(`js/${f}`); for (const [, x] of s.matchAll(/(?:from|import) '\.\/([\w-]+\.js)'/g)) walk(x, later); for (const [, x] of s.matchAll(/import\('\.\/([\w-]+\.js)'\)/g)) walk(x, true); }; walk('main.js', false);
  assert.deepEqual([...sw.matchAll(/^ {2}'js\/([^']+)',/gm)].map((m) => m[1]), [...all].sort()); first.delete('main.js'); assert.deepEqual([...read('index.html').matchAll(/rel="modulepreload" href="js\/([^"]+)"/g)].map((m) => m[1]), [...first].sort(), 'the page asks for them all at once');
  for (const [, css] of read('index.html').matchAll(/href="(css\/[^"]+)"/g)) assert.ok(sw.includes(`'${css}'`), css);
  const pics = new Function(`return ${sw.match(/const PICTURES = (\{[\s\S]*?\n\});/)[1]}`)(); for (const [folder, names] of Object.entries(pics)) for (const name of names.split(' ')) assert.ok(existsSync(at(`img/${folder}/${name}.webp`)), `${folder}/${name}`);
  const has = (folder, names) => { for (const name of names) assert.ok(pics[folder].split(' ').includes(name), `${folder}/${name}`); };
  has('tiles', G.LIST.map((d) => d.id)); has('boosters', Object.keys(G.BOOSTER)); has('powers', Object.keys(G.POWER)); has('bosses', [...G.BOSSES[1], ...G.BOSSES[2], ...G.CHAMPS, ...G.CHAMPS.map((id) => `${id}dazed`)]); has('icons', FEATS.filter((f) => f.pic[0] === 'icon').map((f) => f.pic[1]));
  for (const [, id] of [...readdirSync(at('js')).filter((f) => all.has(f)).map((f) => read(`js/${f}`)).join('\n').matchAll(/\bprop\('(\w+)'\)/g)]) has('props', [id]);
});
await test('the game, every champion and his own game have a song, and every song is kept', () => {
  const files = readdirSync(at('music')).sort(); const songs = read('js/music.js').split('export const SONGS = {')[1].split('\n};')[0]; const plays = [...songs.matchAll(/^ {2}(\w+): \{[^}]*?file: 'music\/([^']+)'/gms)].map((m) => [m[1], m[2]]);
  assert.deepEqual(plays.map(([id]) => id).sort(), ['home', ...G.CHAMPS, G.LAST, 'machine'].sort()); assert.deepEqual(plays.map(([, file]) => file).sort(), files); assert.deepEqual(read('sw.js').match(/const MUSIC = '([^']+)'/)[1].split(' ').map((name) => `${name}.mp3`).sort(), files); for (const file of files) assert.equal(readFileSync(at(`music/${file}`))[0], 0xff, file);
});
await test('no style of something else catches a full screen of cards', () => {
  // The cards a boss leaves behind once sat in a corner, out of reach: another screen had a style for a picture named "boss".
  const js = readdirSync(at('js')).map((f) => read(`js/${f}`)).join('\n'); const look = [...js.match(/const LOOK = \{([^}]+)\}/)[1].matchAll(/'([\w-]+)'/g)].map((m) => m[1]); assert.equal(look.length, 2);
  const screens = [...look, ...PACKS.map((p) => p.id)].map((name) => ['deal', name]); for (const [, a, b] of js.matchAll(/openCover\((?:\w+(?:\.\w+)? \? )?'([\w -]+)'(?: : '([\w -]+)')?/g)) for (const s of [a, b]) if (s) screens.push(s.split(' ')); assert.ok(screens.length > 14, `${screens.length} screens`);
  const css = [...read('index.html').matchAll(/href="(css\/[^"]+)"/g)].map(([, f]) => read(f)).join('\n').replace(/\/\*[\s\S]*?\*\//g, ''); const wrong = [];
  for (const [, list, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (/(^|[;\s])(width|height|position|inset|display|flex|animation|transform|opacity|pointer-events) *:/.test(body)) for (const one of list.replace(/\([^()]*\)/g, '()').split(',').map((s) => s.trim())) {
    const names = /^(\.[\w-]+)+$/.test(one) && one.slice(1).split('.'); if (names && screens.some((s) => names.every((n) => [...s, 'tight', 'tighter'].includes(n)))) wrong.push(one);
  }
  assert.deepEqual(wrong, []);
});
await test('nothing in the app has a name that is used twice', () => {
  const text = read('js/main.js'); const app = text.slice(text.indexOf('const app = {'), text.indexOf('\n};', text.indexOf('const app = {'))); const names = [...app.matchAll(/^ {2}(?:async |get |set |\*)*(\w+)(?=[(:,])/gm)].map((m) => m[1]); assert.ok(names.length > 30); assert.deepEqual(names.filter((name, k) => names.indexOf(name) !== k), []);
  for (const f of readdirSync(at('js'))) for (const [, name, body] of read(`js/${f}`).matchAll(/^(?:export )?class (\w+)[^{]*\{\n([\s\S]*?)\n\}/gm)) { const said = [...body.matchAll(/^ {2}(?:static |async |get |set |\*)*(\w+)\([^)]*\) \{/gm)].map((m) => m[0].trim().split('(')[0]); assert.deepEqual(said.filter((x, k) => said.indexOf(x) !== k), [], `${f} ${name}`); }
});
await test('players earn achievements and open crowns over whole runs without anything going wrong', async () => {
  const S = await start(); for (let k = 0; k < 4; k++) { const run = G.newRun({ seed: `whole${k}`, map: G.MAPS[k].id, token: 1, locked: lockedIds(S.meta) }); const rand = B.dice(`whole${k}`); const see = (ev) => { S.record(run); checkFeats(S.meta, run, ev, { open: S.isOpen, when: 'x' }); const got = checkCrowns(S.meta, run, ev); run.locked = run.locked.filter((id) => !got.includes(id)); }; M.welcome(run); B.play(run, 'casual', rand, see); }
  assert.ok(earned(S.meta) >= 12 && S.meta.tiles.length > 8 && S.meta.bosses.length > 3, `${earned(S.meta)} ${S.meta.tiles.length} ${S.meta.bosses.length}`);
});

for (const line of bad) console.log(`FAILED  ${line}`);
console.log(`${good} of ${good + bad.length} tests passed`);
process.exit(bad.length ? 1 : 0);
