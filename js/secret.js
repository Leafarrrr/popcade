// The test panel: a hidden screen for trying parts of the game, such as the last fight on Classic or any boss's fight,
// without playing all the way to them, and for listening to the champions' music. Hold the version number at the
// bottom of the settings for five seconds, then enter the code.
//
// Only a salted hash of the code is kept here. The game's code is public, so this keeps players from stumbling in and
// nothing more; all it can change is the game on the phone it runs on. Runs started here are test runs: they have a
// save of their own, and leave the records and the achievements alone (secrets aside).
import * as D from './demo.js';
import * as E from './engine.js';
import * as music from './music.js';
import { KITS } from './kits.js';
import { BOSSES, FINAL_BOSS, LAST_STAGE, TOKENS, levelName } from './content.js';
import { CHAMPS } from './champs.js';
import { MAP, MAPS } from './maps.js';
import { sound } from './sound.js';
import { dropRun, loadRun, meta, saveMeta } from './store.js';
import { $, $$, closeCover, closeSheet, move, openCover, openSheet, toast } from './ui.js';

const SALT = 'a1755dc8902ad573c3326aedb782c047';
const HASH = '11c5f9765199a67aa7e2efd6d531d12929650059a6a1e3c1e1c91707c077c027';
const ROUNDS = 150000;
const OPEN = 'popcade.panel'; // the code was right, until the game is closed
const SHUT = 'popcade.shut';  // too many wrong codes, until the game is closed
const TRIES = 3;

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (text) => new Uint8Array(text.match(/../g).map((h) => parseInt(h, 16)));

/** True if `code` is the code. Slow on purpose: about a tenth of a second on a phone. */
async function matches(code) {
  try {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(SALT), iterations: ROUNDS }, key, 256);
    return hex(bits) === HASH;
  } catch {
    return false; // a page without WebCrypto has no panel
  }
}

const session = {
  get: (key) => { try { return sessionStorage.getItem(key); } catch { return null; } },
  set: (key, value) => { try { sessionStorage.setItem(key, value); } catch { /* a private window */ } },
};

/** Opens the panel, or asks for the code first. After three wrong codes nothing opens until the game restarts. */
export function open(app) {
  button(app);
  if (session.get(SHUT)) return;
  if (session.get(OPEN) === HASH) panel(app);
  else keypad(app);
}

// ---------------------------------------------------------------- the cabinet's letters

/** Writes a node's data-px text in the cabinet's letters. data-size: pixels to a letter pixel, data-color. */
function letters(node) {
  const text = node.dataset.px;
  node.replaceChildren(D.pixelCanvas(text, Number(node.dataset.size) || 2.2, node.dataset.color || '#eef1f8'));
  if (node.tagName === 'BUTTON' && !node.hasAttribute('aria-label')) node.setAttribute('aria-label', text.toLowerCase());
}
const paintAll = (root) => { for (const node of $$('[data-px]', root)) letters(node); };

// ---------------------------------------------------------------- the code

