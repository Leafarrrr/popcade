// The shop: two cards, one blockprint, two packs (a Grab Bag brings a third). Also the pack-opening show.
import * as E from './engine.js';
import { PAINT, blockCanvas, patternCanvas, squareCanvas } from './art.js';
import { BOOSTER, CHAOS_IDS, COLORS, EFFECT, HOLD_PRICE, MIN_BAG, PATTERN, POWER, levelName, packName, packText } from './content.js';
import { calm, coinArt, rnd } from './fx.js';
import { PACK_LOOK, icon, packArt, sticker } from './icons.js';
import { art, paintTitles, sparkles } from './looks.js';
import { SHAPES } from './shapes.js';
import { buzz, sound } from './sound.js';
import { BUILD, TIERS, TILE } from './tiles.js';
import { $, $$, bump, buildTags, chip, closeCover, closeSheet, colorsOf, fillShelf, fmt, middle, move, openCover, openSheet, tag, toast, wire, wireShelf, words } from './ui.js';

/** What the little label on a card says, and the colors behind its picture. */
const CARD = {
  effect: { what: 'Effect', colors: '--a:#ffb6de;--b:#e8318c' },
  pattern: { what: 'Pattern', colors: '--a:#ffe08a;--b:#f57a12' },
  booster: { what: 'Booster' },
};
const effectSquare = (id, size) => squareCanvas({ c: Object.keys(EFFECT).indexOf(id) % 5, g: id }, size);
const MYSTERY = '<img class="mark" src="img/icons/mystery.webp" alt="" draggable="false">';
/** The build on a crown's card: its name, Duo for a crown of two builds, or Wild. */
const buildOf = (def) => (def.builds?.length > 1 ? 'Duo' : def.builds?.length ? BUILD[def.builds[0]].name : 'Wild');
/** The tag's colors: its build's, a duo's two, or the wild rainbow. */
const buildTag = (def) => {
  if (!def.builds?.length) return `<i class="what bt wild">${buildOf(def)}</i>`;
  const [a, b = a] = def.builds.map((k) => BUILD[k].colors);
  return `<i class="what bt" style="--a:${a[0]};--b:${b[1]}">${buildOf(def)}</i>`;
};
/**
 * A rounded box set `inset` in from a W by H box, with corner radius `r`, and a round notch in each
 * side: a circle of radius `n` around a point 1.4px in from the outer edge, at `cy` down. The
 * notch is more than half a circle where that point is inside the box.
 */
function notched(W, H, inset, r, n, cy) {
  const f = (v) => +v.toFixed(2);
  const [x0, y0, x1, y1] = [inset, inset, f(W - inset), f(H - inset)];
  const d = f(Math.sqrt(n * n - (inset - 1.4) ** 2));
  const big = inset < 1.4 ? 1 : 0;
  return `M${f(x0 + r)} ${y0}H${f(x1 - r)}A${r} ${r} 0 0 1 ${x1} ${f(y0 + r)}V${f(cy - d)}A${n} ${n} 0 ${big} 0 ${x1} ${f(cy + d)}V${f(y1 - r)}A${r} ${r} 0 0 1 ${f(x1 - r)} ${y1}H${f(x0 + r)}A${r} ${r} 0 0 1 ${x0} ${f(y1 - r)}V${f(cy + d)}A${n} ${n} 0 ${big} 0 ${x0} ${f(cy - d)}V${f(y0 + r)}A${r} ${r} 0 0 1 ${f(x0 + r)} ${y0}Z`;
}

/**
 * The blockprint ticket's frame, drawn to its size with the mockup's numbers: a navy rim 2.6px
 * wide round a notched box, a lip under it with a thin brown edge, and a dashed line inside that
 * bends round the notches. The yellow face is cut to the shape inside the rim. A long name shrinks to fit.
 */
function drawTicket(node) {
  const W = node.offsetWidth;
  const H = node.offsetHeight;
  if (!W || !H) return;
  const cy = H / 2 + 0.4;
  const rim = notched(W, H, 0, 15, 11.8, cy);
  const ink = '#14184a';
  $('.frame', node).innerHTML = `<path d="${rim}" transform="translate(0 5.6)" fill="${ink}"/><path d="${rim}" transform="translate(0 1)" fill="#a8744c"/><path d="${rim}" fill="${ink}"/>`;
  const face = $('.face', node);
  const clip = `path('${notched(W, H, 2.6, 12.4, 14.4, cy)}')`;
  face.style.clipPath = clip;
  face.style.webkitClipPath = clip;
  $('.dash', node).innerHTML = `<path d="${notched(W, H, 7.2, 7.5, 17, cy)}" fill="none" stroke="#c4842a" stroke-width="1.9" stroke-linecap="round" stroke-dasharray="4.1 5.7"/>`;
  const name = $('b', node);
  const room = W - 26;
  if (name.offsetWidth > room) name.style.fontSize = `${(parseFloat(getComputedStyle(name).fontSize) * room) / name.offsetWidth}px`;
}

/** The pack's headline, and what it says under the cards before one is chosen. */
function packWords(pack) {
  if (pack.wish) return ['Make a wish!', 'Your Wishbone turns into the crown you pick.'];
  if (pack.gift === 'brick') return ['Your first crown!', 'A gift to start a build. Pick one!'];
  if (pack.gift === 'monument') return ['A Monument!', 'For beating the Block King. Pick one!'];
  return [`Pick ${['', 'one', 'two', 'three'][pack.left]}${pack.took ? ' more' : ''}!`, 'Tap a card to see what it does'];
}

/** Why a crown you tap in the shop can't work right now. */
function notNow(run, { id }) {
  if (id === 'shredder') return run.shop.smashed ? 'Once a shop. It works again in the next one!' : `Your bag can’t go below ${MIN_BAG} blocks.`;
  return run.coins < 4 ? 'It takes 4 coins.' : 'Your booster slots are full.';
}

