// The shop between two fights: two cards and the Reroll on top, a Blockprint and two packs below,
// crowns and boosters on the shelf. What happens in it is up to market.js.
import { patternCanvas } from './art.js';
import { FIGHTS } from './bosses.js';
import { BUILDS, CROWNS, homesOf, stateOf } from './crowns.js';
import { levelPic } from './looks.js';
import { aheadOf } from './rules.js';
import { calm, coinArt, rnd } from './fx.js';
import { BOOSTER, PACK_SIZE, PATTERN, POWER, packName, packText, powerText } from './goods.js';
import { CHEVRON, COIN, GLOW, PIP, ROUND, boosterArt, boosterTag, bossArt, colorsOf, brings, fillShelf, homeTag, nameTag, paintSets, packArt, refill, rimOf, sparkles, sticker, tag, tagsOf, words } from './look.js';
import * as M from './market.js';
import { patternText } from './cards.js';
import { SET, SETS, manyOf } from './sets.js';
import { PAINT } from './art.js';
import { buzz, sound } from './sound.js';
import { $, $$, bump, fmt, icon, middle, move, plural, toast, wire } from './ui.js';

const SHAKY = [0, -9, 8, -6, 4, 0].map((x) => ({ transform: `translateX(${x}px)` }));
const RAISED = 'translateY(-9px) scale(1.06)'; // how a thing that is picked stands on its shelf: what it does next starts there
const FREE = '<span class="tag free">Free</span>';
/** What the little label on a card that is no crown says, and the colors behind its picture. */
const CARD = { pattern: ['Pattern', () => '--a:#ffe08a;--b:#f57a12'], booster: ['Booster', colorsOf] };
const nameOf = ({ kind, id }) => ({ crown: CROWNS, pattern: PATTERN, booster: BOOSTER })[kind][id].name;

/**
 * A rounded box set `inset` in from a W by H box, with corner radius `r`, and a round notch in each side: a circle of
 * radius `n` around a point 1.4px in from the outer edge, at `cy` down.
 */
function notched(W, H, inset, r, n, cy) {
  const f = (v) => +v.toFixed(2);
  const [x0, y0, x1, y1] = [inset, inset, f(W - inset), f(H - inset)];
  const d = f(Math.sqrt(n * n - (inset - 1.4) ** 2));
  const big = inset < 1.4 ? 1 : 0;
  return `M${f(x0 + r)} ${y0}H${f(x1 - r)}A${r} ${r} 0 0 1 ${x1} ${f(y0 + r)}V${f(cy - d)}A${n} ${n} 0 ${big} 0 ${x1} ${f(cy + d)}V${f(y1 - r)}A${r} ${r} 0 0 1 ${f(x1 - r)} ${y1}H${f(x0 + r)}A${r} ${r} 0 0 1 ${x0} ${f(y1 - r)}V${f(cy + d)}A${n} ${n} 0 ${big} 0 ${x0} ${f(cy - d)}V${f(y0 + r)}A${r} ${r} 0 0 1 ${f(x0 + r)} ${y0}Z`;
}
/** The Blockprint's frame, drawn to its size: a rim round a notched box, a lip under it and a dashed line inside. */
function drawTicket(node) {
  const [W, H] = [node.offsetWidth, node.offsetHeight];
  if (!W || !H || node.drawn === `${W} ${H}`) return;
  node.drawn = `${W} ${H}`;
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
  name.style.fontSize = '';
  const room = W - 26;
  if (name.offsetWidth > room) name.style.fontSize = `${(parseFloat(getComputedStyle(name).fontSize) * room) / name.offsetWidth}px`;
}

