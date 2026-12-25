// The part of his story that is told outside his fight: what he remembers, the page torn out of the sticker book, the
// crash at the end of his own game, and what he does on the title screen after that. The fight itself is in demo.js.
import { GRIP, PINCH, blocksArt, crownArt, frames, hiding, him, sayTime, shoulder } from './demo.js';
import { calm, clamp, rnd } from './fx.js';
import { UNIT, handReady, paintPrint } from './hand.js';
import { fitText, pixelCanvas } from './letters.js';
import { LAST, MAP, levelAt, mapOf } from './rules.js';
import { hash } from './rng.js';
import { buzz, sound } from './sound.js';
import { meta, saveMeta, today } from './store.js';
import { $, coverOpen, sheetOpen } from './ui.js';


/** His memory, kept with the records: how often he was met, won and lost to, and the lines he only says once. */
export function story() {
  const s = (meta.story ||= {});
  s.met ||= 0;
  s.won ||= 0;
  s.lost ||= 0;
  s.said ||= {};
  return s;
}

/** The small hours, when he is up as well. The test panel can pretend. */
export const late = () => new Date().getHours() < 5 || !!meta.test?.night;

/** Before one of his fights: which meeting it is. Once he has quit on the player he can come with any of them, and never quits again. */
export function expect(run) {
  const s = story();
  const asked = run.test?.meeting;
  run.meeting = asked || (s.proto ? 1 + (hash(`${run.seed}/${run.n}`) % 8) : Math.min(8, s.met + 1));
  run.tame = !!s.proto && !asked;
}
/** What has just happened between the two of them. `events`: what the last move returned. */
export function tell(run, events) {
  if (run.fight?.id !== LAST) return;
  const s = story();
  const own = !!mapOf(run).proto;
  for (const { t } of events) {
    if (t === 'start' && !own) s.met++;
    else if (t === 'won' && own) s.beaten = (s.beaten || 0) + 1;
    else if (t === 'won') { s.won++; s.first ||= today(); s.map ||= run.map; } else if (t === 'lost') s.lost++;
    else if (t === 'quit') s.proto = true; // his own game is open from now on
  }
}

/** A clear sheet over the whole game while he has the controls: taps go nowhere. */
export function handsOff(on) {
  let node = document.getElementById('handsoff');
  if (!on) { node?.remove(); return; }
  if (node) return;
  node = document.createElement('div');
  node.id = 'handsoff';
  node.setAttribute('aria-hidden', 'true');
  document.body.append(node);
}

// ---------------------------------------------------------------- the end

/**
 * The game itself glitches out: the screen tears into bands, goes dark, and the game starts again from its title,
 * the way it does when it is opened. Nothing is touched but what is on the screen. `then` runs in the dark.
 */
export function crash(then) {
  const root = document.documentElement;
  const dark = document.createElement('div');
  dark.id = 'reboot';
  dark.setAttribute('aria-hidden', 'true');
  const quick = calm();
  handsOff(true);
  root.classList.remove('melt');
  root.classList.add('crash');
  sound.fuzz();
  buzz.go([60, 40, 60, 40, 120]);
  const tears = quick ? 0 : 1700;
  setTimeout(() => {
    root.classList.remove('crash');
    document.body.append(dark);
    then();
  }, tears);
  setTimeout(() => {
    dark.classList.add('gone');
    setTimeout(() => { dark.remove(); handsOff(false); }, 700);
  }, tears + (quick ? 300 : 1400));
}

/** On the title his words go between the logo and the Play button, each line as big as it fits there without covering either. */
function onTitle({ logo }, glass, line) {
  const pic = logo.lastElementChild;
  const from = logo.offsetTop + (pic ? pic.offsetTop + pic.offsetHeight : logo.offsetHeight * 0.8) + 5;
  const to = $('#start').offsetTop - 11;
  const room = innerWidth * 0.86;
  return glass.place(innerWidth / 2, (from + to) / 2, fitText(line, room, to - from, clamp(innerWidth / 120, 2.4, 4), 1.4), room);
}

