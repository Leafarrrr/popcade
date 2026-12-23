// Every sheet and full-color screen outside the board and the shop.
import * as E from './engine.js';
import { PAINT, blockCanvas, mapCanvas, patternCanvas, square } from './art.js';
import {
  BOOSTER, BOSSES, BOSS_TALK, COLORS, EFFECT, FINAL_BOSS, GAME_VERSION, LAST_STAGE, MIN_BAG, PATTERNS, POWER, POWERS, TOKEN, TOKENS, levelName, tokenRules,
} from './content.js';
import * as C from './champ-view.js';
import { CHAMPS, champName } from './champs.js';
import * as D from './demo.js';
import * as music from './music.js';
import { FEAT, FEATS, FEAT_GROUPS, earned } from './feats.js';
import { calm, clamp } from './fx.js';
import { icon, packArt, sticker, tokenArt } from './icons.js';
import { art, bigStar, boardPreview, cloud, hands, iconPic, island, mapBadge, mascot, note, padlock, paintTitles, paintedHead, pointer, sparkles, title, titlePic } from './looks.js';
import { MAP, MAPS } from './maps.js';
import { SHAPES } from './shapes.js';
import { buzz, sound } from './sound.js';
import { SPEEDS, dailyResult, eraseAll, isOpen, loadRun, meta, saveMeta, today, topToken } from './store.js';
import { cardFile, cardText, link } from './card.js';
import { BUILDS, TILE, TILES } from './tiles.js';
import { $, $$, bossName, bump, buildTags, chip, closeCover, closeSheet, coverOpen, fmt, fmtBoost, middle, move, openCover, openSheet, plural, toast, words } from './ui.js';
import { isLocked, lockText } from './unlocks.js';

const when = (run) => levelName(run.stage, run.round);
// The mockups set level names with an en dash ("5–2"). Only where the round type is used: the title letters have no en dash.
const dashed = (name) => name.replace('-', '–');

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
  const share = dailyShare(date, result);
  const paper = openSheet('Daily done', `<p class="lead">${result.won ? 'You beat the Block King!' : `You got to level ${when(result)}.`} Your best pop was <b>${fmt(result.best)}</b>.<br>A new one starts at midnight.</p>
    <div class="cardpic"></div>
    <button class="candy go" data-do="share">${icon('share')}<span>Share</span></button>`, { onDismiss: () => {}, actions: { share } });
  // The picture that gets shared, shown here as soon as it is drawn.
  share.made().then((pic) => {
    const box = $('.cardpic', paper);
    if (pic && box?.isConnected) box.innerHTML = `<img src="${pic.url}" alt="Your daily, as a picture">`;
  });
}

/**
 * The Share button of a finished daily: the end screen as a picture (js/card.js). It is drawn `wait` ms after the
 * button shows, so a tap can hand it to the share sheet at once: an iPhone only opens that straight from a tap.
 */