export class Shop {
  constructor(app) {
    this.app = app;
    this.fx = app.fx;
    this.root = $('#shop');
    this.node = { coins: $('#purse'), ahead: $('#ahead'), next: $('#next'), shelf: $('#owned'), tiles: $('#offers'), extras: $('#extras'), deck: $('#deck') };
    $('.pic', this.node.ahead).innerHTML = icon('pause');
    // The sign hangs on two ropes, with a star either side of the word and a glint that runs across it.
    this.sign = $('.shopsign', this.root);
    this.sign.insertAdjacentHTML('afterbegin', `<span class="pip l">${art('pip')}</span>`);
    this.sign.insertAdjacentHTML('beforeend', `<span class="pip r">${art('pip')}</span><i class="glint"><i></i></i><i class="spark"></i>`);
    this.root.insertAdjacentHTML('afterbegin', sparkles(14, 21));
    this.token = 0;
    wire(this.root, {
      look: (what) => this.look(what),
      buy: () => this.buy(),
      sell: () => this.sell(),
      hold: () => this.hold(),
      trade: () => this.trade(),
      tap: () => this.tap(),
      reroll: (_, b) => this.reroll(b),
      next: () => { if (!this.busy) this.app.leaveShop(); },
      bag: () => { if (!this.busy) { this.look(null); this.app.bag(); } },
      menu: () => { if (!this.busy) { this.look(null); this.app.menu(); } },
    });
    wireShelf(this.node.shelf, {
      run: () => this.run,
      free: () => !this.busy,
      tile: (uid) => this.look(`own:${uid}`),
      booster: (i) => this.look(`booster:${i}`),
      moved: () => { this.app.save(); this.paint(); },
    });
    this.root.addEventListener('click', (e) => { if (this.picked && !e.target.closest('button, .info')) this.look(null); });
  }

  enter(run) {
    this.run = run;
    this.picked = null;
    this.prices = null;
    paintTitles(this.sign);
    this.paint();
    // A pack that was open when the game was closed is still waiting to be picked from.
    if (run.pack) this.ceremony(); else this.arrive();
  }

  /** Another screen is taking over: stop whatever is still animating. */
  leave() {
    this.token++;
    this.busy = false;
  }

  // ============================================================ the shelves

  paint() {
    const { run, node: n } = this;
    const poor = (price) => run.coins < price;
    n.coins.innerHTML = `${icon('coin')}${run.coins}`;
    // Where the run is: the level the Next level button leads to. The third of every stage is a boss.
    const [stage, round] = run.round < 2 ? [run.stage, run.round + 1] : [run.stage + 1, 0];
    const boss = round === 2;
    n.next.textContent = levelName(stage, round);
    $('small', n.ahead).textContent = boss ? 'Boss' : 'Next';
    n.ahead.classList.toggle('tough', boss);
    n.ahead.setAttribute('aria-label', `Pause. Next is ${boss ? 'the boss level' : 'level'} ${levelName(stage, round)}`);
    fillShelf(n.shelf, run);

    const cost = E.rerollPrice(run);
    n.tiles.dataset.n = run.shop.offers.length;
    n.tiles.innerHTML = run.shop.offers.map((o, i) => this.offer(o, i, poor(o.price))).join('') + `<div class="reroll"><button class="candy ${poor(cost) ? 'off' : ''}" data-do="reroll" data-quiet aria-label="New cards for ${cost} coins">${art('reroll')}<small>Reroll</small></button>${tag(cost, poor(cost))}</div>`;
    // Effects and patterns are drawn on canvases, which go in once the card is there.
    run.shop.offers.forEach((o, i) => {
      const kind = E.cardKind(o);
      if (kind === 'effect' || kind === 'pattern') $(`.item[data-arg="card:${i}"] .art`, n.tiles).append(kind === 'effect' ? effectSquare(o.id, 66) : patternCanvas(o.id, 70));
    });

    const offer = run.offer;
    const price = offer ? E.powerPrice(run) : 0;
    const power = !offer || offer.sold ? `<div class="gone">${offer ? 'New Blockprint<br>next stage' : 'You have every<br>Blockprint!'}</div>` : `<button class="item" data-do="look" data-arg="power" aria-label="Blockprint: ${POWER[offer.id].name}, ${price} coins"><span class="ticket"><svg class="frame" aria-hidden="true"></svg><span class="face"><svg class="dash" aria-hidden="true"></svg><small>Blockprint</small><span class="art">${sticker(offer.id)}</span><b>${POWER[offer.id].name}</b><i class="tw s1"></i><i class="tw s2"></i><i class="tw s3"></i><i class="sheen"></i></span></span>${tag(price, poor(price))}</button>`;
    n.extras.dataset.n = run.shop.packs.length;
    n.extras.innerHTML = power + run.shop.packs.map((p, i) => `<button class="item ${p.sold ? 'sold' : ''}" data-do="look" data-arg="pack:${i}" aria-label="${packName(p.id, p.size)}, ${p.price} coins"><span class="sway" style="--d:${-0.5 - i * 0.9}s"><span class="pack">${packArt(p.id, p.size)}</span></span>${tag(p.price, poor(p.price))}</button>`).join('');
    const ticket = $('.ticket', n.extras);
    if (ticket) drawTicket(ticket);
    this.paintDeck();
    this.bargains();
  }

  /** Price tags that went down since the last look hop, one after another: that is what a Coupon Book does to this shop. */
  bargains() {
    const { run, prices: was } = this;
    const now = { reroll: { id: '', price: E.rerollPrice(run) } };
    for (const [kind, list] of [['card', run.shop.offers], ['pack', run.shop.packs]]) {
      list.forEach(({ id, price, sold }, i) => { if (!sold) now[`${kind}:${i}`] = { id, price }; });
    }
    this.prices = now;
    if (!was || calm()) return;
    Object.keys(now).filter((k) => was[k]?.id === now[k].id && now[k].price < was[k].price).forEach((k, i) => {
      const node = $(k === 'reroll' ? '.reroll .tag' : `.item[data-arg="${k}"] .tag`, this.root);
      move(node, [{ scale: 1 }, { scale: 1.75, rotate: '-9deg', offset: 0.35 }, { scale: 1 }], { duration: 460, delay: i * 90 });
      const { token } = this;
      setTimeout(() => {
        if (token !== this.token || this.root.hidden || !node.isConnected) return;
        this.fx.stars(...middle(node), 7, { power: 0.9, colors: ['#fff', '#ffe14a'] });
        sound.coin();
      }, 130 + i * 90);
    });
  }

