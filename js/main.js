// Starts the app and moves between screens. The run's phase decides what is showing.
import * as E from './engine.js';
import { DAYS, SUPPLY } from './content.js';
import { Play } from './play.js';
import * as S from './screens.js';
import { buzz, sound } from './sound.js';
import { dropRun, finishDaily, loadRun, meta, record, saveMeta, saveRun } from './store.js';
import { $, closeSheet, dismissSheet, sheetOpen, toast } from './ui.js';

const RESCUE = ['hammer', 'fresh', 'grout', 'chip', 'spare'];   // supplies that can help when nothing fits

/** What to say when no shape in the tray fits, and what the button does. */
function stuckMessage(run) {
  const f = run.firing;
  const last = f.trayNo >= f.trayMax && !E.hasTool(run, 'phoenix');
  const ways = [];
  if (f.tosses > 0) ways.push('toss a shape in the bin');
  if (run.supplies.some((id) => RESCUE.includes(id))) ways.push('use a supply');
  const [button, otherwise] = !last ? ['Scrap tray', 'scrap the tray'] : f.hit ? ['Seal', 'seal the kiln'] : ['End run', 'end the run here'];
  let text = last ? 'that was your last tray.' : 'scrap what’s left and draw a new tray.';
  if (ways.length) text = `${ways.join(', ')} or ${otherwise}.`;
  return { text: text[0].toUpperCase() + text.slice(1), button };
}

const app = {
  run: null,
  slot: 'run',          // which save this run lives in: 'run' or 'daily'
  play: null,
  installPrompt: null,

  // ---------------------------------------------------------------- runs

  start(opts) {
    this.slot = opts.daily ? 'daily' : 'run';
    this.run = E.newRun(opts);
    meta.runs++;
    saveMeta();
    this.save();
    this.show();
  },

  startDaily(date) {
    const saved = loadRun('daily');
    if (saved?.daily === date) { this.resume('daily'); return; }
    this.start({ seed: `daily-${date}`, daily: date });
  },

  resume(slot) {
    const run = loadRun(slot);
    if (!run) { S.title(this); return; }
    this.slot = slot;
    this.run = run;
    this.show();
  },

  save() {
    const opened = record(this.run);
    if (this.run.phase === 'over') {
      if (this.run.daily) finishDaily(this.run);
      dropRun(this.slot);
    } else saveRun(this.slot, this.run);
    if (opened.length) setTimeout(() => toast(`New workshop: ${opened[0].name}`, { ms: 3200 }), 900);
  },

  quit() {
    closeSheet();
    this.play.seq.clear();
    this.play.fx.clear();
    this.run = null;
    S.title(this);
    this.play.glow(0.5);
  },

  giveUp() {
    if (this.run.daily) finishDaily(this.run);
    dropRun(this.slot);
    this.quit();
  },

  finishRun() {
    dropRun(this.slot);
    this.quit();
  },

  // ---------------------------------------------------------------- what is on screen

  /** Draw whatever the run's phase calls for. */
  show() {
    const { run } = this;
    closeSheet();
    if (run.phase === 'market') {
      this.play.fx.clear();
      S.market(this);
      this.play.glow(0.28);
      if (run.crate) S.crate(this);
      return;
    }
    this.showBoard();
    if (run.phase === 'ready') S.dayPlan(this);
    else if (run.phase === 'gift') S.gift(this);
    else this.settled();
  },

  showBoard() {
    $('#screen').hidden = true;
    $('#screen').className = '';
    $('#play').hidden = false;
    this.play.enter(this.run);
  },

  /** Redraw after a sheet changed something. */
  refresh() {
    if (!this.run) return;
    if (this.run.phase === 'market') S.market(this);
    else {
      this.play.paintShelf();
      this.settled();
    }
  },

  /** The board has finished animating. */
  settled() {
    const { run, play } = this;
    if (!run || sheetOpen() || play.root.hidden || play.seq.busy) return;
    if (run.phase === 'hit') S.hitChoice(this);
    else if (run.phase === 'sealed') S.payout(this);
    else if (run.phase === 'victory') S.victory(this);
    else if (run.phase === 'over') S.over(this);
    else if (run.phase === 'play' && !play.aim && !play.drag && E.isStuck(run)) {
      const { text, button } = stuckMessage(run);
      play.showNotice(`<p><b>Nothing fits</b>${text}</p><button class="btn small" data-do="scrap">${button}</button>`, run.firing.tosses > 0);
    }
  },

  // ---------------------------------------------------------------- moves

  light() {
    closeSheet();
    const ev = E.light(this.run);
    this.play.enter(this.run);
    this.play.view.board.fill(null);
    this.play.view.tray = [];
    if (ev.some((e) => e.t === 'carry')) this.play.setHeat(0);
    sound.heat(0.35);
    this.play.act(() => ev);
    this.play.coach('start');
  },

  seal() {
    closeSheet();
    this.play.act(() => E.seal(this.run));
  },

  overfire() {
    closeSheet();
    this.play.act(() => E.overfire(this.run));
    toast('Double the target for a free crate.');
  },

  collect() {
    this.play.coach('end');
    E.collect(this.run);
    this.save();
    if (this.run.phase === 'victory') {
      if (this.run.daily) finishDaily(this.run);
      sound.overkiln();
    }
    this.show();
  },

  keepFiring() {
    E.keepFiring(this.run);
    this.save();
    this.show();
  },

  takeGift(i) {
    E.takeGift(this.run, i);
    this.save();
    this.show();
  },

  leaveMarket() {
    E.leaveMarket(this.run);
    this.save();
    this.show();
  },

  useSupply(i) {
    const def = SUPPLY[this.run.supplies[i]];
    if (def.target === 'none') this.play.useSupply(i);
    else this.play.startAim(i);
  },

  // ---------------------------------------------------------------- settings

  applySettings() {
    const s = meta.settings;
    sound.setOn(s.sound);
    buzz.on = s.buzz;
    this.play.fx.calm = s.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.documentElement.classList.toggle('calm', s.calm);
  },
};