function dailyShare(date, result, wait = 0, on = '') {
  let pic = null;
  let job = null;
  const made = () => (job ||= cardFile(date, result).then((p) => (pic = p), () => null));
  // Drawn ahead only while its screen is still up (`on`: the class of that cover).
  const timer = setTimeout(() => { if (!on || (coverOpen() && $('#cover').classList.contains(on))) made(); }, wait);
  const go = async () => {
    clearTimeout(timer);
    const text = `${cardText(date, result)}\n${link()}`;
    const ready = pic || await made();
    if (ready && navigator.canShare?.({ files: [ready.file] })) {
      try {
        await navigator.share({ files: [ready.file], text });
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }
    if (ready) showCard(ready, text);
    else shareText(text);
  };
  go.made = made;
  return go;
}

/**
 * The picture, when the share sheet couldn't take it straight away: Share tries the share sheet again (it can
 * take the picture now that it is drawn, or else the words), and Save and Copy work everywhere else.
 */
function showCard(pic, text) {
  const save = () => {
    const a = Object.assign(document.createElement('a'), { href: pic.url, download: pic.file.name });
    document.body.append(a);
    a.click();
    a.remove();
  };
  const send = async () => {
    const files = navigator.canShare?.({ files: [pic.file] }) ? [pic.file] : undefined;
    try {
      await navigator.share(files ? { files, text } : { text });
    } catch (err) {
      if (err.name !== 'AbortError') toast('Sharing did not work here.');
    }
  };
  const both = `<div class="duo"><button class="candy ${navigator.share ? 'blue' : 'go'}" data-do="save"><span>Save picture</span></button><button class="candy blue" data-do="copy"><span>Copy picture</span></button></div>`;
  openSheet('Share your Daily', `<div class="cardpic big"><img src="${pic.url}" alt="Your daily, as a picture"></div>
    ${navigator.share ? `<button class="candy go" data-do="send">${icon('share')}<span>Share</span></button>` : ''}${both}`, {
    onDismiss: () => {},
    actions: { save, send, copy: () => copyPicture(pic, text) },
  });
}

async function copyPicture(pic, text) {
  try {
    await navigator.clipboard.write([new ClipboardItem({ [pic.file.type]: pic.file })]);
    toast('Picture copied! Paste it anywhere.');
  } catch {
    try {
      await navigator.clipboard.writeText(text);
      toast('Copied the words! Paste them anywhere.');
    } catch {
      toast('Copying did not work here.');
    }
  }
}

async function shareText(text) {
  try {
    if (navigator.share) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); toast('Copied! Paste it anywhere.'); }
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
/** The rules of token `n`, as a row of little labels. Its own new ones stand out. */
const pills = (n) => tokenRules(n).map((rule) => `<i class="${tokenOf(n).rules?.includes(rule) ? 'new' : ''}">${rule}</i>`).join('');

/** Every run starts here: choose a map, then a token. Each map opens its tokens one by one. */
export function setup(app) {
  const old = loadRun('run');
  // Once he has quit a run on the player, his own game is the last card: the Prototype.
  const list = D.story().proto ? [...MAPS, MAP.prototype] : MAPS;
  let k = Math.max(0, list.findIndex((map) => map.id === meta.last?.map && isOpen(map)));
  let want = meta.last?.difficulty || 1;   // the token chosen last: every map shows it, or the hardest one it has open
  let token = 1;
  const locked = (n) => n > topToken(list[k].id);
  /** Why this can't be played yet, or nothing. */
  const blocked = () => (list[k].proto ? '' : !isOpen(list[k]) ? `${list[k].unlock.text} to open this map.` : locked(token) ? `Win with the ${tokenOf(token - 1).name} on ${list[k].name} to open this one.` : '');

  const cover = openCover('setup', `
    <header class="head"><button class="candy blue knob" data-do="back" aria-label="Back">${icon('back')}</button><h2 class="fat">New run</h2></header>
    <div class="carousel"><button class="candy knob" data-do="turn" data-arg="-1" aria-label="Previous map">${icon('left')}</button><div class="mapbox"></div><button class="candy knob" data-do="turn" data-arg="1" aria-label="Next map">${icon('right')}</button></div>
    <div class="dots">${list.map((map) => `<i class="${isOpen(map) ? '' : 'shut'}"></i>`).join('')}</div>
    <div class="tokens">${TOKENS.map(({ n }) => `<button data-do="token" data-arg="${n}" data-quiet>${tokenArt(n)}${icon('lock')}</button>`).join('')}</div>
    <div class="rules"></div>
    <button class="candy go big" data-do="go" data-quiet><span>Start</span></button>
    <p class="fine${old ? '' : ' opens'}">${old ? `This replaces your run at level ${when(old)}.` : 'Win a run to open the next token on that map.'}</p>`, {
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
      if (list[k].proto) { sound.fuzz(); app.start({ map: list[k].id }); return; } // no tokens in his game
      meta.last = { map: list[k].id, difficulty: token };
      sound.level();
      app.start(meta.last);
    },
  });
  const box = $('.mapbox', cover);

  const card = () => {
    const map = list[k];
    const open = isOpen(map);
    const won = meta.won[map.id];
    const node = document.createElement('div');
    node.className = `map ${open ? '' : 'locked'} ${map.proto ? 'proto' : ''}`;
    node.style.cssText = `--a:${map.back[0]};--b:${map.back[1]}`;
    node.innerHTML = `<div class="face"><span class="art"></span><h3 class="fat">${map.name}</h3>${won ? `<span class="won" aria-label="Won with the ${tokenOf(won).name}">${tokenArt(won)}</span>` : ''}${open ? '' : icon('lock')}</div><p>${open ? words(map.text) : `${map.unlock.text} to open this map.`}</p>`;
    return node;
  };
  const paint = (dir = 0) => {
    const was = box.lastElementChild;
    const now = card();
    box.append(now);
    const art = $('.art', now);
    art.append(mapCanvas(list[k], art.clientWidth, art.clientHeight));
    if (dir && was) {
      move(now, [{ transform: `translateX(${dir * 115}%) rotate(${dir * 12}deg)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.3, 1.35, .5, 1)' });
      move(art.firstChild, [{ transform: 'scale(.6)' }, { transform: 'none' }], { duration: 420, delay: 70, fill: 'backwards' });
      move(was, [{ transform: was.style.transform || 'none', opacity: 1 }, { transform: `translateX(${-dir * 115}%) rotate(${-dir * 12}deg)`, opacity: 0 }], { duration: 240, easing: 'ease-in', fill: 'forwards' }).onfinish = () => was.remove();
    } else was?.remove();
    $$('.dots i', cover).forEach((dot, i) => dot.classList.toggle('on', i === k));
    cover.classList.toggle('proto', !!list[k].proto);
    const before = token;
    token = Math.min(want, topToken(list[k].id));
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
    const { name, rules = [], text: normal } = tokenOf(token);
    if (list[k].proto) {
      $('.rules', cover).innerHTML = `<span class="nothing">?</span><div><h3>No tokens</h3><p>One fight. 20 minutes on the clock. No crowns, no boosters, no swaps. Each time your trays run out, you lose some points and get new trays.</p></div>`;
      paintStart();
      return;
    }
    $('.rules', cover).innerHTML = `${tokenArt(token)}<div><h3>${name}</h3><p>${locked(token) ? `${rules.map((rule) => `<i class="new">${rule}</i>`).join('')}<span>Win with the ${tokenOf(token - 1).name} on ${list[k].name} to open it.</span>` : pills(token) || normal}</p></div>`;
    paintStart();
  };
  const paintStart = () => $('[data-do="go"]', cover).classList.toggle('off', !!blocked());
  const turn = (dir) => { k = (k + dir + list.length) % list.length; buzz.go(6); paint(dir); };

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

/**
 * His game's stage screen: a stage screen gone wrong. Its words churn, it shakes, it tears into bands and folds
 * away into a line, and his game is on.
 */
export function protoIntro(app) {
  const { run } = app;
  const cover = openCover('stage proto', `
    <div class="deco sky">${cloud('c1')}${cloud('c2')}${cloud('c3')}</div>${sparkles(16, 3)}
    <div class="deco ground">${cloud('g0', true)}${cloud('g1', true)}${cloud('g2', true)}${cloud('g3', true)}</div>
    ${title([['Stage', 'white'], ['?', 'gold']])}
    <p class="stagepill"><span>Prototype <i class="dot" aria-hidden="true"></i> no tokens</span></p>
    <div class="lvls"><div class="lvl now foe" style="--i:0"><b class="name">His game</b><span class="pic nothing">?</span><small>Goal</small><strong>${fmt(run.level.goal)}</strong></div></div>
    <div class="bosscard"><div><p><em>Boss</em><b>???</b></p><span class="tell">20 minutes on the clock. No crowns. No boosters. No swaps. Out of trays? −${fmt(E.setCost(run))} points.</span></div></div>
    <button class="candy go big" data-do="go"><span>Let’s go!</span>${art('chevron')}</button>`, { go: () => done() }, 0.16);
  paintTitles(cover);
  let gone = false;
  const done = () => {
    if (gone || !cover.classList.contains('proto')) return;
    gone = true;
    app.begin();
  };
  const later = (ms, fn) => setTimeout(() => { if (!gone && cover.classList.contains('proto')) fn(); }, calm() ? ms / 3 : ms);
  music.ready('demo'); // his song starts with his words, in a few seconds
  sound.level();
  later(700, () => {
    cover.classList.add('glitch');
    sound.fuzz();
    buzz.go([20, 30, 20]);
    for (const node of $$('.stagepill span, .lvl .name, .bosscard b, .bosscard .tell, [data-do="go"] span', cover)) D.scramble(node, node.textContent, 900);
  });
  later(1500, () => { sound.fuzz(); app.fx.flash(0.3, '#c8cde0'); });
  later(2100, () => {
    cover.classList.add('tear');
    sound.fuzz();
    buzz.go([40, 20, 60]);
  });
  later(2900, done);
}

/** The start of a stage: where the run is, the three levels ahead and what the boss will do. */
export function stageIntro(app) {
  const { run } = app;
  const map = E.mapOf(run);
  const endless = run.stage > LAST_STAGE;
  const where = run.daily ? 'Daily run' : endless ? 'Endless' : `${run.stage} of ${LAST_STAGE}`;
  const track = endless ? '' : `<div class="road" aria-label="Stage ${run.stage} of ${LAST_STAGE}">${Array.from({ length: LAST_STAGE }, (_, i) => {
    const state = i + 1 < run.stage ? 'done' : i + 1 === run.stage ? 'now' : '';
    const mark = state === 'done' ? art('tick') : state === 'now' ? art('pip') : '';
    return `${i ? `<i class="join ${i + 1 <= run.stage ? 'done' : ''}" style="--i:${i}"></i>` : ''}<b class="node ${state}" style="--i:${i}">${mark}</b>`;
  }).join('')}</div>`;
  const card = (r) => `<div class="lvl ${r === 0 ? 'now' : ''} ${r === 2 ? 'foe' : ''}" style="--i:${r}"><b class="name">${dashed(levelName(run.stage, r))}</b><span class="pic">${r === 2 ? sticker(run.boss.id) : bigStar(r ? 'gold' : 'silver')}</span><small>Goal</small><strong>${fmt(E.goalOf(run, r))}</strong></div>`;
  const cover = openCover('stage', `
    <div class="deco sky">${cloud('c1')}${cloud('c2')}${cloud('c3')}</div>${sparkles(16, 3)}
    <div class="deco ground">${cloud('g0', true)}${cloud('g1', true)}${cloud('g2', true)}${cloud('g3', true)}</div>
    <div class="deco isles"><span class="isle i1">${island(1)}</span><span class="isle i2">${island(2)}</span><span class="isle i3">${island(3)}</span><span class="isle i4">${island('flag')}</span></div>
    ${title([['Stage', 'white'], [String(run.stage), 'gold']])}
    <p class="stagepill">${tokenArt(run.difficulty)}<span>${where} <i class="dot" aria-hidden="true"></i> ${map.name}</span></p>
    ${track}
    <div class="lvls">${pointer()}${card(0)}${card(1)}${card(2)}</div>
    <div class="bosscard"><span class="mini"></span><div><p><em>Boss</em><b>${E.bossName(run.boss)}</b></p><span class="tell">${run.boss.champ ? C.moveNames(run) : E.bossLines(run).join(' ')}</span></div></div>
    <button class="candy go big" data-do="go"><span>Let’s go!</span>${art('chevron')}</button>`, { go: () => app.begin() }, 0.16);
  paintTitles(cover);
  const box = $('.mini', cover);
  const mini = boardPreview(map, run.boss.quirks, `${run.seed}:${run.stage}`, Math.max(40, box.clientWidth - 4));
  if (run.boss.quirks.includes('dizzy')) mini.classList.add('dizzy');
  if (!run.boss.quirks.some((q) => q === 'blockhead' || q === 'frame')) box.insertAdjacentHTML('beforeend', `<span class="who">${sticker(run.boss.id)}</span>`);
  box.prepend(mini);
  // More than three lines of the boss's words: the card keeps its full padding under them
  const tell = $('.bosscard .tell', cover);
  if (tell.offsetHeight > parseFloat(getComputedStyle(tell).lineHeight) * 3.5) tell.closest('.bosscard').classList.add('long');
  const later = (ms, fn) => setTimeout(() => { if (cover.classList.contains('stage')) fn(); }, calm() ? 0 : ms);
  for (let i = 1; i < Math.min(run.stage, LAST_STAGE + 1); i++) later(260 + i * 80, () => sound.count(i));
  later(300 + Math.min(run.stage, LAST_STAGE) * 80, () => sound.level());
  for (let i = 0; i < 3; i++) later(560 + i * 130, () => sound.flip(i));
}

/** What the last fight is about: its goal, its time, its trays, and what running out of them costs. */
function stakes(run) {
  const { ms, trays, cost } = E.fightRules(run);
  const time = `${Math.floor(ms / 60000)}:${String(Math.round(ms / 1000) % 60).padStart(2, '0')}`;
  const one = (pic, name, text) => `<li aria-label="${name}: ${text}">${iconPic(pic)}<b>${text}</b></li>`;
  return `<div class="stakes"><ul>${one('target', 'Goal', fmt(run.level.goal))}${one('stopwatch', 'Time', time)}${one('trays', 'Trays', plural(trays, 'tray'))}</ul>
    <p>Out of trays? You lose <b>${fmt(cost)}</b> points, then you get ${trays} new trays.</p></div>`;
}

export function bossIntro(app) {
  const { run } = app;
  const talk = BOSS_TALK[run.boss.id]?.[0] || '';
  const cover = openCover('sour', `
    ${paintedHead('bossbattle', `Boss battle! Level ${when(run)}`)}<p class="say lvlname">Level ${when(run)}</p><span class="boss">${sticker(run.boss.id)}${talk ? `<q class="speech">${talk}</q>` : ''}</span>
    <h2 class="fat bossname">${E.bossName(run.boss)}</h2>${run.boss.champ ? C.introMoves(run).replace('class="moves', 'class="tricks moves') : `<p class="say tricks">${E.bossLines(run).join(' ')}</p>`}${E.fightRules(run) ? stakes(run) : `<p class="say">Goal: <b>${fmt(run.level.goal)}</b></p>`}
    <button class="candy red big" data-do="go"><span>Let’s go!</span></button>`, { go: () => app.begin() }, 0.14);
  sound.boss();
  // A champion comes in with its music. On Gold it plays until someone else takes the fight.
  if (run.boss.champ) music.play(run.boss.id);
  const his = run.boss.demo > 0;
  if (his) D.takeover(app, cover);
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
  // Once it has landed, the boss has its say.
  if (his) return;
  setTimeout(() => {
    const bubble = $('.boss .speech', cover);
    if (!coverOpen() || !bubble?.isConnected) return;
    bubble.classList.add('on');
    sound.babble(talk.split(' ').length);
  }, calm() ? 0 : 1050);
}

// ================================================================ after a level

/** The goal is met: get paid, or play on for twice the score. Sits under the board, so it stays in view. */
export function hitChoice(app) {
  const { level } = app.run;
  const spare = level.trayMax - level.trayNo;
  app.play.choose(`<h2 class="fat">Goal reached!</h2><div class="duo">
    <button class="candy go stack" data-do="cash"><span>Cash in</span><small>${spare ? `${plural(spare, 'tray')} left: +${plural(spare, 'coin')}` : 'On to the shop'}</small></button>
    <button class="candy stack" data-do="more"><img class="corner" src="img/icons/x2.webp" alt="" draggable="false"><span>Double it</span><small>Reach ${fmt(level.goal * 2)}, win a booster</small></button></div>`);
}

export function cleared(app) {
  const { run } = app;
  const { lines, total, superpop, score, goal } = run.payout;
  const coinsOf = (l) => (l.booster ? `${BOOSTER[l.booster].name}<i class="prize">${chip(l.booster, 'round')}</i>` : `+${l.n} ${icon('coin')}`);
  const rows = lines.filter((l) => l.n || l.booster);
  openCover(superpop ? 'win super' : 'win', `
    ${superpop ? paintedHead('perfect', 'Perfect! Superpop!') : paintedHead('complete', 'Level complete!')}
    <p class="say">${fmt(score)} of ${fmt(goal)}${superpop ? ', doubled!' : ''}</p>
    <div class="pays">${rows.map((l, i) => `<div style="--d:${0.35 + i * 0.16}s"><span>${l.label}</span><b>${coinsOf(l)}</b></div>`).join('')}<div class="total" style="--d:${0.45 + rows.length * 0.16}s"><span>Coins</span><b>+${total} ${icon('coin')}</b></div></div>
    <button class="candy go big" data-do="shop"><span>Shop</span></button>`, { shop: () => app.collect() }, 0.3);
  rows.forEach((l, i) => setTimeout(() => { if (coverOpen()) sound[l.booster ? 'level' : 'coin'](); }, 350 + i * 160));
  app.fx.confetti(superpop ? 120 : 60);
}

// ================================================================ the end of a run

/** The banner at the bottom of the panel: a token or map this run opened, or else the next map to aim for. */
function unlockBanner(run, won) {
  const glint = '<span class="glint"><i class="shine"></i></span>';
  if (won && run.opened) {
    const map = E.mapOf(run);
    return `<div class="unlock new token">${glint}<span class="thumb coin">${tokenArt(run.opened)}</span><span class="what"><small>New token unlocked</small><b>${tokenOf(run.opened).name}</b><em>on ${map.name}</em></span><span class="medal">${bigStar('gold')}</span></div>`;
  }
  const opened = run.unlocked?.length ? MAP[run.unlocked[run.unlocked.length - 1]] : null;
  const map = opened || MAPS.find((m) => !isOpen(m));
  if (!map) return '';
  return `<div class="unlock ${opened ? 'new' : 'next'}" data-map="${map.id}">${glint}<span class="thumb" style="--a:${map.back[0]};--b:${map.back[1]}"><span class="face"></span>${padlock()}</span>
    <span class="what"><small>${opened ? 'New map unlocked' : 'Next map'}</small><b>${map.name}</b><em>${opened ? `${map.w} × ${map.h} board` : map.unlock.text}</em></span>
    <span class="medal">${bigStar(opened ? 'gold' : 'silver')}</span></div>`;
}

/** The panel of the last two screens: where the run got to, how it scored, and what it opened. */
function summary(run, won) {
  const { stats: s, before = {} } = run;
  const map = E.mapOf(run);
  const { score, goal } = run.level || { score: s.score, goal: s.score };
  const record = s.best > 0 && before.clear > 0 && s.best > before.clear;
  const seed = run.daily ? run.daily.slice(5).replace('-', '/') : run.seed;
  const row = (i, pic, label, value, extra = '') => `<li style="--i:${i}">${art(pic)}<span>${label}</span>${value}${extra}</li>`;
  return `<section class="slab tally">${hands()}
    <p class="where">${mapBadge(map.id)}<span>${map.name}</span><i></i><span>${won ? `Stage ${run.stage}` : `Level ${dashed(when(run))}`}</span></p>
    <h3 class="why">${won ? `${champName(run.map)} beaten!` : run.level?.clock ? 'Out of time!' : 'Out of trays!'}</h3>
    <div class="meter ${won ? 'full' : ''}" role="img" aria-label="${fmt(score)} of ${fmt(goal)}"><i style="--p:${Math.min(1, goal ? score / goal : 1).toFixed(3)}"></i><span><b data-count="${score}">0</b>&nbsp;/&nbsp;${fmt(goal)}</span></div>
    <ul class="facts">
      ${row(0, 'trophy', 'Best clear', `<b class="gold" data-count="${s.best}">0</b>`, record ? `<em class="best pic" aria-label="New record!">${titlePic('record')}</em>` : '')}
      ${row(1, 'lines', 'Lines cleared', `<b data-count="${s.lines}">0</b>`)}
      ${row(2, 'sweeps', 'Clean sweeps', `<b data-count="${s.sweeps || 0}">0</b>`)}
      ${row(3, 'dice', run.daily ? 'Daily' : 'Seed', `<b class="seed">${seed}</b>`, run.daily ? '' : `<button class="copy" data-do="copy" data-arg="${seed}" aria-label="Copy the seed">${art('copy')}</button>`)}
    </ul>
    ${unlockBanner(run, won)}</section>`;
}

/** Numbers count up from zero, and the meter fills. */
function tallyUp(cover, delay) {
  for (const node of $$('[data-count]', cover)) {
    const to = Number(node.dataset.count);
    if (calm()) { node.textContent = fmt(to); continue; }
    const start = performance.now() + delay;
    const step = (now) => {
      if (!node.isConnected) return;
      const p = Math.min(1, Math.max(0, (now - start) / 750));
      node.textContent = fmt(Math.round(to * (1 - (1 - p) ** 3)));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  const face = $('.unlock .face', cover);
  if (face) face.append(mapCanvas(MAP[$('.unlock', cover).dataset.map], face.clientWidth || 52, face.clientHeight || 64));
  const banner = $('.unlock', cover);
  if (banner?.classList.contains('new')) setTimeout(() => { if (banner.isConnected) { sound.level(2); buzz.go([10, 40, 20]); } }, calm() ? 0 : 1700);
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`Seed <b>${text}</b> copied!`);
  } catch {
    toast(`Your seed is <b>${text}</b>`);
  }
}

/** A purple and a blue block float beside the mascot. */
function toys(cover) {
  const [l, r] = $$('.toy', cover);
  l?.append(blockCanvas({ shape: 'c2', color: 4 }, 74, 2));
  r?.append(blockCanvas({ shape: 'q2', color: 3 }, 74, 2));
}
const orbit = () => `<span class="orbit"><i class="ring"></i>${[0, 1, 2, 3].map((k) => `<span class="ox" style="--d:${(-k * 1.4).toFixed(2)}s"><span class="oy">${art('star')}</span></span>`).join('')}</span>`;

export function over(app) {
  const { run } = app;
  const share = run.daily ? dailyShare(run.daily, meta.daily[run.daily] || dailyResult(run), 1400, 'runover') : () => {};
  const cover = openCover('runover', `
    ${sparkles(20, 11)}
    ${title([['Run', 'white'], ['over', 'gold']])}
    <div class="ro-hero"><span class="toy l"></span><span class="toy r"></span>${orbit()}${mascot('sad')}</div>
    ${summary(run, false)}
    <div class="ends">${run.daily
    ? `<button class="candy go soft wide" data-do="share">${icon('share')}<span>Share</span></button>`
    : `<button class="candy go soft wide" data-do="retry">${art('retry')}<span>Retry same seed</span></button>`}
      <div class="duo"><button class="candy blue soft" data-do="title"><span>Main menu</span></button><button class="candy blue soft" data-do="again"><span>New run</span></button></div></div>`, {
    title: () => app.quit(),
    again: () => app.quit(() => setup(app)),
    // A test run tries again as a test run, from the level it started on.
    retry: () => app.start({ map: run.map, difficulty: run.difficulty, seed: run.seed, ...(run.test ? { test: run.test, at: run.test.at, crowns: run.test.crowns } : {}) }),
    share,
    copy: (seed) => copy(seed),
  }, 0.16);
  paintTitles(cover);
  toys(cover);
  tallyUp(cover, 700);
  sound.lose();
}

export function victory(app) {
  const { run } = app;
  const share = run.daily ? dailyShare(run.daily, meta.daily[run.daily] || dailyResult(run), 1400, 'runover') : () => {};
  const cover = openCover('runover victory', `
    ${sparkles(24, 5)}
    ${title([['You', 'white'], ['win!', 'gold']])}
    <div class="ro-hero"><span class="toy l"></span><span class="toy r"></span>${mascot('win')}</div>
    ${summary(run, true)}
    <div class="ends"><button class="candy go soft wide" data-do="more">${icon('play')}<span>Keep going</span></button>
      <div class="duo"><button class="candy blue soft" data-do="finish"><span>Main menu</span></button>${run.daily
    ? `<button class="candy blue soft" data-do="share">${icon('share')}<span>Share</span></button>`
    : '<button class="candy blue soft" data-do="again"><span>New run</span></button>'}</div></div>`, {
    finish: () => app.finish(),
    again: () => app.finish(() => setup(app)),
    more: () => app.endless(),
    share,
    copy: (seed) => copy(seed),
  }, 0.3);
  paintTitles(cover);
  toys(cover);
  tallyUp(cover, 700);
  app.fx.confetti(160);
  sound.goal();
}

// ================================================================ looking things up

const byKind = (a, b) => SHAPES[a.shape].size - SHAPES[b.shape].size || a.shape.localeCompare(b.shape) || a.color - b.color;
const nameOf = (p) => `${COLORS[p.color]} ${SHAPES[p.shape].name.toLowerCase()}`;

/** Your blocks, patterns and Blockprints. In the shop this is also where a block can be removed. */
export function bag(app, { back = () => app.refresh(), tab = 'blocks', again = false } = {}) {
  const { run } = app;
  const tabs = [['blocks', 'Blocks'], ['patterns', 'Patterns'], ['powers', 'Blockprints']];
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
    const cost = inShop && E.smashPrice(run); // nothing, once a shop, with a Paper Shredder
    $('.foot', box).innerHTML = `<p><b>${nameOf(p)}${p.effect ? `, ${EFFECT[p.effect].name}` : ''}</b>${p.effect ? words(EFFECT[p.effect].text) : 'No effect.'}</p>${inShop ? `<button class="candy red small ${run.coins < cost ? 'off' : ''}" data-do="remove" data-arg="${id}" data-quiet><span>Remove</span>${cost ? `<span>${cost}</span>${icon('coin')}` : '<b class="free">Free</b>'}</button>` : ''}`;
  }
  function remove(id, button) {
    const node = $('.on', box);
    const color = E.pieceOf(run, id)?.color;
    const free = E.smashPrice(run) === 0;
    const result = E.smash(run, id);
    if (result !== 'ok') {
      sound.deny();
      move(button, [0, -7, 6, -4, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 280, easing: 'linear' });
      if (result !== 'no') toast(result === 'small' ? 'Your bag can’t go below 12 blocks.' : 'Not enough coins.');
      return;
    }
    const [x, y] = middle(node);
    if (free) shred(app.fx, $('canvas', node), x, y);
    else {
      app.fx.cubes(x, y, 44, color, 12, 1.2);
      app.fx.ring(x, y, 12, 80);
      sound.splat();
    }
    buzz.go([15, 20, 30]);
    app.save();
    const { scrollTop } = $('.scroll', box);
    bag(app, { back, tab, again: true });
    $('#sheet .scroll').scrollTop = scrollTop;
  }
}

/** A Paper Shredder cuts a block into ribbons, which slide down and curl away. */
function shred(fx, art, x, y) {
  const n = 7;
  const [w, h] = [art.clientWidth * 1.3, art.clientHeight * 1.3];
  fx.add({
    life: 0.95,
    draw(g, t, p) {
      g.globalAlpha = p > 0.72 ? (1 - p) / 0.28 : 1;
      for (let i = 0; i < n; i++) {
        const side = i - (n - 1) / 2;
        const q = clamp((p - Math.abs(side) * 0.03) / 0.85, 0, 1);
        g.save();
        g.translate(x + side * (w / n + q * 5), y + q * q * (110 + ((i * 5) % 4) * 30));
        g.rotate((i % 2 ? 1 : -1) * q * 0.55);
        g.drawImage(art, (art.width / n) * i, 0, art.width / n, art.height, -w / n / 2, -h / 2, w / n - 0.5, h);
        g.restore();
      }
    },
  }, true);
  fx.label(x, y - h * 0.7, 'Shredded!', { size: 30, colors: ['#fff6b0', '#ffc41c'], life: 1.05 });
  sound.rip();
}

function bagBlocks(app, box) {
  const { run } = app;
  const playing = run.phase === 'play' || run.phase === 'hit';
  const left = new Set(playing ? run.level.deck : run.bag.map((p) => p.id));
  const free = run.phase === 'shop' && !run.pack && E.smashPrice(run) === 0 && E.bagSize(run) > MIN_BAG;
  box.innerHTML = `${free ? `<p class="lead free">${sticker('shredder')}<span>Your Paper Shredder takes <b>1 block</b> out for good, for free. Tap the one to lose!</span></p>` : `<p class="lead">${playing ? `${left.size} of ${run.bag.length} still to come. Faded ones are out, and come back when the bag is empty.` : `${plural(run.bag.length, 'block')}, shuffled before every level.${run.phase === 'shop' ? ' Fewer blocks means your best ones come around more often.' : ''}`}</p>`}<div class="scroll blocks"></div><div class="foot"><p>Tap a block to see what it does.</p></div>`;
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
    ? `<p class="lead">Blockprints last the whole run.</p><div class="scroll">${mine.map((p) => `<div class="pat power"><span class="pic">${sticker(p.id)}</span><span><b>${p.name}${run.powers[p.id] > 1 ? ` ×${run.powers[p.id]}` : ''}</b><small>${words(POWER[p.id].text)}</small></span></div>`).join('')}</div>`
    : `<div class="empty"><span class="pic">${sticker('turbo')}</span><p>No Blockprints yet.<br>The shop has a new one in every stage.</p></div>`;
}

/** Why a crown you tap can't go right now. */
function notNow(run, tile) {
  if (TILE[tile.id].tap.when === 'shop') return 'It works in the shop. Tap it there!';
  if (run.phase !== 'play') return 'You can use it while you play.';
  switch (tile.id) {
    case 'volcano': return 'No lines are waiting.';
    case 'vending': return run.coins < E.vendPrice(run) ? `It takes ${E.vendPrice(run)} coins.` : 'Your booster slots are full.';
    case 'top': if (run.level.champ) return 'Not while a champion is on the board.'; // falls through
    case 'brush': case 'tweezers': return 'Once a tray. Try again next tray!';
    case 'cubby': return 'There’s no block to put away.';
    default: return 'Once a level. Try again next level!';
  }
}

/** A crown, while playing: what it does, its builds, and its button if you tap it to use it. The shop shows the same in its own panel. */
export function tileSheet(app, uid, again = false) {
  const { run } = app;
  const tile = run.tiles.find((t) => t.uid === uid);
  if (!tile) return;
  const def = TILE[tile.id];
  const at = run.tiles.indexOf(tile);
  const how = E.canTap(run, uid);
  const held = tile.id === 'cubby' && tile.held != null && E.pieceOf(run, tile.held);
  const shift = (dir) => {
    const done = E.moveTile(run, uid, Number(dir));
    if (done === 'ok') { app.save(); app.play.paintShelf(); tileSheet(app, uid, true); } else if (done === 'slots') { sound.deny(); toast(E.SLOT_MOVE, 2800); }
  };
  const tap = () => {
    if (!how) { sound.deny(); toast(notNow(run, tile)); return; }
    closeSheet();
    app.play.tapCrown(uid);
  };
  const paper = openSheet(def.name, `<div class="hero">${chip(tile.id, `t${def.tier}`)}${buildTags(def, true, true)}</div><p class="big">${words(E.tileText(tile, run))}</p>
    ${held ? `<p class="held"><span class="pic"></span>Holding: ${nameOf(held)}</p>` : ''}
    ${def.tap && !tile.lent ? `<button class="candy go ${how ? '' : 'off'}" data-do="tap" data-quiet><span>${(how || def.tap).word}</span></button>` : ''}
    ${tile.lent ? '<p class="lead">Snatcher has it. You get it back after this level.</p>' : ''}
    ${run.tiles.length > 1 ? `<div class="shift"><button class="candy knob ${at ? '' : 'off'}" data-do="shift" data-arg="-1" aria-label="Move left">${icon('left')}</button><p>Crowns work from left to right. Drag them on the shelf to change the order.</p><button class="candy knob ${at < run.tiles.length - 1 ? '' : 'off'}" data-do="shift" data-arg="1" aria-label="Move right">${icon('right')}</button></div>` : ''}`, {
    onDismiss: () => app.refresh(), cls: again ? 'still' : '', actions: { shift, tap },
  });
  if (held) $('.held .pic', paper).append(blockCanvas(held, 34, 3));
}

export function boosterSheet(app, i) {
  const { run } = app;
  const def = BOOSTER[run.boosters[i]];
  if (!def) return;
  const usable = E.canUse(run, i);
  const worn = E.isWorn(run, i);
  // Why it can't be used: an Eraser and a Trash Monster stop at the smallest bag, the same as the shop's Remove,
  // and a Devil's Deal needs a swap to give. A Trash Monster may also find only one block to eat.
  const why = run.phase !== 'play' ? ''
    : usable ? (def.id === 'monster' && E.bites(run) < def.picks ? 'It can only eat 1 block right now.' : '')
      : (def.id === 'eraser' || def.id === 'monster') && E.bagSize(run) <= MIN_BAG ? `Your bag can’t go below ${MIN_BAG} blocks.`
        : def.id === 'devil' && !E.canDeal(run) ? 'No swaps left to give. Deals took them all.' : '';
  openSheet(def.name, `<div class="hero">${chip(def.id, 'round')}<span class="kind">${worn ? 'Booster, last use' : 'Booster, one use'}</span></div><p class="big">${words(def.text)}</p>
    ${E.hasQuirk(run, 'lock') && run.phase === 'play' ? '<p class="lead">The Lock won’t let boosters work in this level.</p>' : why ? `<p class="lead">${why}</p>` : ''}
    <button class="candy go ${usable ? '' : 'off'}" data-do="use" data-quiet><span>Use it</span></button>`, {
    onDismiss: () => app.refresh(),
    actions: { use: () => { if (!usable) { sound.deny(); toast(why || 'You can’t use this right now.'); return; } closeSheet(); app.play.useOrAim(i); } },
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

/** Settings fill the screen. `back` runs once it closes, for example to show the pause menu again. */
export function settings(app, back = () => {}) {
  const s = meta.settings;
  const slider = (key, label, pic) => `<div class="slide" data-key="${key}"><p>${art(pic)}<span>${label}</span><b>${s[key]}%</b></p>
    <div class="track ${key}" role="slider" tabindex="0" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${s[key]}" aria-valuetext="${s[key]}%"><span class="segs">${'<i></i>'.repeat(10)}</span><span class="grip"></span></div></div>`;
  const toggle = (key, label, pic) => `<button class="toggle" role="switch" aria-checked="${!!s[key]}" data-do="flip" data-arg="${key}" data-quiet>${pic}<span>${label}</span><i class="sw"><em>${s[key] ? 'On' : 'Off'}</em></i></button>`;
  closeSheet(); // the pause menu, when it was opened from there
  const cover = openCover('settings', `
    ${sparkles(18, 5)}<div class="deco puffs">${cloud('p1')}${cloud('p2')}${cloud('p3')}</div>
    <header class="bar"><button class="candy blue knob back" data-do="back" aria-label="Back">${art('arrowback')}</button>${title([['Settings', 'white']])}</header>
    <div class="peek">${note(false)}${note(true)}${mascot('music')}</div>
    <section class="slab knobs">
      ${slider('volume', 'Sound volume', 'speaker')}
      ${slider('music', 'Music volume', 'tune')}
      ${slider('shake', 'Screen shake', 'shake')}
      <hr>
      <div class="speed"><p>${art('bolt')}<span>Game speed</span></p><div class="speeds" role="radiogroup" aria-label="Game speed">${SPEEDS.map((v) => `<button role="radio" aria-checked="${s.speed === v}" data-do="speed" data-arg="${v}" data-quiet>${v}<small>×</small></button>`).join('')}</div></div>
      <hr>${toggle('calm', 'Reduce motion', art('feather'))}
      ${buzz.can ? `<hr>${toggle('buzz', 'Vibration', art('buzz'))}` : ''}
      <hr>${toggle('symbols', 'Symbols', '<span class="syms"></span>')}
    </section>
    <button class="rowbtn" data-do="data">${art('gear')}<span>Game data</span>${art('chevron')}</button>
    <button class="candy go soft wide done" data-do="back">${art('tick')}<span>Done</span></button>
    <p class="ver" aria-hidden="true">v${GAME_VERSION}</p>`, {
    back: () => { closeCover(); back(); },
    data: () => gameData(),
    speed: (v, node) => {
      s.speed = Number(v);
      saveMeta();
      app.applySettings();
      for (const b of $$('.speeds button', cover)) b.setAttribute('aria-checked', b === node);
      bump(node, 1.15);
      sound.flip(SPEEDS.indexOf(s.speed));
      buzz.go(8);
    },
    flip: (key, node) => {
      s[key] = !s[key];
      saveMeta();
      app.applySettings();
      node.setAttribute('aria-checked', s[key]);
      $('em', node).textContent = s[key] ? 'On' : 'Off';
      sound[s[key] ? 'tease' : 'back'](2);
      if (key === 'buzz' && s.buzz) buzz.go(25);
      if (key === 'symbols') paintSymbols(cover, true);
    },
  }, 0.14);
  paintTitles(cover);
  paintSymbols(cover, false);
  $$('.knobs > *', cover).forEach((node, i) => node.style.setProperty('--i', i));
  for (const track of $$('.track', cover)) wireSlider(track, app, cover);
  // The mascot nods along, a little faster when the game is.
  cover.style.setProperty('--beat', `${(0.6 / Math.sqrt(s.speed)).toFixed(2)}s`);
  // Held down for five seconds, the version number opens something else. Nothing shows that it is being held.
  const ver = $('.ver', cover);
  let hold = null;
  const letGo = () => clearTimeout(hold);
  ver.addEventListener('pointerdown', () => { letGo(); hold = setTimeout(() => { if (ver.isConnected) app.testPanel(); }, 5000); });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) ver.addEventListener(type, letGo);
  ver.addEventListener('contextmenu', (e) => e.preventDefault());
}

/** The five colors as little blocks, showing their shapes when Symbols is on. */
function paintSymbols(cover, pop) {
  const box = $('.syms', cover);
  if (!box) return;
  const size = 26;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  box.replaceChildren(...PAINT.map((_, c) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.round(size * dpr);
    canvas.style.width = canvas.style.height = `${size}px`;
    canvas.getContext('2d').drawImage(square({ c }, size * dpr), 0, 0);
    if (pop) move(canvas, [{ transform: 'scale(.4) rotate(-20deg)' }, { transform: 'none' }], { duration: 360, delay: c * 45, fill: 'backwards' });
    return canvas;
  }));
}

/** A row of ten segments with a grip that follows the finger, in steps of 10%. */
function wireSlider(track, app, cover) {
  const key = track.closest('.slide').dataset.key;
  const label = $('b', track.closest('.slide'));
  const paint = () => {
    const v = meta.settings[key];
    $$('.segs i', track).forEach((seg, i) => seg.classList.toggle('on', i < v / 10));
    track.style.setProperty('--v', v / 100);
    track.setAttribute('aria-valuenow', v);
    track.setAttribute('aria-valuetext', `${v}%`);
    label.textContent = `${v}%`;
  };
  const set = (raw) => {
    const v = Math.max(0, Math.min(100, Math.round(raw / 10) * 10));
    if (v === meta.settings[key]) return;
    meta.settings[key] = v;
    app.applySettings();
    paint();
    const seg = $$('.segs i', track)[Math.max(0, v / 10 - 1)];
    if (v) bump(seg, 1.3, 180);
    if (key === 'volume') sound.count(v / 10);
    else if (key === 'music') music.taste();
    else if (!calm()) {
      // A taste of the new shake on the panel itself.
      const p = (v / 100) * 7;
      move($('.knobs', cover), [0, 1, -0.9, 0.7, -0.4, 0].map((k, i) => ({ transform: `translate(${k * p}px, ${(i % 2 ? -0.5 : 0.4) * k * p}px)` })), { duration: 300, easing: 'ease-out' });
    }
    buzz.go(4);
  };
  const at = (e) => {
    const b = track.getBoundingClientRect();
    return ((e.clientX - b.left - 4) / (b.width - 8)) * 100 + 5;
  };
  track.addEventListener('pointerdown', (e) => {
    track.setPointerCapture?.(e.pointerId);
    track.classList.add('held');
    sound.unlock();
    set(at(e));
  });
  track.addEventListener('pointermove', (e) => { if (track.classList.contains('held')) set(at(e)); });
  const up = () => { if (!track.classList.contains('held')) return; track.classList.remove('held'); saveMeta(); };
  track.addEventListener('pointerup', up);
  track.addEventListener('pointercancel', up);
  track.addEventListener('lostpointercapture', up);
  track.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -10, ArrowDown: -10, ArrowRight: 10, ArrowUp: 10 }[e.key];
    if (!step) return;
    e.preventDefault();
    set(meta.settings[key] + step);
    saveMeta();
  });
  paint();
}