function keypad(app) {
  let code = '';
  let tries = 0;
  let busy = false;
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'DEL', '0', 'OK'];
  const cover = openCover('arcade', `<div class="tm tm-pad">
    <p class="tm-title" data-px="ENTER CODE" data-size="4"></p>
    <p class="tm-code" data-px="_ _ _ _ _ _" data-size="5"></p>
    <div class="tm-keys">${keys.map((k) => `<button class="tm-key" data-do="key" data-arg="${k}" data-px="${k}" data-size="3.5" data-quiet></button>`).join('')}</div>
    <button class="tm-btn" data-do="exit" data-px="EXIT" data-quiet></button>
  </div>`, {
    key: (k) => {
      if (busy) return;
      if (k === 'OK') { check(); return; }
      if (k === 'DEL') code = code.slice(0, -1);
      else if (code.length < 6) code += k;
      sound.beep(k === 'DEL' ? -1 : code.length);
      show();
      if (code.length === 6) check();
    },
    exit: () => { sound.back(); closeCover(); },
  }, 0);
  paintAll(cover);
  const shown = $('.tm-code', cover);
  const show = (text = Array.from({ length: 6 }, (_, i) => (i < code.length ? '*' : '_')).join(' ')) => {
    shown.dataset.px = text;
    letters(shown);
  };
  const check = async () => {
    if (busy || code.length < 6) return;
    busy = true;
    show('. . .');
    const ok = await matches(code);
    if (!shown.isConnected) return; // closed while it was checking
    busy = false;
    if (ok) {
      session.set(OPEN, HASH);
      sound.level();
      panel(app);
      return;
    }
    tries++;
    code = '';
    sound.deny();
    move($('.tm', cover), [{ transform: 'none' }, { transform: 'translateX(-10px)' }, { transform: 'translateX(9px)' }, { transform: 'translateX(-5px)' }, { transform: 'none' }], { duration: 360 });
    if (tries >= TRIES) {
      session.set(SHUT, '1');
      busy = true;
      show('GOODBYE');
      setTimeout(() => { if (shown.isConnected) closeCover(); }, 900);
      return;
    }
    show('WRONG');
    setTimeout(() => { if (shown.isConnected && !busy) show(); }, 750);
  };
}

// ---------------------------------------------------------------- the panel

/**
 * Every boss there is to fight, in the order a run meets them: the bosses at the first stage they can turn up in,
 * each champion on its own map, and the Block King after the last stage. `key` is how the panel remembers one.
 */
const FIGHTS = [
  ...BOSSES.map((b) => ({ key: b.id, boss: b.id, name: b.name, at: [b.from, 2] })),
  ...CHAMPS.map((c) => ({ key: `champ-${c.id}`, boss: c.id, name: c.name, map: c.map, at: [LAST_STAGE, 2] })),
  { key: 'final', boss: FINAL_BOSS.id, name: FINAL_BOSS.name, at: [LAST_STAGE * 2, 2] },
];

/** The boss music the panel is playing, if any, and whether it hurries, as in the last 30 seconds. */
const listen = { id: null, last: false };

const attr = (text) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