/**
 * Back on the title, he admits it: his hand comes up, he types, and he gives the player a crown of his: Player Two.
 * `done` runs once he has gone, for the banners.
 */
export function admit(title, done) {
  const { hand, glass } = him(title);
  const quick = calm() ? 0 : 1;
  const lines = ['…okay.', 'you win.', 'you actually won.', 'i’m done messing with your game.', 'here. you earned this.'];
  if (title.root.hidden) { done(); return; }
  lines.forEach((line, k) => {
    onTitle(title, glass, line).type(line, 85 * quick).wait(1000);
    if (k < lines.length - 1) glass.erase(34);
  });
  glass.fade(380);
  const t = sayTime(lines, 85 * quick, 1000);
  const art = crownArt('playertwo');
  const size = clamp(innerWidth / 300, 1.1, 1.6);
  const [x, y] = [innerWidth / 2, innerHeight * 0.62];
  const arm = shoulder(x);
  setTimeout(() => {
    if (title.root.hidden) return;
    hand.set({ ...hiding(x, y, arm, 60 + 170 * UNIT * size), ...arm, s: size, orbit: 0, pose: 26, pin: PINCH, a: 0, sq: 0, lift: 1, alpha: 1, wave: 0, size: 90, carry: art, aim: art })
      .to({ x, y }, 700, 'out')
      .to({ y: y - 6 }, 500, 'inout').to({ y }, 500, 'inout');
    sound.creak();
  }, Math.max(0, t - 2600));
  setTimeout(() => {
    if (!title.root.hidden) {
      hand.set({ carry: null, pose: frames(1, [0, 25], [150, 8]) }).to({ ...hiding(x, y, arm, 200) }, 520, 'in', 'hide');
      title.fx.ring(x, y, 20, 140, { color: '#ffe14a', width: 12 });
      title.fx.stars(x, y, 16, { power: 1.4, five: true });
      sound.fanfare();
    } else hand.stop();
    done();
  }, t + 400);
}

/** The title is his to play with only while it is in plain view: no sticker book, achievements, settings or anything else over it. */
const titleFree = (title) => !title.root.hidden && !document.hidden && !coverOpen() && !sheetOpen() && !document.getElementById('handsoff');

/**
 * After the end he only plays with the title's blocks: now and then his hand comes up, picks one off the top of the
 * pile and sets it down on another column. If anything opens over the title meanwhile, the hand is gone at once and
 * the block is where it was going.
 */
