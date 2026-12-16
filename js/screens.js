// Every sheet and full-color screen outside the board and the shop.
import * as E from './engine.js';
import { blockCanvas, mapCanvas, patternCanvas } from './art.js';
import {
  BOOSTER, BOSSES, COLORS, EFFECT, FINAL_BOSS, LAST_STAGE, PATTERNS, POWER, POWERS, TIERS, TILE, TILES, TOKENS,
  levelName, tokenRules,
} from './content.js';
import { icon, sticker, tokenArt } from './icons.js';
import { MAPS } from './maps.js';
import { SHAPES } from './shapes.js';
import { buzz, sound } from './sound.js';
import { dailyText, eraseAll, isOpen, loadRun, meta, saveMeta, today, topToken } from './store.js';
import { $, $$, bump, chip, closeCover, closeSheet, coverOpen, fmt, fmtBoost, middle, move, openCover, openSheet, plural, toast, words } from './ui.js';

const when = (run) => levelName(run.stage, run.round);

// ================================================================ from the title

export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** What the title screen should offer right now. */
export function titleState() {
  const run = loadRun('run');
  const daily = loadRun('daily');
  const date = today();
  const done = meta.daily[date];
  const going = daily?.daily === date;
  const note = going ? `At ${when(daily)}` : !done ? 'New!' : done.won ? 'Won!' : `Got to ${when(done)}`;
  return { run, date, done: going ? null : done, going, note, installed: isInstalled(), level: run && when(run) };
}

function confirm(title, text, yes, then, back = () => {}) {
  openSheet(title, `<p class="lead">${text}</p><div class="duo"><button class="candy blue" data-do="no"><span>Go back</span></button><button class="candy red" data-do="yes"><span>${yes}</span></button></div>`, {
    onDismiss: back,
    actions: { no: () => { closeSheet(); back(); }, yes: () => { closeSheet(); then(); } },
  });
}

export function dailyDone(app, date, result) {
  openSheet('Daily done', `<p class="lead">${result.won ? 'You beat the Block King!' : `You got to level ${when(result)}.`} Your best pop was <b>${fmt(result.best)}</b>.<br>A new one starts at midnight.</p>
    <button class="candy go" data-do="share">${icon('share')}<span>Share</span></button>`, { onDismiss: () => {}, actions: { share: () => share(dailyText(date, result)) } });
}

async function share(text) {
  const full = `${text}\n${location.origin}${location.pathname}`;
  try {
    if (navigator.share) await navigator.share({ text: full });
    else { await navigator.clipboard.writeText(full); toast('Copied! Paste it anywhere.'); }
  } catch (err) {
    if (err.name !== 'AbortError') toast('Sharing did not work here.');
  }
}

export function install(app) {
  if (app.installPrompt) {
    app.installPrompt.prompt();
    app.installPrompt = null;
    return;
  }
  const steps = isApple()
    ? ['Tap <b>Share</b>, the square with an arrow. If you don’t see it, tap <b>•••</b> first.', 'Scroll down and tap <b>Add to Home Screen</b>.', 'Leave <b>Open as Web App</b> on if you see it, then tap <b>Add</b>.', 'Open it from its icon. Runs you start there are saved apart from the ones in Safari.']
    : /Android/.test(navigator.userAgent)
      ? ['Tap <b>⋮</b> at the top right of Chrome.', 'Tap <b>Add to Home screen</b>, then <b>Install</b>.', 'Popcade opens full screen from its icon.']
      : ['Open this page on your phone.', 'On iPhone use Safari’s <b>Share</b> menu. On Android use Chrome’s <b>⋮</b> menu.', 'Choose <b>Add to Home Screen</b>.'];
  openSheet('Get the app', `<p class="lead">Play full screen, even offline.</p><ol class="steps">${steps.map((s) => `<li><span>${s}</span></li>`).join('')}</ol><button class="candy go" data-do="ok"><span>Got it</span></button>`, { onDismiss: () => {}, actions: { ok: closeSheet } });
}

// ================================================================ a new run

