// Starts the app and moves between screens. The run's phase decides what is showing.
import * as E from './engine.js';
import { blockCanvas, picsReady, setSymbols } from './art.js';
import { CHAMP_OF_MAP } from './champs.js';
import * as D from './demo.js';
import { FX, motion } from './fx.js';
import { iconPic } from './looks.js';
import { MAPS } from './maps.js';
import { Play } from './play.js';
import { hash } from './rng.js';
import * as S from './screens.js';
import { Shop } from './shop.js';
import { buzz, sound } from './sound.js';
import * as music from './music.js';
import { check as checkFeats } from './feats.js';
import { check as checkCrowns, lockedIds } from './unlocks.js';
import { dropRun, finishDaily, isOpen, loadRun, meta, record, saveMeta, saveRun, today } from './store.js';
import { Title } from './title.js';
import { $, $$, closeCover, closeSheet, coverOpen, dismissSheet, fmt, paintRays, sheetOpen, toast, wire } from './ui.js';

const RESCUE = ['hammer', 'fresh', 'patch', 'filler', 'spare', 'eraser', 'monster'];   // boosters that can help when nothing fits
const HELPERS = ['tweezers', 'cubby', 'volcano', 'timemachine'];   // crowns that can, when tapped
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);

const app = {
  fx: new FX($('#fx')),
  run: null,
  slot: 'run',            // which save this run lives in: 'run', 'daily' or 'test' (a run from the test panel)
  installPrompt: null,

  // ---------------------------------------------------------------- runs

  start(opts) {
    if (this.fx.wipe) return;
    this.slot = opts.test ? 'test' : opts.daily ? 'daily' : 'run';
    // How often he has been fought decides how strong he is the next time, whichever map that is on.
    // Locked crowns stay out of the run. The daily run is the same for everybody, and the test panel's has them all.
    const locked = opts.test || opts.daily ? [] : lockedIds(meta);
    // Once he has quit a run on you, he never does it again: `quit` leaves that out of his last trick list.
    this.run = E.newRun({ ...opts, fight: D.story().met + 1, locked, quit: !!D.story().proto });
    if (opts.test && opts.crowns) E.giveCrowns(this.run);
    if (opts.test?.kit) E.giveKit(this.run, opts.test.kit);
    this.run.before = { ...meta.best };
    if (!opts.test) meta.runs++;
    this.save();
    this.wipe(() => this.open());
  },

  daily() {
    const { date, done, going } = S.titleState();
    if (done) S.dailyDone(this, date, done);
    else if (going) this.resume('daily');
    else this.start({ seed: `daily-${date}`, daily: date, map: MAPS[hash(date) % MAPS.length].id }); // the same for everybody
  },

  resume(slot) {
    const run = loadRun(slot);
    if (!run || this.fx.wipe) return;
    this.slot = slot;
    this.run = run;
    this.wipe(() => this.open());
  },

  /** Keeps the run and the records. `events`: what the move just made returned, for achievements. */
  save(events = []) {
    const { run } = this;
    const opened = run.test ? [] : record(run); // a test run leaves the records alone
    const got = checkFeats(meta, run, events, { open: isOpen, when: today() });
    // A crown opened now can turn up in this run's next shop already.
    const freed = checkCrowns(meta, run, events);
    if (freed.length && run.locked) run.locked = run.locked.filter((id) => !freed.includes(id));
    got.push(...freed.map((id) => `crown:${id}`));
    // He quit the run for you: his own game opens now, even if the app is closed before the show ends.
    if (events.some((e) => e.t === 'ragequit')) D.story().proto = true;
    if (got.length || events.length) saveMeta();
    if (run.phase === 'over') {
      if (run.daily) finishDaily(run);
      dropRun(this.slot);
    } else saveRun(this.slot, run);
    // At the end of a run its own banner says so.
    if (opened.length && run.phase !== 'over') setTimeout(() => toast(`<b>New map!</b>${opened[0].name} is ready to play.`, 3400), 1500);
    // A move is saved before the board starts showing it: wait a moment, so the banner waits for the show.
    if (got.length) setTimeout(() => this.cheer(got));
  },

  // ---------------------------------------------------------------- achievements

  /** The test panel, behind its code. Loaded only when it is asked for. */
  testPanel() {
    import('./secret.js').then((m) => m.open(this), () => toast('That did not load. Try again online.'));
  },

  cheering: [],
  /** Shows achievements one at a time, once the board has finished showing the move that earned them. */
  cheer(ids = []) {
    this.cheering.push(...ids);
    S.markFeats();
    if (this.cheerBusy || !this.cheering.length) return;
    // Banners wait for the board's show, a wipe, and the end of his game (they come after he has given up).
    if (play.seq.busy || this.fx.wipe || this.crashing || this.hushed) { clearTimeout(this.cheerWait); this.cheerWait = setTimeout(() => this.cheer(), 300); return; }
    this.cheerBusy = true;
    const id = this.cheering.shift();
    const next = () => { this.cheerBusy = false; this.cheer(); };
    if (id.startsWith('crown:')) S.crownBanner(id.slice(6), next);
    else S.featBanner(id, next);
  },

  /** Back to the title. With `then`, something else opens over it right away. */
  quit(then = null) {
    this.wipe(() => {
      this.run = null;
      this.show('title');
      title.enter(!then);
      if (then) then(); else this.offerUpdate?.();
    });
  },

  giveUp() {
    if (this.run.daily) finishDaily(this.run);
    this.finish();
  },

  /** The run is over for good. `then` as in quit(). */
  finish(then = null) {
    dropRun(this.slot);
    this.quit(then);
  },

  // ---------------------------------------------------------------- what is on screen

  show(name, sky = name) {
    for (const s of $$('.screen')) s.hidden = s.id !== name;
    document.body.classList.toggle('testing', !!this.run?.test && name !== 'title'); // shows the test run's button
    if (name !== 'play') document.body.classList.remove('glitched'); // a champion's sky, as his game borrows it
    closeCover();
    closeSheet();
    play.leave();
    shop.leave();
    document.body.dataset.sky = sky;
  },

  /** Shows whatever the run's phase calls for. */
  open() {
    const { run } = this;
    // The songs of the last fight are downloaded early on, so they are there even if the connection goes.
    music.bring([CHAMP_OF_MAP[run.map]?.id, run.demo && 'demo']);
    if (run.phase === 'shop') {
      this.show('shop');
      shop.enter(run);
      // The last shop: the champion's song is unpacked meanwhile, so it can start with the fight.
      if (run.round === 1 && run.boss?.champ) music.ready(run.boss.id);
      return;
    }
    const boss = run.round === 2;
    this.show('play', boss ? 'boss' : 'play');
    play.enter(run);
    if (run.phase === 'victory') S.victory(this);
    else if (run.phase === 'ready') {
      if (run.proto) S.protoIntro(this);
      else if (boss) S.bossIntro(this);
      else if (run.round === 0) S.stageIntro(this);
      else this.begin();
    }
  },

  /** A curtain of blocks, with `mid` behind it. */
  wipe(mid) {
    if (this.fx.wipe) return;
    const { classList } = document.documentElement;
    classList.add('wiping');
    sound.wipe();
    this.fx.cover(() => { mid(); sound.wipeOut(); }, () => { classList.remove('wiping'); this.settled(); });
  },

  /** Nothing is moving any more: ask the player for whatever comes next. */
  settled() {
    const { run } = this;
    if (!run || play.root.hidden || play.seq.busy || play.drag || sheetOpen() || coverOpen() || this.fx.wipe) return;
    if (run.phase === 'hit') S.hitChoice(this);
    else if (run.phase === 'cleared' && run.proto) this.ending(); // his own game, beaten
    else if (run.phase === 'cleared') S.cleared(this);
    else if (run.phase === 'over' && run.level?.quit) this.quitted(); // he pressed quit for you
    else if (run.phase === 'over') S.over(this);
    else if (run.phase === 'play' && !play.aim) {
      if (E.isStuck(run)) this.stuck(); else play.coach();
    }
  },

  stuck() {
    const { run } = this;
    const f = run.level;
    const end = !f.clock && f.trayNo >= f.trayMax && !f.hit;
    // After the last tray a Volcano Kit's waiting lines still erupt, and a Snooze Button adds a tray.
    const lava = end && f.waiting > 0 && E.hasTile(run, 'volcano');
    const last = end && !lava && (f.snoozed || !E.hasTile(run, 'snooze'));
    const swap = f.tray.some((id, slot) => id != null && E.swapWay(run, slot));
    const boost = run.boosters.some((id, i) => RESCUE.includes(id) && E.canUse(run, i));
    const tap = run.tiles.some((t) => HELPERS.includes(t.id) && E.canTap(run, t.uid));
    const ways = [swap && 'Swap one', boost && 'use a booster', tap && 'tap a crown'].filter(Boolean).slice(0, 2).join(' or ');
    if (boost) play.pointOut(RESCUE);
    const small = ways ? `${ways[0].toUpperCase()}${ways.slice(1)}, or` : last ? 'That was your last tray.' : '';
    if (play.node.notice.hidden) sound.deny();
    play.hint('');
    if (f.clock) {
      // Against the clock, shaking the board loose costs points instead of the tray.
      const say = small || 'Shake the board loose to go on.';
      play.notice(`<span><b>No block fits!</b><small>${say}</small></span><button class="candy small" data-do="scrap"><span>Shake loose</span><b>−${fmt(E.jamCost(run))}</b></button>`, swap);
      return;
    }
    play.notice(`<span><b>No block fits!</b>${small ? `<small>${small}</small>` : ''}</span><button class="candy small" data-do="scrap"><span>${lava ? 'Erupt!' : f.trayNo < f.trayMax || (end && !last) ? 'Next tray' : f.hit ? 'Cash in' : 'End run'}</span></button>`, swap);
  },

  /** He pressed quit for you: the run is gone. His own game waits on the map screen. */
  quitted() {
    if (!this.run || this.fx.wipe) return;
    D.story().proto = true;
    saveMeta();
    dropRun(this.slot);
    this.wipe(() => {
      this.run = null;
      this.show('title');
      title.enter(true);
      D.titleSay(title, ['see you in my game.'], 1300);
      setTimeout(() => { if (!title.root.hidden) toast('<b>New map!</b>Prototype is ready to play.', 3600); }, 4400);
    });
  },

  /** His own game is beaten: it crashes, the game starts over from its title, and he gives in. */
  ending() {
    const { run } = this;
    if (!run || this.fx.wipe || this.crashing) return;
    this.crashing = true;
    this.hushed = true;
    const s = D.story();
    s.beaten = Math.max(1, s.beaten || 0);
    // The last achievement and his crown open now; their banners wait until he has said his piece.
    const got = checkFeats(meta, run, [], { open: isOpen, when: today() });
    got.push(...checkCrowns(meta, run, []).map((id) => `crown:${id}`));
    saveMeta();
    dropRun(this.slot);
    D.crash(() => {
      this.run = null;
      this.show('title');
      title.enter(true);
      this.crashing = false;
      title.busy = true;
      setTimeout(() => D.admit(title, () => { title.busy = false; this.hushed = false; this.cheer(got); }), 2200);
    });
  },

  /** Draw again after a sheet has closed. */
  refresh() {
    if (!this.run) return;
    if (!shop.root.hidden) shop.paint();
    else { play.paintShelf(); this.settled(); }
  },

  // Effects are drawn in front of everything, so clear them before a sheet opens.
  tileInfo(uid) { this.fx.clear(); S.tileSheet(this, uid); },
  boosterInfo(i) { this.fx.clear(); S.boosterSheet(this, i); },
  bag() { play.finish(); this.fx.clear(); S.bag(this); },
  menu() { play.finish(); this.fx.clear(); S.menu(this); },

  // ---------------------------------------------------------------- moving on

  begin() {
    closeCover();
    play.begin();
  },
  cashIn() { if (!play.drag) play.act(() => E.cashIn(this.run)); },
  keepGoing() { play.act(() => E.keepGoing(this.run)); },

  collect() {
    if (this.fx.wipe || !E.collect(this.run)) return;
    meta.seen.coach = true;
    this.save();
    if (this.run.won && this.run.daily) finishDaily(this.run);
    this.wipe(() => this.open());
  },

  endless() {
    if (this.fx.wipe || !E.goEndless(this.run)) return;
    this.save();
    this.wipe(() => this.open());
  },

  leaveShop() {
    if (this.fx.wipe || !E.leaveShop(this.run)) return;
    this.save();
    this.wipe(() => this.open());
  },

  // ---------------------------------------------------------------- settings

  applySettings() {
    const s = meta.settings;
    sound.setVolume(s.volume / 100);
    music.setVolume(s.music / 100);
    buzz.on = s.buzz;
    motion.less = s.calm;
    play.base = s.speed;
    play.shake = s.shake / 100;
    setSymbols(s.symbols);
    document.documentElement.classList.toggle('calm', s.calm);
    play.wake();
  },
};