export class Shop {
  constructor(app) {
    this.app = app;
    this.fx = app.fx;
    this.root = $('#shop');
    this.node = { coins: $('#purse'), ahead: $('#ahead'), after: $('#after'), shelf: $('#owned'), offers: $('#offers'), extras: $('#extras'), deck: $('#deck') };
    $('.pic', this.node.ahead).innerHTML = icon('pause');
    // The sign hangs on two ropes, with a star either side of the word and a glint that runs across it.
    const sign = $('.shopsign', this.root);
    sign.insertAdjacentHTML('afterbegin', `<span class="pip l">${PIP}</span>`);
    sign.insertAdjacentHTML('beforeend', `<span class="pip r">${PIP}</span><i class="glint"><i></i></i><i class="spark"></i>`);
    this.root.insertAdjacentHTML('afterbegin', sparkles(14, 21));
    this.token = 0;
    this.ready = 0;
    wire(this.root, {
      look: (node) => this.look(node.dataset.arg),
      buy: () => this.buy(),
      sell: () => this.sell(),
      hold: () => this.hold(),
      reroll: (node) => this.reroll(node),
      next: () => { if (!this.busy && performance.now() > this.ready) this.app.leaveShop(); },
      pause: () => { if (!this.busy) { this.look(null); this.app.pause(); } },
      mine: () => { if (!this.busy) { this.look(null); this.app.mine(); } },
    });
    // What is on the shelf says what it does before it can be sold. A tap beside everything puts a description away.
    this.root.addEventListener('click', (e) => {
      const { own, booster } = e.target.closest('[data-own], [data-booster]')?.dataset || {};
      if (own != null || booster != null) {
        sound.unlock(); sound.tap();
        this.look(own != null ? `own:${own}` : `boo:${booster}`);
      } else if (this.picked && !e.target.closest('button, .info')) this.look(null);
    });
  }

  /** Shows the shop as the run has it. */
  enter(run) {
    this.run = run;
    this.picked = null;
    this.prices = null;
    this.busy = false;
    this.root.hidden = false;
    for (const row of [this.node.shelf, this.node.offers, this.node.extras]) row.innerHTML = '';
    this.paint();
  }
  /**
   * Everything drops in. This starts behind the curtain, so nothing is seen standing there before it does. Cards that wait
   * to be picked, like the crown a boss leaves behind, come first: until then the shop is empty.
   */
  begin() {
    const waits = !!this.run.gift;
    this.root.classList.toggle('waits', waits);
    if (waits) this.gift(); else this.arrive();
  }
  /** Another screen is taking over. */
  leave() {
    this.token++;
    this.busy = false;
    this.root.hidden = true;
    this.root.classList.remove('waits');
  }
  /** The screen has another size now. */
  refit() {
    const ticket = !this.root.hidden && $('.ticket', this.node.extras);
    if (ticket) drawTicket(ticket);
  }

  // ============================================================ the shelves