/** Records, and the way to start over. */
function gameData() {
  const open = MAPS.filter(isOpen).length;
  openSheet('Game data', `
    <div class="stats"><div><b>${fmt(meta.best.clear)}</b><small>Best clear</small></div><div><b>${meta.best.stage || 1}</b><small>Best stage</small></div><div><b>${fmt(meta.runs)}</b><small>Runs</small></div><div><b>${fmt(meta.wins)}</b><small>Wins</small></div></div>
    <p class="lead">${open} of ${MAPS.length} maps open · ${TILES.filter((t) => meta.tiles.includes(t.id)).length} of ${TILES.length} crowns found · Most lines at once: ${meta.lines}</p>
    <button class="link" data-do="erase">${icon('trash')}Erase everything</button>`, {
    onDismiss: () => {},
    actions: {
      erase: () => confirm('Erase all?', 'This deletes your runs, records, maps, tokens, stickers and achievements from this phone. It can’t be undone.', 'Erase', () => { eraseAll(); location.reload(); }, gameData),
    },
  });
}

export function book() {
  const have = TILES.filter((t) => meta.tiles.includes(t.id)).length;
  // Every boss, then the champions of the maps (the Block King is Classic's).
  const bosses = [...BOSSES, FINAL_BOSS, ...CHAMPS.filter((c) => c.id !== FINAL_BOSS.id)];
  const beaten = bosses.filter((b) => meta.bosses.includes(b.id)).length;
  const blank = '<span class="tile blank">?</span>';
  // A locked crown shows its padlock, found before or not: tap it to read what opens it.
  const cell = (t) => {
    if (isLocked(meta, t.id)) return `<button data-lock="${t.id}" aria-label="A locked crown"><span class="tile blank lock">${padlock()}</span></button>`;
    return meta.tiles.includes(t.id) ? `<button data-tile="${t.id}" aria-label="${t.name}">${chip(t.id, `t${t.tier}`)}</button>` : blank;
  };
  // The crowns by build, rarest last: a duo has a shelf of its own, and so do the wild ones and the bosses' crowns.
  const shelves = [
    ...BUILDS.map((b) => [b.name, TILES.filter((t) => !t.boss && t.builds?.length === 1 && t.builds[0] === b.id), b.colors]),
    ['Duos', TILES.filter((t) => !t.boss && t.builds?.length > 1), ['#fff', '#cfd8ff']],
    ['Wild', TILES.filter((t) => !t.boss && !t.builds?.length), ['#fff3a6', '#ff8fd6']],
    ['Boss crowns', TILES.filter((t) => t.boss), ['#ffb3c0', '#d61f45']],
  ];
  const paper = openSheet('Stickers', `<div class="scroll book">
    ${shelves.map(([name, list, [a, b]]) => {
    const sorted = [...list].sort((x, y) => x.tier - y.tier);
    return `<h3><span class="bt" style="--a:${a};--b:${b}">${name}</span><small>${list.filter((t) => meta.tiles.includes(t.id)).length} of ${list.length}</small></h3><div class="wall">${sorted.map(cell).join('')}</div>`;
  }).join('')}
    <h3>Bosses beaten<small>${beaten} of ${bosses.length}</small></h3><div class="wall four">${bosses.map((b) => (meta.bosses.includes(b.id) ? `<button data-boss="${b.id}" aria-label="${b.name}">${sticker(b.id)}</button>` : blank)).join('')}</div>
    ${D.tornPage()}</div><div class="foot"></div>`, { onDismiss: () => {}, cls: 'tall' });
  D.fillPage(paper);

  // What the chosen sticker does stands below, until something else is pressed.
  let chosen = null;
  const choose = (node) => {
    chosen?.classList.remove('on');
    chosen = node === chosen ? null : node;
    if (!chosen) {
      $('.foot', paper).innerHTML = `<p class="lead">${have || beaten ? `You have ${have + beaten} of ${TILES.length + bosses.length}. Tap one to read about it.` : 'Buy crowns and beat bosses to fill this book.'}</p>`;
      return;
    }
    chosen.classList.add('on');
    bump(chosen, 1.2);
    sound.tap();
    const { tile, boss, lock } = chosen.dataset;
    if (lock) {
      const d = TILE[lock];
      $('.foot', paper).innerHTML = d.hidden
        ? `<p><b>???<span class="kind">Locked</span></b><span class="deed">${words(lockText(lock, bossName))}</span></p>`
        : `<p><b>${d.name}<span class="kind">Locked</span></b>${buildTags(d, true, true)}${words(d.text({ n: d.n ?? 0 }))}<span class="deed">${padlock()}${words(lockText(lock, bossName))}</span></p>`;
      return;
    }
    const d = tile ? TILE[tile] : bosses.find((b) => b.id === boss);
    const about = tile ? d.text({ n: d.n ?? 0 }) : d.book || d.text || `The champion of ${MAP[d.map].name}.`;
    $('.foot', paper).innerHTML = `<p><b>${d.name}${tile ? '' : `<span class="kind">${d.map ? 'Champion' : 'Boss'}</span>`}</b>${tile ? buildTags(d, true, true) : ''}${words(about)}</p>`;
  };
  paper.addEventListener('click', (e) => { if (!e.target.closest('.foot')) choose(e.target.closest('.wall button')); });
  choose(null);
}