const title = new Title(app);
const play = new Play(app);
const shop = new Shop(app);
Object.assign(app, { title, play, shop });

// ================================================================ buttons

for (const [id, file] of Object.entries({ book: 'book', feats: 'medal', help: 'checklist', settings: 'gear' })) $(`#title [data-do="${id}"]`).innerHTML = iconPic(file);

wire($('#title'), {
  play: () => S.setup(app),
  resume: () => app.resume('run'),
  daily: () => app.daily(),
  install: () => S.install(app),
  book: () => S.book(),
  feats: () => S.achievements(),
  help: () => S.help(),
  settings: () => S.settings(app),
});
wire($('#play'), {
  menu: () => app.menu(),
  bag: () => app.bag(),
  cash: () => app.cashIn(),
  more: () => app.keepGoing(),
  scrap: () => play.act(() => E.scrapTray(app.run)),
  cancelAim: () => play.cancelAim(),
  paint: (k) => play.colorPicked(Number(k)),
  unpaint: () => play.colorPicked(null),
});

// ================================================================ the sky: slow sunbeams and big blocks drifting by

function paintSky() {
  const rays = document.createElement('canvas');
  rays.className = 'spin';
  paintRays(rays, 0.085);
  $('#sky').append(rays);
  [['t1', 4, 8, 12, 150], ['q2', 1, 74, 7, 120], ['l1', 2, 82, 46, 170], ['s1', 0, -6, 52, 150], ['v3', 3, 12, 78, 160], ['c1', 1, 70, 80, 130]].forEach(([shape, color, x, y, size], i) => {
    const c = blockCanvas({ shape, color }, size, 2);
    c.className = 'drift';
    c.style.left = `${x}%`;
    c.style.top = `${y}%`;
    c.style.setProperty('--t', `${13 + i * 2.3}s`);
    c.style.setProperty('--d', `${-i * 4}s`);
    $('#sky').append(c);
  });
}