  paint() {
    const { run, node: n } = this;
    const { shop, ticket } = run;
    const costs = (price) => tag(price, run.coins < price);
    n.coins.innerHTML = `${COIN}${run.coins}`;
    n.coins.setAttribute('aria-label', plural(run.coins, 'coin'));
    const next = run.fights[run.n + 1];
    const foe = FIGHTS[next.as || next.id]; // nothing gives away that somebody else will take a fight over
    n.after.textContent = next.at;
    $('small', n.ahead).textContent = foe.boss ? 'Boss' : 'Next';
    n.ahead.classList.toggle('tough', !!foe.boss);
    n.ahead.setAttribute('aria-label', `Pause. Next is ${foe.name}, ${next.at}`);
    fillShelf(n.shelf, run, '', true);
    paintSets(n.shelf, run);

    const cost = M.rerollPrice(run);
    n.offers.dataset.n = shop.offers.length;
    const fresh = this.fill(n.offers, [
      ...shop.offers.map((o, k) => ({ html: this.offer(o, k), price: costs(o.price), says: `${nameOf(o)}, ${plural(o.price, 'coin')}` })),
      { html: `<div class="reroll"><button class="candy" data-do="reroll" data-quiet>${ROUND}<small>Reroll</small></button></div>`, price: cost ? costs(cost) : FREE, says: `New cards for ${plural(cost, 'coin')}` },
    ]);
    $('.reroll .candy', n.offers).classList.toggle('off', run.coins < cost);
    // Patterns are drawn on canvases, which go in once the card is there.
    shop.offers.forEach((o, k) => { const node = n.offers.children[k]; if (o.kind === 'pattern' && fresh.includes(node)) $('.art', node).append(patternCanvas(o.id, 70)); });
    // The one for the player's build has a ribbon, and so do its partner and a duo. They come and go by themselves, since
    // another crown can make another build the best one.
    const best = M.mainOf(run);
    const [both, mine, mate] = shop.offers.length > 2 ? ['Duo!', 'For you', 'Partner'] : ['Duo crown!', 'For your build', 'Good partner']; // three cards or four: no room for more
    shop.offers.forEach((o, k) => {
      const card = $('.card', n.offers.children[k]);
      const { build, duo } = (o.kind === 'crown' && !o.sold && CROWNS[o.id]) || {};
      const says = duo ? both : !build ? '' : build === best ? mine : o.mate ? mate : '';
      const old = $('.rib', card);
      if (old?.textContent === says) return;
      old?.remove();
      if (says) card.insertAdjacentHTML('beforeend', `<i class="rib ${duo ? 'forboth' : build === best ? '' : 'formate'}">${says}</i>`);
    });

    const price = ticket ? M.powerPrice(run) : 0;
    // A new one comes after each boss, but there is no shop after the last fight.
    const more = run.fights.slice(run.n + 1, -1).some(({ id }) => FIGHTS[id].boss);
    const power = !ticket || ticket.sold ? { html: `<div class="gone">${more ? 'New Blockprint<br>after a boss' : 'That was<br>the last one!'}</div>` } : { html: `<button class="item" data-do="look" data-arg="power"><span class="ticket"><svg class="frame" aria-hidden="true"></svg><span class="face"><svg class="dash" aria-hidden="true"></svg><small>Blockprint</small><span class="art"><img class="sticker" src="img/powers/${ticket.id}.webp" alt="" draggable="false"></span><b>${POWER[ticket.id].name}</b><i class="tw s1"></i><i class="tw s2"></i><i class="tw s3"></i><i class="sheen"></i></span></span></button>`, price: costs(price), says: `Blockprint: ${POWER[ticket.id].name}, ${plural(price, 'coin')}` };
    this.fill(n.extras, [power, ...shop.packs.map((p, k) => ({ html: `<button class="item ${p.sold ? 'sold' : ''}" data-do="look" data-arg="pack:${k}"><span class="sway" style="--d:${-0.5 - k * 0.9}s"><span class="pack">${packArt(p.id, p.size)}</span></span></button>`, price: costs(p.price), says: `${packName(p.id, p.size)}, ${plural(p.price, 'coin')}` }))]);
    this.refit();
    this.paintDeck();
    this.bargains();
  }
  /**
   * Fills a row with things: `{ html, price, says }`, where `price` is a tag. What is there already stays, with its pictures,
   * its swaying and a drop that isn't over yet: only its price changes. Gives back what is new.
   */
  fill(row, things) {
    const fresh = refill(row, things.map(({ html }) => html));
    things.forEach(({ price, says }, k) => {
      const node = row.children[k];
      if (!price) return;
      (node.matches('button') ? node : $('button', node)).setAttribute('aria-label', says);
      if (node.price === price) return;
      node.price = price;
      $('.tag', node)?.remove();
      node.insertAdjacentHTML('beforeend', price);
    });
    return fresh;
  }

  /** Price tags that went down since the last look hop, one after another: that is what a Coupon Book does to this shop. */
  bargains() {
    const { run, prices: was } = this;
    const now = { reroll: { id: '', price: M.rerollPrice(run) } };
    for (const [kind, list] of [['card', run.shop.offers], ['pack', run.shop.packs]]) list.forEach(({ id, price, sold }, k) => { if (!sold) now[`${kind}:${k}`] = { id, price }; });
    this.prices = now;
    if (!was || calm()) return;
    Object.keys(now).filter((k) => was[k]?.id === now[k].id && now[k].price < was[k].price).forEach((k, i) => {
      const node = $(k === 'reroll' ? '.reroll .tag' : `.item[data-arg="${k}"] .tag`, this.root);
      move(node, [{ scale: 1 }, { scale: 1.75, rotate: '-9deg', offset: 0.35 }, { scale: 1 }], { duration: 460, delay: i * 90 });
      this.soon(130 + i * 90, () => { if (!node.isConnected) return; this.fx.stars(...middle(node), 7, { power: 0.9, colors: ['#fff', '#ffe14a'] }); sound.coin(); });
    });
  }
  /** Later, if this shop is still open then. */
  soon(ms, fn) { const { token } = this; setTimeout(() => { if (token === this.token && !this.root.hidden) fn(); }, ms); }