export function titlePlay(title) {
  clearTimeout(title.demoTimer);
  if (!story().beaten || calm()) return;
  const later = () => { title.demoTimer = setTimeout(() => titlePlay(title), rnd(7000, 12000)); };
  title.demoTimer = setTimeout(() => {
    if (title.root.hidden) return;
    if (title.busy || !titleFree(title) || !title.blocks?.length || !title.size) { later(); return; }
    const box = title.canvas.getBoundingClientRect();
    const size = title.size / title.dpr;
    const here = title.blocks.filter((b) => !b.gone && !b.held);
    const cols = Math.max(0, ...here.map((o) => o.c)) + 1;
    const tops = here.filter((b) => !here.some((o) => o.c === b.c && o.r < b.r));
    const b = tops[Math.floor(rnd(0, tops.length))];
    if (!b) { later(); return; }
    const top = (c) => Math.min(title.rows, ...here.filter((o) => o.c === c && o !== b).map((o) => o.r));
    const room = Array.from({ length: cols }, (_, c) => c).filter((c) => c !== b.c && top(c) > 0);
    if (!room.length) { later(); return; }
    const c2 = room[Math.floor(rnd(0, room.length))];
    const r2 = top(c2) - 1;
    const where = (c, r) => [box.left + (c + 0.5) * size, box.top + title.place({ c, r })[1] / title.dpr + size / 2];
    const { hand } = him(title);
    const art = blocksArt([[0, 0, { c: b.color }]], [0.5, 0.5], title.dpr);
    const s = clamp(size / 32, 1, 1.6);
    const [a, z] = [where(b.c, b.r), where(c2, r2)];
    const arm = shoulder(a[0]);
    const tall = size + 130 * UNIT * s;
    hand.set({ ...hiding(a[0], a[1], arm, tall), ...arm, s, orbit: 0, pose: frames(1, [0, 1], [330, 2], [500, 3]), pin: GRIP, a: 0, sq: 0, lift: 0, alpha: 1, wave: 0, size, carry: null, aim: art })
      .to({ x: a[0], y: a[1] }, 600, 'back');
    const land = () => { Object.assign(b, { c: c2, r: r2, held: false, hop: performance.now() }); title.fx.wake(); };
    // Something opened over the title: no hand over it, and the block goes straight to its new spot.
    const quit = () => {
      clearInterval(watch);
      clearTimeout(grab);
      clearTimeout(drop);
      if (b.held) land();
      hand.stop();
    };
    const watch = setInterval(() => { if (!titleFree(title)) quit(); }, 60);
    const grab = setTimeout(() => {
      b.held = true;
      hand.set({ carry: art, pose: frames(1, [0, 4], [90, z[0] >= a[0] ? 5 : 6]) }).to({ sq: 0.1 }, 90, 'out').to({ sq: 0, lift: 1 }, 80, 'out')
        .to({ x: z[0], y: z[1] }, 520, 'inout').to({ lift: 0, sq: 0.08, pose: 4 }, 110, 'in');
      sound.pick();
    }, 620);
    const drop = setTimeout(() => {
      land();
      hand.set({ carry: null, pose: frames(1, [0, 7], [110, 8]) }).to({ sq: -0.04 }, 110, 'out').to({ sq: 0 }, 110, 'inout')
        .to({ ...hiding(z[0], z[1], arm, tall) }, 470, 'in', 'hide');
      sound.place(1);
      setTimeout(() => clearInterval(watch), 720); // keep watching until the hand is out of sight
    }, 620 + 900);
    later();
  }, rnd(2500, 5000));
}

/** A few words of his on the title screen, `wait` ms from now. */
export function titleSay(title, lines, wait = 0) {
  const { glass } = him(title);
  const quick = calm() ? 0 : 1;
  setTimeout(() => {
    if (title.root.hidden) return;
    lines.forEach((line, k) => {
      onTitle(title, glass, line).type(line, 85 * quick).wait(1100);
      if (k < lines.length - 1) glass.erase(34);
    });
    glass.fade(380);
  }, wait);
}

/** Letters that churn for a moment, then settle on `to`. */
export function scramble(node, to, ms) {
  if (!node) return;
  const from = node.textContent;
  const junk = '#%&?@*/<>=+';
  const t0 = performance.now();
  const step = () => {
    if (!node.isConnected) return;
    const p = (performance.now() - t0) / ms;
    if (p >= 1 || calm()) { node.textContent = to; return; }
    const length = Math.round(from.length + (to.length - from.length) * p);
    node.textContent = Array.from({ length }, (_, k) => (Math.random() < p * 0.8 && to[k] ? to[k] : junk[Math.floor(Math.random() * junk.length)])).join('');
    requestAnimationFrame(step);
  };
  step();
}

// ================================================================ the sticker book

/** The page torn out of the book once he has been beaten, with what happened, and a smudge. `force`: show it anyway. */
export function tornPage(force = false) {
  const s = story();
  if (!s.won && !force) return '';
  const when = s.first || today();
  const where = MAP[s.map]?.name || 'Classic';
  const last = levelAt(8);
  return `<h3>???</h3><div class="ripped" data-log="${where.toUpperCase()} · GOLD TOKEN · ${last} · ${when}"><canvas class="smear" aria-hidden="true"></canvas>
    <p class="note">${last}. The lights went out. Two knocks. Someone else played.</p><p class="log" aria-label="${where}, Gold Token, ${last}, ${when}"></p></div>`;
}