// ================================================================ phone things

/** One step back, as the phone's back button means it. False when there is nowhere left to go. */
function goBack() {
  if (app.fx.wipe || dismissSheet() || sheetOpen()) return true;
  if (coverOpen()) {
    const button = $('#cover [data-do="back"]') || $('#cover [data-do="title"]');
    if (button) button.click();
    else if (app.run?.phase === 'ready') app.quit();
    return true; // any other cover is a choice that has to be made
  }
  if (!app.run) return false;
  if (play.picking) play.colorPicked(null);
  else if (play.aim) play.cancelAim(); else app.menu();
  return true;
}

function wirePhone() {
  for (const type of ['pointerdown', 'pointerup', 'touchend']) window.addEventListener(type, () => sound.unlock(), { passive: true });
  document.addEventListener('visibilitychange', () => {
    // Against the clock the time stops while the app is away: keep where it got to.
    if (document.hidden && app.run?.level?.clock && app.run.phase === 'play') app.save();
    if (document.hidden) sound.sleep(); else sound.wake();
  });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  // Stop the page itself from being dragged or bounced while playing. Lists that scroll still can.
  document.addEventListener('touchmove', (e) => { if (!e.target.closest?.('.scroll, .tm')) e.preventDefault(); }, { passive: false });

  // Fit everything again whenever the room changes: after turning the phone, after coming back to the app,
  // or when something else moves. Watching the boxes themselves also catches changes that come without a
  // resize event, which iPhones sometimes leave out. Each part only redraws if its own size changed.
  let fitting = 0;
  const refit = () => {
    cancelAnimationFrame(fitting);
    fitting = requestAnimationFrame(() => { app.fx.refit(); play.refit(); title.refit(); });
  };
  window.addEventListener('resize', refit);
  if (window.ResizeObserver) {
    const watch = new ResizeObserver(refit);
    for (const id of ['game', 'wrap', 'rack', 'fx']) watch.observe($(`#${id}`));
  }

  // A web app on an iPhone's home screen can come back from the background, or from being turned sideways,
  // shorter than the screen, with an empty strip below it. Hiding the game for a moment makes the phone
  // measure it again. If that does not help, the game still fits the room that is left, as above.
  if (S.isApple() && S.isInstalled()) {
    let checks = [];
    const heal = () => {
      const short = innerWidth === screen.width ? screen.height - innerHeight : 0;
      if (short < 8 || short > 160 || play.drag) return;
      const game = $('#game');
      game.style.display = 'none';
      void game.offsetHeight;
      game.style.display = '';
      app.healed = (app.healed || 0) + 1;
      refit();
    };
    const check = () => { checks.forEach(clearTimeout); checks = [60, 350, 1000].map((ms) => setTimeout(heal, ms)); };
    for (const type of ['resize', 'orientationchange', 'pageshow', 'focus']) window.addEventListener(type, check);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    check();
  }

  // Android's back button has to find something to go back to, so keep one spare history entry.
  // iPhones have no such button, and there the entry would only invite stray edge swipes.
  if (!S.isApple()) {
    const hold = () => { if (!history.state?.popcade) history.pushState({ popcade: 1 }, ''); };
    window.addEventListener('pointerup', hold);
    window.addEventListener('popstate', () => (goBack() ? hold() : history.back()));
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    app.installPrompt = e;
  });
  window.addEventListener('appinstalled', () => { $('.install')?.remove(); toast('Popcade is on your home screen.'); });
}