  /** One card on the top shelf: a crown, or now and then a pattern or a booster. */
  offer(o, k) {
    const crown = o.kind === 'crown';
    const [label, colors] = crown ? [homeTag(o.id), colorsOf(o.id)] : [`<i class="what">${CARD[o.kind][0]}</i>`, CARD[o.kind][1](o.id)];
    const pic = crown ? sticker(o.id) : o.kind === 'booster' ? boosterArt(o.id) : '';
    return `<button class="item ${o.sold ? 'sold' : ''}" data-do="look" data-arg="card:${k}"><span class="sway" style="--d:${-k * 0.8}s"><span class="card ${crown ? rimOf(o.id) : `c-${o.kind}`}" style="${colors}">${o.held ? '<i class="kept">Held</i>' : ''}<span class="face">${label}<span class="art${crown ? '' : ` fit ${o.kind}`}">${pic}</span>${nameTag(nameOf(o))}</span></span></span></button>`;
  }

  paintDeck() {
    const { run, picked, node: { deck, shelf } } = this;
    for (const item of $$('.item', this.root)) item.classList.toggle('on', !!picked && item.dataset.arg === picked);
    for (const own of $$('.tile', shelf)) own.classList.toggle('on', picked === (own.dataset.own != null ? `own:${own.dataset.own}` : `boo:${own.dataset.booster}`));
    const it = picked && this.describe(picked);
    if (!it) {
      // Nothing is picked: then it says who is next, and what they do. That is what the shopping is for.
      const next = run.fights[run.n + 1];
      const foe = FIGHTS[next.id];
      const seen = FIGHTS[next.as || next.id];
      const ahead = `<p class="ahead"><span class="pic">${seen.boss ? bossArt(seen.id) : levelPic(seen.id, 'gold')}</span><span><b>Next: ${seen.name}</b>${aheadOf(run)}</span></p>`;
      refill(deck, [`<div class="idle">${this.app.known.shop ? ahead : '<p>Spend your coins here!<br>Tap an item to see what it does</p>'}<div class="nav"><button class="candy blue knob" data-do="mine" aria-label="Your run"><img src="img/icons/backpack.webp" alt=""></button><button class="candy go big" data-do="next"><span>${foe.last ? 'Last fight' : foe.boss ? 'Boss fight' : 'Next level'}</span>${CHEVRON}</button></div></div>`]);
      return;
    }
    const sell = /^(own|boo):/.test(picked);
    const off = !sell && run.coins < it.price;
    const [kind, arg] = picked.split(':');
    const o = kind === 'card' && run.shop.offers[arg];
    const hold = o && !o.held && !run.hold ? `<button class="candy blue small" data-do="hold" data-quiet><span>Hold</span><span>${M.holdPrice(run)}</span>${COIN}</button>` : '';
    const button = `<button class="candy ${sell ? 'red' : off ? 'off' : 'go'}" data-do="${sell ? 'sell' : 'buy'}" data-quiet><span>${sell ? 'Sell' : 'Buy'}</span><span>${it.price}</span>${COIN}</button>`;
    refill(deck, [`<div class="info"><div><h2 class="fat">${it.name}</h2>${it.kind ? `<span class="kind ${it.cls}">${it.kind}</span>` : ''}${it.tags || ''}<p>${words(it.text)}</p>${it.made ? `<small>It has made you ${fmt(it.made)} points.</small>` : ''}${it.fits || ''}${hold && !this.app.known.hold ? '<small class="how">Hold keeps it for the next shop.</small>' : ''}</div><div class="btns">${button}${hold}</div></div>`]);
  }

  describe(what) {
    const { run } = this;
    const [kind, arg] = what.split(':');
    if (kind === 'card') {
      const o = run.shop.offers[arg];
      if (!o || (o.sold && this.picked === what)) return null;
      if (o.kind === 'pattern') return { name: PATTERN[o.id].name, kind: `Pattern: level ${run.patterns[o.id]} to ${run.patterns[o.id] + 1}`, cls: 'pk-patterns', text: patternText(o.id), price: o.price };
      if (o.kind === 'booster') return { name: BOOSTER[o.id].name, kind: 'Booster: one use', cls: 'pk-boosters', text: BOOSTER[o.id].text, price: o.price };
      return { name: CROWNS[o.id].name, tags: tagsOf(o.id), text: CROWNS[o.id].text(), fits: brings(run, o.id), price: o.price };
    }
    if (kind === 'power') return run.ticket && { name: POWER[run.ticket.id].name, kind: 'Blockprint: lasts the whole run', cls: 'power', text: powerText(run, run.ticket.id), price: M.powerPrice(run) };
    if (kind === 'pack') { const p = run.shop.packs[arg]; const { take } = PACK_SIZE[p.size]; return { name: packName(p.id, p.size), kind: take > 1 ? `Opens right away · pick ${take}` : 'Opens right away', cls: `pk-${p.id}`, text: packText(run, p.id, p.size), price: p.price }; }
    if (kind === 'boo') { const id = run.boosters[arg]; return id && { name: BOOSTER[id].name, tags: `<span class="builds">${boosterTag(id)}</span>`, text: `${BOOSTER[id].text} Use it in a fight.`, price: 1 }; }
    const me = run.crowns[arg];
    return me && { name: CROWNS[me.id].name, tags: tagsOf(me.id), text: `${CROWNS[me.id].text(me)} ${stateOf(me)}`, price: M.sellsFor(me.id), made: me.made };
  }