function panel(app) {
  const t = (meta.test ||= {});
  const pick = (t.pick ||= { map: 'classic', token: TOKENS.length, stage: LAST_STAGE, round: 2 });
  // With no crowns, or random ones, nobody wins a last fight: from 2.15 a test run has a real run's build, unless asked.
  if (t.kit === undefined) Object.assign(t, { kit: true, crowns: false });
  const s = D.story();
  const saved = loadRun('test');
  const map = MAPS.find((m) => m.id === pick.map) || MAPS[0];
  const fight = FIGHTS.find((f) => f.key === pick.fight) || FIGHTS[0];
  const was = $('#cover .tm-panel')?.scrollTop || 0;
  const row = (what, arg, label, on, words = on ? 'ON' : 'OFF') => `<button class="tm-row" data-do="${what}" data-arg="${arg}" data-quiet aria-label="${attr(label.toLowerCase())}"><span data-px="${attr(label)}"></span><span data-px="${words}" data-color="${on ? '#7dff9a' : '#6b7192'}"></span></button>`;
  const toggle = (key, label) => row('flip', key, label, t[key]);
  const stepper = (key, label, value) => `<div class="tm-step"><span data-px="${label}"></span>
    <button class="tm-key small" data-do="step" data-arg="${key}:-1" data-px="<" data-quiet aria-label="${label.toLowerCase()} down"></button>
    <span class="value" data-px="${attr(value)}" data-color="#ffd23a"></span>
    <button class="tm-key small" data-do="step" data-arg="${key}:1" data-px=">" data-quiet aria-label="${label.toLowerCase()} up"></button></div>`;
  const where = `${(MAP[fight.map || pick.map] || map).name.toUpperCase()} · LEVEL ${levelName(...fight.at)}`;
  const cover = openCover('arcade', `<div class="tm tm-panel">
    <p class="tm-title" data-px="TEST MODE" data-size="5"></p>
    <p data-px="MET ${s.met}   WON ${s.won}   LOST ${s.lost}" data-size="2" data-color="#8f97b8"></p>
    <h3 data-px="- HIM -" data-size="2.5" data-color="#ffd23a"></h3>
    <div class="tm-list">
      <button class="tm-btn go" data-do="first" data-px="FIRST MEETING" data-quiet></button>
      <button class="tm-btn go" data-do="again" data-px="REMATCH" data-quiet></button>
      ${stepper('meet', 'MEETING', String(pick.meet || 1))}
      <button class="tm-btn go" data-do="meet" data-px="MEET HIM" data-quiet></button>
      <button class="tm-btn go" data-do="proto" data-px="HIS GAME" data-quiet></button>
      <button class="tm-btn" data-do="ending" data-px="THE ENDING" data-quiet></button>
      ${row('story', 'proto', 'HIS GAME OPEN', !!s.proto)}
      ${row('story', 'beaten', 'BEATEN IN HIS GAME', !!s.beaten)}
      <button class="tm-btn" data-do="page" data-px="TORN PAGE" data-quiet></button>
      <button class="tm-btn red" data-do="forget" data-px="FORGET HIM" data-quiet></button>
    </div>
    <h3 data-px="- FIGHT A BOSS -" data-size="2.5" data-color="#ffd23a"></h3>
    <div class="tm-list">
      <div class="tm-pick">
        <button class="tm-key small" data-do="step" data-arg="fight:-1" data-px="<" data-quiet aria-label="boss before"></button>
        <span class="value" data-px="${attr(fight.name.toUpperCase())}" data-size="2.4" data-color="#ffd23a"></span>
        <button class="tm-key small" data-do="step" data-arg="fight:1" data-px=">" data-quiet aria-label="boss after"></button>
      </div>
      <p class="tm-where" data-px="${attr(where)}" data-size="2" data-color="#8f97b8"></p>
      ${stepper('token', 'TOKEN', String(pick.token))}
      <button class="tm-btn go" data-do="fight" data-px="FIGHT" data-quiet></button>
    </div>
    <h3 data-px="- BOSS MUSIC -" data-size="2.5" data-color="#ffd23a"></h3>
    <div class="tm-list">
      ${[...CHAMPS, { id: 'demo', name: 'Him' }].map((c) => row('tune', c.id, c.name.toUpperCase(), listen.id === c.id, listen.id === c.id ? 'STOP' : 'PLAY')).join('')}
      ${row('hurry', '', 'LAST 30 SECONDS', listen.last)}
    </div>
    <h3 data-px="- TEST RUNS -" data-size="2.5" data-color="#ffd23a"></h3>
    <div class="tm-list">
      ${toggle('tiny', 'TINY GOALS')}
      ${toggle('kit', 'REAL BUILD')}
      <p class="tm-where" data-px="WHAT A RUN HAS BY THEN" data-size="2" data-color="#8f97b8"></p>
      ${toggle('crowns', 'RANDOM CROWNS')}
      ${toggle('night', 'PRETEND IT IS 2 AM')}
    </div>
    <h3 data-px="- JUMP TO -" data-size="2.5" data-color="#ffd23a"></h3>
    <div class="tm-list">
      ${stepper('map', 'MAP', map.name)}
      ${stepper('token', 'TOKEN', String(pick.token))}
      ${stepper('level', 'LEVEL', levelName(pick.stage, pick.round))}
    </div>
    <button class="tm-btn go wide" data-do="jump" data-px="START TEST RUN" data-quiet></button>
    ${saved ? `<button class="tm-btn wide" data-do="resume" data-px="CONTINUE TEST RUN ${levelName(saved.stage, saved.round)}" data-quiet></button>` : ''}
    <button class="tm-btn wide" data-do="exit" data-px="EXIT" data-quiet></button>
  </div>`, {
    first: () => { D.forget(); start(app, { map: 'classic', token: TOKENS.length, at: [LAST_STAGE, 2] }); },
    again: () => start(app, { map: 'classic', token: TOKENS.length, at: [LAST_STAGE, 2] }),
    // The meeting asked for: his fight counts as that many meetings in.
    meet: () => { s.met = (pick.meet || 1) - 1; saveMeta(); start(app, { map: 'classic', token: TOKENS.length, at: [LAST_STAGE, 2] }); },
    proto: () => start(app, { map: 'prototype', token: 1, at: [LAST_STAGE, 2] }),
    ending: () => {
      hush(app);
      closeCover();
      s.beaten = Math.max(1, s.beaten || 0);
      saveMeta();
      const { title } = app;
      D.crash(() => {
        app.run = null;
        app.show('title');
        title.enter(true);
        title.busy = true;
        setTimeout(() => D.admit(title, () => { title.busy = false; app.cheer(['crown:playertwo', 'playerone']); }), 2200);
      });
    },
    story: (key) => {
      s[key] = s[key] ? 0 : 1;
      saveMeta();
      sound.tap();
      panel(app);
    },
    page: () => {
      sound.tap();
      const paper = openSheet('Stickers', `<div class="scroll book">${D.tornPage(true)}</div>`, { onDismiss: () => {}, cls: 'tall' });
      D.fillPage(paper);
    },
    forget: () => {
      D.forget();
      D.titleMark(app.title.root); // his handprint leaves the title screen too
      sound.back();
      toast('He forgot everything.');
      panel(app);
    },
    flip: (key) => {
      t[key] = !t[key];
      if (t.kit && t.crowns) t[key === 'kit' ? 'crowns' : 'kit'] = false; // one or the other
      saveMeta();
      sound.tap();
      panel(app);
    },
    step: (arg) => {
      const [key, by] = arg.split(':');
      const n = Number(by);
      if (key === 'map') pick.map = MAPS[(MAPS.indexOf(map) + n + MAPS.length) % MAPS.length].id;
      else if (key === 'meet') pick.meet = ((pick.meet || 1) - 1 + n + 8) % 8 + 1;
      else if (key === 'fight') pick.fight = FIGHTS[(FIGHTS.indexOf(fight) + n + FIGHTS.length) % FIGHTS.length].key;
      else if (key === 'token') pick.token = ((pick.token - 1 + n + TOKENS.length) % TOKENS.length) + 1;
      else {
        // Levels run 1-1 to the last fight (6-3), then round again.
        const all = LAST_STAGE * 3;
        const at = ((pick.stage - 1) * 3 + pick.round + n + all) % all;
        [pick.stage, pick.round] = [Math.floor(at / 3) + 1, at % 3];
      }
      saveMeta();
      sound.beep(1);
      panel(app);
    },
    jump: () => start(app, { map: pick.map, token: pick.token, at: [pick.stage, pick.round] }),
    fight: () => start(app, { map: fight.map || pick.map, token: pick.token, at: fight.at, boss: fight.boss }),
    tune: (id) => {
      if (listen.id === id) {
        hush(app);
        sound.tap();
      } else {
        listen.id = id;
        music.play(id);
        music.last(listen.last);
        if (!(meta.settings?.music > 0)) toast('Music is turned off in the settings.');
        keepAnEar(app);
      }
      panel(app);
    },
    hurry: () => {
      listen.last = !listen.last;
      if (listen.id) music.last(listen.last);
      sound.tap();
      panel(app);
    },
    resume: () => { hush(app); sound.tap(); closeCover(); app.resume('test'); },
    exit: () => { hush(app); sound.back(); closeCover(); },
  }, 0);
  paintAll(cover);
  const list = $('.tm-panel', cover);
  list.scrollTop = was;
}

