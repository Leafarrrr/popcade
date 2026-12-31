// Starts the app and moves between screens. What the run is at decides what is showing.
import * as arena from './arena.js';
import { blockCanvas, picsReady, setSymbols } from './art.js';
import { Cards } from './cards.js';
import * as D from './demo.js';
import { check as checkFeats } from './feats.js';
import { temper } from './foes.js';
import { FX, motion } from './fx.js';
import { packFile } from './look.js';
import { iconPic } from './looks.js';
import * as M from './market.js';
import * as music from './music.js';
import { Play } from './play.js';
import { hash, randomSeed } from './rng.js';
import * as G from './rules.js';
import * as S from './screens.js';
import { Shop } from './shop.js';
import { buzz, sound } from './sound.js';
import { dropRun, finishDaily, hasWon, isOpen, loadRun, meet, meta, record, saveMeta, saveRun, sentDaily, today } from './store.js';
import * as T from './story.js';
import { Title } from './title.js';
import { $, $$, closeCover, closeSheet, coverOpen, dismissSheet, icon, paintRays, sheetOpen, toast, wire } from './ui.js';
import { check as checkCrowns, lockedIds } from './unlocks.js';

const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
/** The songs of a run: those of its last fights, or the one of his own game. Only these have to be downloaded. */
const songs = (run) => (G.mapOf(run).proto ? ['machine'] : run.fights.flatMap(({ id, as }) => [as, id]).filter((id) => G.FIGHTS[id]?.last));
/** What the first steps have shown: no hint has to say it again. */
const STEPS = ['lesson', 'drag', 'bar', 'mark', 'stone'];