  /** One card on the top shelf: a crown, or now and then an effect, a pattern or a booster. */
  offer(o, i, short) {
    const kind = E.cardKind(o);
    const it = this.describe(`card:${i}`);
    const look = kind === 'tile' ? `t${TILE[o.id].tier}` : `c-${kind}`;
    const colors = CARD[kind]?.colors || colorsOf(o.id);
    const label = kind === 'tile' ? buildTag(TILE[o.id]) : `<i class="what">${CARD[kind].what}</i>`;
    const pic = kind === 'tile' || kind === 'booster' ? sticker(o.id) : '';
    return `<button class="item ${o.sold ? 'sold' : ''}" data-do="look" data-arg="card:${i}" aria-label="${it.name}, ${it.kind}, ${o.price} coins"><span class="sway" style="--d:${-i * 0.8}s"><span class="card ${look}" style="${colors}">${o.held ? '<i class="kept">Held</i>' : o.prize ? '<i class="kept prize">Prize</i>' : ''}<span class="face">${label}<span class="art${kind === 'tile' ? '' : ` fit ${kind}`}">${pic}</span><b>${it.name}</b></span></span></span>${tag(o.price, short)}</button>`;
  }

  paintDeck() {
    const { run, picked, node: { deck } } = this;
    for (const item of $$('.item', this.root)) item.classList.toggle('on', item.dataset.arg === picked);
    for (const own of $$('.tile', this.node.shelf)) own.classList.toggle('on', picked === (own.dataset.tile ? `own:${own.dataset.tile}` : `booster:${own.dataset.booster}`));
    const it = picked && this.describe(picked);
    if (!it) {
      deck.innerHTML = `<div class="idle"><p>${run.coins > 2 ? 'Tap an item to see what it does' : 'All spent! Ready for the next one?'}</p><div class="nav"><button class="candy blue knob" data-do="bag" aria-label="Your bag">${art('bag')}</button><button class="candy go big" data-do="next"><span>Next level</span>${art('chevron')}</button></div></div>`;
      return;
    }
    const sell = /^(own|booster):/.test(picked);
    const short = !sell && run.coins < it.price;
    const [kind, arg] = picked.split(':');
    const offer = kind === 'card' && run.shop.offers[arg];
    const uid = kind === 'own' && Number(arg);
    const how = uid && TILE[run.tiles.find((t) => t.uid === uid)?.id]?.tap;
    const more = [
      offer && !offer.held && !run.hold && `<button class="candy blue small" data-do="hold" data-quiet><span>Hold</span><span>${HOLD_PRICE}</span>${icon('coin')}</button>`,
      uid && E.canTrade(run, uid) && '<button class="candy blue small" data-do="trade" data-quiet><span>Trade</span></button>',
      how && how.when !== 'play' && `<button class="candy blue small ${E.canTap(run, uid) ? '' : 'off'}" data-do="tap" data-quiet><span>${(E.canTap(run, uid) || how).word}</span></button>`,
    ].filter(Boolean).join('');
    const button = `<button class="candy ${sell ? 'red' : short ? 'off' : 'go'}" data-do="${sell ? 'sell' : 'buy'}" data-quiet><span>${sell ? 'Sell' : 'Buy'}</span><span>${it.price}</span>${icon('coin')}</button>`;
    deck.innerHTML = `<div class="info"><div><h2 class="fat">${it.name}</h2>${it.kind ? `<span class="kind ${it.cls}">${it.kind}</span>` : ''}${it.tags || ''}<p>${words(it.text)}</p></div><div class="btns">${button}${more}</div></div>`;
  }

  describe(what) {
    const { run } = this;
    const [kind, arg] = what.split(':');
    if (kind === 'card') {
      const o = run.shop.offers[arg];
      if (!o) return null;
      const card = E.cardKind(o);
      if (card === 'effect') return { name: EFFECT[o.id].name, kind: 'Effect: give it to a block', cls: 'fx', text: EFFECT[o.id].text, price: o.price };
      if (card === 'pattern') { const lv = run.patterns[o.id]; return { name: PATTERN[o.id].name, kind: `Pattern: level ${lv} to ${lv + 1}`, cls: 'pat', text: this.tell('patterns', o.id), price: o.price }; }
      if (card === 'booster') return { name: BOOSTER[o.id].name, kind: 'Booster: one use', cls: 'boo', text: BOOSTER[o.id].text, price: o.price };
      const d = TILE[o.id];
      return { name: d.name, kind: o.held ? 'Held for you' : o.prize ? 'The boss left it' : '', cls: `t${d.tier}`, tags: buildTags(d, true, true), text: d.text({ n: d.n }), price: o.price };
    }
    if (kind === 'power') { const d = POWER[run.offer.id]; return { name: d.name, kind: 'Blockprint: lasts the whole run', cls: 'power', text: d.text, price: E.powerPrice(run) }; }
    if (kind === 'pack') {
      const p = run.shop.packs[arg];
      const picks = E.packPicks(run, p);
      const { take } = picks;
      return { name: packName(p.id, p.size), kind: take > 1 ? `Opens right away · pick ${take}` : 'Opens right away', cls: `pk-${p.id}`, text: packText(p.id, p.size, picks), price: p.price };
    }
    if (kind === 'booster') {
      const id = run.boosters[arg];
      const d = BOOSTER[id];
      return d && { name: d.name, kind: CHAOS_IDS.has(id) ? 'Yours. Chaos! Use it in a level.' : 'Yours. Use it in a level.', cls: CHAOS_IDS.has(id) ? 'pk-chaos' : '', text: d.text, price: 1 };
    }
    const t = run.tiles.find((x) => x.uid === Number(arg));
    return t && { name: TILE[t.id].name, kind: '', cls: `t${TILE[t.id].tier}`, tags: buildTags(TILE[t.id], true, true), text: TILE[t.id].text(t, run), price: E.sellPrice(t, run) };
  }

  look(what) {
    if (this.busy) return;
    this.picked = what === this.picked ? null : what;
    this.paintDeck();
  }

  /** Everything drops onto the shelves. */
  arrive() {
    if (calm()) return;
    move($('.awning', this.root), [{ transform: 'translateY(-110%)' }, { transform: 'none' }], { duration: 420 });
    move(this.node.shelf, [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, delay: 120, fill: 'backwards' });
    const items = [...$$('.item, .reroll', this.node.tiles), ...$$('.item', this.node.extras)];
    items.forEach((node, i) => this.dropIn(node, 210 + i * 85));
    move(this.node.deck, [{ transform: 'translateY(140%)' }, { transform: 'none' }], { duration: 420, delay: 620, fill: 'backwards' });
  }

