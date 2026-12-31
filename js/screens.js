// Every sheet and full-color screen outside the board and the shop.
import { PAINT, blockCanvas, mapCanvas, patternCanvas, square } from './art.js';
import { cardFile, cardText, dayName, link } from './card.js';
import { patternPays } from './cards.js';
import { GAME_VERSION } from './content.js';
import { FEAT, FEATS, FEAT_GROUPS, earned } from './feats.js';
import { calm } from './fx.js';
import { helpHtml, helpPictures } from './help.js';
import { icon } from './icons.js';
import { COIN, boosterArt, bossArt, chip, powerArt, stepsOf, tagsOf, tokenArt, words } from './look.js';
import { art, bigStar, boardPreview, cloud, hands, iconPic, island, mapBadge, mascot, note, padlock, paintTitles, paintedHead, pointer, sparkles, title, titlePic } from './looks.js';
import * as music from './music.js';
import * as G from './rules.js';
import { SHAPES } from './shapes.js';
import { buzz, sound } from './sound.js';
import { SPEEDS, dailyLink, dailyResult, eraseAll, further, isOpen, loadRun, meta, saveMeta, today, topToken } from './store.js';
import * as T from './story.js';
import { $, $$, bump, closeCover, closeSheet, coverOpen, fmt, heartSvg, move, one, openCover, openSheet, plural, seat, times, toast } from './ui.js';
import { isLocked, lockText } from './unlocks.js';

// The mockups set level names with an en dash ("2–1"). Only where the round type is used: the title letters have no en dash.
const dashed = (name) => name.replace('-', '–');
/** Every boss there is, then the champions of the maps. */
const BOSSES = [...G.BOSSES[1], ...G.BOSSES[2], ...G.CHAMPS].map((id) => G.FIGHTS[id]);
const championOf = (map) => G.FIGHTS[G.MAP[map].champ];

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
  const note = going ? `At ${G.levelOf(daily)}` : !done ? 'New!' : done.won ? 'Won!' : `Got to ${done.at}`;
  return { run, date, done: going ? null : done, going, note, installed: isInstalled(), level: run && (G.mapOf(run).proto ? 'Prototype' : `Level ${G.levelOf(run)}`) };
}

function confirm(title, text, yes, then, back = () => {}) {
  openSheet(title, `<p class="lead">${text}</p><div class="duo"><button class="candy blue" data-do="no"><span>Go back</span></button><button class="candy red" data-do="yes"><span>${yes}</span></button></div>`, {
    onDismiss: back,
    actions: { no: () => { closeSheet(); back(); }, yes: () => { closeSheet(); then(); } },
  });
}

/** For somebody who has played before there were these rules: what is new, once. `then`: what they see after it. */
export function returned(app, then = () => {}) {
  const was = meta.returned;
  const done = () => { delete meta.returned; saveMeta(); };
  openSheet('New rules!', `<p class="lead">Popcade plays in a new way now.</p>
    <ul class="know">
      <li><span class="pic"><i class="minibar"><i></i></i></span><span>Pop lines to <b>fill the bar</b>. There are no trays to count and no clock.</span></li>
      <li><span class="pic">${heartSvg()}</span><span>When no block fits, you lose a <b>heart</b>. You have 3 for the whole run.</span></li>
      <li><span class="pic">${chip('trophy')}</span><span>Crowns, bosses and Blockprints all work in a new way.</span></li>
    </ul>
    <p class="lead">Your maps, tokens and achievements are all still here.${was === 'run' ? ' Only the run you were in could not go on.' : ''}</p>
    <button class="candy go" data-do="steps"><span>Show me in 4 moves</span></button><button class="candy blue" data-do="ok"><span>I’ll find out</span></button>`, {
    onDismiss: () => { done(); then(); },
    actions: { ok: () => { closeSheet(); done(); then(); }, steps: () => { closeSheet(); done(); app.teach(() => app.quit(then)); } },
  });
}

const gotTo = (who, { won, at }) => `${who} ${won ? 'beat every stage' : `got to level ${at}`}`;

export function dailyDone(app, date, result) {
  sendDaily(date, result)('Daily done', `${result.won ? `You beat ${championOf(result.map).name}!` : `${gotTo('You', result)}.`} Your biggest pop was <b>${fmt(result.best)}</b>.<br>A new one starts at midnight.`);
}

/** Somebody has opened a daily that was sent to them. `sent`: what its link says, { date, at, won } (store.js). */
export function challenge(app, sent) {
  const { date, done, going } = titleState();
  const theirs = gotTo('They', sent);
  if (sent.date === date && done) {
    const won = further(done, sent);
    sendDaily(date, done)('Daily done', `${gotTo('You', done)}. ${theirs}.<br><b>${won > 0 ? 'You win!' : won < 0 ? 'They win this time!' : 'It’s a draw!'}</b>`);
    return;
  }
  const text = sent.date === date
    ? `A friend sent you today’s Daily.<br><b>${theirs}.</b><br>Same map, same bosses. ${sent.won ? 'Can you do it too?' : 'Can you get further?'}`
    : `A friend sent you the Daily of ${dayName(sent.date)}.<br><b>${theirs}.</b><br>Today’s is a different one. ${done ? 'You have played it already!' : 'Give it a go!'}`;
  openSheet('Daily challenge', `<div class="dailypic">${iconPic('daily')}</div><p class="lead">${text}</p>
    <button class="candy go" data-do="play"><span>${done ? 'See how it went' : going ? 'Keep playing' : 'Play the Daily'}</span></button>`, {
    actions: { play: () => { closeSheet(); app.daily(); } },
  });
}

/**
 * A finished daily that can be sent: its end screen as a picture (js/card.js), and words with a link that opens that
 * daily. They go out one at a time, as an iPhone loses the picture when words come along, or sends nothing at all.
 * The picture is drawn `wait` ms after its button shows, so that a tap can hand it over at once: a phone only opens
 * its share sheet straight from a tap. `on`: the class of the cover it is for; once that is gone, it isn't drawn.
 * Returns what shows the sheet: `(title, lead)`.
 */