  look(what) {
    if (this.busy) return;
    this.picked = what === this.picked ? null : what;
    this.paintDeck();
  }
  /**
   * Something was bought, sold or kept: what it does goes away. The big button that leaves the shop is there now, right where
   * the finger is, so for a moment it doesn't listen: a double tap was meant for the button before.
   */
  putAway() {
    this.picked = null;
    this.paintDeck();
    this.ready = performance.now() + 400;
  }

  /** Everything drops onto the shelves. */
  arrive() {
    const { run } = this;
    // A Booster Belt has brought something along.
    const free = run.shop.belt && run.boosters.lastIndexOf(run.shop.belt);
    if (run.shop.belt && free >= 0) this.soon(calm() ? 0 : 1000, () => this.brought(free));
    if (calm()) return;
    move($('.awning', this.root), [{ transform: 'translateY(-110%)' }, { transform: 'none' }], { duration: 420 });
    move(this.node.shelf, [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, delay: 120, fill: 'backwards' });
    [...this.node.offers.children, ...$$('.item', this.node.extras)].forEach((node, k) => this.dropIn(node, 210 + k * 85));
    move(this.node.deck, [{ transform: 'translateY(140%)' }, { transform: 'none' }], { duration: 420, delay: 620, fill: 'backwards' });
  }
  dropIn(node, delay = 0) {
    move(node, [{ transform: `translateY(-300px) rotate(${rnd(-16, 16)}deg)`, opacity: 0 }, { transform: 'translateY(0) scale(1.1, .86)', opacity: 1, offset: 0.55 }, { transform: 'translateY(-12px) scale(.96, 1.05)', offset: 0.78 }, { transform: 'none' }], { duration: 480, delay, fill: 'backwards', easing: 'cubic-bezier(.4, 0, .6, 1)' });
    this.soon(delay + 260, () => sound.land());
  }
  /** The free booster of a Booster Belt shows itself. */
  brought(k) {
    const id = this.run.boosters[k];
    const node = $(`[data-booster="${k}"]`, this.node.shelf);
    if (!id || !node) return;
    move(node, [{ transform: 'scale(0) rotate(-60deg)' }, { transform: 'scale(1.5) rotate(10deg)', offset: 0.6 }, { transform: 'none' }], { duration: 560 });
    this.fx.stars(...middle(node), 12, { power: 1.2 });
    sound.achieve();
    this.say(`Your Booster Belt brought a free ${BOOSTER[id].name}!`, 3000);
  }

  // ============================================================ spending

  /** Coins fly out of the purse to whatever was bought. */
  spend(to) {
    this.node.coins.innerHTML = `${COIN}${this.run.coins}`;
    bump(this.node.coins, 0.88);
    const [x, y] = middle(this.node.coins);
    const [tx, ty] = middle(to);
    for (let i = 0; i < 5; i++) this.fx.orb(x - 20, y, tx + rnd(-14, 14), ty + rnd(-10, 10), { art: coinArt(), size: 22, life: 0.34, wait: i * 45 });
    sound.buy();
    buzz.go(16);
  }
  /** `box`: the half of the shelf that may be full, 'tiles' or 'pockets'. */
  refuse(why, box = 'tiles') {
    sound.deny();
    buzz.go([20, 30, 20]);
    if (why === 'held') { this.say('You can hold one card at a time.'); return; }
    if (why === 'no') return;
    const full = why === 'full';
    move(full ? $(`.${box}`, this.node.shelf) : this.node.coins, SHAKY, { duration: 320, easing: 'linear' });
    this.say(!full ? 'Not enough coins.' : box === 'tiles' ? 'Your shelf is full. Tap one of your crowns to sell it.' : 'Your booster slots are full. Tap a booster to sell it.');
  }
  /** A message goes over the hint above the big button, where it covers no prices. */
  say(html, ms) { toast(html, ms, null, $('.idle p', this.node.deck)); }