  dropIn(node, delay = 0) {
    move(node, [{ transform: `translateY(-300px) rotate(${rnd(-16, 16)}deg)`, opacity: 0 }, { transform: 'translateY(0) scale(1.1, .86)', opacity: 1, offset: 0.55 }, { transform: 'translateY(-12px) scale(.96, 1.05)', offset: 0.78 }, { transform: 'none' }], { duration: 480, delay, fill: 'backwards', easing: 'cubic-bezier(.4, 0, .6, 1)' });
    const { token } = this;
    setTimeout(() => { if (token === this.token && !this.root.hidden) sound.land(); }, delay + 260);
  }

  // ============================================================ spending

  /** Coins fly out of the purse to whatever was bought. */
  spend(from) {
    this.node.coins.innerHTML = `${icon('coin')}${this.run.coins}`;
    bump(this.node.coins, 0.88);
    const [x, y] = middle(this.node.coins);
    const [tx, ty] = middle(from);
    for (let i = 0; i < 5; i++) this.fx.orb(x - 20, y, tx + rnd(-14, 14), ty + rnd(-10, 10), { art: coinArt(), size: 22, life: 0.34, wait: i * 45 });
    sound.buy();
    buzz.go(16);
  }

  /** `what`: the half of the shelf that may be full, 'tiles' or 'pockets'. */
  refuse(why, what = 'tiles') {
    sound.deny();
    buzz.go([20, 30, 20]);
    const shaky = [0, -9, 8, -6, 4, 0].map((x) => ({ transform: `translateX(${x}px)` }));
    const full = why === 'full';
    if (why === 'owned') { toast('You have this crown already.'); return; }
    if (why === 'held') { toast('You can hold one card at a time.'); return; }
    move(full ? $(`.${what}`, this.node.shelf) : this.node.coins, shaky, { duration: 320, easing: 'linear' });
    toast(!full ? 'Not enough coins.' : what === 'tiles' ? 'Your shelf is full. Tap one of your crowns to sell it.' : 'Your booster slots are full. Tap a booster to sell it.');
  }

  async buy() {
    const { run, picked } = this;
    if (!picked || this.busy) return;
    const [kind, arg] = picked.split(':');
    if (kind === 'pack') { this.openPack(Number(arg)); return; }
    const node = $(`.item[data-arg="${picked}"]`, this.root);
    const offer = kind === 'card' ? run.shop.offers[Number(arg)] : null;
    const card = offer && E.cardKind(offer);
    const before = card === 'pattern' ? { value: E.patternValue(run, offer.id), level: run.patterns[offer.id] } : null;
    const result = offer ? E.buyCard(run, Number(arg)) : E.buyPower(run);
    if (result !== 'ok') { this.refuse(result, card === 'booster' ? 'pockets' : 'tiles'); return; }
    this.app.save();
    this.spend(node);
    this.picked = null;
    if (!offer) {
      this.busy = true;
      const { token } = this;
      await this.unleash(node, run.offer.id);
      this.busy = false;
      if (token === this.token) this.paint();
      return;
    }
    const from = $('.art', node).getBoundingClientRect();
    move(node, [{ transform: 'none' }, { transform: 'scale(1.14, .8)', offset: 0.3 }, { transform: 'scale(0)' }], { duration: 260, easing: 'ease-in', fill: 'forwards' });
    this.busy = true;
    const { token } = this;
    if (card === 'pattern' || card === 'effect') {
      // The coins land and the card pops first. Then a pattern goes up a level, or an effect asks which block gets it.
      await new Promise((ok) => { setTimeout(ok, calm() ? 80 : 320); });
      this.busy = false;
      if (token !== this.token) return;
      if (card === 'pattern') this.patternCard(offer.id, before); else this.ceremony();
      return;
    }
    fillShelf(this.node.shelf, run);
    await this.land(card === 'tile' ? '[data-tile]' : '[data-booster]', from);
    this.busy = false;
    if (token !== this.token) return;
    this.paint();
    if (run.pack) this.ceremony(); // a Wishbone makes its wish
  }

  /** Keep a card for the next shop, for a coin. It flies off to wait there. */
  hold() {
    const { run, picked } = this;
    const [kind, arg] = (picked || '').split(':');
    if (kind !== 'card' || this.busy) return;
    const node = $(`.item[data-arg="${picked}"]`, this.root);
    const result = E.holdCard(run, Number(arg));
    if (result !== 'ok') { this.refuse(result); return; }
    this.app.save();
    this.spend(node);
    this.picked = null;
    this.paintDeck();
    this.busy = true;
    const { token } = this;
    move(node, [{ transform: 'none' }, { transform: 'translateY(-26px) rotate(-8deg) scale(1.12)', offset: 0.3 }, { transform: 'translateY(-70vh) rotate(18deg) scale(.5)', opacity: 0 }], { duration: 560, easing: 'ease-in', fill: 'forwards' });
    sound.fly();
    toast('Held! It waits for you in the next shop.');
    setTimeout(() => { if (token !== this.token) return; this.busy = false; this.paint(); }, 580);
  }

  /** Says so when a crown took a booster slot with it, and a booster had to be sold. */
  lostSlot(held) {
    const n = held - this.run.boosters.length;
    if (n > 0) toast(`That crown gave a booster slot, so ${n > 1 ? `${n} boosters` : 'a booster'} sold for 1 coin${n > 1 ? ' each' : ''}.`, 3200);
  }

  /** Swap Meet: once a shop, a Brick or a Stack spins into a crown one rarity higher. */
  trade() {
    const [kind, arg] = (this.picked || '').split(':');
    if (kind !== 'own' || this.busy) return;
    const held = this.run.boosters.length;
    const fresh = E.tradeTile(this.run, Number(arg));
    if (!fresh) { sound.deny(); return; }
    this.app.save();
    this.lostSlot(held);
    this.picked = `own:${fresh.uid}`;
    this.paint();
    const node = $(`[data-tile="${fresh.uid}"]`, this.node.shelf);
    if (node) {
      const [x, y] = middle(node);
      move(node, [{ transform: 'rotateY(90deg) scale(.6)' }, { transform: 'scale(1.3) rotate(8deg)', offset: 0.6 }, { transform: 'none' }], { duration: 520 });
      this.fx.ring(x, y, 10, 70, { width: 10 });
      this.fx.stars(x, y, 14, { power: 1.4 });
    }
    sound.swap();
    sound.level(1);
    buzz.go(16);
    toast(`<b>Traded!</b>You got a ${TILE[fresh.id].name}.`);
  }