// ================================================================ achievements

/** An achievement's badge picture. Patterns and blocks are drawn once the badge is on the page: see fillBadges. */
const FOLDER = { power: 'powers', pack: 'packs' };
function featArt([kind, id]) {
  if (kind === 'icon') return iconPic(id);
  if (kind === 'boss') return sticker(id);
  if (kind === 'token') return tokenArt(id);
  if (kind === 'booster') return chip(id, 'round');
  if (kind === 'pattern') return `<span class="patpic" data-pat="${id}"></span>`;
  if (kind === 'block') return `<span class="blockpic" data-block="${id}"></span>`;
  return `<img class="pic" src="img/${FOLDER[kind]}/${id}.webp" alt="" draggable="false">`;
}

const badge = (f) => `<span class="award">${featArt(f.pic)}${f.tag ? `<i class="num">${f.tag}</i>` : ''}</span>`;

function fillBadges(box) {
  for (const node of $$('[data-pat]', box)) node.append(patternCanvas(node.dataset.pat, 44));
  for (const node of $$('[data-block]', box)) node.append(blockCanvas({ shape: 'dot', color: Number(node.dataset.block) }, 30, 1));
}

/** The medal on the title lights up while there are achievements the player hasn't looked at yet. */
export function markFeats() {
  $('#title [data-do="feats"]')?.classList.toggle('fresh', (meta.fresh || []).length > 0);
}