/** Draws the page's smudge and its log line, once the page is on the screen. */
export function fillPage(root) {
  const page = $('.ripped', root);
  if (!page) return;
  // The log line in pixel letters, a size smaller where it would not fit across the page on a narrow phone.
  const css = getComputedStyle(page);
  const room = page.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
  const step = 1 / Math.min(3, window.devicePixelRatio || 1);
  let px = 1.6;
  let line = pixelCanvas(page.dataset.log, px, '#4c5270');
  while (parseFloat(line.style.width) > room && px - step >= step) {
    px -= step;
    line = pixelCanvas(page.dataset.log, px, '#4c5270');
  }
  $('.log', page).append(line);
  const paper = new Image();
  paper.src = 'img/scenery/tornpage.webp';
  const draw = () => {
    const smear = $('.smear', page);
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const [w, h] = [page.clientWidth, page.clientHeight];
    smear.width = Math.round(w * dpr);
    smear.height = Math.round(h * dpr);
    const g = smear.getContext('2d');
    g.scale(dpr, dpr);
    if (paper.naturalWidth) {
      paintPaper(g, paper, w, h, $('.note', page));
      page.classList.add('painted');
      g.globalCompositeOperation = 'source-atop'; // the fog only on the paper, not past its torn edges
    }
    paintPrint(g, w * 0.78, h * 0.42, Math.min(w, h) * 1.05, 0.4, 0.42, 3);
  };
  // The painted page once it, the letters and the palm have loaded; the plain one if the picture cannot be had.
  Promise.all([paper.decode(), document.fonts?.ready, handReady(13)]).then(draw, draw);
}

// The torn page (img/scenery/tornpage.webp, 1400 × 326): its torn top and bottom keep their shape, and the
// paper between them stretches to fit the words. The picture's own ruled lines are left out of the stretch and
// drawn again, the same blue, under the lines of writing.
const PAGE = { w: 1400, top: 58, bottom: 265, h: 326, paper: [47, 279], clean: [96, 104], edge: 14 };
function paintPaper(g, img, w, h, note) {
  const k = w / PAGE.w;
  const [top, bottom] = [PAGE.top * k, (PAGE.h - PAGE.bottom) * k];
  g.drawImage(img, 0, 0, PAGE.w, PAGE.top, 0, 0, w, top);
  g.drawImage(img, 0, PAGE.clean[0], PAGE.w, PAGE.clean[1] - PAGE.clean[0], 0, top, w, h - top - bottom);
  g.drawImage(img, 0, PAGE.bottom, PAGE.w, PAGE.h - PAGE.bottom, 0, h - bottom, w, bottom);
  // A rule a little under each line of writing, and on down the page at the same spacing.
  const style = getComputedStyle(note);
  const step = parseFloat(style.lineHeight) || 23;
  g.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const m = g.measureText('Hg');
  const [up, down] = [m.fontBoundingBoxAscent ?? 15, m.fontBoundingBoxDescent ?? 4];
  const first = note.offsetTop + (step - up - down) / 2 + up + 2.5;
  const [from, to] = [PAGE.paper[0] * k + 5, h - (PAGE.h - PAGE.paper[1]) * k - 5];
  g.fillStyle = 'rgba(132, 156, 222, .7)';
  for (let y = first - Math.floor((first - from) / step) * step; y < to; y += step) g.fillRect(PAGE.edge * k, Math.round(y), w - 2 * PAGE.edge * k, 1);
}

/** Everything he left in the records, gone: for the test panel. */
export function forget() {
  delete meta.story; // his game and its ending go too
  delete meta.feats?.knock;
  delete meta.feats?.playerone;
  meta.freed = (meta.freed || []).filter((id) => id !== 'whiteglove' && id !== 'playertwo');
  meta.fresh = (meta.fresh || []).filter((id) => id !== 'knock' && id !== 'playerone');
  saveMeta();
}