  async buy() {
    const { run, picked } = this;
    if (!picked || this.busy) return;
    const [kind, arg] = picked.split(':');
    if (kind === 'pack') { this.openPack(Number(arg)); return; }
    const node = $(`.item[data-arg="${picked}"]`, this.root);
    if (kind === 'power') { this.buyPower(node); return; }
    const o = run.shop.offers[arg];
    const level = run.patterns[o.id];
    const result = M.buyCard(run, Number(arg));
    if (result !== 'ok') { this.refuse(result, o.kind === 'booster' ? 'pockets' : 'tiles'); return; }
    this.app.save();
    this.spend(node);
    const from = $('.art', node).getBoundingClientRect();
    this.putAway();
    move(node, [{ transform: RAISED }, { transform: 'scale(1.14, .8)', offset: 0.3 }, { transform: 'scale(0)' }], { duration: 260, easing: 'ease-in', fill: 'forwards' });
    this.busy = true;
    if (o.kind === 'pattern') {
      // The coins land and the card pops first. Then the pattern goes up a level.
      this.soon(calm() ? 80 : 320, () => this.app.cards.pattern(o.id, level, () => { this.busy = false; if (!this.root.hidden) this.paint(); }));
      return;
    }
    this.land(o.kind === 'booster' ? '[data-booster]' : '[data-own]', from);
  }

  /** The newest crown or booster loops through the air, from where it was to its place on the shelf. */
  async land(which, from) {
    const { token } = this;
    this.busy = true;
    fillShelf(this.node.shelf, this.run, '', true);
    this.putAway();
    const node = $$(which, this.node.shelf).pop();
    if (!node) { this.busy = false; this.paint(); return; }
    const to = node.getBoundingClientRect();
    if (from && !calm()) {
      const fly = node.cloneNode(true);
      fly.className += ' flying';
      fly.style.cssText += `;left:${to.left}px;top:${to.top}px;width:${to.width}px`;
      document.body.append(fly);
      node.style.visibility = 'hidden';
      const [dx, dy] = [from.left + from.width / 2 - to.left - to.width / 2, from.top + from.height / 2 - to.top - to.height / 2];
      await move(fly, [{ transform: `translate(${dx}px, ${dy}px) scale(1.5)` }, { transform: `translate(${dx * 0.7}px, ${dy - 40}px) scale(2.1) rotate(-14deg)`, offset: 0.3 }, { transform: `translate(${dx * 0.2}px, -46px) scale(1.5) rotate(330deg)`, offset: 0.76 }, { transform: 'scale(1) rotate(360deg)' }], { duration: 620, easing: 'ease-in-out' }).finished.catch(() => {});
      fly.remove();
      node.style.visibility = '';
    }
    if (token !== this.token) return;
    this.busy = false;
    const [x, y] = middle(node);
    this.fx.ring(x, y, 18, 74, { width: 11 });
    this.fx.stars(x, y, 14, { power: 1.4 });
    sound.level();
    buzz.go(22);
    this.paint();
    move($$(which, this.node.shelf).pop(), [{ transform: 'scale(1.3, .7)' }, { transform: 'scale(.9, 1.14)', offset: 0.4 }, { transform: 'none' }], { duration: 340 });
    if (which === '[data-own]') this.soon(calm() ? 0 : 340, () => this.trick());
  }
  /** Did the crown that just came turn on the trick of its build, or make it better? That is worth a sign, and it says what is new. A duo crown gets one of its own. */
  trick() {
    const { run, fx } = this;
    const { id } = run.crowns[run.crowns.length - 1] || {};
    if (!id) return;
    const { duo } = CROWNS[id];
    const on = homesOf(id).filter((b) => SETS[b] && manyOf(run, b) >= SET.from && manyOf(run, b) <= SET.top);
    if (!on.length && !duo) return;
    const build = on[0] || duo[0];
    const many = manyOf(run, build);
    const [[lite], color] = [BUILDS[build].colors, GLOW[build]];
    const { says } = SETS[build];
    const name = duo ? duo.map((b) => BUILDS[b].name).join(' + ') : SETS[build].name;
    const sub = !duo ? `Your ${BUILDS[build].name} trick ${many === SET.from ? 'is on' : 'got better'}` : on.length > 1 ? 'Both your tricks are on' : 'It counts for both builds';
    const [x, y] = [innerWidth / 2, innerHeight * 0.44];
    fx.flash(0.25, lite);
    fx.ring(x, y, 30, 230, { width: 20, life: 0.5, color: lite });
    if (duo) fx.ring(x, y, 20, 190, { width: 16, life: 0.62, color: BUILDS[duo[1]].colors[0] });
    fx.boom(x, y, `${name}!`, { sub, color, lite, size: Math.min(44, innerWidth / (name.length * 0.66)), life: 2 });
    fx.stars(x, y, 24, { power: 2.2, size: 22, five: true, colors: [lite, '#fff', '#ffe14a'] });
    run.crowns.forEach((me, k) => { if (homesOf(me.id).some((b) => (duo || [build]).includes(b))) move($(`[data-own="${k}"]`, this.node.shelf), [{ transform: 'none' }, { transform: 'translateY(-12px) scale(1.22) rotate(-6deg)', offset: 0.4 }, { transform: 'none' }], { duration: 420, delay: k * 80 }); });
    sound.allClear();
    buzz.go([20, 30, 50]);
    this.say(`<span>${duo ? `<b>${CROWNS[id].name}:</b> ${words(CROWNS[id].text())}` : words(says[many - SET.from])}</span>`, 5200);
  }