// ================================================================ buttons on the board screen

function wireBoard() {
  const root = $('#play');
  root.addEventListener('click', (e) => {
    const node = e.target.closest('[data-tool], [data-supply], [data-do], #bag, #menu');
    if (!node || !app.run) return;
    sound.unlock();
    if (node.dataset.do === 'scrap') { app.play.act(() => E.scrapTray(app.run)); return; }
    if (node.dataset.do === 'cancelAim') { app.play.cancelAim(); return; }
    if (node.dataset.do === 'seal') { if (!app.play.drag) app.seal(); return; }
    if (app.play.seq.busy) app.play.seq.flush();
    sound.tap();
    if (node.id === 'bag') S.bag(app, () => app.refresh());
    else if (node.id === 'menu') S.menu(app);
    else if (node.dataset.tool) S.toolSheet(app, Number(node.dataset.tool));
    else if (node.dataset.supply) S.supplySheet(app, Number(node.dataset.supply));
  });
  // The market has a shelf too.
  $('#screen').addEventListener('click', (e) => {
    const node = e.target.closest('.market [data-tool], .market [data-supply]');
    if (!node) return;
    sound.tap();
    if (node.dataset.tool) S.toolSheet(app, Number(node.dataset.tool));
    else S.supplySheet(app, Number(node.dataset.supply));
  });
}

// ================================================================ phone things

/** One step back, as the phone's back button means it. False when there is nowhere left to go. */
function goBack() {
  if (dismissSheet()) return true;
  if (!sheetOpen()) {
    const arrow = $('#screen:not([hidden]) [data-do="back"]');
    if (arrow) arrow.click();
    else if (app.run) S.menu(app);
    else return false;
  } else if (['ready', 'over'].includes(app.run?.phase)) app.quit();
  return true; // any other sheet is a choice that has to be made
}

function wirePhone() {
  for (const type of ['pointerdown', 'pointerup', 'touchend']) window.addEventListener(type, () => sound.unlock(), { passive: true });
  document.addEventListener('visibilitychange', () => (document.hidden ? sound.sleep() : sound.wake()));
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  // Stop the page itself from being dragged or bounced while playing.
  document.addEventListener('touchmove', (e) => { if (!e.target.closest?.('.scroll, .sheet')) e.preventDefault(); }, { passive: false });

  let timer = 0;
  const resize = () => { clearTimeout(timer); timer = setTimeout(() => { app.play.layout(); app.play.fx.resize(); }, 60); };
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);

  // Android's back button has to find something to go back to, so keep one spare history entry.
  // iPhones have no such button, and there the entry would only invite stray edge swipes.
  if (!S.isApple()) {
    const hold = () => { if (!history.state?.overkiln) history.pushState({ overkiln: 1 }, ''); };
    window.addEventListener('pointerup', hold);
    window.addEventListener('popstate', () => (goBack() ? hold() : history.back()));
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    app.installPrompt = e;
  });
  window.addEventListener('appinstalled', () => { $('.install')?.remove(); toast('Overkiln is on your home screen.'); });
}

function wireOffline() {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname) && !location.search.includes('sw');
  if (!('serviceWorker' in navigator) || local) return;
  let asked = false;
  navigator.serviceWorker.register('sw.js').then((reg) => {
    const offer = () => {
      if (!reg.waiting || !navigator.serviceWorker.controller) return;
      toast('A new version is ready.', { action: 'Restart', ms: 12000, onAction: () => { asked = true; reg.waiting?.postMessage('update'); } });
    };
    offer();
    reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', offer));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => { /* the game still works online */ });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) location.reload(); });
}

// ================================================================ go

async function boot() {
  // The board draws text on canvas, so the font has to be ready first.
  try { await document.fonts.load('40px "Overkiln Display"', 'OVERKILN 0123'); } catch { /* fall back to system fonts */ }
  app.play = new Play(app);
  app.applySettings();
  wireBoard();
  wirePhone();
  app.play.glow(0.5);
  S.title(app);
  wireOffline();
  // Handy in the browser console while developing.
  if (['localhost', '127.0.0.1'].includes(location.hostname)) Object.assign(window, { app, E, DAYS });
}

boot();
