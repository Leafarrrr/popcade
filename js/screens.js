// Every menu, sheet and full screen outside the board itself.
import * as E from './engine.js';
import { letterTile, shapeCanvas } from './art.js';
import {
  COLORS, CRATE, DAYS, GLAZE, GLAZES, LAST_DAY, PATTERN, PATTERNS, PERK, SLOTS, SUPPLY, TIERS, TOOL, TOOLS,
  WORKSHOPS, YEARS, heatFact, targetFor,
} from './content.js';
import { icon } from './icons.js';
import { SHAPES } from './shapes.js';
import { buzz, sound } from './sound.js';
import { dailyText, eraseAll, isOpen, loadRun, meta, saveMeta, today } from './store.js';
import {
  $, $$, closeSheet, coins, deg, fillShelf, fmt, fmtFire, openSheet, patronTile, perkTile, supplyTile, toast,
  toolTile, ui, wire, words,
} from './ui.js';

const screen = $('#screen');

function full(cls, html) {
  closeSheet();
  $('#play').hidden = true;
  screen.hidden = false;
  screen.className = cls;
  screen.innerHTML = html;
  return screen;
}

const when = (run) => `${DAYS[(run.day - 1) % 7]}, ${SLOTS[run.slot].toLowerCase()}`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// ================================================================ title