  /** The Blockprint is bought: it fills the screen, bursts, and counts from now on. */
  async buyPower(node) {
    const { run } = this;
    const { id } = run.ticket;
    const cards = run.shop.offers.length;
    const result = M.buyPower(run);
    if (result !== 'ok') { this.refuse(result); return; }
    this.app.save();
    this.spend(node);
    this.putAway();
    this.busy = true;
    const { token } = this;
    await this.unleash(node, id);
    if (token !== this.token) return;
    this.busy = false;
    this.paint();
    if (id === 'window') { const more = $$('.item', this.node.offers)[cards]; if (more) this.dropIn(more); }
    if (id === 'belt' && run.shop.belt) this.brought(run.boosters.length - 1);
    if (id === 'shelf') { const free = $$('.tiles .slot', this.node.shelf).pop(); if (free) { this.fx.ring(...middle(free), 10, 60); bump(free, 1.3, 420); } }
    if (id === 'allup') this.say('Every pattern is a level higher now!', 2800);
  }
  async unleash(node, id) {
    const ticket = $('.ticket', node);
    const [x, y] = [innerWidth / 2, innerHeight * 0.42];
    if (!calm()) {
      const fly = ticket.cloneNode(true);
      const [w, h] = [ticket.offsetWidth, ticket.offsetHeight]; // the size its frame is drawn for
      const [cx, cy] = middle(ticket);
      fly.style.cssText = `position:fixed;z-index:40;left:${cx - w / 2}px;top:${cy - h / 2}px;width:${w}px;height:${h}px`;
      document.body.append(fly);
      ticket.style.visibility = 'hidden';
      const there = `translate(${x - cx}px, ${y - cy}px)`;
      await move(fly, [{ transform: 'scale(1.06)' }, { transform: `${there} scale(1.9) rotate(-8deg)`, offset: 0.36 }, { transform: `${there} scale(1.8) rotate(5deg)`, offset: 0.6 }, { transform: `${there} scale(1.95) rotate(-4deg)`, offset: 0.82 }, { transform: `${there} scale(2.5)`, opacity: 0.9 }], { duration: 900, easing: 'ease-in-out' }).finished.catch(() => {});
      fly.remove();
    }
    ticket.style.visibility = 'hidden';
    if (this.root.hidden) return;
    this.fx.flash(0.4, '#fff6c0');
    this.fx.boom(x, y, `${POWER[id].name}!`, { sub: 'For the whole run', size: Math.min(40, innerWidth / (POWER[id].name.length * 0.72)), life: 1.5 });
    this.fx.stars(x, y, 34, { power: 2.6, size: 26, five: true, colors: PAINT.map((p) => p.lite) });
    this.fx.ring(x, y, 30, 260, { width: 22, life: 0.5 });
    sound.allClear();
    buzz.go([20, 30, 50]);
  }