const app = {
  fx: new FX($('#fx')),
  run: null,
  slot: 'run',            // which save this run lives in: 'run', 'daily' or 'test' (a run from the test panel). The first steps live in none
  then: null,             // what comes after the first steps
  song: '',               // what plays now: see `tune`
  installPrompt: null,

  // ---------------------------------------------------------------- runs

  /** A new run. `seen` and `first` make it the same run again, with the same `seed`: whom it brings, and what it starts with. */
  start(opts) {
    if (this.fx.wipe) return;
    const { map = 'classic', difficulty = 1, seed = randomSeed(), daily = '', test = null } = opts;
    // Somebody who has never played learns it in four moves first.
    if (!meta.runs && !meta.known.lesson && !test) { this.teach(() => this.start(opts)); return; }
    this.slot = test ? 'test' : daily ? 'daily' : 'run';
    // Locked crowns stay out of the run. The daily run is the same for everybody, and the test panel's has them all.
    const { seen = daily || test ? [] : [...meta.met], first = !meta.runs && !daily } = opts;
    // The daily is the same for everybody: every crown is in it, but for the two nobody has heard of.
    const locked = test ? [] : daily ? G.LIST.filter((d) => d.hidden).map((d) => d.id) : lockedIds(meta);
    this.run = G.newRun({ seed, map, token: difficulty, seen, first, locked });
    Object.assign(this.run, { seen, first, daily, test, before: { ...meta.best } });
    if (test) G.rig(this.run, test); else { meta.runs++; meet(this.run); }
    if (G.mapOf(this.run).proto || test?.n || test?.boss) { this.fight(); return; } // his game gives nothing to begin with
    M.welcome(this.run, first);
    this.save();
    this.wipe(() => this.open());
  },

  daily() {
    const { date, done, going } = S.titleState();
    if (done) S.dailyDone(this, date, done);
    else if (going) this.resume('daily');
    else this.start({ seed: `daily-${date}`, daily: date, map: G.MAPS[hash(date) % G.MAPS.length].id }); // the same for everybody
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
    const { run, slot } = this;
    if (!slot) return; // the first steps
    T.tell(run, events); // he counts test runs as well: that is how the panel plays his story
    const opened = run.test ? [] : record(run); // a test run leaves the records alone
    const got = checkFeats(meta, run, events, { open: isOpen, when: today() });
    // A crown opened now can turn up in this run's next shop already.
    const freed = checkCrowns(meta, run, events);
    if (freed.length) run.locked = run.locked.filter((id) => !freed.includes(id));
    got.push(...freed.map((id) => `crown:${id}`));
    if (got.length || events.length) saveMeta();
    const lost = ['lost', 'quit'].includes(run.fight?.phase); // nothing to come back to
    if (run.daily && (lost || run.won)) finishDaily(run);
    if (lost) dropRun(slot); else saveRun(slot, run);
    // At the end of a run its own screen says so.
    if (!lost && !hasWon(run)) got.unshift(...opened.map(({ id }) => `map:${id}`));
    // A move is saved before the board starts showing it: wait a moment, so the banner waits for the show.
    if (got.length) setTimeout(() => this.cheer(got));
  },

  /** The hints that have been read. */
  get known() { return meta.known; },
  seen(key) { if (!meta.known[key]) { meta.known[key] = true; saveMeta(); } },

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
    if (id.startsWith('map:')) S.mapBanner(id.slice(4), next);
    else if (id.startsWith('crown:')) S.crownBanner(id.slice(6), next);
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

  show(name) {
    for (const s of $$('.screen')) s.hidden = s.id !== name;
    document.body.classList.toggle('testing', !!this.run?.test && name !== 'title'); // shows the test run's button
    if (name !== 'play') document.body.classList.remove('glitched'); // a champion's sky, as his game borrows it
    closeCover();
    closeSheet();
    play.leave();
    shop.leave();
    this.cards.leave();
    if (name === 'title') this.mood();
  },

  /**
   * The sky and the music that belong to a fight, to the shop, or to the title. `hush`: nothing plays yet, and nothing
   * gives away who comes.
   */
  mood(id = '', hush = false) {
    const foe = G.FIGHTS[id];
    const his = id === G.LAST;
    const map = foe && G.mapOf(this.run);
    const level = !!foe && (!foe.boss || (!!map.proto && hush)); // his own game begins like any other level
    document.body.dataset.sky = id === 'shop' ? 'shop' : !foe ? 'title' : level ? 'play' : 'boss';
    // Every map has a sky of its own for its levels.
    const sky = level && map.sky;
    for (const k of [0, 1, 2]) document.body.style.setProperty(`--s${k + 1}`, sky ? sky[k] : '');
    arena.show(foe?.last && !his ? id : null);
    D.dim(his && !hush, true);
    this.song = hush ? '' : foe?.boss && map.proto ? 'machine' : foe?.boss && music.SONGS[id] ? id : 'home';
    this.tune();
    if (foe?.boss) temper(play, this.run.fight.bar);
  },
  /** Plays what belongs to the screen, from where it was: the song of whoever this fight is against, or the game's own. */
  tune() { if (this.song && !this.hushed) music.play(this.song, { again: true }); else music.stop(); },
  /** The title's sky and quiet, once the card at the end of a fight hides the change. */
  calm() { setTimeout(() => { if (coverOpen() && !this.fx.wipe) this.mood(); }, 350); },

  /**
   * Shows what the run is at: the cards it starts with, the shop, or a fight, which its stage or its boss announces
   * first. `events`: a fight that is just starting. Returns what comes once the curtain is up.
   */
  open(events = null) {
    const { run } = this;
    // The songs of the last fight are downloaded early on, so they are there even if the connection goes.
    music.bring(songs(run));
    if (run.shop) {
      this.show('shop');
      this.mood('shop');
      shop.enter(run);
      shop.begin();
      return null;
    }
    if (run.gift) {
      this.show('');
      this.mood('shop');
      this.cards.open(run, { done: () => this.fight() });
      return null;
    }
    if (!run.fight) return () => this.fight(); // closed right between two screens
    const { id, as } = run.fights[run.n];
    const his = id === G.LAST;
    const starts = events || run.ready?.events;
    this.show('play');
    play.show(starts);
    if (his && !starts && run.fight.phase === 'play') {
      // He is playing already: his sky and his song, or those of the champion he borrows from.
      this.mood(G.actorOf(run));
      D.setting(play);
    } else this.mood(as || id, his && !as);
    if (run.ready) {
      ({ boss: S.bossIntro, stage: S.stageIntro, proto: S.protoIntro })[run.ready.by](this);
      return null;
    }
    return () => {
      play.begin();
      const { said } = T.story();
      if (!his || starts || said.closed || run.fight.phase !== 'play') return;
      said.closed = true;
      saveMeta();
      D.say(play, 'closing it doesn’t stop me.', 2000);
    };
  },

  /** Starts the fight whose turn it is. */
  fight() {
    const { run } = this;
    if (this.fx.wipe) return;
    run.since = { ...run.stats };
    const { id, at } = run.fights[run.n];
    if (id === G.LAST) T.expect(run);
    const events = G.start(run);
    const by = this.teaching() ? '' : G.mapOf(run).proto ? 'proto' : G.FIGHTS[id].boss ? 'boss' : at.endsWith('-1') ? 'stage' : '';
    run.ready = by ? { by, events } : null;
    this.save(events);
    this.wipe(() => this.open(events));
  },
  /** "Let's go!" */
  begin() {
    if (!this.run?.ready || this.fx.wipe) return;
    this.run.ready = null;
    this.save();
    closeCover();
    play.begin();
  },

  /** A curtain of blocks, with `mid` behind it. What `mid` returns comes once the curtain is up. */
  wipe(mid) {
    if (this.fx.wipe) return;
    play.halt();
    const { classList } = document.documentElement;
    classList.add('wiping');
    sound.wipe();
    let after = null;
    this.fx.cover(() => { after = mid(); sound.wipeOut(); }, () => { classList.remove('wiping'); if (typeof after === 'function') after(); });
  },

  // ---------------------------------------------------------------- the end of a fight

  won() {
    const { run } = this;
    if (this.teaching()) { this.calm(); S.ready(this); return; }
    if (G.mapOf(run).proto) { this.ending(); return; }
    this.calm();
    if (hasWon(run)) { S.victory(this); return; }
    const egg = run.crowns.some((me) => me.id === 'egg');
    const pay = M.settle(run);
    this.save();
    if (!pay) { this.toShop(); return; }
    // The next one's song and pictures are unpacked meanwhile, so they are there when the fight starts.
    const { id, as } = run.fights[run.n + 1];
    music.ready(as || id);
    if (id === G.LAST) D.fetch(as);
    S.cleared(this, pay, { healed: play.healed, egg });
  },
  lost() {
    this.calm();
    S.over(this);
  },
  /** He pressed quit for the player: the run is gone. His own game waits on the map screen. */
  quitted() {
    if (!this.run || this.fx.wipe) return;
    T.story().proto = true;
    saveMeta();
    dropRun(this.slot);
    this.wipe(() => {
      this.run = null;
      this.show('title');
      title.enter(true);
      T.titleSay(title, ['see you in my game.'], 1300);
      setTimeout(() => { if (!title.root.hidden) toast('<b>New map!</b>Prototype is ready to play.', 3600); }, 4400);
    });
  },
  /** His own game is beaten: it crashes, the game starts over from its title, and he gives in. */
  ending() {
    if (!this.run || this.fx.wipe || this.crashing) return;
    // The last achievement and his crown are earned already. Their banners wait until he has said his piece.
    this.crashing = this.hushed = true;
    if (meta.story.beaten === 1 && !this.cheering.length) this.cheering.push('playerone', 'crown:playertwo'); // the game was closed right then, the first time
    dropRun(this.slot);
    T.crash(() => {
      this.run = null;
      this.show('title');
      title.enter(true);
      this.crashing = false;
      title.busy = true;
      setTimeout(() => T.admit(title, () => { title.busy = this.hushed = false; this.tune(); this.cheer(); }), 2200); // it stays quiet until then
    });
  },

  toShop() { this.wipe(() => this.open()); },
  leaveShop() {
    if (this.fx.wipe || !G.next(this.run)) return;
    this.seen('shop');
    this.fight();
  },
  /** The run is won, and goes on past its last stage. */
  endless() {
    if (this.fx.wipe || !G.goOn(this.run)) return;
    M.settle(this.run);
    this.save();
    this.toShop();
  },

  // ---------------------------------------------------------------- the first steps

  /** Is the fight that teaches going on? */
  teaching() { return this.run?.fights[0].id === 'lesson'; },
  /** Four moves that show how it goes. A run that is going on waits where it is saved. `then`: what comes after them. */
  teach(then) {
    if (this.fx.wipe) return;
    this.then = then;
    this.slot = null;
    this.run = G.newRun({ seed: 'first steps', fights: ['lesson'], map: 'classic', token: 1 });
    this.fight();
  },
  /** The first steps are over, or skipped. */
  taught() {
    if (this.fx.wipe || !this.teaching()) return;
    for (const key of STEPS) meta.known[key] = true;
    saveMeta();
    this.then();
  },
  /** The first steps once more, from wherever How to play was opened. */
  teachAgain() {
    const { slot } = this;
    this.teach(this.run ? () => this.resume(slot) : () => this.quit());
  },
  /** As if somebody came straight from the first steps. */
  hintsAgain() {
    meta.known = Object.fromEntries(STEPS.map((key) => [key, true]));
    saveMeta();
    toast('All hints will come once more.');
  },

  // ---------------------------------------------------------------- sheets

  // Effects are drawn in front of everything, so clear them before a sheet opens.
  pause() {
    if (this.fx.wipe || play.drag || this.teaching() || coverOpen()) return;
    this.fx.clear();
    this.menu();
  },
  /** The pause menu. He can open it, too. */
  menu() { S.menu(this); },
  /** A last screen that isn't true: he puts it up. `kind`: 'win' or 'over'. */
  fake(kind) {
    this.fx.clear();
    D.hush(play);
    S.fake(this, kind);
  },
  mine() { this.fx.clear(); S.bag(this); },
  help() { if (!play.drag) { this.fx.clear(); S.help(this); } },

  // ---------------------------------------------------------------- settings

  applySettings() {
    const s = meta.settings;
    sound.setVolume(s.volume / 100);
    music.setVolume(s.music / 100);
    buzz.on = s.buzz;
    motion.less = s.calm;
    play.setSpeed(s.speed);
    play.shake = s.shake / 100;
    setSymbols(s.symbols);
    document.documentElement.classList.toggle('calm', s.calm);
    play.wake();
  },
};

