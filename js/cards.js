// Cards to pick from: the crown a run starts with, the Monument a boss leaves behind, and what is in a pack: patterns,
// boosters, crowns or chaos boosters. Also the show of a pattern that goes up a level.
import { PAINT, patternCanvas } from './art.js';
import { BUILDS, CROWNS, RARITY, buildsOf, homesOf, stateOf } from './crowns.js';
import { calm } from './fx.js';
import { BOOSTER, CHAOS_IDS, PATTERN } from './goods.js';
import { COIN, PACK_TINT, boosterArt, boosterTag, brings, chip, homeTag, nameTag, packArt, plain, tag, tagsOf, words } from './look.js';
import * as M from './market.js';
import { SET, SETS, manyOf } from './sets.js';
import { FIGHTS } from './bosses.js';
import { buzz, sound } from './sound.js';
import { $, $$, bump, closeCover, closeSheet, fmt, middle, move, openCover, openSheet } from './ui.js';

const SHAKY = [0, -9, 8, -6, 4, 0].map((x) => ({ transform: `translateX(${x}px)` }));
const MYSTERY = '<img class="mark" src="img/icons/mystery.webp" alt="" draggable="false">';
/** The look of a gift that comes in no pack. No other style may use these names, or its rules would reach the whole screen. */
const LOOK = { start: 'first', boss: 'monument' };
/** The last boss that was beaten. */
const beaten = (run) => run.fights.slice(0, run.n + 1).filter(({ id }) => FIGHTS[id].boss).pop();
/** The headline of a gift, and what it says under the cards before one is chosen. */
function wordsFor(run) {
  const { why, left, took } = run.gift;
  if (why === 'start') return ['Your first crown!', 'A gift to start with. Tap a card!'];
  if (why === 'boss') {
    const rars = new Set(run.gift.cards.map((id) => CROWNS[id].rar));
    return [rars.size === 1 ? `A ${RARITY[[...rars][0]].name}!` : 'Your prize!', `${FIGHTS[beaten(run).id].name} left it behind. Tap a card!`];
  }
  return [`Pick ${['', 'one', 'two', 'three'][left]}${took ? ' more' : ''}!`, 'Tap a card to see what it does'];
}
/** The ribbon on the prize that is there for the player's build, on the one for the build that goes with it, and on a duo. A Monument that makes a trick as good as it gets finishes it. */
function ribbon(run, id) {
  const { build, duo, rar } = CROWNS[id];
  if (run.gift.why !== 'boss') return '';
  if (duo) return '<i class="rib forboth">Duo crown!</i>';
  if (build === buildsOf(run)[1]?.[0]) return '<i class="rib formate">Good partner</i>';
  if (build !== M.mainOf(run)) return '';
  return `<i class="rib">${rar === 3 && manyOf(run, build) + 1 >= SET.top ? `Finishes ${BUILDS[build].name}` : 'For your build'}</i>`;
}
/** What a pattern pays on top of its lines, on this level. */
export const patternPays = (id, level) => PATTERN[id].up * (level - 1);
/** What a level more does for a pattern. */
export const patternText = (id) => `${PATTERN[id].name} (${PATTERN[id].hint}) pays [p:+${PATTERN[id].up} points] more, every time.`;

export class Cards {
  constructor(app) {
    this.app = app;
    this.fx = app.fx;
    this.token = 0;
  }

  /** Stops the show: another screen is taking over. */
  leave() { this.token++; }
  /** A pause that gives up once another screen or another show takes over. */
  waiter() {
    const token = ++this.token;
    return (ms) => new Promise((ok, no) => { setTimeout(() => (token === this.token ? ok() : no(new Error('left'))), calm() ? ms / 4 : ms); });
  }