  /** Keeps a card for the next shop, for a coin. It flies off to wait there. */
  hold() {
    const { run, picked } = this;
    const [kind, arg] = (picked || '').split(':');
    if (kind !== 'card' || this.busy) return;
    const node = $(`.item[data-arg="${picked}"]`, this.root);
    const result = M.holdCard(run, Number(arg));
    if (result !== 'ok') { this.refuse(result); return; }
    this.app.seen('hold');
    this.app.save();
    this.spend(node);
    this.putAway();
    this.busy = true;
    move(node, [{ transform: RAISED }, { transform: 'translateY(-26px) rotate(-8deg) scale(1.12)', offset: 0.3 }, { transform: 'translateY(-70vh) rotate(18deg) scale(.5)', opacity: 0 }], { duration: 560, easing: 'ease-in', fill: 'forwards' });
    sound.fly();
    this.say('Held! It waits for you in the next shop.');
    this.soon(580, () => { this.busy = false; this.paint(); });
  }

  async reroll(button) {
    if (this.busy) return;
    const { run, node: { offers } } = this;
    const before = run.shop.offers;
    const result = M.reroll(run);
    if (result !== 'ok') { this.refuse(result); return; }
    this.app.save();
    this.busy = true;
    this.spend(button);
    this.putAway();
    sound.swap();
    const { token } = this;
    move($('.art', button), [{ transform: 'rotate(0)' }, { transform: 'rotate(720deg)' }], { duration: 620, easing: 'ease-out' });
    // A card that was kept from the last shop stays where it is.
    await Promise.all(before.map((o, k) => !run.shop.offers.includes(o) && move(offers.children[k], [{ transform: 'none', opacity: 1 }, { transform: `translate(${-40 + k * 30}px, 260px) rotate(${-40 + k * 60}deg)`, opacity: 0 }], { duration: 260, delay: k * 50, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {})));
    if (token !== this.token) return;
    this.busy = false;
    this.prices = null;
    this.paint();
    run.shop.offers.filter((o) => !before.includes(o)).forEach((o, k) => this.dropIn(offers.children[run.shop.offers.indexOf(o)], k * 90));
  }

  sell() {
    const [kind, arg] = (this.picked || '').split(':');
    if (!/^(own|boo)$/.test(kind) || this.busy) return;
    const all = `[data-${kind === 'own' ? 'own' : 'booster'}]`;
    const seats = $$(all, this.node.shelf).map(middle);
    const [x, y] = seats[arg];
    const price = kind === 'own' ? M.sell(this.run, Number(arg)) : M.sellBooster(this.run, Number(arg));
    if (!price) return;
    this.app.save();
    this.fx.cubes(x, y, 44, 1, 8);
    this.fx.ring(x, y, 10, 60);
    const [tx, ty] = middle(this.node.coins);
    for (let i = 0; i < price; i++) this.fx.orb(x, y, tx - 20, ty, { art: coinArt(), size: 22, wait: i * 60, done: () => { sound.coin(); bump(this.node.coins); } });
    this.putAway();
    this.paint();
    // The ones behind it move up.
    if (!calm()) $$(all, this.node.shelf).slice(arg).forEach((node, k) => move(node, [{ transform: `translateX(${seats[Number(arg) + k + 1][0] - middle(node)[0]}px)` }, { transform: 'none' }], { duration: 300, delay: 60 + k * 35, fill: 'backwards' }));
  }

  // ============================================================ packs and gifts

  openPack(k) {
    const node = $(`.item[data-arg="pack:${k}"] .pack`, this.root);
    const result = M.buyPack(this.run, k);
    if (result !== 'ok') { this.refuse(result); return; }
    this.app.save();
    this.spend(node);
    this.putAway();
    this.gift(node);
  }
  /** The cards of a pack, or of a boss's Monument, lie over the shop until one is taken. */
  gift(pack = null) {
    this.app.cards.open(this.run, {
      pack,
      done: (got) => {
        const { classList, hidden } = this.root;
        if (hidden) return;
        const first = classList.contains('waits');
        classList.remove('waits');
        this.paint();
        // What was picked sets off for its place on the shelf before the rest of the shop comes in: nothing moves yet then.
        if (got?.box) this.land(got.kind === 'tiles' ? '[data-own]' : '[data-booster]', got.box);
        if (first) this.arrive();
      },
    });
  }
}