function sendDaily(date, result, wait = 0, on = '') {
  let job = null;
  const made = () => (job ||= cardFile(date, result).catch(() => null));
  const timer = setTimeout(() => { if (!on || (coverOpen() && $('#cover').classList.contains(on))) made(); }, wait);
  const words = `${cardText(date, result)}\n${link()}${dailyLink(date, result)}`;
  return (title = 'Send your Daily', lead = '') => {
    clearTimeout(timer);
    showDaily(title, lead, made(), words);
  };
}

/** Can this phone's share sheet take a picture? */
const takesPictures = () => !!navigator.canShare?.({ files: [new File(['-'], 'popcade.png', { type: 'image/png' })] });

/** The sheet with a finished daily: its picture, and the buttons that send it. `made`: the picture, once it is drawn. */
function showDaily(title, lead, made, words) {
  const sends = takesPictures();
  let pic = null;
  let last = 0;
  /** Opens the share sheet. False if it didn't open, so that there is something else to try. */
  const send = async (what) => {
    if (performance.now() - last < 700) return true; // the second tap of a double tap
    last = performance.now();
    try { await navigator.share(what); } catch (err) { return err.name === 'AbortError'; }
    return true;
  };
  const actions = {
    // Other phones put the words under the picture.
    pic: async () => { if (!await send(isApple() ? { files: [pic.file] } : { files: [pic.file], text: words })) toast('That did not open. Hold the picture to save it.', 3600); },
    link: async () => { if (!navigator.share || !await send({ text: words })) copyWords(words); },
    save: () => { const a = Object.assign(document.createElement('a'), { href: pic.url, download: pic.file.name }); document.body.append(a); a.click(); a.remove(); },
    copy: () => copyPicture(pic, words),
  };
  // The green ones need the picture.
  const green = (id, name) => `<button class="candy go" data-do="${id}" disabled>${id === 'pic' ? icon('share') : ''}<span>${name}</span></button>`;
  const blue = `<button class="candy blue" data-do="link">${navigator.share ? icon('share') : ''}<span>${navigator.share ? 'Link' : 'Copy link'}</span></button>`;
  const duo = (...two) => `<div class="duo">${two.join('')}</div>`;
  const hint = sends ? 'Send it to a friend, or hold the picture to save it.' : isApple() ? 'Hold the picture to save it.' : '';
  const paper = openSheet(title, `${lead ? `<p class="lead">${lead}</p>` : ''}<div class="cardpic"></div>${hint ? `<p class="lead hold">${hint}</p>` : ''}
    ${sends ? duo(green('pic', 'Picture'), blue) : isApple() ? duo(green('copy', 'Copy picture'), blue) : duo(green('save', 'Save picture'), green('copy', 'Copy picture')) + blue}`, { actions });
  made.then((p) => {
    const box = $('.cardpic', paper);
    if (!box?.isConnected) return;
    pic = p;
    if (pic) {
      box.innerHTML = `<img src="${pic.url}" alt="Your daily, as a picture">`;
      for (const node of $$('[disabled]', paper)) node.disabled = false;
      return;
    }
    // It couldn't be drawn. There is still the link.
    for (const node of [box, $('.hold', paper), ...$$('[disabled]', paper)]) node?.remove();
    const row = $('.duo', paper);
    row.replaceWith(...row.children);
  });
}

async function copyWords(words) {
  try {
    await navigator.clipboard.writeText(words);
    toast('Copied! Paste it anywhere.');
  } catch {
    toast('That did not work here.');
  }
}