/** Every achievement: earned ones in color, the rest grey, with how far along the long ones are. */
export function achievements(back = () => {}) {
  const fresh = new Set(meta.fresh || []);
  const has = (f) => !!meta.feats?.[f.id];
  const row = (f, i) => {
    const got = has(f);
    const hide = f.hidden && !got; // a secret says nothing until it is found
    const [n, need] = got ? [] : f.count?.(meta, isOpen) || [];
    const bar = need ? `<span class="bar" role="img" aria-label="${fmt(Math.min(n, need))} of ${fmt(need)}"><i style="--p:${Math.min(1, n / need).toFixed(3)}"></i><em>${fmt(Math.min(n, need))} / ${fmt(need)}</em></span>` : '';
    return `<li class="${got ? 'got' : ''} ${hide ? 'secret' : ''} ${fresh.has(f.id) ? 'new' : ''}" style="--i:${i}">${badge(hide ? { ...f, pic: ['icon', 'mystery'] } : f)}<span class="what"><b>${hide ? '???' : f.name}</b><small>${hide ? '???' : f.text}</small>${bar}</span><span class="mark">${got ? art('tick') : padlock()}</span></li>`;
  };
  const paper = openSheet('Achievements', `<p class="lead feathead"><b>${earned(meta)}</b> of ${FEATS.length} earned</p><div class="scroll feats">
    ${FEAT_GROUPS.map(([id, name]) => {
    const list = FEATS.filter((f) => f.group === id);
    return `<h3>${name}<small>${list.filter(has).length} of ${list.length}</small></h3><ul>${list.map(row).join('')}</ul>`;
  }).join('')}</div>`, { onDismiss: back, cls: 'tall' });
  fillBadges(paper);
  // Looked at: the medal on the title goes quiet, and next time nothing is marked new.
  if (fresh.size) { meta.fresh = []; saveMeta(); markFeats(); }
}