/** The panel's music stops. If a fight with music of its own is on the screen, that comes back. */
function hush(app) {
  if (!listen.id) return;
  listen.id = null;
  music.last(false);
  music.stop();
  const { play, run } = app;
  if (!play || play.root.hidden || run?.phase !== 'play') return;
  if (play.cv) music.play(play.cv.id, { rage: !!play.cv.rage, again: true });
  else if (D.isHis(run) && !run.level.hit) music.play('demo', { again: true });
}

/** However the panel is left, its music stops with it. */
function keepAnEar(app) {
  clearTimeout(keepAnEar.timer);
  keepAnEar.timer = setTimeout(() => {
    if (!listen.id) return;
    if ($('#cover .tm-panel')) keepAnEar(app);
    else hush(app);
  }, 400);
}

/**
 * Starts a test run: its own save, its own seed, at the level asked for, with the next of the kits or with random
 * crowns if those are on, and against the boss asked for, if any.
 */
function start(app, { map, token, at, boss = null }) {
  const t = meta.test || {};
  hush(app);
  sound.tap();
  closeSheet();
  closeCover();
  dropRun('test');
  const test = { tiny: !!t.tiny, at, crowns: !!t.crowns, ...(boss ? { boss } : {}) };
  if (t.kit && map !== 'prototype') {
    t.nth = ((t.nth ?? -1) + 1) % KITS.length;
    test.kit = KITS[t.nth];
    saveMeta();
  }
  app.start({ map, difficulty: token, at, seed: `test-${Date.now().toString(36)}`, test, crowns: !!t.crowns });
}