async function copyPicture(pic, words) {
  try {
    await navigator.clipboard.write([new ClipboardItem({ [pic.file.type]: pic.file })]);
    toast('Picture copied! Paste it anywhere.');
  } catch {
    copyWords(words);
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
  openSheet('Get the app', `<p class="lead">Play full screen, even offline.</p><ol class="steps">${steps.map((s) => `<li><span>${s}</span></li>`).join('')}</ol><button class="candy go" data-do="ok"><span>Got it</span></button>`, { actions: { ok: closeSheet } });
}

// ================================================================ a new run

const tokenOf = (n) => G.TOKENS[n - 1];
/** The rules of token `n`, as a row of little labels. Its own new ones stand out. */
const pills = (n) => G.tokenRules(n).map((rule) => `<i class="${tokenOf(n).rules?.includes(rule) ? 'new' : ''}">${rule}</i>`).join('');

/** Every run starts here: choose a map, then a token. Each map opens its tokens one by one. */
export function setup(app) {
  const old = loadRun('run');
  // Once he has quit a run on the player, his own game is the last card: the Prototype.
  const list = T.story().proto ? [...G.MAPS, G.MAP.prototype] : G.MAPS;
  let k = Math.max(0, list.findIndex((map) => map.id === meta.last?.map && isOpen(map)));
  let want = meta.last?.difficulty || 1;   // the token chosen last: every map shows it, or the hardest one it has open
  let token = 1;
  const locked = (n) => n > topToken(list[k].id);
  /** Why this can't be played yet, or nothing. */
  const blocked = () => (list[k].proto ? '' : !isOpen(list[k]) ? `${list[k].unlock.text} to open this map.` : locked(token) ? `Win with the ${tokenOf(token - 1).name} on ${list[k].name} to open this one.` : '');

  const cover = openCover('setup', `
    <header class="head"><button class="candy blue knob" data-do="back" aria-label="Back">${icon('back')}</button><h2 class="fat">New run</h2></header>
    <div class="carousel"><button class="candy knob" data-do="turn" data-dir="-1" aria-label="Previous map">${icon('left')}</button><div class="mapbox"></div><button class="candy knob" data-do="turn" data-dir="1" aria-label="Next map">${icon('right')}</button></div>
    <div class="dots">${list.map((map) => `<i class="${isOpen(map) ? '' : 'shut'}"></i>`).join('')}</div>
    <div class="tokens">${G.TOKENS.map(({ n }) => `<button data-do="token" data-n="${n}" data-quiet>${tokenArt(n)}${icon('lock')}</button>`).join('')}</div>
    <div class="terms"></div>
    <button class="candy go big" data-do="go" data-quiet><span>Start</span></button>
    <p class="fine${old ? '' : ' opens'}">${old ? `This replaces your run at ${G.mapOf(old).proto ? 'Prototype' : `level ${G.levelOf(old)}`}.` : 'Win a run to open the next token on that map.'}</p>`, {
    back: () => { closeCover(); app.title.enter(false); },
    turn: (node) => turn(Number(node.dataset.dir)),
    token: (node) => {
      token = want = Number(node.dataset.n);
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
  /** The board on its card, as big as there is room for. On a very short screen there is none, and the name is enough. */
  const draw = (art, id) => {
    art.replaceChildren();
    if (art.clientHeight > 40) art.append(mapCanvas(G.MAP[id], art.clientWidth, art.clientHeight));
  };
  const paint = (dir = 0) => {
    const was = box.lastElementChild;
    const now = card();
    box.append(now);
    const art = $('.art', now);
    draw(art, list[k].id);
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
    $$('.terms i', cover).forEach((pill, i) => move(pill, [{ transform: 'scale(0)' }, { transform: 'none' }], { duration: 260, delay: i * 35, fill: 'backwards' }));
  };
  const paintToken = () => {
    for (const b of $$('.tokens button', cover)) {
      const n = Number(b.dataset.n);
      b.classList.toggle('on', n === token);
      b.classList.toggle('locked', locked(n));
      b.setAttribute('aria-label', `${tokenOf(n).name}${locked(n) ? ', locked' : ''}`);
    }
    const { name, rules = [], text } = tokenOf(token);
    if (list[k].proto) {
      $('.terms', cover).innerHTML = `<span class="nothing">?</span><div><h3>No tokens</h3><p>One long fight. No crowns, no boosters, no swaps, no shop.</p></div>`;
      paintStart();
      return;
    }
    $('.terms', cover).innerHTML = `${tokenArt(token)}<div><h3>${name}</h3><p>${locked(token) ? `${rules.map((rule) => `<i class="new">${rule}</i>`).join('')}<span>Win with the ${tokenOf(token - 1).name} on ${list[k].name} to open it.</span>` : pills(token) || text}</p></div>`;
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
  new ResizeObserver(() => { const art = $('.map:last-child .art', box); if (art) draw(art, list[k].id); }).observe(box); // a browser's bars come and go
}

// ================================================================ before a fight

/**
 * His game's stage screen: a stage screen gone wrong. Its words churn, it shakes, it tears into bands and folds
 * away into a line, and his game is on.
 */
export function protoIntro(app) {
  const bars = G.sizesOf(app.run).length;
  const cover = openCover('stage proto', `
    <div class="deco sky">${cloud('c1')}${cloud('c2')}${cloud('c3')}</div>${sparkles(16, 3)}
    <div class="deco ground">${cloud('g0', true)}${cloud('g1', true)}${cloud('g2', true)}${cloud('g3', true)}</div>
    ${title([['Stage', 'white'], ['?', 'gold']])}
    <p class="stagepill"><span><span>Prototype</span> <i class="dot" aria-hidden="true"></i> <span>no tokens</span></span></p>
    <div class="lvls"><div class="lvl now foe" style="--i:0"><b class="name">His game</b><span class="pic nothing">?</span><small>Break</small><strong>${plural(bars, 'bar')}</strong></div></div>
    <div class="bosscard"><div><p><em>Boss</em><b>???</b></p><span class="tell">One long fight, on boards he borrows. No crowns, no boosters, no swaps.</span></div></div>
    <button class="candy go big" data-do="go"><span>Let’s go!</span>${art('chevron')}</button>`, { go: () => done() }, 0.16);
  paintTitles(cover);
  let gone = false;
  const done = () => {
    if (gone || !cover.classList.contains('proto')) return;
    gone = true;
    app.begin();
  };
  const later = (ms, fn) => setTimeout(() => { if (!gone && cover.classList.contains('proto')) fn(); }, calm() ? ms / 3 : ms);
  music.ready('machine'); // his song starts with his words, in a few seconds
  sound.level();
  later(700, () => {
    cover.classList.add('glitch');
    sound.fuzz();
    buzz.go([20, 30, 20]);
    for (const node of $$('.stagepill span span, .lvl .name, .bosscard b, .bosscard .tell, [data-do="go"] span', cover)) T.scramble(node, node.textContent, 900);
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
  const map = G.mapOf(run);
  const stage = G.stageOf(run);
  const endless = stage > G.STAGES;
  const where = run.daily ? 'Daily run' : endless ? 'Endless' : `${stage} of ${G.STAGES}`;
  const track = endless ? '' : `<div class="road" aria-label="Stage ${stage} of ${G.STAGES}">${Array.from({ length: G.STAGES }, (_, i) => {
    const state = i + 1 < stage ? 'done' : i + 1 === stage ? 'now' : '';
    const mark = state === 'done' ? art('tick') : state === 'now' ? art('pip') : '';
    return `${i ? `<i class="join ${i + 1 <= stage ? 'done' : ''}" style="--i:${i}"></i>` : ''}<b class="node ${state}" style="--i:${i}">${mark}</b>`;
  }).join('')}</div>`;
  // Nothing gives away that somebody else will take the champion's place.
  const last = run.n + 2;
  const boss = G.FIGHTS[run.fights[last].as || run.fights[last].id];
  const bars = G.sizesOf(run, last).length;
  const card = (r) => `<div class="lvl ${r === 0 ? 'now' : ''} ${r === 2 ? 'foe' : ''}" style="--i:${r}"><b class="name">${dashed(run.fights[run.n + r].at)}</b><span class="pic">${r === 2 ? bossArt(boss.id) : bigStar(r ? 'gold' : 'silver')}</span><small>${r === 2 ? 'Break' : 'Fill'}</small><strong>${r === 2 ? plural(bars, 'bar') : fmt(G.sizesOf(run, run.n + r)[0])}</strong></div>`;
  const cover = openCover('stage', `
    <div class="deco sky">${cloud('c1')}${cloud('c2')}${cloud('c3')}</div>${sparkles(16, 3)}
    <div class="deco ground">${cloud('g0', true)}${cloud('g1', true)}${cloud('g2', true)}${cloud('g3', true)}</div>
    <div class="deco isles"><span class="isle i1">${island(1)}</span><span class="isle i2">${island(2)}</span><span class="isle i3">${island(3)}</span><span class="isle i4">${island('flag')}</span></div>
    ${title([['Stage', 'white'], [String(stage), 'gold']])}
    <p class="stagepill">${tokenArt(run.token)}<span>${where} <i class="dot" aria-hidden="true"></i> ${map.name}</span></p>
    ${track}
    <div class="lvls">${pointer()}${card(0)}${card(1)}${card(2)}</div>
    <div class="bosscard"><span class="mini"></span><div><p><em>${boss.last ? 'Champion' : 'Boss'}</em><b>${boss.name}</b></p><span class="tell">${boss.text}</span></div></div>
    <button class="candy go big" data-do="go"><span>Let’s go!</span>${art('chevron')}</button>`, { go: () => app.begin() }, 0.16);
  paintTitles(cover);
  const box = $('.mini', cover);
  box.append(boardPreview(map, G.pictureOf(run, last), Math.max(40, box.clientWidth - 4)));
  box.insertAdjacentHTML('beforeend', `<span class="who">${bossArt(boss.id)}</span>`);
  // More than three lines of the boss's words: the card keeps its full padding under them
  const tell = $('.bosscard .tell', cover);
  if (tell.offsetHeight > parseFloat(getComputedStyle(tell).lineHeight) * 3.5) tell.closest('.bosscard').classList.add('long');
  const later = (ms, fn) => setTimeout(() => { if (cover.classList.contains('stage')) fn(); }, calm() ? 0 : ms);
  for (let i = 1; i < Math.min(stage, G.STAGES + 1); i++) later(260 + i * 80, () => sound.count(i));
  later(300 + Math.min(stage, G.STAGES) * 80, () => sound.level());
  for (let i = 0; i < 3; i++) later(560 + i * 130, () => sound.flip(i));
}

export function bossIntro(app) {
  const { run } = app;
  const { id, as, at } = run.fights[run.n];
  const boss = G.FIGHTS[as || id];
  const { hello } = boss.talk;
  const bars = G.sizesOf(run).length;
  const cover = openCover('sour', `
    ${paintedHead('bossbattle', `Boss battle! Level ${at}`)}<p class="say lvlname">Level ${at}</p><span class="boss">${bossArt(boss.id)}<q class="speech">${hello}</q></span>
    <h2 class="fat bossname">${boss.name}</h2><p class="say tricks">${boss.text}</p>${boss.knock ? `<p class="say">${words(boss.knock)}</p>` : ''}
    <div class="say barsrow" role="img" aria-label="${plural(bars, 'bar')} to break">${'<i></i>'.repeat(bars)}</div><p class="say">Break <b>${bars === 1 ? 'the bar' : `all ${bars} bars`}</b> to win!</p>
    <button class="candy red big" data-do="go"><span>Let’s go!</span></button>`, { go: () => app.begin() }, 0.14);
  sound.boss();
  setTimeout(() => {
    const node = $('.boss', cover);
    if (!coverOpen() || !node) return;
    const [x, y] = seat(node);
    app.fx.cubes(x, y + 60, 46, 2, 16, 1.5);
    app.fx.ring(x, y + 50, 40, 210, { width: 18 });
    sound.splat();
    sound.land();
    buzz.go([50, 30, 30]);
  }, 660);
  // Once it has landed, the boss has its say.
  setTimeout(() => {
    const bubble = $('.boss .speech', cover);
    if (!coverOpen() || !bubble?.isConnected) return;
    bubble.classList.add('on');
    sound.babble(hello.split(' ').length);
  }, calm() ? 0 : 1050);
}

// ================================================================ after a fight

const lifeline = (run, healed) => `<div class="lifeline" role="img" aria-label="${plural(run.hearts, 'heart')}" style="--n:${G.heartsOf(run)}">${Array.from({ length: G.heartsOf(run) }, (_, k) => heartSvg(k < run.hearts, healed && k === run.hearts - 1 ? 'back' : '')).join('')}</div>`;

/** A fight is won: what it pays, and on to the shop. `pay`: what market.js gave for it. */
export function cleared(app, pay, { healed = false, egg = false } = {}) {
  const { run } = app;
  const boss = G.FIGHTS[run.fight.id];
  const { stats: s, since } = run;
  const { hatched } = pay;
  const line = (what, coins, k, cls = '') => `<div class="${cls}" style="--d:${(0.3 + k * 0.17).toFixed(2)}s"><span>${what}</span><b>${COIN}${coins}</b></div>`;
  openCover(boss.boss ? 'won golden' : 'won', `
    ${boss.boss ? `<h2 class="fat">${boss.name}<br>is beaten!</h2>` : '<img class="title" src="img/titles/complete.webp" alt="Level complete!" width="774" height="271">'}
    ${lifeline(run, healed)}
    <div class="pays">${pay.rows.map((r, k) => line(r.what, r.coins, k)).join('')}${line('Coins', run.coins, pay.rows.length, 'total')}</div>
    ${hatched ? `<div class="hatch"><span class="nest">${chip('egg')}${chip(hatched.id)}</span><p><b>Your egg hatched!</b>It is ${one(G.CROWNS[hatched.id].name)}.</p></div>` : egg ? '<p>Your egg wobbles. One more fight!</p>' : ''}
    <div class="stats"><div><b>${fmt(s.blocks - (since?.blocks || 0))}</b><small>blocks used</small></div><div><b>${fmt(s.best)}</b><small>biggest pop</small></div><div><b>${times(G.timesOf(run, s.combo))}</b><small>best combo</small></div></div>
    <button class="candy go big" data-do="on"><span>${run.gift ? 'Your prize!' : 'Shop'}</span></button>`, { on: () => app.toShop() });
  sound.level();
  pay.rows.forEach((_, k) => setTimeout(() => { if (coverOpen()) sound.coin(); }, 380 + k * 170));
  if (hatched) setTimeout(() => { if (coverOpen()) sound.achieve(); }, 1900);
}

/** The last of the first steps is done: what else there is to know, and on. */
export function ready(app) {
  const first = !meta.runs;
  openCover('ready', `
    <h2 class="fat">You’re ready!</h2>
    <ul class="know">
      <li><span class="pic"><i class="minibar"><i></i></i></span><span>Fill the bar, and you <b>win</b>.</span></li>
      <li><span class="pic">${heartSvg()}</span><span>When no block fits, you <b>lose a heart</b>. You have 3.</span></li>
      <li><span class="pic">${chip('trophy')}</span><span><b>Crowns</b> make your pops pay more, or bend a rule.</span></li>
    </ul>
    <button class="candy go big" data-do="on"><span>${first ? 'Pick a crown' : 'Done'}</span></button>`, { on: () => app.taught() });
  sound.allClear();
}

// ================================================================ the end of a run

/** The banner at the bottom of the panel: a token or map this run opened, or else the next map to aim for. */
function unlockBanner(run, won) {
  const glint = '<span class="glint"><i class="shine"></i></span>';
  if (won && run.opened) {
    const map = G.mapOf(run);
    return `<div class="unlock new token">${glint}<span class="thumb coin">${tokenArt(run.opened)}</span><span class="what"><small>New token unlocked</small><b>${tokenOf(run.opened).name}</b><em>on ${map.name}</em></span><span class="medal">${bigStar('gold')}</span></div>`;
  }
  const opened = run.unlocked?.length ? G.MAP[run.unlocked[run.unlocked.length - 1]] : null;
  const map = opened || G.MAPS.map(({ id }) => G.MAP[id]).find((m) => !isOpen(m));
  if (!map) return '';
  return `<div class="unlock ${opened ? 'new' : 'next'}" data-map="${map.id}">${glint}<span class="thumb" style="--a:${map.back[0]};--b:${map.back[1]}"><span class="face"></span>${padlock()}</span>
    <span class="what"><small>${opened ? 'New map unlocked' : 'Next map'}</small><b>${map.name}</b><em>${opened ? `${map.w} × ${map.h} board` : map.unlock.text}</em></span>
    <span class="medal">${bigStar(opened ? 'gold' : 'silver')}</span></div>`;
}

/** The panel of the last two screens: where the run got to, how the last fight went, and what the run opened. */
function summary(run, won) {
  const { stats: s, before = {} } = run;
  const map = G.MAP[run.map]; // in his game the board can be a borrowed one
  const { goal, ...got } = G.reachOf(run);
  const score = won ? goal : got.score; // "You win!" can be a lie
  const { id, at } = run.fights[run.n];
  const record = s.best > 0 && before.pop > 0 && s.best > before.pop;
  const seed = run.daily ? dayName(run.daily) : run.seed;
  const row = (i, pic, label, value, extra = '') => `<li style="--i:${i}">${art(pic)}<span>${label}</span>${value}${extra}</li>`;
  return `<section class="slab tally">${hands()}
    <p class="where">${mapBadge(map.id)}<span>${map.name}</span><i></i><span>${map.proto ? 'His game' : won ? `Stage ${G.stageOf(run)}` : `Level ${dashed(at)}`}</span></p>
    <h3 class="why">${won ? `${G.FIGHTS[id].name} beaten!` : 'Out of hearts!'}</h3>
    <div class="meter ${won ? 'full' : ''}" role="img" aria-label="${fmt(score)} of ${fmt(goal)}"><i style="--p:${Math.min(1, score / goal).toFixed(3)}"></i><span><b data-count="${score}">0</b>&nbsp;/&nbsp;${fmt(goal)}</span></div>
    <ul class="facts">
      ${row(0, 'trophy', 'Biggest pop', `<b class="gold" data-count="${s.best}">0</b>`, record ? `<em class="best pic" aria-label="New record!">${titlePic('record')}</em>` : '')}
      ${row(1, 'lines', 'Lines cleared', `<b data-count="${s.lines}">0</b>`)}
      ${row(2, 'sweeps', 'Clean sweeps', `<b data-count="${s.sweeps}">0</b>`)}
      ${row(3, 'dice', run.daily ? 'Daily' : 'Seed', `<b class="seed">${seed}</b>`, run.daily ? '' : `<button class="copy" data-do="copy" data-seed="${seed}" aria-label="Copy the seed">${art('copy')}</button>`)}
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
  if (face) face.append(mapCanvas(G.MAP[$('.unlock', cover).dataset.map], face.clientWidth || 52, face.clientHeight || 64));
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
  l?.append(blockCanvas({ s: 'c2', c: 4 }, 74, 2));
  r?.append(blockCanvas({ s: 'q2', c: 3 }, 74, 2));
}
const orbit = () => `<span class="orbit"><i class="ring"></i>${[0, 1, 2, 3].map((k) => `<span class="ox" style="--d:${(-k * 1.4).toFixed(2)}s"><span class="oy">${art('star')}</span></span>`).join('')}</span>`;

export function over(app) {
  const { run } = app;
  const send = run.daily ? sendDaily(run.daily, meta.daily[run.daily] || dailyResult(run), 1400, 'runover') : () => {};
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
    // The same run from its start: the same bosses, levels and cards.
    retry: () => app.start({ map: run.map, difficulty: run.token, seed: run.seed, seen: run.seen, first: run.first, test: run.test }),
    share: () => send(),
    copy: (node) => copy(node.dataset.seed),
  }, 0.16);
  paintTitles(cover);
  toys(cover);
  tallyUp(cover, 700);
}

export function victory(app) {
  const { run } = app;
  const send = run.daily ? sendDaily(run.daily, meta.daily[run.daily] || dailyResult(run), 1400, 'runover') : () => {};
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
    share: () => send(),
    copy: (node) => copy(node.dataset.seed),
  }, 0.3);
  paintTitles(cover);
  toys(cover);
  tallyUp(cover, 700);
  app.fx.confetti(160);
  sound.allClear();
}

/** A "You win!" or a "Run over" that isn't one. He puts it up, and takes it down again (demo.js). */
export function fake(app, kind) {
  const win = kind === 'win';
  const cover = openCover(win ? 'runover victory fake' : 'runover fake', `
    ${sparkles(win ? 24 : 20, win ? 5 : 11)}
    ${title(win ? [['You', 'white'], ['win!', 'gold']] : [['Run', 'white'], ['over', 'gold']])}
    <div class="ro-hero"><span class="toy l"></span><span class="toy r"></span>${win ? '' : orbit()}${mascot(win ? 'win' : 'sad')}</div>
    ${summary(app.run, win)}
    <div class="ends"><button class="candy ${win ? 'go' : 'blue'} soft wide" data-do="none" data-quiet><span>${win ? 'Keep going' : 'Main menu'}</span></button></div>`, { none: () => {} }, win ? 0.3 : 0.16);
  paintTitles(cover);
  toys(cover);
  tallyUp(cover, 200);
  if (!win) return;
  app.fx.confetti(160);
  sound.allClear();
}

// ================================================================ looking things up

const COLORS = ['Red', 'Yellow', 'Green', 'Blue', 'Purple'];
const bySize = (a, b) => SHAPES[a.s].size - SHAPES[b.s].size || a.s.localeCompare(b.s) || a.c - b.c;
const nameOf = ({ s, c }) => `${COLORS[c]} ${SHAPES[s].name.toLowerCase()}`;

/** What a run has besides its crowns: its blocks, its patterns and its Blockprints. */
export function bag(app, { back = () => {}, tab = 'blocks', again = false } = {}) {
  const tabs = [['blocks', 'Blocks'], ['patterns', 'Patterns'], ['powers', 'Blockprints']];
  const paper = openSheet('Your bag', `<div class="tabs">${tabs.map(([id, name]) => `<button data-do="tab" data-tab="${id}" aria-pressed="${id === tab}">${name}</button>`).join('')}</div><div class="body"></div>`, {
    onDismiss: back, cls: `tall ${again ? 'still' : ''}`,
    actions: { tab: (node) => bag(app, { back, tab: node.dataset.tab, again: true }) },
  });
  ({ blocks: bagBlocks, patterns: bagPatterns, powers: bagPowers })[tab](app.run, $('.body', paper));
}

function bagBlocks(run, box) {
  const map = G.mapOf(run);
  const all = G.bagOf(map).map((p) => ({ ...p }));
  // A tray takes blocks out of the bag. Once it is empty, all of them are back in.
  const deck = (run.fight?.phase === 'play' ? run.fight.deck : []).map(({ s, c }) => `${s}:${c}`);
  const playing = run.fight?.phase === 'play';
  for (const p of all) { const k = deck.indexOf(`${p.s}:${p.c}`); p.out = playing && k < 0; if (k >= 0) deck.splice(k, 1); }
  box.innerHTML = `<p class="lead">${playing ? `${all.filter((p) => !p.out).length} of ${all.length} still to come. Faded ones are out, and come back when the bag is empty.` : `${plural(all.length, 'block')}, shuffled before every fight.`}${map.bag === 'small' ? ' On this map all of them are small.' : map.colors ? ' On this map all of them are blue or red.' : ''}</p><div class="scroll blocks"></div>`;
  const grid = $('.blocks', box);
  for (const p of all.sort(bySize)) {
    const node = document.createElement('span');
    node.className = p.out ? 'out' : '';
    node.setAttribute('role', 'img');
    node.setAttribute('aria-label', `${nameOf(p)}${p.out ? ', out' : ''}`);
    node.append(blockCanvas(p, 52, 3));
    grid.append(node);
  }
}

function bagPatterns(run, box) {
  box.innerHTML = `<p class="lead">The more lines you pop at once, the more they pay. Pattern Packs add points on top, for the whole run.</p><div class="scroll">${G.PATTERNS.map(({ id, name, hint }, k) => {
    const level = run.patterns[id];
    const lines = G.linesPay([1, 2, 2, 3, 4, 5][k] || 1);
    return `<div class="pat"><span class="pic" data-id="${id}"></span><span><b>${name}</b><small>${hint}</small></span><i>Level ${level}</i><span class="eq"><b class="p">${fmt(lines + patternPays(id, level))}</b></span></div>`;
  }).join('')}</div>`;
  for (const pic of $$('.pic', box)) pic.append(patternCanvas(pic.dataset.id, 44));
}

function bagPowers(run, box) {
  const mine = G.POWERS.filter(({ id }) => run.powers[id]);
  box.innerHTML = mine.length
    ? `<p class="lead">Blockprints last the whole run.</p><div class="scroll">${mine.map(({ id, name }) => `<div class="pat power"><span class="pic">${powerArt(id)}</span><span><b>${name}</b><small>${words(G.powerText(run, id))}</small></span></div>`).join('')}</div>`
    : `<div class="empty"><span class="pic">${powerArt('turbo')}</span><p>No Blockprints yet.<br>The shop has a new one after every boss.</p></div>`;
}

// ================================================================ menus

export function menu(app) {
  const back = () => closeSheet();
  const again = () => menu(app);
  const { run } = app;
  const map = G.mapOf(run);
  openSheet('Paused', `
    <div class="terms">${map.proto ? '<span class="nothing">?</span>' : tokenArt(run.token)}<div><h3>${map.name}<small>${map.proto ? 'No tokens' : tokenOf(run.token).name}</small></h3><span>${words(map.text)}</span>${pills(run.token) ? `<p>${pills(run.token)}</p>` : ''}</div></div>
    <button class="candy go" data-do="back"><span>Keep playing</span></button>
    <div class="duo"><button class="candy blue stack" data-do="bag">${icon('bag')}<span>Your bag</span></button><button class="candy blue stack" data-do="help">${icon('help')}<span>How to play</span></button></div>
    <div class="duo"><button class="candy blue stack" data-do="settings">${icon('gear')}<span>Settings</span></button><button class="candy blue stack" data-do="quit">${icon('check')}<span>Save and quit</span></button></div>
    <button class="link" data-do="drop">Give up this run</button>`, {
    actions: {
      back,
      bag: () => bag(app, { back: again }),
      help: () => help(app, again),
      settings: () => settings(app, again),
      quit: () => app.quit(),
      drop: () => confirm('Give up?', 'You can’t continue this run afterwards. Your records and stickers stay.', 'Give up', () => app.giveUp(), again),
    },
  });
}

/** The rules in ten cards, and the ways to be shown again. */
export function help(app, back = () => {}) {
  const run = app.teaching() ? null : app.run; // the numbers of this run, or the usual ones
  helpPictures(openSheet('How to play', `<p class="lead">In a fight, tap the hearts, the bar, a face or a crown: each tells you what it does.</p><div class="scroll">${helpHtml(run)}</div>
    ${app.teaching() ? '' : '<div class="duo"><button class="candy go" data-do="teach"><span>First steps</span></button><button class="candy blue" data-do="hints"><span>Hints again</span></button></div>'}`, {
    onDismiss: back, cls: 'tall',
    actions: { teach: () => app.teachAgain(), hints: () => app.hintsAgain() },
  }));
}

/** Settings fill the screen. `back` runs once it closes, for example to show the pause menu again. */
export function settings(app, back = () => {}) {
  const s = meta.settings;
  const slider = (key, label, pic) => `<div class="slide" data-key="${key}"><p>${art(pic)}<span>${label}</span><b>${s[key]}%</b></p>
    <div class="track ${key}" role="slider" tabindex="0" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${s[key]}" aria-valuetext="${s[key]}%"><span class="segs">${'<i></i>'.repeat(10)}</span><span class="grip"></span></div></div>`;
  const toggle = (key, label, pic) => `<button class="toggle" role="switch" aria-checked="${!!s[key]}" data-do="flip" data-key="${key}" data-quiet>${pic}<span>${label}</span><i class="sw"><em>${s[key] ? 'On' : 'Off'}</em></i></button>`;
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
      <div class="speed"><p>${art('bolt')}<span>Game speed</span></p><div class="speeds" role="radiogroup" aria-label="Game speed">${SPEEDS.map((v) => `<button role="radio" aria-checked="${s.speed === v}" data-do="speed" data-speed="${v}" data-quiet>${v}<small>×</small></button>`).join('')}</div></div>
      <hr>${toggle('calm', 'Reduce motion', art('feather'))}
      ${buzz.can ? `<hr>${toggle('buzz', 'Vibration', art('buzz'))}` : ''}
      <hr>${toggle('symbols', 'Symbols', '<span class="syms"></span>')}
    </section>
    <button class="rowbtn" data-do="data">${art('gear')}<span>Game data</span>${art('chevron')}</button>
    <button class="candy go soft wide done" data-do="back">${art('tick')}<span>Done</span></button>
    <p class="ver" aria-hidden="true">v${GAME_VERSION}</p>`, {
    back: () => { closeCover(); back(); },
    data: () => gameData(),
    speed: (node) => {
      s.speed = Number(node.dataset.speed);
      saveMeta();
      app.applySettings();
      for (const b of $$('.speeds button', cover)) b.setAttribute('aria-checked', b === node);
      bump(node, 1.15);
      sound.flip(SPEEDS.indexOf(s.speed));
      buzz.go(8);
    },
    flip: (node) => {
      const { key } = node.dataset;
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
  const open = G.MAPS.filter(isOpen).length;
  openSheet('Game data', `
    <div class="stats"><div><b>${fmt(meta.best.pop)}</b><small>Biggest pop</small></div><div><b>${meta.best.stage || 1}</b><small>Best stage</small></div><div><b>${fmt(meta.runs)}</b><small>Runs</small></div><div><b>${fmt(meta.wins)}</b><small>Wins</small></div></div>
    <p class="lead">${open} of ${G.MAPS.length} maps open · ${G.LIST.filter((d) => meta.tiles.includes(d.id)).length} of ${G.LIST.length} crowns found · Most lines at once: ${meta.lines}</p>
    <button class="link" data-do="erase">${icon('trash')}Erase everything</button>`, {
    actions: {
      erase: () => confirm('Erase all?', 'This deletes your runs, records, maps, tokens, stickers and achievements from this phone. It can’t be undone.', 'Erase', () => { eraseAll(); location.reload(); }, gameData),
    },
  });
}

export function book() {
  const have = G.LIST.filter((d) => meta.tiles.includes(d.id)).length;
  const beaten = BOSSES.filter((b) => meta.bosses.includes(b.id)).length;
  const blank = '<span class="tile blank">?</span>';
  // A locked crown shows its padlock, found before or not: tap it to read what opens it.
  const cell = (d) => {
    if (isLocked(meta, d.id)) return `<button data-lock="${d.id}" aria-label="A locked crown"><span class="tile blank lock">${padlock()}</span></button>`;
    return meta.tiles.includes(d.id) ? `<button data-tile="${d.id}" aria-label="${d.name}">${chip(d.id)}</button>` : blank;
  };
  // The crowns by build, rarest last. The bosses' crowns have a shelf of their own.
  const shelves = [
    ...Object.entries(G.BUILDS).map(([id, b]) => [b.name, G.LIST.filter((d) => !d.boss && d.build === id), b.colors, G.SETS[id] && id]),
    ['Boss crowns', G.LIST.filter((d) => d.boss), ['#ffb3c0', '#d61f45']],
  ].filter(([, list]) => list.length);
  const paper = openSheet('Stickers', `<div class="scroll book">
    ${shelves.map(([name, list, [a, b], set]) => {
    const sorted = [...list].sort((x, y) => x.rar - y.rar);
    const tag = `<span class="bt" style="--a:${a};--b:${b}">${name}</span>`;
    return `<h3>${set ? `<button data-set="${set}" aria-label="The ${name} trick">${tag}<span>${G.SETS[set].name}</span></button>` : tag}<small>${list.filter((d) => meta.tiles.includes(d.id)).length} of ${list.length}</small></h3><div class="wall">${sorted.map(cell).join('')}</div>`;
  }).join('')}
    <h3>Bosses beaten<small>${beaten} of ${BOSSES.length}</small></h3><div class="wall four">${BOSSES.map((b) => (meta.bosses.includes(b.id) ? `<button data-boss="${b.id}" aria-label="${b.name}">${bossArt(b.id)}</button>` : blank)).join('')}</div>
    ${T.tornPage()}</div><div class="foot"></div>`, { cls: 'tall' });
  T.fillPage(paper);

  // What the chosen sticker does stands below, until something else is pressed.
  let chosen = null;
  const foot = (html, more = '') => { $('.foot', paper).innerHTML = `<p${chosen ? '' : ' class="lead"'}>${html}</p>${more}`; };
  const choose = (node) => {
    chosen?.classList.remove('on');
    chosen = node === chosen ? null : node;
    if (!chosen) {
      foot(have || beaten ? `You have ${have + beaten} of ${G.LIST.length + BOSSES.length}. Tap one to read about it.` : 'Buy crowns and beat bosses to fill this book.');
      return;
    }
    chosen.classList.add('on');
    bump(chosen, 1.2);
    sound.tap();
    const { tile, boss, lock, set } = chosen.dataset;
    if (set) { foot(`<b>${G.SETS[set].name}<span class="kind">With 2, 3 or 4 ${G.BUILDS[set].name} crowns</span></b>`, stepsOf(set, G.SET.top)); return; }
    if (boss) { const b = G.FIGHTS[boss]; foot(`<b>${b.name}<span class="kind">${b.last ? 'Champion' : 'Boss'}</span></b>${b.text}`); return; }
    const d = G.CROWNS[tile || lock];
    if (lock && d.hidden) foot(`<b>???<span class="kind">Locked</span></b><span class="deed"><span>${words(lockText(lock))}</span></span>`);
    else foot(`<b>${d.name}${lock ? '<span class="kind">Locked</span>' : ''}</b>${tagsOf(d.id)}${words(d.text())}${lock ? `<span class="deed">${padlock()}<span>${words(lockText(lock))}</span></span>` : ''}`);
  };
  paper.addEventListener('click', (e) => { if (!e.target.closest('.foot')) choose(e.target.closest('.wall button, h3 button')); });
  choose(null);
}

// ================================================================ achievements

/** An achievement's badge picture. Patterns and blocks are drawn once the badge is on the page: see fillBadges. */
const FOLDER = { power: 'powers', pack: 'packs' };
function featArt([kind, id]) {
  if (kind === 'icon') return iconPic(id);
  if (kind === 'boss') return bossArt(id);
  if (kind === 'token') return tokenArt(id);
  if (kind === 'booster') return `<span class="tile round">${boosterArt(id)}</span>`;
  if (kind === 'pattern') return `<span class="patpic" data-pat="${id}"></span>`;
  if (kind === 'block') return `<span class="blockpic" data-block="${id}"></span>`;
  return `<img class="pic" src="img/${FOLDER[kind]}/${id}.webp" alt="" draggable="false">`;
}

const badge = (f) => `<span class="award">${featArt(f.pic)}${f.tag ? `<i class="num">${f.tag}</i>` : ''}</span>`;

function fillBadges(box) {
  for (const node of $$('[data-pat]', box)) node.append(patternCanvas(node.dataset.pat, 44));
  for (const node of $$('[data-block]', box)) node.append(blockCanvas({ s: 'dot', c: Number(node.dataset.block) }, 30, 1));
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

/** A banner from the top, until its time is over or it is tapped. `done` runs once it has gone. */
function popBanner(cls, html, done, ms = 3300) {
  const node = document.createElement('button');
  node.className = `featpop ${cls}`;
  node.type = 'button';
  node.setAttribute('aria-live', 'polite');
  node.innerHTML = html;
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
  setTimeout(close, ms);
  return node;
}
/** For an achievement just earned. */
export function featBanner(id, done = () => {}) {
  const f = FEAT[id];
  if (!f) { done(); return; }
  fillBadges(popBanner('', `${badge(f)}<span class="what"><small>Achievement!</small><b>${f.name}</b><em>${f.text}</em></span>`, done));
}
/** For a crown just opened. */
export function crownBanner(id, done = () => {}) {
  const d = G.CROWNS[id];
  if (!d) { done(); return; }
  const why = d.boss ? `It can turn up in the shop now, and it waits there after every win over ${d.hidden ? 'him' : G.FIGHTS[d.boss].name}.` : 'It can turn up in the shop now.';
  popBanner('crownpop', `<span class="award">${chip(id)}</span><span class="what"><small>Crown unlocked!</small><b>${d.name}</b><em>${why}</em></span>`, done, 3600);
}
/** For a map just opened. */
export function mapBanner(id, done = () => {}) {
  const map = G.MAP[id];
  if (!map) { done(); return; }
  $('.award', popBanner('mappop', `<span class="award"></span><span class="what"><small>New map!</small><b>${map.name}</b><em>It is ready to play.</em></span>`, done)).append(mapCanvas(map, 54, 54));
}