  /**
   * A crown you tap in the shop: a Vending Machine sells a booster, a Claw Machine switches on or off, and a
   * Paper Shredder opens the bag, where one block goes for free.
   */
  async tap() {
    const [kind, arg] = (this.picked || '').split(':');
    if (kind !== 'own' || this.busy) return;
    const uid = Number(arg);
    const node = $(`[data-tile="${uid}"]`, this.node.shelf);
    const how = E.canTap(this.run, uid);
    if (how?.target === 'bag') { this.look(null); this.app.bag(); return; }
    const events = how && E.tapTile(this.run, uid);
    if (!events) { sound.deny(); toast(notNow(this.run, this.run.tiles.find((t) => t.uid === uid))); return; }
    this.app.save();
    if (!events.some((e) => e.t === 'gift')) { this.paint(); bump($(`[data-tile="${uid}"]`, this.node.shelf), 1.2); sound.tap(); return; }
    const from = node.getBoundingClientRect();
    this.spend(node);
    this.busy = true;
    const { token } = this;
    fillShelf(this.node.shelf, this.run);
    await this.land('[data-booster]', from);
    if (token !== this.token) return;
    this.busy = false;
    this.paint();
  }

  /** The newest crown or booster loops through the air, from where it was to its place on the shelf. */
  async land(kind, from) {
    const node = $$(kind, this.node.shelf).pop();
    const to = node.getBoundingClientRect();
    const fly = node.cloneNode(true);
    fly.style.cssText += `;position:fixed;z-index:40;left:${to.left}px;top:${to.top}px;width:${to.width}px`;
    document.body.append(fly);
    node.style.visibility = 'hidden';
    const [dx, dy] = [from.left + from.width / 2 - to.left - to.width / 2, from.top + from.height / 2 - to.top - to.height / 2];
    await move(fly, [{ transform: `translate(${dx}px, ${dy}px) scale(1.5)` }, { transform: `translate(${dx * 0.7}px, ${dy - 40}px) scale(2.1) rotate(-14deg)`, offset: 0.3 }, { transform: `translate(${dx * 0.2}px, -46px) scale(1.5) rotate(330deg)`, offset: 0.76 }, { transform: 'scale(1) rotate(360deg)' }], { duration: 620, easing: 'ease-in-out' }).finished.catch(() => {});
    fly.remove();
    node.style.visibility = '';
    if (this.root.hidden) return;
    const [x, y] = [to.left + to.width / 2, to.top + to.height / 2];
    this.fx.ring(x, y, 18, 74, { width: 11 });
    this.fx.stars(x, y, 14, { power: 1.4 });
    move(node, [{ transform: 'scale(1.3, .7)' }, { transform: 'scale(.9, 1.14)', offset: 0.4 }, { transform: 'none' }], { duration: 340 });
    sound.level();
    buzz.go(22);
  }

  /** A blockprint: it fills the screen, then bursts. */
  async unleash(node, id) {
    const ticket = $('.ticket', node);
    const from = ticket.getBoundingClientRect();
    const fly = ticket.cloneNode(true);
    fly.style.cssText = `position:fixed;z-index:40;left:${from.left}px;top:${from.top}px;width:${from.width}px;height:${from.height}px`;
    document.body.append(fly);
    ticket.style.visibility = 'hidden';
    const dx = innerWidth / 2 - from.left - from.width / 2;
    const dy = innerHeight * 0.42 - from.top - from.height / 2;
    const there = `translate(${dx}px, ${dy}px)`;
    const [x, y] = [innerWidth / 2, innerHeight * 0.42];
    await move(fly, [{ transform: 'none' }, { transform: `${there} scale(1.9) rotate(-8deg)`, offset: 0.36 }, { transform: `${there} scale(1.8) rotate(5deg)`, offset: 0.6 }, { transform: `${there} scale(1.95) rotate(-4deg)`, offset: 0.82 }, { transform: `${there} scale(2.5)`, opacity: 0.9 }], { duration: 900, easing: 'ease-in-out' }).finished.catch(() => {});
    fly.remove();
    this.fx.flash(0.4, '#fff6c0');
    this.fx.boom(x, y, `${POWER[id].name}!`, { sub: 'For the whole run', size: Math.min(40, innerWidth / (POWER[id].name.length * 0.72)), life: 1.5 });
    this.fx.stars(x, y, 34, { power: 2.6, size: 26, five: true, colors: PAINT.map((p) => p.lite) });
    this.fx.ring(x, y, 30, 260, { width: 22, life: 0.5 });
    sound.allClear();
    buzz.go([20, 30, 50]);
  }