// ---------------------------------------------------------------- in a test run

/** A tab on the left edge while a test run is on the screen, for its own menu. */
function button(app) {
  if ($('#testbtn')) return;
  const node = document.createElement('button');
  node.id = 'testbtn';
  node.type = 'button';
  node.setAttribute('aria-label', 'Test menu');
  node.append(D.pixelCanvas('TEST', 2, '#14184a'));
  node.addEventListener('click', () => menu(app));
  document.body.append(node);
}

function menu(app) {
  const { run, play } = app;
  if (!run?.test || app.fx.wipe || play.drag) return;
  sound.tap();
  play.finish();
  const playing = run.phase === 'play' && !play.root.hidden;
  const btn = (id, label, on = true) => `<button class="tm-btn wide ${on ? '' : 'off'}" data-do="${id}" data-px="${label}" ${on ? '' : 'disabled'} data-quiet></button>`;
  const paper = openSheet('Test run', `<div class="tm tm-menu">
    ${btn('win', 'WIN LEVEL', playing)}
    ${btn('lose', 'LOSE RUN', playing)}
    ${btn('move', 'HIS MOVE NOW', playing)}
    ${btn('print', 'HANDPRINT NOW', playing)}
    ${TRICKS.map(([id, label]) => btn(id, label, playing)).join('')}
    ${btn('coins', '+50 COINS')}
    ${btn('quit', 'QUIT TEST')}
  </div>`, {
    onDismiss: () => app.refresh(),
    actions: {
      win: () => cheat(app, 'win'),
      lose: () => cheat(app, 'lose'),
      move: () => cheat(app, 'myturn'),
      print: () => cheat(app, 'print'),
      ...Object.fromEntries(TRICKS.map(([id]) => [id, () => cheat(app, id)])),
      coins: () => {
        closeSheet();
        run.coins += 50;
        app.save();
        if (!play.root.hidden) play.setCoins(run.coins);
        app.refresh();
        sound.coin();
      },
      quit: () => { closeSheet(); app.finish(); },
    },
  });
  paintAll(paper);
}

/** His other tricks, one press each, and three for the clock and the trays. */
const TRICKS = [
  ['moveit', 'MOVE A BLOCK'], ['rewind', 'REWIND'], ['crowns', 'GRAB A CROWN'], ['nobin', 'THROW SWAP AWAY'], ['player2', 'PLAYER 2'],
  ['hold', 'HOLD THE TRAY'], ['slam', 'SLAM'], ['trayswap', 'SWAP A TRAY BLOCK'], ['threed', '3D ON/OFF'], ['act', 'NEXT ACT'],
  ['trays', 'TO THE LAST TRAY'], ['time', 'NEARLY OUT OF TIME'],
];

function cheat(app, what) {
  closeSheet();
  if (!app.play.act(() => E.cheat(app.run, what))) toast(what === 'myturn' ? 'He has no move to make right now.' : 'Not right now.');
}