  /**
   * Lays out the cards of `run.gift`. `pack`: the pack on the shop's shelf that was just bought: it is torn open first.
   * `done(got)` comes last: `{ kind, id, box }` for the last card that was taken, where `box` is where its picture was,
   * or nothing after a Skip.
   */
  async open(run, { pack = null, done }) {
    const wait = this.waiter();
    try {
      let torn = pack && await this.rip(run, pack, wait);
      // A Cluster lets the player pick twice: what is left is dealt again.
      for (;;) {
        const got = await this.deal(run, torn, wait);
        torn = null;
        if (got && run.gift) continue;
        if (!got || got.why !== 'start') closeCover(true); // the first fight's curtain takes the first cards away
        done(got);
        return;
      }
    } catch (err) { if (err.message !== 'left') throw err; }
  }

  stage(cls, html, actions) { return openCover(`deal ${cls}`, html, actions, 0.24); }

  /** The pack flies up, shakes and tears. Gives back the torn pack, which is still falling. */
  async rip(run, node, wait) {
    const { fx } = this;
    const { kind, size } = run.gift;
    const from = node.getBoundingClientRect();
    node.style.visibility = 'hidden';
    const cover = this.stage(kind, `<span class="pack huge">${packArt(kind, size)}</span>`);
    const big = $('.pack', cover);
    const to = big.getBoundingClientRect();
    move(big, [{ transform: `translate(${from.left + from.width / 2 - to.left - to.width / 2}px, ${from.top + from.height / 2 - to.top - to.height / 2}px) scale(.5)` }, { transform: 'none' }], { duration: 420 });
    await wait(440);
    for (let k = 0; k < 6; k++) {
      const d = 3 + k * 2.2;
      move(big, [{ transform: `rotate(${k % 2 ? d : -d}deg) scale(${1 + k * 0.022})` }, { transform: `rotate(${k % 2 ? -d * 0.5 : d * 0.5}deg) scale(${1.02 + k * 0.022})` }], { duration: 105, easing: 'ease-in-out', fill: 'forwards' });
      sound.rattle(k);
      buzz.go(8 + k * 3);
      await wait(105);
    }
    const [x, y] = middle(big);
    sound.rip();
    buzz.go([40, 20, 40]);
    fx.flash(0.5);
    fx.stars(x, y - 70, 30, { power: 2.4, size: 24, five: true, colors: PAINT.map((p) => p.lite) });
    fx.ring(x, y - 60, 20, 230, { width: 24, life: 0.5 });
    move($('.lid', big), [{ transform: 'none' }, { transform: 'translate(46px, -120px) rotate(70deg)', opacity: 0 }], { duration: 420, easing: 'ease-out', fill: 'forwards' });
    move(big, [{ transform: 'scale(1.13)' }, { transform: 'scale(1.2, .86)', offset: 0.2 }, { transform: 'translateY(105vh) rotate(16deg)' }], { duration: 680, easing: 'ease-in', fill: 'forwards' });
    await wait(190);
    const torn = document.createElement('div');
    torn.className = 'torn';
    const at = cover.getBoundingClientRect();
    torn.style.cssText = `left:${to.left - at.left}px;top:${to.top - at.top}px`;
    torn.append(big);
    setTimeout(() => torn.remove(), 520);
    return torn;
  }