const tokenOf = (n) => TOKENS[n - 1];
/** The rules of token `n`, as a row of little labels. The newest one stands out. */
const pills = (n) => tokenRules(n).map((rule) => `<i class="${rule === tokenOf(n).rule ? 'new' : ''}">${rule}</i>`).join('');

/** Every run starts here: choose a map, then a token. Each map opens its tokens one by one. */
export function setup(app) {
  const old = loadRun('run');
  let k = Math.max(0, MAPS.findIndex((map) => map.id === meta.last?.map && isOpen(map)));
  let want = meta.last?.difficulty || 1;   // the token chosen last: every map shows it, or the hardest one it has open
  let token = 1;
  const locked = (n) => n > topToken(MAPS[k].id);
  /** Why this can't be played yet, or nothing. */
  const blocked = () => (!isOpen(MAPS[k]) ? `${MAPS[k].unlock.text} to open this map.` : locked(token) ? `Win with the ${tokenOf(token - 1).name} on ${MAPS[k].name} to open this one.` : '');

  const cover = openCover('setup', `
    <header class="head"><button class="candy blue knob" data-do="back" aria-label="Back">${icon('back')}</button><h2 class="fat">New run</h2></header>
    <div class="carousel"><button class="candy knob" data-do="turn" data-arg="-1" aria-label="Previous map">${icon('left')}</button><div class="mapbox"></div><button class="candy knob" data-do="turn" data-arg="1" aria-label="Next map">${icon('right')}</button></div>
    <div class="dots">${MAPS.map((map) => `<i class="${isOpen(map) ? '' : 'shut'}"></i>`).join('')}</div>
    <div class="tokens">${TOKENS.map(({ n }) => `<button data-do="token" data-arg="${n}" data-quiet>${tokenArt(n)}${icon('lock')}</button>`).join('')}</div>
    <div class="rules"></div>
    <button class="candy go big" data-do="go" data-quiet><span>Start</span></button>
    <p class="fine">${old ? `This replaces your run at level ${when(old)}.` : 'Win a run to open the next token on that map.'}</p>`, {
    back: () => { closeCover(); app.title.enter(false); },
    turn: (dir) => turn(Number(dir)),
    token: (n, node) => {
      token = want = Number(n);
      sound.flip(token % 4);
      buzz.go(6);
      paintToken();
      flip(node);
    },
    go: () => {
      const why = blocked();
      if (why) { sound.deny(); buzz.go([20, 30, 20]); toast(why); return; }
      meta.last = { map: MAPS[k].id, difficulty: token };
      sound.level();
      app.start(meta.last);
    },
  });
  const box = $('.mapbox', cover);

  const card = () => {
    const map = MAPS[k];
    const open = isOpen(map);
    const won = meta.won[map.id];
    const node = document.createElement('div');
    node.className = `map ${open ? '' : 'locked'}`;
    node.style.cssText = `--a:${map.back[0]};--b:${map.back[1]}`;
    node.innerHTML = `<div class="face"><span class="art"></span><h3 class="fat">${map.name}</h3>${won ? `<span class="won" aria-label="Won with the ${tokenOf(won).name}">${tokenArt(won)}</span>` : ''}${open ? '' : icon('lock')}</div><p>${open ? words(map.text) : `${map.unlock.text} to open this map.`}</p>`;
    return node;
  };
  const paint = (dir = 0) => {
    const was = box.lastElementChild;
    const now = card();
    box.append(now);
    const art = $('.art', now);
    art.append(mapCanvas(MAPS[k], art.clientWidth, art.clientHeight));
    if (dir && was) {
      move(now, [{ transform: `translateX(${dir * 115}%) rotate(${dir * 12}deg)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.3, 1.35, .5, 1)' });
      move(art.firstChild, [{ transform: 'scale(.6)' }, { transform: 'none' }], { duration: 420, delay: 70, fill: 'backwards' });
      move(was, [{ transform: was.style.transform || 'none', opacity: 1 }, { transform: `translateX(${-dir * 115}%) rotate(${-dir * 12}deg)`, opacity: 0 }], { duration: 240, easing: 'ease-in', fill: 'forwards' }).onfinish = () => was.remove();
    } else was?.remove();
    $$('.dots i', cover).forEach((dot, i) => dot.classList.toggle('on', i === k));
    const before = token;
    token = Math.min(want, topToken(MAPS[k].id));
    paintToken();
    if (dir && token !== before) flip($('.tokens .on', cover));
  };
  /** The chosen token spins, and its rules pop in. */
  const flip = (node) => {
    move($('.token', node), [{ transform: 'none' }, { transform: 'translateY(-12px) rotateY(180deg)', offset: 0.45 }, { transform: 'rotateY(360deg)' }], { duration: 420, easing: 'ease-out' });
    $$('.rules i', cover).forEach((pill, i) => move(pill, [{ transform: 'scale(0)' }, { transform: 'none' }], { duration: 260, delay: i * 35, fill: 'backwards' }));
  };
  const paintToken = () => {
    for (const b of $$('.tokens button', cover)) {
      const n = Number(b.dataset.arg);
      b.classList.toggle('on', n === token);
      b.classList.toggle('locked', locked(n));
      b.setAttribute('aria-label', `${tokenOf(n).name}${locked(n) ? ', locked' : ''}`);
    }
    const { name, rule, text: normal } = tokenOf(token);
    $('.rules', cover).innerHTML = `${tokenArt(token)}<div><h3>${name}</h3><p>${locked(token) ? `<i class="new">${rule}</i><span>Win with the ${tokenOf(token - 1).name} on ${MAPS[k].name} to open it.</span>` : pills(token) || normal}</p></div>`;
    paintStart();
  };
  const paintStart = () => $('[data-do="go"]', cover).classList.toggle('off', !!blocked());
  const turn = (dir) => { k = (k + dir + MAPS.length) % MAPS.length; buzz.go(6); paint(dir); };

  // The card follows a finger, and goes when it is pulled far enough.
  let from = null;
  box.addEventListener('pointerdown', (e) => { from = e.clientX; box.setPointerCapture(e.pointerId); });
  box.addEventListener('pointermove', (e) => { if (from !== null) box.lastElementChild.style.transform = `translateX(${e.clientX - from}px) rotate(${(e.clientX - from) * 0.04}deg)`; });
  const letGo = (e) => {
    if (from === null) return;
    const far = e.type === 'pointerup' ? e.clientX - from : 0;
    from = null;
    if (Math.abs(far) > 36) { sound.back(); turn(far < 0 ? 1 : -1); return; }
    const node = box.lastElementChild;
    move(node, [{ transform: node.style.transform || 'none' }, { transform: 'none' }], { duration: 300 });
    node.style.transform = '';
  };
  box.addEventListener('pointerup', letGo);
  box.addEventListener('pointercancel', letGo);
  paint();
}

// ================================================================ before a level

export function stageIntro(app) {
  const { run } = app;
  const stop = (r) => `<div class="stop ${r === 0 ? 'now' : ''}" style="--i:${r}"><b class="fat">${levelName(run.stage, r)}</b><span class="pic">${r < 2 ? icon('star') : sticker(run.boss.id)}</span><small>Goal</small><strong>${fmt(E.goalOf(run, r))}</strong></div>`;
  openCover('stage', `
    <h2 class="fat headline">Stage ${run.stage}</h2>
    <p class="say">${tokenArt(run.difficulty)} ${run.daily ? 'Daily run' : run.stage <= LAST_STAGE ? `${run.stage} of ${LAST_STAGE}` : 'Endless'} · ${E.mapOf(run).name}</p>
    <div class="path">${stop(0)}${stop(1)}${stop(2)}</div>
    <div class="told"><span>The boss is <b class="k-g">${E.bossName(run.boss)}</b>.<br>${E.bossLines(run).join(' ')}</span></div>
    <button class="candy go big" data-do="go"><span>Let’s go!</span></button>`, { go: () => app.begin() });
  for (let i = 0; i < 3; i++) setTimeout(() => { if (coverOpen()) sound.flip(i); }, 260 + i * 130);
}

export function bossIntro(app) {
  const { run } = app;
  const cover = openCover('sour', `
    <h2 class="fat headline">Boss level ${when(run)}</h2><span class="boss">${sticker(run.boss.id)}</span>
    <h2 class="fat bossname">${E.bossName(run.boss)}</h2><p class="say">${E.bossLines(run).join(' ')}</p><p class="say">Goal: <b>${fmt(run.level.goal)}</b></p>
    <button class="candy red big" data-do="go"><span>Let’s go!</span></button>`, { go: () => app.begin() }, 0.14);
  sound.boss();
  setTimeout(() => {
    const node = $('.boss', cover);
    if (!coverOpen() || !node) return;
    const [x, y] = middle(node);
    app.fx.cubes(x, y + 60, 46, 2, 16, 1.5);
    app.fx.ring(x, y + 50, 40, 210, { width: 18 });
    sound.splat();
    sound.land();
    buzz.go([50, 30, 30]);
  }, 660);
}

// ================================================================ after a level

/** The goal is met: get paid, or play on for twice the score. Sits under the board, so it stays in view. */
export function hitChoice(app) {
  const { level } = app.run;
  const spare = level.trayMax - level.trayNo;
  app.play.choose(`<h2 class="fat">Goal reached!</h2><div class="duo">
    <button class="candy go stack" data-do="cash"><span>Cash in</span><small>${spare ? `${plural(spare, 'tray')} left: +${plural(spare, 'coin')}` : 'On to the shop'}</small></button>
    <button class="candy stack" data-do="more"><span>Double it</span><small>Reach ${fmt(level.goal * 2)}, win a booster</small></button></div>`);
}

export function cleared(app) {
  const { run } = app;
  const { lines, total, superpop, score, goal } = run.payout;
  const coinsOf = (l) => (l.booster ? `${BOOSTER[l.booster].name}<i class="prize">${chip(l.booster, 'round')}</i>` : `+${l.n} ${icon('coin')}`);
  const rows = lines.filter((l) => l.n || l.booster);
  openCover(superpop ? 'win super' : 'win', `
    <h2 class="fat headline">${superpop ? 'Superpop!' : 'Level clear!'}</h2>
    <p class="say">${fmt(score)} of ${fmt(goal)}${superpop ? ', doubled!' : ''}</p>
    <div class="pays">${rows.map((l, i) => `<div style="--d:${0.35 + i * 0.16}s"><span>${l.label}</span><b>${coinsOf(l)}</b></div>`).join('')}<div class="total" style="--d:${0.45 + rows.length * 0.16}s"><span>Coins</span><b>+${total} ${icon('coin')}</b></div></div>
    <button class="candy go big" data-do="shop"><span>Shop</span></button>`, { shop: () => app.collect() }, 0.3);
  rows.forEach((l, i) => setTimeout(() => { if (coverOpen()) sound[l.booster ? 'level' : 'coin'](); }, 350 + i * 160));
  app.fx.confetti(superpop ? 120 : 60);
}

// ================================================================ the end of a run

function results(run) {
  const { stats: s, before = {} } = run;
  const box = (value, label, record) => `<div class="${record ? 'record' : ''}"><b>${value}</b><small>${record ? 'New best!' : label}</small></div>`;
  return `<div class="stats">
      ${box(when(run), 'Level', run.stage > 1 && run.stage > (before.stage || 0))}
      ${box(fmt(s.best), 'Best pop', s.best > 0 && before.clear > 0 && s.best > before.clear)}
      ${box(fmt(s.lines), 'Lines')}
      ${box(s.superpops, s.superpops === 1 ? 'Superpop' : 'Superpops')}
    </div>
    ${run.tiles.length ? `<div class="lineup">${run.tiles.map((t) => chip(t.id, `t${TILE[t.id].tier}`)).join('')}</div>` : ''}`;
}

export function over(app) {
  const { run } = app;
  const { score, goal } = run.level;
  openCover('sour', `
    <h2 class="fat headline">Out of trays!</h2><p class="say">You scored ${fmt(score)} of ${fmt(goal)} at level ${when(run)}.</p>${results(run)}
    <div class="acts"><button class="candy blue" data-do="title"><span>Title</span></button>${run.daily
    ? `<button class="candy go" data-do="share">${icon('share')}<span>Share</span></button>`
    : '<button class="candy go" data-do="again"><span>New run</span></button>'}</div>`, {
    title: () => app.quit(),
    again: () => app.quit(() => setup(app)),
    share: () => share(dailyText(run.daily, meta.daily[run.daily])),
  }, 0.14);
}

export function victory(app) {
  const { run } = app;
  const next = run.opened ? `You can play ${E.mapOf(run).name} with the ${tokenOf(run.opened).name} now!` : '';
  openCover('win super final', `
    <h2 class="fat headline">You win!</h2><span class="boss beaten">${sticker('king')}</span>
    <p class="say">The Block King is beaten. ${next}</p>${results(run)}
    <div class="acts"><button class="candy blue" data-do="finish"><span>Finish</span></button><button class="candy go" data-do="more"><span>Keep going</span></button></div>
    ${run.daily ? `<button class="link" data-do="share">Share your result</button>` : ''}`, {
    finish: () => app.finish(),
    more: () => app.endless(),
    share: () => share(dailyText(run.daily, meta.daily[run.daily])),
  }, 0.3);
  app.fx.confetti(160);
  sound.goal();
}

// ================================================================ looking things up

const byKind = (a, b) => SHAPES[a.shape].size - SHAPES[b.shape].size || a.shape.localeCompare(b.shape) || a.color - b.color;
const nameOf = (p) => `${COLORS[p.color]} ${SHAPES[p.shape].name.toLowerCase()}`;

/** Your blocks, patterns and Superpowers. In the shop this is also where a block can be removed. */
export function bag(app, { back = () => app.refresh(), tab = 'blocks', again = false } = {}) {
  const { run } = app;
  const tabs = [['blocks', 'Blocks'], ['patterns', 'Patterns'], ['powers', 'Powers']];
  const body = { blocks: bagBlocks, patterns: bagPatterns, powers: bagPowers }[tab];
  const paper = openSheet('Your bag', `<div class="tabs">${tabs.map(([id, name]) => `<button data-do="tab" data-arg="${id}" aria-pressed="${id === tab}">${name}</button>`).join('')}</div><div class="body"></div>`, {
    onDismiss: back, cls: `tall ${again ? 'still' : ''}`,
    actions: { tab: (id) => bag(app, { back, tab: id, again: true }), look: (id, b) => look(Number(id), b), remove: (id, b) => remove(Number(id), b) },
  });
  const box = $('.body', paper);
  body(app, box);

  const inShop = run.phase === 'shop' && !run.pack;
  function look(id, node) {
    const p = E.pieceOf(run, id);
    for (const n of $$('.on', box)) n.classList.remove('on');
    node.classList.add('on');
    const cost = inShop && E.smashPrice(run);
    $('.foot', box).innerHTML = `<p><b>${nameOf(p)}${p.effect ? `, ${EFFECT[p.effect].name}` : ''}</b>${p.effect ? words(EFFECT[p.effect].text) : 'No effect.'}</p>${inShop ? `<button class="candy red small ${run.coins < cost ? 'off' : ''}" data-do="remove" data-arg="${id}" data-quiet><span>Remove</span><span>${cost}</span>${icon('coin')}</button>` : ''}`;
  }
  function remove(id, button) {
    const node = $('.on', box);
    const color = E.pieceOf(run, id)?.color;
    const result = E.smash(run, id);
    if (result !== 'ok') {
      sound.deny();
      move(button, [0, -7, 6, -4, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 280, easing: 'linear' });
      if (result !== 'no') toast(result === 'small' ? 'Your bag can’t go below 12 blocks.' : 'Not enough coins.');
      return;
    }
    const [x, y] = middle(node);
    app.fx.cubes(x, y, 44, color, 12, 1.2);
    app.fx.ring(x, y, 12, 80);
    sound.splat();
    buzz.go([15, 20, 30]);
    app.save();
    const { scrollTop } = $('.scroll', box);
    bag(app, { back, tab, again: true });
    $('#sheet .scroll').scrollTop = scrollTop;
  }
}

function bagBlocks(app, box) {
  const { run } = app;
  const playing = run.phase === 'play' || run.phase === 'hit';
  const left = new Set(playing ? run.level.deck : run.bag.map((p) => p.id));
  box.innerHTML = `<p class="lead">${playing ? `${left.size} of ${run.bag.length} still to come. Faded ones are out, and come back when the bag is empty.` : `${plural(run.bag.length, 'block')}, shuffled before every level.${run.phase === 'shop' ? ' Fewer blocks means your best ones come around more often.' : ''}`}</p><div class="scroll blocks"></div><div class="foot"><p>Tap a block to see what it does.</p></div>`;
  const grid = $('.blocks', box);
  for (const p of [...run.bag].sort(byKind)) {
    const b = document.createElement('button');
    b.dataset.do = 'look';
    b.dataset.arg = p.id;
    b.className = left.has(p.id) ? '' : 'out';
    b.setAttribute('aria-label', `${nameOf(p)}${p.effect ? `, ${EFFECT[p.effect].name}` : ''}`);
    b.append(blockCanvas(p, 52, 3));
    grid.append(b);
  }
}

function bagPatterns(app, box) {
  const { run } = app;
  box.innerHTML = `<p class="lead">The more lines you pop at once, the better you start. Pattern Packs raise these for good.</p><div class="scroll">${PATTERNS.map((p) => {
    const v = E.patternValue(run, p.id);
    return `<div class="pat"><span class="pic" data-id="${p.id}"></span><span><b>${p.name}</b><small>${p.hint}</small></span><i>Level ${run.patterns[p.id]}</i><span class="eq"><b class="p">${fmt(v.points)}</b><b class="b">${fmtBoost(v.boost)}</b></span></div>`;
  }).join('')}</div>`;
  for (const pic of $$('.pic', box)) pic.append(patternCanvas(pic.dataset.id, 44));
}

function bagPowers(app, box) {
  const { run } = app;
  const mine = POWERS.filter((p) => run.powers[p.id]);
  box.innerHTML = mine.length
    ? `<p class="lead">Superpowers last the whole run.</p><div class="scroll">${mine.map((p) => `<div class="pat power"><span class="pic">${sticker(p.id)}</span><span><b>${p.name}${run.powers[p.id] > 1 ? ` ×${run.powers[p.id]}` : ''}</b><small>${words(POWER[p.id].text)}</small></span></div>`).join('')}</div>`
    : `<div class="empty"><span class="pic">${sticker('turbo')}</span><p>No Superpowers yet.<br>The shop has a new one in every stage.</p></div>`;
}

/** A tile, while playing. The shop shows the same things in its own panel. */
export function tileSheet(app, uid, again = false) {
  const { run } = app;
  const tile = run.tiles.find((t) => t.uid === uid);
  if (!tile) return;
  const def = TILE[tile.id];
  const at = run.tiles.indexOf(tile);
  const shift = (dir) => { if (E.moveTile(run, uid, Number(dir))) { app.save(); app.play.paintShelf(); tileSheet(app, uid, true); } };
  openSheet(def.name, `<div class="hero">${chip(tile.id, `t${def.tier}`)}<span class="kind t${def.tier}">${TIERS[def.tier]} tile</span></div><p class="big">${words(E.tileText(tile, run))}</p>
    ${tile.lent ? '<p class="lead">Snatcher has it. You get it back after this level.</p>' : ''}
    ${run.tiles.length > 1 ? `<div class="shift"><button class="candy knob ${at ? '' : 'off'}" data-do="shift" data-arg="-1" aria-label="Move left">${icon('left')}</button><p>Tiles work from left to right. Drag them on the shelf to change the order.</p><button class="candy knob ${at < run.tiles.length - 1 ? '' : 'off'}" data-do="shift" data-arg="1" aria-label="Move right">${icon('right')}</button></div>` : ''}`, {
    onDismiss: () => app.refresh(), cls: again ? 'still' : '', actions: { shift },
  });
}

export function boosterSheet(app, i) {
  const { run } = app;
  const def = BOOSTER[run.boosters[i]];
  if (!def) return;
  const usable = E.canUse(run, i);
  openSheet(def.name, `<div class="hero">${chip(def.id, 'round')}<span class="kind">Booster, one use</span></div><p class="big">${words(def.text)}</p>
    <button class="candy go ${usable ? '' : 'off'}" data-do="use" data-quiet><span>Use it</span></button>`, {
    onDismiss: () => app.refresh(),
    actions: { use: () => { if (!usable) { sound.deny(); toast('You can’t use this right now.'); return; } closeSheet(); app.play.useOrAim(i); } },
  });
}

// ================================================================ menus

export function menu(app) {
  const back = () => { closeSheet(); app.refresh(); };
  const again = () => menu(app);
  const { run } = app;
  const map = E.mapOf(run);
  openSheet('Paused', `
    <div class="rules">${tokenArt(run.difficulty)}<div><h3>${map.name}<small>${tokenOf(run.difficulty).name}</small></h3><span>${words(map.text)}</span>${pills(run.difficulty) ? `<p>${pills(run.difficulty)}</p>` : ''}</div></div>
    <button class="candy go" data-do="back"><span>Keep playing</span></button>
    <div class="duo"><button class="candy blue stack" data-do="bag">${icon('bag')}<span>Your bag</span></button><button class="candy blue stack" data-do="help">${icon('help')}<span>How to play</span></button></div>
    <div class="duo"><button class="candy blue stack" data-do="settings">${icon('gear')}<span>Settings</span></button><button class="candy blue stack" data-do="quit">${icon('check')}<span>Save and quit</span></button></div>
    <button class="link" data-do="drop">Give up this run</button>`, {
    onDismiss: () => app.refresh(),
    actions: {
      back,
      bag: () => bag(app, { back: again }),
      help: () => help(again),
      settings: () => settings(app, again),
      quit: () => app.quit(),
      drop: () => confirm('Give up?', 'You can’t continue this run afterwards. Your records and stickers stay.', 'Give up', () => app.giveUp(), again),
    },
  });
}

export function settings(app, back = () => {}) {
  const rows = [
    ['sound', 'Sound'], ...(navigator.vibrate ? [['buzz', 'Vibration']] : []),
    ['fast', 'Fast scoring'], ['calm', 'Less motion'],
  ];
  openSheet('Settings', `
    <div class="opts">${rows.map(([key, name]) => `<button role="switch" aria-checked="${!!meta.settings[key]}" data-do="flip" data-arg="${key}"><span>${name}</span><i class="switch"></i></button>`).join('')}</div>
    <div class="stats"><div><b>${fmt(meta.best.clear)}</b><small>Best pop</small></div><div><b>${meta.best.stage || 1}</b><small>Best stage</small></div><div><b>${fmt(meta.runs)}</b><small>Runs</small></div><div><b>${fmt(meta.wins)}</b><small>Wins</small></div></div>
    <button class="link" data-do="erase">Erase everything</button>`, {
    onDismiss: back,
    actions: {
      flip: (key, node) => {
        meta.settings[key] = !meta.settings[key];
        node.setAttribute('aria-checked', meta.settings[key]);
        saveMeta();
        app.applySettings();
        if (key === 'buzz') buzz.go(20);
        if (key === 'sound') sound.level();
      },
      erase: () => confirm('Erase all?', 'This deletes your runs, records, maps, tokens and stickers from this phone. It can’t be undone.', 'Erase', () => { eraseAll(); location.reload(); }, () => settings(app, back)),
    },
  });
}

export function book() {
  const have = TILES.filter((t) => meta.tiles.includes(t.id)).length;
  const bosses = [...BOSSES, FINAL_BOSS];
  const beaten = bosses.filter((b) => meta.bosses.includes(b.id)).length;
  const blank = '<span class="tile blank">?</span>';
  const paper = openSheet('Stickers', `<div class="scroll book">
    ${TIERS.map((name, tier) => {
    const list = TILES.filter((t) => t.tier === tier);
    return `<h3>${name} tiles<small>${list.filter((t) => meta.tiles.includes(t.id)).length} of ${list.length}</small></h3><div class="wall">${list.map((t) => (meta.tiles.includes(t.id) ? `<button data-tile="${t.id}" aria-label="${t.name}">${chip(t.id, `t${t.tier}`)}</button>` : blank)).join('')}</div>`;
  }).join('')}
    <h3>Bosses beaten<small>${beaten} of ${bosses.length}</small></h3><div class="wall four">${bosses.map((b) => (meta.bosses.includes(b.id) ? `<button data-boss="${b.id}" aria-label="${b.name}">${sticker(b.id)}</button>` : blank)).join('')}</div>
    </div><div class="foot"></div>`, { onDismiss: () => {}, cls: 'tall' });

  // What the chosen sticker does stands below, until something else is pressed.
  let chosen = null;
  const choose = (node) => {
    chosen?.classList.remove('on');
    chosen = node === chosen ? null : node;
    if (!chosen) {
      $('.foot', paper).innerHTML = `<p class="lead">${have || beaten ? `You have ${have + beaten} of ${TILES.length + bosses.length}. Tap one to read about it.` : 'Buy tiles and beat bosses to fill this book.'}</p>`;
      return;
    }
    chosen.classList.add('on');
    bump(chosen, 1.2);
    sound.tap();
    const { tile, boss } = chosen.dataset;
    const d = tile ? TILE[tile] : bosses.find((b) => b.id === boss);
    $('.foot', paper).innerHTML = `<p><b>${d.name}<span class="kind ${tile ? `t${d.tier}` : ''}">${tile ? TIERS[d.tier] : 'Boss'}</span></b>${words(tile ? d.text({ n: d.n ?? 0 }) : d.book || d.text)}</p>`;
  };
  paper.addEventListener('click', (e) => { if (!e.target.closest('.foot')) choose(e.target.closest('.wall button')); });
  choose(null);
}

export function help(back = () => {}) {
  const parts = [
    ['single', 'Pop lines', 'Drag all three blocks from your tray onto the board to get the next tray. Fill a whole row or column and it pops.'],
    ['eq', 'Points × Boost', 'Every pop scores <b class="k-p">Points</b> × <b class="k-b">Boost</b>. Points come from the squares. Boost comes from popping many lines at once, so four together beat four apart by a mile.'],
    ['lamps', 'Combos', 'Pop again within three blocks to grow your combo. Every step adds <b class="k-b">Boost</b>.'],
    ['swap', 'Swaps', 'Tap Swap, then the block you want to trade for a new one. If nothing fits, skip to the next tray.'],
    ['hammer', 'Boosters', 'The round slots beside your tiles hold boosters. Each one works once: tap it when you need it. Find more in Booster Packs.'],
    ['doubleup', 'Goals', 'Reach the goal before your trays run out. Then cash in, with 1 coin for every unused tray, or keep going: double the goal is a Superpop and wins a booster. Your run is safe either way.'],
    ['magnet', 'The shop', 'Tiles do something on every pop, from left to right. The Superpower lasts the whole run. Packs let you pick a new block, an effect, a pattern to level up or a booster.'],
    ['slimeball', 'Bosses', 'The third level of every stage is a boss with a trick up its sleeve. Beat the Block King in stage 7 to win the run.'],
    ['token', 'Maps and tokens', 'Every run starts with a map and a token. Maps are boards with their own shape and rules, and more of them open as you get further. Each token makes the game harder. Every map starts with only the White Token: win a run with the hardest token you have on a map to open the next one there.'],
  ];
  const paper = openSheet('How to play', `<div class="scroll">${parts.map(([art, name, text]) => `<section class="tip"><span class="pic" data-art="${art}"></span><span><h3>${name}</h3><p>${text}</p></span></section>`).join('')}</div><button class="candy go" data-do="ok"><span>Got it</span></button>`, { onDismiss: back, cls: 'tall', actions: { ok: () => { closeSheet(); back(); } } });
  const art = {
    single: () => patternCanvas('single', 54),
    eq: () => '<span class="eq"><b class="p">40</b><b class="b">5</b></span>',
    lamps: () => '<span class="lamps"><i class="on"></i><i class="on"></i><i></i></span>',
    swap: () => icon('swap'),
    token: () => tokenArt(3),
  };
  for (const node of $$('[data-art]', paper)) {
    const id = node.dataset.art;
    const got = art[id] ? art[id]() : id === 'slimeball' ? sticker(id) : chip(id, BOOSTER[id] ? 'round' : 't2');
    if (typeof got === 'string') node.innerHTML = got; else node.append(got);
  }
}