/** A banner from the top for an achievement just earned. `done` runs once it has gone. */
export function featBanner(id, done = () => {}) {
  const f = FEAT[id];
  if (!f) { done(); return; }
  const node = document.createElement('button');
  node.className = 'featpop';
  node.type = 'button';
  node.setAttribute('aria-live', 'polite');
  node.innerHTML = `${badge(f)}<span class="what"><small>Achievement!</small><b>${f.name}</b><em>${f.text}</em></span>`;
  fillBadges(node);
  document.body.append(node);
  sound.achieve();
  buzz.go([12, 40, 18]);
  let gone = false;
  const close = () => {
    if (gone) return;
    gone = true;
    node.classList.add('out');
    setTimeout(() => { node.remove(); done(); }, calm() ? 0 : 320);
  };
  node.addEventListener('click', close);
  setTimeout(close, 3300);
}

/** A banner from the top for a crown just opened, like an achievement's. `done` runs once it has gone. */
export function crownBanner(id, done = () => {}) {
  const d = TILE[id];
  if (!d) { done(); return; }
  const node = document.createElement('button');
  node.className = 'featpop crownpop';
  node.type = 'button';
  node.setAttribute('aria-live', 'polite');
  const why = d.boss ? `It can turn up in the shop now, and it waits there after every win over ${d.hidden ? 'him' : bossName(d.boss)}.` : 'It can turn up in the shop now.';
  node.innerHTML = `<span class="award">${chip(id, `t${d.tier}`)}</span><span class="what"><small>Crown unlocked!</small><b>${d.name}</b><em>${why}</em></span>`;
  document.body.append(node);
  sound.achieve();
  buzz.go([12, 40, 18]);
  let gone = false;
  const close = () => {
    if (gone) return;
    gone = true;
    node.classList.add('out');
    setTimeout(() => { node.remove(); done(); }, calm() ? 0 : 320);
  };
  node.addEventListener('click', close);
  setTimeout(close, 3600);
}