  /** The cards fly out and turn over, one by one: three, or up to six in two rows. Resolves with the one that was taken. */
  async deal(run, torn, wait) {
    const { fx } = this;
    const { why, kind, cards: ids } = run.gift;
    const many = ids.length > 3;
    const [head, first] = wordsFor(run);
    const [a, b] = PACK_TINT[kind];
    let picked = -1;
    let over = false;
    let finish;
    const chosen = new Promise((ok) => { finish = ok; });
    const act = {
      pick: (node) => {
        if (over) return;
        picked = Number(node.dataset.arg);
        cards.forEach((card, k) => card.classList.toggle('on', k === picked));
        fan.classList.add('chosen');
        $('.told', cover).innerHTML = this.tell(kind, ids[picked], why === 'start');
        const take = $('[data-do="take"]', cover);
        take.disabled = false;
        take.classList.remove('off');
        bump(take, 1.1);
      },
      skip: () => {
        if (over || !M.pass(run)) return;
        over = true;
        this.app.save();
        finish(null);
      },
      own: (node) => this.offer(run, kind, node, mine),
      take: () => {
        if (picked < 0 || over) return;
        const level = kind === 'patterns' ? run.patterns[ids[picked]] : 0;
        const card = cards[picked];
        const got = M.choose(run, picked);
        if (!got) { sound.deny(); move($('.mine', cover), SHAKY, { duration: 320, easing: 'linear' }); return; }
        over = true;
        this.app.save();
        finish({ ...got, why, level, card });
      },
    };
    const cover = this.stage(LOOK[why] || kind, `<h2 class="fat headline">${head}</h2><div class="fan ${many ? 'many' : ''}" data-n="${ids.length}" style="--a:${a};--b:${b}">${ids.map((id, k) => this.card(run, kind, id, k)).join('')}</div><div class="told">${first}</div><div class="acts"><button class="candy go off" data-do="take" data-quiet disabled><span>Take it</span></button>${why === 'start' ? '' : '<button class="candy blue small" data-do="skip"><span>Skip</span></button>'}</div><div class="mine" hidden></div>`, act);
    if (torn) cover.append(torn);
    const fan = $('.fan', cover);
    const cards = $$('.pick', fan);
    if (kind === 'patterns') cards.forEach((card, k) => $('.wide', card).append(patternCanvas(ids[k], many ? 56 : 76)));
    // No room: the player's own crowns or boosters lie under the cards. One of them can be sold.
    const mine = () => {
      const box = $('.mine', cover);
      if (!box) return;
      box.hidden = M.roomFor(run, kind) > 0;
      if (box.hidden) return;
      const own = (arg, name, pic, price) => `<button data-do="own" data-own="${arg}" aria-label="${name}, sells for ${price}">${pic}${tag(price)}</button>`;
      box.innerHTML = kind === 'tiles'
        ? `<small>Your shelf is full. Tap a crown to see it, or sell it.</small><div class="own">${run.crowns.map((me, k) => own(k, CROWNS[me.id].name, chip(me.id), M.sellsFor(me.id))).join('')}</div>`
        : `<small>Your booster slots are full. Tap a booster to see it, or sell it.</small><div class="own">${run.boosters.map((id, k) => own(k, BOOSTER[id].name, `<span class="tile round">${boosterArt(id)}</span>`, 1)).join('')}</div>`;
    };
    mine();

    const mid = fan.getBoundingClientRect();
    const [mx, my] = [mid.left + mid.width / 2, mid.top + mid.height / 2];
    cards.forEach((card, k) => {
      const box = card.getBoundingClientRect();
      const side = k - (cards.length - 1) / 2;
      move(card, [{ transform: `translate(${mx - box.left - box.width / 2}px, ${my - box.top - box.height / 2 + 60}px) scale(.25) rotate(${side * -30}deg)` }, { transform: `translateY(-26px) rotate(${side * 7}deg) scale(1.05)`, offset: 0.6 }, { transform: 'none' }], { duration: 520, delay: k * 60, fill: 'backwards', easing: 'ease-out' });
      move($('.flip', card), [{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(180deg) scale(1.08)', offset: 0.3 }, { transform: 'rotateY(0deg) scale(1.08)', offset: 0.8 }, { transform: 'none' }], { duration: 460, delay: 600 + k * 190, fill: 'backwards', easing: 'ease-in-out' });
    });
    for (const extra of $$('.told, .acts, .mine', cover)) move(extra, [{ transform: 'translateY(50px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, delay: 1150, fill: 'backwards' });
    cards.forEach((card, k) => {
      const best = kind === 'tiles' && CROWNS[ids[k]].rar === 3;
      wait(780 + k * 190).then(() => { if (over || !card.isConnected) return; sound.flip(k); fx.stars(...middle(card), best ? 14 : 6, { power: 1.5, spread: 30, five: best }); }, () => {});
    });

    const got = await Promise.race([chosen, this.gone(wait)]);
    if (!got) return null;
    const more = !!run.gift;
    if (kind === 'patterns') { await this.levelUp(got.id, got.level, wait); return { ...got, box: null }; }
    await this.take(cover, cards, got.card, wait, more);
    return { ...got, box: $('.tile', got.card)?.getBoundingClientRect() };
  }
  /** Rejects once this show is over, and never resolves before that. */
  gone(wait) { return new Promise((_, no) => { const look = () => wait(250).then(look, no); look(); }); }

  card(run, kind, id, k) {
    const face = (cls, art, name, small, says, more = '') => `<button class="pick ${cls}" data-do="pick" data-arg="${k}" aria-label="${name}. ${says}"><span class="flip"><span class="front"><span class="art">${art}</span>${nameTag(name)}${small}</span><span class="rear">${MYSTERY}</span></span>${more}</button>`;
    if (kind === 'patterns') return face('c-pattern', '<span class="prize wide"></span>', PATTERN[id].name, `<small>Level ${run.patterns[id]} to ${run.patterns[id] + 1}</small>`, plain(patternText(id)));
    if (kind === 'tiles') { const { name, rar, text } = CROWNS[id]; return face(`t${rar}`, `<span class="prize">${chip(id)}</span>`, name, homeTag(id), `${RARITY[rar].name}, ${homesOf(id).map((b) => BUILDS[b].name).join(' and ')}. ${plain(text())}`, ribbon(run, id)); }
    const chaos = CHAOS_IDS.has(id);
    return face(chaos ? 'c-chaos' : 'c-booster', `<span class="prize badge-art"><span class="tile round">${boosterArt(id)}</span></span>`, BOOSTER[id].name, '<small>One use</small>', plain(BOOSTER[id].text));
  }
  /** What a card does. `first`: it sets the way the run will go, so its build says how it is played. */
  tell(kind, id, first = false) {
    if (kind === 'patterns') return `<span>${words(patternText(id))}</span>`;
    if (kind === 'tiles') { const { build, text } = CROWNS[id]; return `${tagsOf(id)}<span>${words(text())}</span>${first ? `<small>${BUILDS[build].tip} With ${SET.from} ${BUILDS[build].name} crowns you get their trick: <b>${SETS[build].name}</b>!</small>` : brings(this.app.run, id)}`; }
    return `<span class="builds">${boosterTag(id)}</span><span>${words(BOOSTER[id].text)}</span>`;
  }

  /** The card that was picked jumps up, and the others drop away. With another pick to come it flies off instead. */
  async take(cover, cards, card, wait, more) {
    const { fx } = this;
    const [x, y] = middle(card);
    if (!more) {
      cards.forEach((other) => { if (other !== card) move(other, [{ transform: 'scale(.95)', opacity: 0.6 }, { transform: `translateY(70vh) rotate(${other.offsetLeft < card.offsetLeft ? -22 : 22}deg)`, opacity: 0 }], { duration: 380, easing: 'ease-in', fill: 'forwards' }); });
      for (const extra of $$('.told, .acts, .mine, .headline', cover)) move(extra, [{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards', easing: 'linear' });
    }
    move(card, [{ transform: 'translateY(-13px) scale(1.06)' }, { transform: 'translateY(-34px) scale(1.24) rotate(-4deg)', offset: 0.5 }, { transform: 'translateY(-26px) scale(1.18) rotate(2deg)' }], { duration: 420, fill: 'forwards' });
    fx.ring(x, y, 40, 190, { width: 18, life: 0.45 });
    fx.stars(x, y - 20, 22, { power: 1.9, size: 22, five: true, colors: PAINT.map((p) => p.lite) });
    sound.level(1);
    buzz.go([14, 24, 30]);
    await wait(more ? 420 : 520);
    if (!more) return;
    move(card, [{ transform: 'translateY(-26px) scale(1.18) rotate(2deg)' }, { transform: 'translateY(-75vh) scale(.3) rotate(24deg)', opacity: 0 }], { duration: 420, easing: 'ease-in', fill: 'forwards' });
    sound.fly();
    await wait(400);
  }

  /** One of the player's own crowns or boosters, on a sheet over the cards: what it does, and a button to sell it. */
  offer(run, kind, node, mine) {
    const k = Number(node.dataset.own);
    const tiles = kind === 'tiles';
    const me = tiles ? run.crowns[k] : run.boosters[k];
    if (!me) return;
    bump(node, 1.15);
    const [name, hero, text, price] = tiles
      ? [CROWNS[me.id].name, `${chip(me.id)}${tagsOf(me.id)}`, `${CROWNS[me.id].text(me)} ${stateOf(me)}`, M.sellsFor(me.id)]
      : [BOOSTER[me].name, `<span class="tile round">${boosterArt(me)}</span><span class="builds">${boosterTag(me)}</span>`, BOOSTER[me].text, 1];
    openSheet(name, `<div class="hero">${hero}</div><p class="big">${words(text)}</p><button class="candy red" data-do="sell" data-quiet><span>Sell</span><span>${price}</span>${COIN}</button>`, {
      actions: {
        sell: () => {
          closeSheet();
          const [x, y] = middle(node);
          if (!(tiles ? M.sell(run, k) : M.sellBooster(run, k))) return;
          this.app.save();
          this.fx.cubes(x, y, 44, 1, 8);
          this.fx.ring(x, y, 10, 60);
          sound.splat();
          sound.coin();
          buzz.go([15, 20, 30]);
          mine();
        },
      },
    });
  }

  // ============================================================ a pattern goes up

  /** The pattern fills the screen, and its level and its points count up. `from`: the level it had. */
  async levelUp(id, from, wait) {
    const { fx } = this;
    const before = patternPays(id, from);
    const cover = this.stage('patterns', `<div class="upgrade"><span class="pic"></span><h2 class="fat headline">${PATTERN[id].name}</h2><span class="lvrow"><b class="fat lv">Level ${from}</b><img class="lvpop" src="img/icons/levelup.webp" alt="" draggable="false"></span><b class="gain">+<span>${fmt(before)}</span> points</b><small>for ${PATTERN[id].hint}</small></div>`);
    $('.pic', cover).append(patternCanvas(id, 118));
    move($('.pic', cover), [{ transform: 'scale(.3) rotate(-30deg)' }, { transform: 'none' }], { duration: 420 });
    const [lv, pop, gain] = ['.lv', '.lvpop', '.gain'].map((s) => $(s, cover));
    sound.tap();
    await wait(620);
    const level = this.app.run.patterns[id];
    lv.textContent = `Level ${level}`;
    lv.classList.add('up');
    move(lv, [{ transform: 'scale(2.2)' }, { transform: 'none' }], { duration: 380 });
    move(pop, [{ transform: 'translateY(30px) scale(0) rotate(-40deg)', opacity: 0 }, { transform: 'translateY(-8px) scale(1.25) rotate(10deg)', opacity: 1, offset: 0.55 }, { transform: 'none', opacity: 1 }], { duration: 560, delay: 120, fill: 'forwards' });
    const [x, y] = middle(lv);
    fx.ring(x, y, 30, 150, { width: 16 });
    fx.stars(x, y, 22, { power: 2, size: 22, five: true, colors: PAINT.map((p) => p.lite) });
    sound.level(2);
    buzz.go([20, 20, 40]);
    const after = patternPays(id, level);
    for (let n = 1; n <= 8; n++) {
      await wait(45);
      $('span', gain).textContent = fmt(before + ((after - before) * n) / 8);
      sound.count(n);
    }
    bump(gain, 1.2);
    await wait(1000);
  }
  /** A pattern card from the top shelf: it goes up at once, in its own show. */
  async pattern(id, from, done) {
    const wait = this.waiter();
    try { await this.levelUp(id, from, wait); closeCover(true); done(); } catch (err) { if (err.message !== 'left') throw err; }
  }
}