  async reroll(button) {
    if (this.busy) return;
    const result = E.reroll(this.run);
    if (result !== 'ok') { this.refuse(result); return; }
    this.app.save();
    this.busy = true;
    this.picked = null;
    this.spend(button);
    sound.swap();
    const { token } = this;
    move($('.art', button), [{ transform: 'rotate(0)' }, { transform: 'rotate(720deg)' }], { duration: 620, easing: 'ease-out' });
    const old = $$('.item', this.node.tiles);
    await Promise.all(old.map((node, i) => move(node, [{ transform: 'none', opacity: 1 }, { transform: `translate(${-40 + i * 30}px, 260px) rotate(${-40 + i * 60}deg)`, opacity: 0 }], { duration: 260, delay: i * 50, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {})));
    if (token !== this.token) return;
    this.busy = false;
    this.paint();
    $$('.item', this.node.tiles).forEach((node, i) => this.dropIn(node, i * 90));
  }

  sell() {
    const [kind, arg] = (this.picked || '').split(':');
    const node = $(`[data-${kind === 'own' ? 'tile' : 'booster'}="${arg}"]`, this.node.shelf);
    const held = this.run.boosters.length;
    const price = kind === 'own' ? E.sellTile(this.run, Number(arg)) : E.sellBooster(this.run, Number(arg));
    if (!price) return;
    this.app.save();
    if (kind === 'own') this.lostSlot(held);
    const [x, y] = middle(node);
    this.fx.cubes(x, y, 44, 1, 8);
    this.fx.ring(x, y, 10, 60);
    const [tx, ty] = middle(this.node.coins);
    for (let i = 0; i < price; i++) this.fx.orb(x, y, tx - 20, ty, { art: coinArt(), size: 22, wait: i * 60, done: () => { sound.coin(); bump(this.node.coins); } });
    this.picked = null;
    this.paint();
  }

  // ============================================================ packs

  openPack(i) {
    const node = $(`.item[data-arg="pack:${i}"]`, this.root);
    const { id } = this.run.shop.packs[i];
    const result = E.openPack(this.run, i);
    if (result !== 'ok') { this.refuse(result, id === 'tiles' ? 'tiles' : 'pockets'); return; }
    this.app.save([{ t: 'opened', kind: id }]); // an event of its own, for the achievements
    this.spend(node);
    this.picked = null;
    this.ceremony(node);
  }

  /**
   * The full-screen part, in the colors of a kind of pack. Buttons in it call this.act, which
   * changes with every step.
   */
  stage(html, look = this.run.pack?.kind) {
    const n = Math.max(0, Object.keys(PACK_LOOK).indexOf(look));
    return openCover(`pack${n}`, html, new Proxy({}, { get: (_, name) => (arg, b) => this.act[name]?.(Number(arg), b) }));
  }

  /** A pause that gives up (with 'left') once another screen or another show takes over. */
  waiter() {
    const token = ++this.token;
    return (ms) => new Promise((ok, no) => { setTimeout(() => (token === this.token ? ok() : no(new Error('left'))), calm() ? ms / 4 : ms); });
  }

  /** Runs a show, ignoring the 'left' a pause gives up with. */
  async show(steps) {
    try { await steps(); } catch (err) { if (err.message !== 'left') throw err; }
  }

  /** Shake, rip, fan out, flip. Without `node` the pack is already open. */
  ceremony(node = null) {
    const wait = this.waiter();
    this.act = {};
    return this.show(async () => {
      if (this.run.pack.effect) { this.whoGets(wait); return; }
      const left = node && await this.rip(node, wait);
      await this.deal(left, wait);
    });
  }

  /** After a pick: what is left is dealt again if there is another pick, or the show ends. */
  then(wait) {
    if (this.run.pack) return this.deal(null, wait);
    this.close();
    return null;
  }

  /** The pack flies up, shakes and tears. Returns the torn pack, which is still falling. */
  async rip(node, wait) {
    const { fx, run: { pack } } = this;
    const from = node.getBoundingClientRect();
    const cover = this.stage(`<span class="pack huge">${packArt(pack.kind, pack.size)}</span>`);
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
    const left = document.createElement('div');
    left.className = 'torn';
    const at = cover.getBoundingClientRect();
    left.style.cssText = `left:${to.left - at.left}px;top:${to.top - at.top}px`;
    left.append(big);
    setTimeout(() => left.remove(), 520);
    return left;
  }

  /** The cards fly out, then turn over one by one: three, or five in two rows. */
  async deal(left, wait) {
    const { fx, run: { pack } } = this;
    const [a, b] = PACK_LOOK[pack.kind].colors;
    const many = pack.options.length > 3;
    const cards = pack.options.map((o, k) => this.card(pack.kind, o, k, many));
    const [head, first] = packWords(pack);
    // What needs room: a crown on the shelf, or a booster in a slot. A Wishbone's pick takes its place.
    const sells = pack.wish ? null : pack.kind === 'tiles' ? 'tiles' : pack.kind === 'boosters' || pack.kind === 'chaos' ? 'boosters' : null;
    const cover = this.stage(`<h2 class="fat headline">${head}</h2><div class="fan${many ? ' many' : ''}" data-n="${cards.length}" style="--a:${a};--b:${b}"></div><div class="told">${first}</div><div class="acts"><button class="candy go off" data-do="take" data-quiet disabled><span>Take it</span></button>${pack.size === 'card' ? '' : '<button class="candy blue small" data-do="skip"><span>Skip</span></button>'}</div>${sells ? '<div class="mine" hidden></div>' : ''}`);
    if (left) cover.append(left);
    const fan = $('.fan', cover);
    fan.append(...cards);
    const mid = fan.getBoundingClientRect();
    const [mx, my] = [mid.left + mid.width / 2, mid.top + mid.height / 2];
    cards.forEach((card, k) => {
      const box = card.getBoundingClientRect();
      const side = k - (cards.length - 1) / 2;
      move(card, [{ transform: `translate(${mx - box.left - box.width / 2}px, ${my - box.top - box.height / 2 + 60}px) scale(.25) rotate(${side * -30}deg)` }, { transform: `translateY(-26px) rotate(${side * 7}deg) scale(1.05)`, offset: 0.6 }, { transform: 'none' }], { duration: 520, delay: k * 60, fill: 'backwards', easing: 'ease-out' });
      move($('.flip', card), [{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(180deg) scale(1.08)', offset: 0.3 }, { transform: 'rotateY(0deg) scale(1.08)', offset: 0.8 }, { transform: 'none' }], { duration: 460, delay: 600 + k * 190, fill: 'backwards', easing: 'ease-in-out' });
    });
    for (const extra of $$('.told, .acts', cover)) move(extra, [{ transform: 'translateY(50px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, delay: 1150, fill: 'backwards' });
    let picked = -1;
    // No room: your crowns or boosters sit under the cards. Tap one to see what it does, and sell it to make room.
    const mine = () => {
      const box = sells && $('.mine', cover);
      if (!box) return;
      const { run } = this;
      box.hidden = E.roomFor(run, pack.kind) > 0;
      if (box.hidden) return;
      const own = (arg, what, name, pic, price) => `<button data-do="${what}" data-arg="${arg}" aria-label="${name}, sells for ${price}">${pic}<span class="tag">${icon('coin')}${price}</span></button>`;
      box.innerHTML = sells === 'tiles'
        ? `<small>Your shelf is full. Tap a crown to see it, or sell it.</small><div class="own">${run.tiles.map((t) => own(t.uid, 'own', TILE[t.id].name, chip(t.id, `t${TILE[t.id].tier}`), E.sellPrice(t, run))).join('')}</div>`
        : `<small>Your booster slots are full. Tap a booster to see it, or sell it.</small><div class="own">${run.boosters.map((id, i) => own(i, 'slot', BOOSTER[id].name, chip(id, 'round'), 1)).join('')}</div>`;
    };
    mine();
    // One of yours on a sheet over the cards: what it does, and a button to sell it.
    const offer = (node, title, html, price, sell) => {
      bump(node, 1.15);
      openSheet(title, `${html}<button class="candy red" data-do="sell" data-quiet><span>Sell</span><span>${price}</span>${icon('coin')}</button>`, {
        cls: 'sell',
        onDismiss: () => {},
        actions: {
          sell: () => {
            closeSheet();
            const [x, y] = middle(node);
            if (!sell()) { sound.deny(); return; }
            this.app.save();
            fx.cubes(x, y, 44, 1, 8);
            fx.ring(x, y, 10, 60);
            sound.splat();
            sound.coin();
            buzz.go([15, 20, 30]);
            mine();
          },
        },
      });
    };
    this.act = {
      own: (uid, node) => {
        const tile = this.run.tiles.find((t) => t.uid === uid);
        if (!tile) return;
        const def = TILE[tile.id];
        offer(node, def.name, `<div class="hero">${chip(tile.id, `t${def.tier}`)}${buildTags(def, true, true)}</div><p class="big">${words(E.tileText(tile, this.run))}</p>`, E.sellPrice(tile, this.run), () => {
          const held = this.run.boosters.length;
          const price = E.sellTile(this.run, uid);
          if (price) this.lostSlot(held);
          return price;
        });
      },
      slot: (i, node) => {
        const id = this.run.boosters[i];
        if (!BOOSTER[id]) return;
        const chaos = CHAOS_IDS.has(id);
        offer(node, BOOSTER[id].name, `<div class="hero">${chip(id, 'round')}<span class="kind ${chaos ? 'pk-chaos' : 'boo'}">${chaos ? 'Chaos booster, one use' : 'Booster, one use'}</span></div><p class="big">${words(BOOSTER[id].text)}</p>`, 1, () => E.sellBooster(this.run, i));
      },
      pick: (k) => {
        picked = k;
        cards.forEach((card, n) => card.classList.toggle('on', n === k));
        fan.classList.add('chosen');
        $('.told', cover).innerHTML = `<span>${words(this.tell(pack.kind, pack.options[k]))}</span>`;
        const take = $('[data-do="take"]', cover);
        take.disabled = false;
        take.classList.remove('off');
        bump(take, 1.1);
      },
      skip: () => { E.skipPack(this.run); this.app.save(); this.close(); },
      take: () => {
        if (picked < 0) return;
        if (sells && E.roomFor(this.run, pack.kind) <= 0) {
          sound.deny();
          const box = $('.mine', cover);
          move(box, [0, -9, 8, -6, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 320, easing: 'linear' });
          return;
        }
        this.act = {};
        this.show(() => this.take(pack, picked, cards[picked], wait));
      },
    };
    for (let k = 0; k < cards.length; k++) { await wait(k ? 190 : 780); sound.flip(k); fx.stars(...middle(cards[k]), 6, { power: 1.5, spread: 30 }); }
  }

  card(kind, option, k, many = false) {
    const card = document.createElement('button');
    card.className = 'pick';
    card.dataset.do = 'pick';
    card.dataset.arg = k;
    const [pic, name, small] = this.face(kind, option, many ? 0.8 : 1);
    if (kind === 'tiles') card.classList.add(`t${TILE[option].tier}`);
    card.innerHTML = `<span class="flip"><span class="front"><span class="art"></span><b>${name}</b><small>${small}</small></span><span class="rear">${MYSTERY}</span></span>`;
    $('.art', card).append(pic);
    card.setAttribute('aria-label', `${name}. ${small}`);
    return card;
  }

  /** The picture, name and small print on a card. `scale` is smaller when five cards share the screen. */
  face(kind, o, scale = 1) {
    const size = (n) => Math.round(n * scale);
    const prize = (html) => {
      const span = document.createElement('span');
      span.className = 'prize';
      span.innerHTML = html;
      return span;
    };
    if (kind === 'blocks') return [blockCanvas(o, size(84), 3), SHAPES[o.shape].name, o.effect ? `${COLORS[o.color]} · ${EFFECT[o.effect].name}` : COLORS[o.color]];
    if (kind === 'effects') return [effectSquare(o, size(66)), EFFECT[o].name, 'Effect'];
    if (kind === 'boosters') return [prize(chip(o, 'round')), BOOSTER[o].name, 'One use'];
    if (kind === 'chaos') return [prize(chip(o, 'round')), BOOSTER[o].name, 'Chaos · one use'];
    if (kind === 'tiles') return [prize(chip(o, `t${TILE[o].tier}`)), TILE[o].name, `${TIERS[TILE[o].tier]} · ${(TILE[o].builds?.length ? TILE[o].builds.map((k) => BUILD[k].name) : ['Wild']).join(' + ')}`];
    return [patternCanvas(o, size(76)), PATTERN[o].name, `Level ${this.run.patterns[o]} to ${this.run.patterns[o] + 1}`];
  }

  tell(kind, o) {
    if (kind === 'blocks') return `Adds a ${COLORS[o.color].toLowerCase()} ${SHAPES[o.shape].name.toLowerCase()} to your bag. ${o.effect ? EFFECT[o.effect].text : ''}`;
    if (kind === 'effects') return EFFECT[o].text;
    if (kind === 'boosters' || kind === 'chaos') return BOOSTER[o].text;
    if (kind === 'tiles') return `${TILE[o].text({ n: TILE[o].n })}${TILE[o].helps ? ` <i class="also">Also helps ${BUILD[TILE[o].helps].name}.</i>` : ''}`;
    const p = PATTERN[o];
    return `${p.name} (${p.hint}) gives [p:+${p.upPoints} Points] and [b:+${p.upBoost} Boost] more, every time.`;
  }

  spark(node, power = 1.8) {
    const [x, y] = middle(node);
    this.fx.ring(x, y, 30, 150, { width: 16 });
    this.fx.stars(x, y, 22, { power, size: 22, five: true, colors: PAINT.map((p) => p.lite) });
  }

  async take(pack, k, card, wait) {
    const { run } = this;
    const id = pack.options[k];
    const before = pack.kind === 'patterns' ? E.patternValue(run, id) : null;
    if (before) this.stagePattern(id, before);
    const result = E.pickPack(run, k);
    this.app.save();
    if (!result) { this.close(); return; }
    if (result.step === 2) {
      sound.level();
      this.spark(card);
      await wait(260);
      this.whoGets(wait);
      return;
    }
    if (result.pattern) await this.levelUp(result.pattern, before, wait);
    else if (result.booster) { await this.intoShelf(card, wait, '[data-booster]', result.done); return; }
    else if (result.tile) { await this.intoShelf(card, wait, `[data-tile="${result.tile.uid}"]`, result.done); return; }
    else await this.intoBag(card, wait);
    await this.then(wait);
  }

  /** The second half of an Effect Pack or an effect card: which of six blocks gets it. */
  whoGets(wait) {
    const { run, run: { pack } } = this;
    const { name, text } = EFFECT[pack.effect];
    const cover = this.stage(`<h2 class="fat headline mid">Who gets ${name}?</h2><div class="six"></div><div class="told"><span>${words(text)}</span></div>`);
    const six = $('.six', cover);
    pack.options.forEach((id, n) => {
      const b = document.createElement('button');
      b.dataset.do = 'give';
      b.dataset.arg = n;
      const piece = E.pieceOf(run, id);
      b.setAttribute('aria-label', `${COLORS[piece.color]} ${SHAPES[piece.shape].name}`);
      b.append(blockCanvas(piece, 82, 3));
      six.append(b);
      move(b, [{ transform: 'scale(0) rotate(30deg)' }, { transform: 'none' }], { duration: 360, delay: n * 55, fill: 'backwards' });
    });
    this.act = {
      give: (n, b) => {
        this.act = {};
        const { piece } = E.pickPack(run, n);
        this.app.save();
        b.classList.add('on');
        move(b, [{ transform: 'scale(1)' }, { transform: 'scale(1.25) rotate(-8deg)', offset: 0.4 }, { transform: 'scale(1.07)' }], { duration: 420 });
        this.show(async () => {
          await wait(170);
          b.replaceChildren(blockCanvas(piece, 82, 3));
          this.spark(b, 2.2);
          sound.allClear();
          buzz.go([16, 24, 40]);
          $('.told', cover).innerHTML = `<span>${COLORS[piece.color]} ${SHAPES[piece.shape].name.toLowerCase()} now has <b class="k-k">${name}</b>!</span>`;
          await wait(1150);
          await this.then(wait);
        });
      },
    };
  }

  /** Shown before the pattern goes up, while the cover's color is still known. */
  stagePattern(id, before, level = this.run.patterns[id], look = undefined) {
    const cover = this.stage(`<div class="upgrade"><span class="pic"></span><h2 class="fat headline">${PATTERN[id].name}</h2><span class="lvrow"><b class="fat lv">Level ${level}</b><img class="lvpop" src="img/icons/levelup.webp" alt="" draggable="false"></span><div class="eq"><b class="p"><span>${before.points}</span></b><i>×</i><b class="b"><span>${before.boost}</span></b></div></div>`, look);
    $('.pic', cover).append(patternCanvas(id, 118));
    move($('.pic', cover), [{ transform: 'scale(.3) rotate(-30deg)' }, { transform: 'none' }], { duration: 420 });
  }

  async levelUp(id, before, wait) {
    const now = E.patternValue(this.run, id);
    const [lv, pop, p, b] = ['.lv', '.lvpop', '.eq .p', '.eq .b'].map((s) => $(`#cover ${s}`));
    sound.tap();
    await wait(620);
    lv.textContent = `Level ${this.run.patterns[id]}`;
    lv.classList.add('up');
    move(lv, [{ transform: 'scale(2.2)' }, { transform: 'none' }], { duration: 380 });
    move(pop, [{ transform: 'translateY(30px) scale(0) rotate(-40deg)', opacity: 0 }, { transform: 'translateY(-8px) scale(1.25) rotate(10deg)', opacity: 1, offset: 0.55 }, { transform: 'none', opacity: 1 }], { duration: 560, delay: 120, fill: 'forwards' });
    this.spark(lv, 2);
    sound.level(2);
    buzz.go([20, 20, 40]);
    for (let n = 1; n <= 8; n++) {
      await wait(45);
      p.firstChild.textContent = fmt(before.points + ((now.points - before.points) * n) / 8);
      b.firstChild.textContent = fmt(before.boost + ((now.boost - before.boost) * n) / 8);
      sound.count(n);
    }
    bump(p, 1.2); bump(b, 1.2);
    await wait(1000);
  }

  /** A pattern card from the top shelf: it levels up at once, in its own show. */
  patternCard(id, before) {
    const wait = this.waiter();
    this.act = {};
    this.stagePattern(id, before.value, before.level, 'patterns');
    return this.show(async () => { await this.levelUp(id, before.value, wait); this.close(); });
  }

  /**
   * A new booster or crown: it jumps off its card. The last pick lands on the shelf; one with
   * another pick still to come flies off while the rest are dealt again.
   */
  async intoShelf(card, wait, where, done) {
    this.spark(card, 1.6);
    sound.level();
    $('#cover .headline').textContent = 'Got it!';
    await wait(420);
    if (!done) {
      move(card, [{ transform: 'translateY(-13px) scale(1.06)' }, { transform: 'translateY(-40px) scale(1.18) rotate(-6deg)', offset: 0.3 }, { transform: 'translateY(-75vh) scale(.3) rotate(24deg)', opacity: 0 }], { duration: 520, easing: 'ease-in', fill: 'forwards' });
      sound.fly();
      await wait(480);
      await this.then(wait);
      return;
    }
    const from = $('.tile', card).getBoundingClientRect();
    this.close();
    this.busy = true;
    const { token } = this;
    await this.land(where, from);
    if (token === this.token) this.busy = false;
  }

  /** A new block: its card dives into the bag. */
  async intoBag(card, wait) {
    const { fx } = this;
    const cover = $('#cover');
    this.spark(card, 1.6);
    sound.level();
    $('.headline', cover).textContent = 'In the bag!';
    const acts = $('.acts', cover);
    acts.innerHTML = `<span class="sack">${art('bag')}</span>`;
    move(acts, [{ transform: 'scale(0)' }, { transform: 'none' }], { duration: 300 });
    const [cx, cy] = middle(card);
    const [bx, by] = middle(acts);
    await wait(330);
    move(card, [{ transform: 'translateY(-13px) scale(1.06)' }, { transform: 'translateY(-60px) scale(1.16) rotate(-8deg)', offset: 0.35 }, { transform: `translate(${bx - cx}px, ${by - cy}px) scale(.06) rotate(40deg)` }], { duration: 480, easing: 'ease-in', fill: 'forwards' });
    await wait(470);
    fx.stars(bx, by, 12, { power: 1.4 });
    bump(acts, 1.35, 320);
    sound.land();
    buzz.go(20);
    await wait(620);
  }

  close() {
    this.token++;
    closeCover();
    this.paint();
  }
}