const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function title(app) {
  const run = loadRun('run');
  const daily = loadRun('daily');
  const date = today();
  const done = meta.daily[date];
  const going = daily?.daily === date;
  let dailyNote = 'Same kiln for everyone, one try a day';
  if (going) dailyNote = `Continue on ${when(daily)}`;
  else if (done) dailyNote = done.won ? 'Festival finished' : `Reached ${DAYS[(done.day - 1) % 7]}`;
  const root = full('title', `
    <div class="logo" aria-label="Overkiln"></div>
    <p class="tag">Fill lines, fire the kiln, and build a workshop that breaks the thermometer.</p>
    <div class="menu">
      ${run ? `<button class="btn stack" data-do="resume">Continue<small>${when(run)}</small></button>` : ''}
      <button class="btn ${run ? 'white' : ''}" data-do="setup">New run</button>
      <button class="btn dark stack" data-do="daily">Daily run<small>${dailyNote}</small></button>
    </div>
    <div class="links">
      <button data-do="wall"><span class="tile t0">${icon('wall')}</span>Tile wall</button>
      <button data-do="help"><span class="tile t1">${icon('help')}</span>How to play</button>
      <button data-do="settings"><span class="tile t2">${icon('gear')}</span>Settings</button>
    </div>
    ${isInstalled() ? '' : '<div class="install"><p>Put Overkiln on your home screen to play full screen and offline.</p><button class="btn small" data-do="install">Add it</button></div>'}`);

  const logo = $('.logo', root);
  const box = Math.min(innerWidth * 0.19, 92, innerHeight * 0.115);
  [...'OVERKILN'].forEach((ch, i) => {
    const b = document.createElement('button');
    b.tabIndex = -1;
    b.style.animationDelay = `${i * 70}ms`;
    b.append(letterTile(ch, [0, 2, 1, 3, 1, 3, 0, 2][i], box));
    b.onclick = () => {
      sound.unlock();
      sound.tile(i);
      buzz.go(6);
      b.animate([{ transform: 'none' }, { transform: 'translateY(-10px) rotate(-6deg)' }, { transform: 'rotate(4deg)' }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
    };
    logo.append(b);
  });

  wire(root, {
    resume: () => app.resume('run'),
    setup: () => setup(app),
    daily: () => (done && !going ? dailyDone(app, date, done) : app.startDaily(date)),
    wall: () => wall(app),
    help: () => help(app),
    settings: () => settings(app),
    install: () => install(app),
  });
}

function dailyDone(app, date, result) {
  const sheet = openSheet(`
    <h2>Today’s kiln is done</h2>
    <p class="lead">${result.won ? 'You finished the festival.' : `You reached ${DAYS[(result.day - 1) % 7]}, ${SLOTS[result.slot].toLowerCase()}.`} Best clear: ${deg(result.best)}. A new one starts at midnight.</p>
    <div class="row"><button class="btn white" data-do="close">Close</button><button class="btn" data-do="share">Share</button></div>`, { dismiss: () => {} });
  wire(sheet, { close: closeSheet, share: () => share(dailyText(date, result)) });
}

async function share(text) {
  const full = `${text}\n${location.origin}${location.pathname}`;
  try {
    if (navigator.share) await navigator.share({ text: full });
    else { await navigator.clipboard.writeText(full); toast('Copied. Paste it anywhere.'); }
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
      ? ['Tap <b>⋮</b> at the top right of Chrome.', 'Tap <b>Add to Home screen</b>, then <b>Install</b>.', 'Overkiln opens full screen from its icon.']
      : ['Open this page on your phone.', 'On iPhone use Safari’s <b>Share</b> menu. On Android use Chrome’s <b>⋮</b> menu.', 'Choose <b>Add to Home Screen</b>.'];
  const sheet = openSheet(`<h2>Add to home screen</h2><ol class="steps">${steps.map((s) => `<li><span>${s}</span></li>`).join('')}</ol><button class="btn wide" data-do="close">Got it</button>`, { dismiss: () => {} });
  wire(sheet, { close: closeSheet });
}

// ================================================================ new run

export function setup(app) {
  const pickOf = { shop: 'corner', year: 1 };
  const old = loadRun('run');
  const root = full('setup', `
    <div class="head"><button class="round" data-do="back" aria-label="Back">${ui('back')}</button><h1>New run</h1></div>
    <div class="scroll">
      <h2 class="section">Workshop</h2>
      <div class="shops"></div>
      <h2 class="section">Festival year</h2>
      <div class="years">${YEARS.map((y) => `<button data-do="year" data-arg="${y.n}" ${y.n > meta.year ? 'disabled' : ''} aria-label="Year ${y.n}">${y.n > meta.year ? ui('lock') : y.n}</button>`).join('')}</div>
      <p class="lead" id="yearText" style="margin-top:10px"></p>
    </div>
    <div class="dock"><button class="btn stack" data-do="go">Start the week${old ? `<small>Replaces your run on ${when(old)}</small>` : ''}</button></div>`);

  const draw = () => {
    const list = $('.shops', root);
    list.innerHTML = '';
    for (const shop of WORKSHOPS) {
      const open = isOpen(shop);
      const b = document.createElement('button');
      b.className = `shop ${shop.id === pickOf.shop ? 'on' : ''} ${open ? '' : 'locked'}`;
      b.dataset.do = 'shop';
      b.dataset.arg = shop.id;
      if (open) {
        const [a, c] = shop.colors || [0, 1];
        const sample = { corner: 'c1', long: 'r23', twotone: 't1', pebble: 'v2', attic: 'l1', pawnshop: 'q2' }[shop.id];
        b.append(shapeCanvas({ shape: sample, color: shop.id === 'twotone' ? c : [a, 2, 0, 3, 1, 1][WORKSHOPS.indexOf(shop)] }, 52, 3));
      } else b.innerHTML = `<span class="tile blank" style="--s:52px">${ui('lock')}</span>`;
      b.insertAdjacentHTML('beforeend', `<span><h3>${shop.name}</h3><p>${open ? shop.text : `${shop.unlock.text} to open this workshop.`}</p></span>`);
      list.append(b);
    }
    $$('.years button', root).forEach((b) => b.classList.toggle('on', Number(b.dataset.arg) === pickOf.year));
    $('#yearText', root).textContent = YEARS[pickOf.year - 1].text;
  };
  draw();

  wire(root, {
    back: () => title(app),
    shop: (id) => {
      const shop = WORKSHOPS.find((w) => w.id === id);
      if (!isOpen(shop)) { sound.deny(); toast(`${shop.unlock.text} to open this workshop.`); return; }
      pickOf.shop = id;
      draw();
    },
    year: (n) => { pickOf.year = Number(n); draw(); },
    go: () => app.start({ workshop: pickOf.shop, year: pickOf.year }),
  });
}

// ================================================================ before a firing

export function dayPlan(app) {
  const { run } = app;
  const { patron } = run;
  const stops = SLOTS.map((name, i) => {
    let t = targetFor(run.day, i, run.year);
    if (i === 2 && patron.quirks.includes('giant')) t = Math.round(t * 1.5);
    const state = i < run.slot ? 'done' : i === run.slot ? 'now' : '';
    return `<div class="stop ${state}"><b>${name}</b><span class="deg">${i < run.slot ? 'Done' : deg(t)}</span></div>`;
  }).join('');
  const dayLine = run.day <= LAST_DAY ? `Day ${run.day} of ${LAST_DAY}` : `Day ${run.day}`;
  const sheet = openSheet(`
    <div><p class="lead">${dayLine}</p><h2>${DAYS[(run.day - 1) % 7]}</h2></div>
    <div class="plan">${stops}</div>
    <div class="guest">${patronTile(patron.id)}<span><h3>${run.slot === 2 ? E.patronName(patron) : `${E.patronName(patron)}, at dusk`}</h3><p>${E.patronLines(patron).join(' ')}</p></span></div>
    <p class="lead">${deg(run.firing.target)}: ${heatFact(run.firing.target).replace(/^./, (c) => c.toLowerCase())}</p>
    <button class="btn wide" data-do="light">Light the kiln</button>
    <div class="row"><button class="link" data-do="bag" style="flex:1">Your bag</button><button class="link" data-do="patterns" style="flex:1">Patterns</button><button class="link" data-do="quit" style="flex:1">Title</button></div>`, { center: true });
  const again = () => dayPlan(app);
  wire(sheet, { light: () => app.light(), bag: () => bag(app, again), patterns: () => patterns(app, again), quit: () => app.quit() });
}

// ================================================================ after the target

export function hitChoice(app) {
  const { run } = app;
  const f = run.firing;
  const spare = f.trayMax - f.trayNo;
  const sheet = openSheet(`
    <div><h2>Target reached</h2><p class="big">${deg(f.heat)}</p></div>
    <p>Seal the kiln now and unused trays pay a coin each. Or keep firing: reach <b>${deg(f.target * 2)}</b> before your trays run out for an <b>overkiln</b> and a free crate.</p>
    <div class="row"><button class="btn white" data-do="more">Keep firing</button><button class="btn" data-do="seal"><span>Seal</span>${spare ? coins(`+${spare}`) : ''}</button></div>`, { center: true, cls: 'mid' });
  wire(sheet, { more: () => app.overfire(), seal: () => app.seal() });
}

export function payout(app) {
  const { run } = app;
  const p = run.payout;
  const rows = p.lines.map((l, i) => `<div style="animation-delay:${i * 90}ms"><span>${l.label}</span><b>${l.crate ? 'Free crate' : coins(`+${l.n}`)}</b></div>`).join('');
  const sheet = openSheet(`
    <div><h2>${p.overkiln ? 'Overkiln!' : 'Kiln sealed'}</h2><p class="big">${deg(p.heat)}</p></div>
    <p class="lead">${heatFact(p.heat)}</p>
    <div class="bill">${rows}</div>
    <button class="btn wide" data-do="collect"><span>Collect</span>${coins(p.total)}</button>`, { center: true, cls: 'mid' });
  wire(sheet, { collect: () => { sound.buy(); app.collect(); } });
}

export function gift(app) {
  const { run } = app;
  const sheet = openSheet(`
    <div><h2>${E.patronName(run.patron)} is pleased</h2><p class="lead">Choose one gift. It lasts the whole run.</p></div>
    <div class="picks">${run.gift.map((id, i) => `<button class="pick" data-do="take" data-arg="${i}">${perkTile(id)}<span><h3>${PERK[id].name}</h3><p>${words(PERK[id].text)}</p></span></button>`).join('')}</div>`, { center: true });
  wire(sheet, { take: (i) => { sound.level(); app.takeGift(Number(i)); } });
}

// ================================================================ the market

const REASON = { poor: 'Not enough coins.', full: 'No room. Sell something first.', small: `Your bag can’t go below 12 shapes.` };

export function market(app) {
  const { run } = app;
  const m = run.market;
  const keep = screen.classList.contains('market') ? $('.scroll', screen)?.scrollTop || 0 : 0;

  const offers = m.offers.map((o, i) => {
    const def = o.kind === 'tool' ? TOOL[o.id] : SUPPLY[o.id];
    const tile = o.kind === 'tool' ? toolTile(o.id) : supplyTile(o.id);
    const tier = o.kind === 'tool' ? `<span class="tier t${def.tier}">${TIERS[def.tier]} tool</span>` : '<span class="tier">Supply, single use</span>';
    const text = o.kind === 'tool' ? def.text({ n: def.n ?? 0 }, run) : def.text;
    return `<div class="offer ${o.sold ? 'sold' : ''}">${tile}<div class="what"><h3>${def.name}</h3>${tier}<p>${words(text)}</p></div>
      <button class="btn small" data-do="buy" data-arg="${i}" ${o.sold || run.coins < o.price ? 'disabled' : ''} aria-label="Buy ${def.name} for ${o.price}">${o.sold ? 'Sold' : coins(o.price)}</button></div>`;
  }).join('');

  const crates = m.crates.map((c, i) => {
    const cost = E.crateCost(run, i);
    return `<div class="crate ${c.sold ? 'sold' : ''}"><span class="tile supply">${icon(c.id)}</span><h3>${CRATE[c.id].name}</h3><p>${CRATE[c.id].text}</p>
      <button class="btn small wide" data-do="crate" data-arg="${i}" ${c.sold || run.coins < cost ? 'disabled' : ''}>${c.sold ? 'Opened' : cost ? coins(cost) : 'Free'}</button></div>`;
  }).join('');

  // A free crate is a prize, so it goes on top where nobody can miss it.
  const sections = [
    `<div class="offers">${offers}</div>`,
    `<h2 class="section">Crates${run.freeCrates ? ' <span class="k-g">(one is free)</span>' : ''}</h2>
      <div class="crates">${crates}</div>`,
  ];
  if (run.freeCrates) sections.reverse().splice(1, 0, '<h2 class="section">For sale</h2>');
  const nextSlot = (run.slot + 1) % 3;
  const nextDay = run.slot === 2 ? run.day + 1 : run.day;
  const root = full('market', `
    <div class="head"><h1>Market</h1><span class="coins">${coins(run.coins)}</span><button class="round" data-do="menu" aria-label="Menu">${ui('menu')}</button></div>
    <div class="shelf" aria-label="Your tools and supplies"></div>
    <div class="scroll">
      ${meta.seen.market ? '' : '<p class="lead" style="margin-bottom:12px">Tools work by themselves on every clear. Tap one on your shelf to move or sell it.</p>'}
      ${sections.join('\n')}
      <div class="duo">
        <button class="btn dark small" data-do="smash"><span>Remove a shape</span>${coins(E.smashPrice(run))}</button>
        <button class="btn dark small" data-do="bag">Your bag (${run.bag.length})</button>
        <button class="btn dark small" data-do="patterns">Patterns</button>
        <button class="btn dark small" data-do="help">How to play</button>
      </div>
    </div>
    <div class="dock">
      <button class="btn white fit" data-do="reroll" ${run.coins < E.rerollPrice(run) ? 'disabled' : ''}><span>Restock</span>${coins(E.rerollPrice(run))}</button>
      <button class="btn stack" data-do="next">Next firing<small>${DAYS[(nextDay - 1) % 7]}, ${SLOTS[nextSlot].toLowerCase()}</small></button>
    </div>`);
  fillShelf($('.shelf', root), run);
  $('.scroll', root).scrollTop = keep;

  const refresh = () => { app.save(); market(app); };
  const tell = (result, good) => {
    if (result === 'ok') { good(); refresh(); } else { sound.deny(); if (REASON[result]) toast(REASON[result]); }
  };
  wire(root, {
    buy: (i) => tell(E.buy(run, Number(i)), () => { sound.buy(); buzz.go(12); meta.seen.market = true; saveMeta(); }),
    crate: (i) => {
      const result = E.openCrate(run, Number(i));
      tell(result, () => { sound.buy(); sound.smash(); });
      if (result === 'ok') crate(app);
    },
    reroll: () => tell(E.reroll(run), () => { sound.coin(); sound.deal(); }),
    smash: () => smash(app),
    bag: () => bag(app, closeSheet),
    patterns: () => patterns(app, closeSheet),
    help: () => help(app, () => market(app)),
    menu: () => menu(app),
    next: () => {
      const forgotten = run.freeCrates > 0 && m.crates.some((c) => !c.sold) && !m.warned;
      if (!forgotten) { app.leaveMarket(); return; }
      m.warned = true;
      $('.scroll', root).scrollTop = 0;
      toast('You still have a free crate to open.', { ms: 2600 });
    },
  });
}

function smash(app) {
  const { run } = app;
  const cost = E.smashPrice(run);
  let chosen = null;
  const sheet = openSheet(`
    <div><h2>Remove a shape</h2><p class="lead">A smaller bag brings your best shapes round more often. This is for good.</p></div>
    <div class="scroll"><div class="shapes"></div></div>
    <div class="row"><button class="btn white" data-do="close">Back</button><button class="btn red" data-do="go" disabled><span>Remove</span>${coins(cost)}</button></div>`, { dismiss: () => {}, cls: 'tall' });
  fillShapes($('.shapes', sheet), run.bag, { tap: (piece, node) => {
    chosen = piece;
    $$('.on', sheet).forEach((n) => n.classList.remove('on'));
    node.classList.add('on');
    $('[data-do="go"]', sheet).disabled = run.coins < cost;
    sound.pick();
  } });
  wire(sheet, {
    close: closeSheet,
    go: () => {
      const result = E.smash(run, chosen.id);
      if (result !== 'ok') { sound.deny(); toast(REASON[result] || ''); return; }
      sound.smash();
      buzz.go([15, 20, 30]);
      closeSheet();
      app.save();
      market(app);
    },
  });
}

const byKind = (a, b) => SHAPES[a.shape].size - SHAPES[b.shape].size || a.shape.localeCompare(b.shape) || a.color - b.color;

function fillShapes(node, pieces, { tap = null, drawn = null } = {}) {
  for (const piece of [...pieces].sort(byKind)) {
    const cell = document.createElement(tap ? 'button' : 'span');
    const glaze = piece.glaze ? `, ${GLAZE[piece.glaze].name}` : '';
    cell.setAttribute('aria-label', `${COLORS[piece.color]} ${SHAPES[piece.shape].name}${glaze}`);
    if (drawn?.has(piece.id)) cell.className = 'drawn';
    cell.append(shapeCanvas(piece, 70));
    if (tap) cell.onclick = () => tap(piece, cell);
    node.append(cell);
  }
}

// ---------------------------------------------------------------- crates

export function crate(app) {
  const { run } = app;
  const { kind, options, glaze } = run.crate;
  const heading = { shapes: 'Add one shape', glaze: glaze ? `${GLAZE[glaze].name} for which shape?` : 'Pick a glaze', patterns: 'Level up a pattern', supplies: 'Take one supply', tools: 'Take one tool' }[kind];
  const row = (i, art, name, text) => `<button class="pick" data-do="pick" data-arg="${i}">${art}<span><h3>${name}</h3><p>${text}</p></span></button>`;
  let body = '';
  if (kind === 'patterns') {
    body = options.map((id, i) => {
      const p = PATTERN[id];
      const v = E.patternValue(run, id);
      return row(i, `<span class="tile t0">${icon('flame')}</span>`, `${p.name}, level ${run.patterns[id] + 1}`, `${p.hint}. ${words(`[c:${v.clay} → ${v.clay + p.upClay} Clay], [f:${fmtFire(v.fire)} → ${fmtFire(v.fire + p.upFire)} Fire]`)}`);
    }).join('');
  } else if (kind === 'supplies') body = options.map((id, i) => row(i, supplyTile(id), SUPPLY[id].name, words(SUPPLY[id].text))).join('');
  else if (kind === 'tools') body = options.map((id, i) => row(i, toolTile(id), TOOL[id].name, words(TOOL[id].text({ n: TOOL[id].n ?? 0 }, run)))).join('');
  else if (kind === 'glaze' && !glaze) body = options.map((id, i) => row(i, `<i data-art="${i}"></i>`, GLAZE[id].name, words(GLAZE[id].text))).join('');
  else if (kind === 'shapes') body = options.map((o, i) => row(i, `<i data-art="${i}"></i>`, `${COLORS[o.color]} ${SHAPES[o.shape].name.toLowerCase()}`, o.glaze ? `${GLAZE[o.glaze].name}. ${words(GLAZE[o.glaze].text)}` : 'No glaze.')).join('');

  const second = kind === 'glaze' && glaze;
  const sheet = openSheet(`
    <h2>${heading}</h2>
    ${second ? `<p class="lead">${words(GLAZE[glaze].text)}</p><div class="shapes"></div>` : `<div class="picks">${body}</div>`}
    ${second ? '' : '<button class="link" data-do="skip">Take nothing</button>'}`, { center: true });

  const choose = (i) => {
    const got = E.pickCrate(run, i);
    app.save();
    if (!got) return;
    if (got.step === 2) { crate(app); return; }
    sound.level();
    buzz.go(14);
    closeSheet();
    market(app);
    if (got.pattern) toast(`${PATTERN[got.pattern].name} is now level ${run.patterns[got.pattern]}.`);
    else if (got.piece) toast(second ? 'Glazed.' : 'Added to your bag.');
  };
  if (second) {
    const grid = $('.shapes', sheet);
    options.forEach((id, i) => {
      const b = document.createElement('button');
      const piece = E.pieceOf(run, id);
      b.setAttribute('aria-label', `${COLORS[piece.color]} ${SHAPES[piece.shape].name}`);
      b.append(shapeCanvas({ ...piece, glaze }, 84));
      b.onclick = () => choose(i);
      grid.append(b);
    });
    grid.style.gridTemplateColumns = 'repeat(3, 1fr)';
  }
  $$('[data-art]', sheet).forEach((node) => {
    const i = Number(node.dataset.art);
    node.replaceWith(kind === 'shapes' ? shapeCanvas(options[i], 66) : shapeCanvas({ shape: 'q2', color: i % 4, glaze: options[i] }, 58, 2));
  });
  wire(sheet, { pick: (i) => choose(Number(i)), skip: () => { E.skipCrate(run); closeSheet(); app.save(); market(app); } });
}

// ================================================================ looking things up

export function bag(app, back) {
  const { run } = app;
  const f = run.firing;
  const playing = run.phase === 'play';
  const drawn = playing ? new Set(run.bag.map((p) => p.id).filter((id) => !f.deck.includes(id))) : null;
  const glazes = GLAZES.filter((g) => run.bag.some((p) => p.glaze === g.id));
  const sheet = openSheet(`
    <div><h2>Your bag</h2><p class="lead">${playing ? `${f.deck.length} of ${plural(run.bag.length, 'shape')} left to draw. Faded ones are out; they go back in when the bag is empty.` : `${plural(run.bag.length, 'shape')}. The bag is shuffled before every firing.`}</p></div>
    <div class="scroll"><div class="shapes"></div>
    ${glazes.length ? `<div class="prose">${glazes.map((g) => `<p><b>${g.name}.</b> ${words(g.text)}</p>`).join('')}</div>` : ''}</div>
    <button class="btn white wide" data-do="close">Close</button>`, { dismiss: back, cls: 'tall' });
  fillShapes($('.shapes', sheet), run.bag, { drawn });
  wire(sheet, { close: () => { closeSheet(); back(); } });
}

export function patterns(app, back) {
  const { run } = app;
  const sheet = openSheet(`
    <div><h2>Patterns</h2><p class="lead">How many lines you clear at once sets the Clay and Fire you start from. Pattern books raise them.</p></div>
    <div class="scroll"><table class="table"><tr><th>Pattern</th><th>Level</th><th>Clay</th><th>Fire</th></tr>
    ${PATTERNS.map((p) => {
      const v = run ? E.patternValue(run, p.id) : p;
      return `<tr><td><b>${p.name}</b><small>${p.hint}</small></td><td><b>${run ? run.patterns[p.id] : 1}</b></td><td><b class="k-c">${fmt(v.clay)}</b></td><td><b class="k-f">${fmtFire(v.fire)}</b></td></tr>`;
    }).join('')}</table></div>
    <button class="btn white wide" data-do="close">Close</button>`, { dismiss: back, cls: 'tall' });
  wire(sheet, { close: () => { closeSheet(); back(); } });
}

export function toolSheet(app, uid) {
  const { run } = app;
  const tool = run.tools.find((t) => t.uid === uid);
  if (!tool) return;
  const def = TOOL[tool.id];
  const at = run.tools.indexOf(tool);
  const inMarket = run.phase === 'market';
  const sheet = openSheet(`
    <div class="pick" style="background:none;box-shadow:none;padding:0">${toolTile(tool.id)}<span><h2>${def.name}</h2><p class="tier">${TIERS[def.tier]} tool${tool.lent ? ', borrowed tonight' : ''}</p></span></div>
    <p>${words(E.toolText(tool, run))}</p>
    <p class="lead">Tools act from left to right, so put ×&nbsp;Fire after +&nbsp;Fire.</p>
    <div class="row">
      <button class="btn dark small" data-do="left" ${at === 0 ? 'disabled' : ''} aria-label="Move left">${ui('left')}</button>
      <button class="btn dark small" data-do="right" ${at === run.tools.length - 1 ? 'disabled' : ''} aria-label="Move right">${ui('right')}</button>
      ${inMarket ? `<button class="btn red small" data-do="sell"><span>Sell</span>${coins(E.sellPrice(tool))}</button>` : ''}
    </div>
    <button class="btn white wide" data-do="close">Close</button>`, { dismiss: () => app.refresh() });
  const move = (dir) => { E.moveTool(run, uid, dir); app.save(); app.refresh(); toolSheet(app, uid); };
  wire(sheet, {
    left: () => move(-1),
    right: () => move(1),
    sell: () => { E.sellTool(run, uid); sound.coin(); closeSheet(); app.save(); app.refresh(); },
    close: () => { closeSheet(); app.refresh(); },
  });
}

export function supplySheet(app, i) {
  const { run } = app;
  const id = run.supplies[i];
  const def = SUPPLY[id];
  if (!def) return;
  const playing = run.phase === 'play';
  const usable = playing && E.canUse(run, i);
  const sheet = openSheet(`
    <div class="pick" style="background:none;box-shadow:none;padding:0">${supplyTile(id)}<span><h2>${def.name}</h2><p class="tier">Supply, single use</p></span></div>
    <p>${words(def.text)}</p>
    ${playing ? '' : '<p class="lead">You can use this during a firing.</p>'}
    <div class="row"><button class="btn white" data-do="close">Close</button>
    ${playing ? `<button class="btn" data-do="use" ${usable ? '' : 'disabled'}>Use it</button>` : ''}
    ${run.phase === 'market' ? `<button class="btn red" data-do="sell"><span>Sell</span>${coins(1)}</button>` : ''}</div>`, { dismiss: () => app.refresh() });
  wire(sheet, {
    close: () => { closeSheet(); app.refresh(); },
    use: () => { closeSheet(); app.useSupply(i); },
    sell: () => { E.sellSupply(run, i); sound.coin(); closeSheet(); app.save(); app.refresh(); },
  });
}

// ================================================================ the end

function summary(run) {
  const s = run.stats;
  return `<div class="stats">
      <div><b>${deg(s.best)}</b><small>Best clear</small></div>
      <div><b>${deg(s.heat)}</b><small>Hottest firing</small></div>
      <div><b>${s.lines}</b><small>Lines cleared</small></div>
      <div><b>${s.overkilns}</b><small>${s.overkilns === 1 ? 'Overkiln' : 'Overkilns'}</small></div>
    </div>
    ${run.tools.length ? `<div class="kit">${run.tools.map((t) => toolTile(t.id)).join('')}</div>` : ''}`;
}

export function over(app) {
  const { run } = app;
  const f = run.firing;
  const sheet = openSheet(`
    <div><h2>The kiln went cold</h2><p class="lead">${when(run)}${run.day > 7 ? `, day ${run.day}` : ''}. You reached ${deg(f.heat)} of ${deg(f.target)}.</p></div>
    ${summary(run)}
    <div class="row">${run.daily
    ? '<button class="btn white" data-do="title">Title</button><button class="btn" data-do="share">Share</button>'
    : '<button class="btn white" data-do="title">Title</button><button class="btn" data-do="again">New run</button>'}</div>`, { center: true, cls: 'mid' });
  wire(sheet, {
    title: () => { closeSheet(); title(app); },
    again: () => { closeSheet(); setup(app); },
    share: () => share(dailyText(run.daily, meta.daily[run.daily])),
  });
}

export function victory(app) {
  const { run } = app;
  const sheet = openSheet(`
    <div><h2>The festival is a triumph</h2><p class="lead">Seven days, twenty-one firings, and the whole town came to see your tiles.${run.year < 5 ? ` Year ${Math.min(5, run.year + 1)} is open.` : ''}</p></div>
    ${summary(run)}
    <div class="row"><button class="btn white" data-do="finish">Finish</button><button class="btn" data-do="more">Keep firing</button></div>
    ${run.daily ? '<button class="link" data-do="share">Share your result</button>' : ''}`, { center: true, cls: 'mid' });
  wire(sheet, {
    finish: () => app.finishRun(),
    share: () => share(dailyText(run.daily, meta.daily[run.daily])),
    more: () => app.keepFiring(),
  });
}

// ================================================================ menus

export function menu(app) {
  const back = () => { closeSheet(); app.refresh(); };
  const sheet = openSheet(`
    <h2>Paused</h2>
    <button class="btn wide" data-do="back">Back to the kiln</button>
    <div class="row"><button class="btn dark small" data-do="patterns">Patterns</button><button class="btn dark small" data-do="help">How to play</button></div>
    <div class="row"><button class="btn dark small" data-do="settings">Settings</button><button class="btn dark small" data-do="quit">Save and quit</button></div>
    <button class="link" data-do="drop">Give up this run</button>`, { dismiss: back });
  wire(sheet, {
    back,
    patterns: () => patterns(app, () => menu(app)),
    help: () => help(app, () => app.show()),
    settings: () => settings(app, () => app.show()),
    quit: () => app.quit(),
    drop: () => {
      const ask = openSheet('<h2>Give up this run?</h2><p class="lead">It can’t be continued after this. Your records stay.</p><div class="row"><button class="btn white" data-do="no">Keep playing</button><button class="btn red" data-do="yes">Give up</button></div>', { dismiss: back });
      wire(ask, { no: back, yes: () => app.giveUp() });
    },
  });
}

export function settings(app, back = () => title(app)) {
  const rows = [
    ['sound', 'Sound', 'Made on your phone, no downloads.'],
    ...(buzz.supported ? [['buzz', 'Vibration', 'A light tap when you place and clear.']] : []),
    ['fast', 'Fast scoring', 'Plays the scoring at about twice the speed.'],
    ['calm', 'Less motion', 'No shaking, sparks or flying shards.'],
  ];
  const root = full('settings', `
    <div class="head"><button class="round" data-do="back" aria-label="Back">${ui('back')}</button><h1>Settings</h1></div>
    <div class="scroll">
      ${rows.map(([key, name, text]) => `<button class="opt" role="switch" aria-checked="${!!meta.settings[key]}" data-do="flip" data-arg="${key}"><span>${name}<small>${text}</small></span><i class="switch"></i></button>`).join('')}
      <h2 class="section">Your records</h2>
      <div class="stats">
        <div><b>${deg(meta.best.clear)}</b><small>Best clear</small></div>
        <div><b>${deg(meta.best.heat)}</b><small>Hottest firing</small></div>
        <div><b>${meta.runs}</b><small>Runs started</small></div>
        <div><b>${meta.wins}</b><small>Festivals finished</small></div>
      </div>
      <button class="link" data-do="erase" style="margin-top:22px">Erase everything</button>
    </div>`);
  wire(root, {
    back,
    flip: (key, node) => {
      meta.settings[key] = !meta.settings[key];
      node.setAttribute('aria-checked', meta.settings[key]);
      saveMeta();
      app.applySettings();
      if (key === 'buzz') buzz.go(20);
    },
    erase: () => {
      const ask = openSheet('<h2>Erase everything?</h2><p class="lead">This deletes your runs, records, unlocks and tile wall from this phone. It can’t be undone.</p><div class="row"><button class="btn white" data-do="no">Keep it</button><button class="btn red" data-do="yes">Erase</button></div>', { dismiss: () => {} });
      wire(ask, { no: closeSheet, yes: () => { eraseAll(); location.reload(); } });
    },
  });
}

export function wall(app) {
  const found = TOOLS.filter((t) => meta.tools.includes(t.id)).length;
  const root = full('wallpage', `
    <div class="head"><button class="round" data-do="back" aria-label="Back">${ui('back')}</button><h1>Tile wall</h1><span class="lead">${found} of ${TOOLS.length}</span></div>
    <div class="scroll"><p class="lead" style="margin-bottom:16px">Every tool you have owned gets a place here.</p>
    ${TIERS.map((name, tier) => `<h2 class="section">${name}</h2><div class="wall">${TOOLS.filter((t) => t.tier === tier).map((t) => (meta.tools.includes(t.id)
    ? `<button data-do="look" data-arg="${t.id}" aria-label="${t.name}">${toolTile(t.id)}</button>`
    : '<span class="tile blank">?</span>')).join('')}</div>`).join('')}</div>`);
  wire(root, {
    back: () => title(app),
    look: (id) => {
      const def = TOOL[id];
      const sheet = openSheet(`<div class="pick" style="background:none;box-shadow:none;padding:0">${toolTile(id)}<span><h2>${def.name}</h2><p class="tier">${TIERS[def.tier]} tool</p></span></div><p>${words(def.text({ n: def.n ?? 0 }))}</p><button class="btn white wide" data-do="close">Close</button>`, { dismiss: () => {} });
      wire(sheet, { close: closeSheet });
    },
  });
}

export function help(app, back = () => title(app)) {
  const root = full('help', `
    <div class="head"><button class="round" data-do="back" aria-label="Back">${ui('back')}</button><h1>How to play</h1></div>
    <div class="scroll"><div class="prose">
      <section><h3>The goal</h3><p>You run a tile workshop. Bring the kiln to its target three times a day, for seven days, until the festival.</p></section>
      <section><h3>Placing shapes</h3><p>Each tray gives you three shapes from your bag. Drag all three onto the board to get the next tray. Fill a whole row or column and it clears.</p></section>
      <section><h3>Heat</h3><p>Every clear makes ${words('[c:Clay] × [f:Fire]')}. Clay comes from the tiles. Fire comes from how many lines you clear at once, so four lines together beat four lines apart by a mile.</p></section>
      <section><h3>Streaks</h3><p>Clear again within three shapes and your streak grows. Each step adds ${words('[f:Fire]')} to every clear.</p></section>
      <section><h3>Tosses</h3><p>Drag a shape to the bin to swap it for another. You get a few each firing. If nothing fits, you can scrap the rest of the tray.</p></section>
      <section><h3>Overkiln</h3><p>When you reach the target you can seal the kiln, and unused trays pay a coin each. Or keep firing and go for double the target to win a free crate. Your run is safe either way.</p></section>
      <section><h3>The market</h3><p>Spend coins on tools that change your scoring, supplies to use in a pinch, and crates that improve your bag and patterns. Tools act from left to right.</p></section>
      <section><h3>Patrons</h3><p>Dusk firings are for a patron with an awkward demand. Please them and they give you a gift that lasts the whole run.</p></section>
    </div></div>`);
  wire(root, { back });
}