export function help(back = () => {}) {
  const parts = [
    ['single', 'Pop lines', 'Drag all three blocks from your tray onto the board to get the next tray. Fill a whole row or column and it pops.'],
    ['eq', 'Points × Boost', 'Every pop scores <b class="k-p">Points</b> × <b class="k-b">Boost</b>. Points come from the squares. Boost comes from popping many lines at once, so four together beat four apart by a mile.'],
    ['lamps', 'Combos', 'Pop again with one of your next two blocks to grow your combo. Every step adds <b class="k-b">Boost</b>.'],
    ['swap', 'Swaps', 'Tap Swap, then the block you want to trade for a new one. If nothing fits, skip to the next tray.'],
    ['hammer', 'Boosters', 'The round slots beside your crowns hold boosters. Each one works once: tap it when you need it. Find more in Booster Packs.'],
    ['coinflip', 'Chaos', 'Chaos Packs hold wilder boosters, and some of them have a catch: a Coin Flip can halve your score, and a Jackpot costs a tray. Read the card before you take one.'],
    ['doubleup', 'Goals', 'Reach the goal before your trays run out. Then cash in, with 1 coin for every unused tray, or keep going: double the goal is a Superpop and wins a booster. Your run is safe either way.'],
    ['trophy', 'Crowns', 'Crowns do something on every pop, from left to right along your shelf. Each one belongs to a build, a way to play, and crowns of the same build work together. They come as Bricks, Stacks, Towers and, once in a while, a Monument. Some you tap to use: tap a crown to read about it.'],
    ['magnet', 'The shop', 'The two cards on top are mostly crowns, now and then an effect, a pattern or a booster. Can’t afford one yet? Hold it for 1 coin and it waits for you in the next shop. The Blockprint lasts the whole run.'],
    ['pack', 'Packs', 'A pack lets you pick a block, an effect, a pattern to level up, a booster, a crown or a chaos booster. A Chunk pack shows 5 to pick from, and a Cluster pack lets you take 2 of its 5. A Crown Pack opens even with a full shelf: sell a crown to make room.'],
    ['slimeball', 'Bosses', `The third level of every stage is a boss with a trick up its sleeve. The last one, ${levelName(LAST_STAGE, 2)}, is the map’s champion: beat it to win the run.`],
    ['stopwatch', 'The last fight', `${levelName(LAST_STAGE, 2)} is against the clock. When your trays run out there, the run goes on: you lose some of your score and get a new set of trays. Reach the goal before the time is up.`],
    ['token', 'Maps and tokens', 'Every run starts with a map and a token. Maps are boards with their own shape and rules, and more of them open as you get further. Every map has 5 tokens, and each one makes the game harder. Each map starts with only the White Token: win a run with the hardest token you have on a map to open the next one there.'],
  ];
  const paper = openSheet('How to play', `<div class="scroll">${parts.map(([art, name, text]) => `<section class="tip"><span class="pic" data-art="${art}"></span><span><h3>${name}</h3><p>${text}</p></span></section>`).join('')}</div><button class="candy go" data-do="ok"><span>Got it</span></button>`, { onDismiss: back, cls: 'tall', actions: { ok: () => { closeSheet(); back(); } } });
  const art = {
    single: () => patternCanvas('single', 54),
    eq: () => '<span class="eq"><b class="p">40</b><b class="b">5</b></span>',
    lamps: () => '<span class="lamps"><i class="on"></i><i></i></span>',
    swap: () => icon('swap'),
    token: () => tokenArt(TOKEN.green),
    stopwatch: () => iconPic('stopwatch'),
    pack: () => `<span class="pack">${packArt('tiles', 'cluster')}</span>`,
  };
  for (const node of $$('[data-art]', paper)) {
    const id = node.dataset.art;
    const got = art[id] ? art[id]() : id === 'slimeball' ? sticker(id) : chip(id, BOOSTER[id] ? 'round' : 't2');
    if (typeof got === 'string') node.innerHTML = got; else node.append(got);
  }
}