app.cards = new Cards(app);
const title = new Title(app);
const play = new Play(app);
const shop = new Shop(app);
Object.assign(app, { title, play, shop });

// ================================================================ buttons

for (const [id, file] of Object.entries({ book: 'book', feats: 'medal', help: 'checklist', settings: 'gear' })) $(`#title [data-do="${id}"]`).innerHTML = iconPic(file);
$('#play .level .pic').innerHTML = icon('pause');
$('#bin .pic').innerHTML = icon('swap');

wire($('#title'), {
  play: () => S.setup(app),
  resume: () => app.resume('run'),
  daily: () => app.daily(),
  install: () => S.install(app),
  book: () => S.book(),
  feats: () => S.achievements(),
  help: () => S.help(app),
  settings: () => S.settings(app),
});
wire($('#play'), {
  pause: () => app.pause(),
  help: () => app.help(),
  swap: () => play.askSwap(),
  skip: () => app.taught(),
});

// ================================================================ the sky: slow sunbeams and big blocks drifting by

function paintSky() {
  const rays = document.createElement('canvas');
  rays.className = 'spin';
  paintRays(rays, 0.085);
  $('#sky').append(rays);
  [['t1', 4, 8, 12, 150], ['q2', 1, 74, 7, 120], ['l1', 2, 82, 46, 170], ['s1', 0, -6, 52, 150], ['v3', 3, 12, 78, 160], ['c1', 1, 70, 80, 130]].forEach(([s, c, x, y, size], i) => {
    const node = blockCanvas({ s, c }, size, 2);
    node.className = 'drift';
    node.style.left = `${x}%`;
    node.style.top = `${y}%`;
    node.style.setProperty('--t', `${13 + i * 2.3}s`);
    node.style.setProperty('--d', `${-i * 4}s`);
    $('#sky').append(node);
  });
}