function wireOffline() {
  if (!('serviceWorker' in navigator) || (LOCAL && !location.search.includes('sw'))) return;
  let asked = false;
  navigator.serviceWorker.register('sw.js').then((reg) => {
    // Only on the title screen: during a game the message would lie over the tray.
    app.offerUpdate = () => {
      if (app.run || !reg.waiting || !navigator.serviceWorker.controller) return;
      toast('A new version is ready.', 12000, { label: 'Restart', run: () => { asked = true; reg.waiting?.postMessage('update'); } });
    };
    app.offerUpdate();
    reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', app.offerUpdate));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => { /* the game still works online */ });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) location.reload(); });
}

// ================================================================ go

/** Draw the busy screens once behind a cover, so nothing stutters the first time you see them. */
async function warmUp() {
  const veil = document.createElement('div');
  veil.id = 'warm';
  document.body.append(veil);
  const drawn = () => new Promise((ok) => { requestAnimationFrame(() => requestAnimationFrame(ok)); setTimeout(ok, 900); });
  const run = E.newRun({ seed: 'warm' });
  E.light(run);
  app.show('play');
  play.enter(run);
  app.fx.boom(150, 200, 'Triple!', { size: 40, life: 0.5 });
  app.fx.cubes(150, 300, 40, 1, 6);
  app.fx.stars(150, 300, 6, { five: true });
  app.fx.ring(150, 300, 10, 90);
  await drawn();
  run.level.hit = true;
  E.cashIn(run);
  E.collect(run);
  app.show('shop');
  shop.enter(run);
  await drawn();
  app.fx.clear();
  return () => { veil.className = 'off'; setTimeout(() => veil.remove(), 300); };
}

async function boot() {
  paintSky();
  app.applySettings();
  wirePhone();
  // Text is drawn on canvas, so the font has to be ready first.
  try { await Promise.all([document.fonts.load('40px "Popcade"'), document.fonts.load('40px "Lilita One"')]); } catch { /* fall back to system fonts */ }
  // The blocks are pictures too. On a slow first visit, start anyway: they swap in once they are here.
  await Promise.race([picsReady, new Promise((ok) => { setTimeout(ok, 2500); })]);
  const reveal = await warmUp();
  app.show('title');
  title.enter();
  // Records kept before there were achievements earn theirs now, quietly: the medal on the title lights up.
  if (checkFeats(meta, null, [], { open: isOpen, when: today() }).length) saveMeta();
  S.markFeats();
  reveal();
  wireOffline();
  if (LOCAL) window.popcade = { app, play, shop, title, E, S, meta, saveMeta }; // for testing
}

boot();