// ================================================================ phone things

/** One step back, as the phone's back button means it. False when there is nowhere left to go. */
function goBack() {
  if (app.fx.wipe || $('#handsoff') || dismissSheet() || sheetOpen()) return true;
  if (coverOpen()) {
    const button = $('#cover [data-do="back"]') || $('#cover [data-do="title"]');
    if (button) button.click();
    else if (app.run?.ready) app.quit();
    return true; // any other cover is a choice that has to be made
  }
  if (!app.run) return false;
  if (play.aim) play.setAim(null); else if (play.asked) play.ask(''); else if (shop.picked) shop.look(null); else app.pause();
  return true;
}

function wirePhone() {
  for (const type of ['pointerdown', 'pointerup', 'touchend']) window.addEventListener(type, () => sound.unlock(), { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) sound.sleep(); else sound.wake(); });
  // Holding a finger down opens no menu, but for the daily's picture: that is one way to save it.
  document.addEventListener('contextmenu', (e) => { if (!e.target.closest?.('.cardpic')) e.preventDefault(); });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  // Stop the page itself from being dragged or bounced while playing. Lists that scroll still can.
  document.addEventListener('touchmove', (e) => { if (e.cancelable && !e.target.closest?.('.scroll, .tm')) e.preventDefault(); }, { passive: false });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') goBack(); });

  // Fit everything again whenever the room changes: after turning the phone, after coming back to the app,
  // or when something else moves. Watching the boxes themselves also catches changes that come without a
  // resize event, which iPhones sometimes leave out. Each part only redraws if its own size changed.
  let fitting = 0;
  const refit = () => {
    cancelAnimationFrame(fitting);
    fitting = requestAnimationFrame(() => { app.fx.refit(); play.refit(); title.refit(); shop.refit(); });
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
  const run = G.newRun({ seed: 'warm', token: 1, crowns: ['megaphone'] });
  app.run = run;
  G.start(run);
  app.show('play');
  play.show();
  app.fx.boom(150, 200, 'Triple!', { size: 40, life: 0.5 });
  app.fx.cubes(150, 300, 40, 1, 6);
  app.fx.stars(150, 300, 6, { five: true });
  app.fx.ring(150, 300, 10, 90);
  await drawn();
  run.fight.phase = 'won';
  M.settle(run);
  app.show('shop');
  shop.enter(run);
  await drawn();
  app.run = null;
  app.fx.clear();
  return () => { veil.className = 'off'; setTimeout(() => veil.remove(), 300); };
}

/** The pictures of the crowns, the boosters and the shop come in the background, so they are there when a card turns over. */
function fetchPics() {
  const packs = G.PACKS.flatMap(({ id }) => G.PACK_SIZES.map((size) => packFile(id, size.id)));
  for (const file of ['titles/shop', 'boosters/empty', 'icons/crown', 'icons/mystery', 'icons/levelup', ...G.LIST.map(({ id }) => `tiles/${id}`), ...Object.keys(G.BOOSTER).map((id) => `boosters/${id}`), ...G.POWERS.map(({ id }) => `powers/${id}`), ...packs]) new Image().src = `img/${file}.webp`;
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
  // Somebody has opened a daily that was sent to them. The address then goes back to the usual one, so this happens once.
  const sent = sentDaily(location.search);
  if (sent) history.replaceState(history.state, '', location.pathname);
  const next = () => { if (sent) S.challenge(app, sent); };
  if (meta.returned) S.returned(app, next); else next();
  wireOffline();
  setTimeout(fetchPics, 600);
  if (LOCAL) window.popcade = { app, play, shop, title, G, M, S, T, meta, saveMeta }; // for testing
}

boot();
