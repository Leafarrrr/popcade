// The shop: two tiles, one superpower, two packs. Also the pack-opening show.
import * as E from './engine.js';
import { PAINT, blockCanvas, patternCanvas, squareCanvas } from './art.js';
import { BOOSTER, COLORS, EFFECT, PACK, PATTERN, POWER, TIERS, TILE, levelName } from './content.js';
import { calm, coinArt, rnd } from './fx.js';
import { PACK_LOOK, icon, packArt, sticker } from './icons.js';
import { art, paintTitles, sparkles } from './looks.js';
import { SHAPES } from './shapes.js';
import { buzz, sound } from './sound.js';
import { $, $$, bump, chip, closeCover, colorsOf, fillShelf, fmt, middle, move, openCover, tag, toast, wire, wireShelf, words } from './ui.js';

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
    n.tiles.innerHTML = run.shop.offers.map((o, i) => {
      const def = TILE[o.id];
      return `<button class="item ${o.sold ? 'sold' : ''}" data-do="look" data-arg="tile:${i}" aria-label="${def.name}, ${TIERS[def.tier]} tile, ${o.price} coins"><span class="sway" style="--d:${-i * 0.8}s"><span class="card t${def.tier}" style="${colorsOf(o.id)}"><span class="face"><span class="art">${sticker(o.id)}</span><b>${def.name}</b></span></span></span>${tag(o.price, poor(o.price))}</button>`;
    }).join('') + `<div class="reroll"><button class="candy ${poor(cost) ? 'off' : ''}" data-do="reroll" data-quiet aria-label="Swap both tiles for ${cost} coins">${art('sync')}<small>Reroll</small></button>${tag(cost, poor(cost))}</div>`;

    const offer = run.offer;
    const price = offer ? E.powerPrice(run) : 0;
    const power = !offer || offer.sold ? `<div class="gone">${offer ? 'New Superpower<br>next stage' : 'You have every<br>Superpower!'}</div>` : `<button class="item" data-do="look" data-arg="power" aria-label="Superpower: ${POWER[offer.id].name}, ${price} coins"><span class="ticket"><span class="face"><small>Superpower</small><span class="art">${sticker(offer.id)}</span><b>${POWER[offer.id].name}</b><i class="sheen"></i></span></span>${tag(price, poor(price))}</button>`;
    n.extras.innerHTML = power + run.shop.packs.map((p, i) => `<button class="item ${p.sold ? 'sold' : ''}" data-do="look" data-arg="pack:${i}" aria-label="${PACK[p.id].name}, ${p.price} coins"><span class="sway" style="--d:${-0.5 - i * 0.9}s"><span class="pack">${packArt(p.id)}</span></span>${tag(p.price, poor(p.price))}</button>`).join('');
    this.paintDeck();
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
    const button = `<button class="candy ${sell ? 'red' : short ? 'off' : 'go'}" data-do="${sell ? 'sell' : 'buy'}" data-quiet><span>${sell ? 'Sell' : 'Buy'}</span><span>${it.price}</span>${icon('coin')}</button>`;
    deck.innerHTML = `<div class="info"><div><h2 class="fat">${it.name}</h2><span class="kind ${it.cls}">${it.kind}</span><p>${words(it.text)}</p></div>${button}</div>`;
  }

  describe(what) {
    const { run } = this;
    const [kind, arg] = what.split(':');
    if (kind === 'tile') { const o = run.shop.offers[arg]; const d = TILE[o.id]; return { name: d.name, kind: `${TIERS[d.tier]} tile`, cls: `t${d.tier}`, text: d.text({ n: d.n }), price: o.price }; }
    if (kind === 'power') { const d = POWER[run.offer.id]; return { name: d.name, kind: 'Superpower: lasts the whole run', cls: 'power', text: d.text, price: E.powerPrice(run) }; }
    if (kind === 'pack') { const p = run.shop.packs[arg]; const d = PACK[p.id]; return { name: d.name, kind: 'Opens right away', cls: '', text: d.text, price: p.price }; }
    if (kind === 'booster') { const d = BOOSTER[run.boosters[arg]]; return d && { name: d.name, kind: 'Yours. Use it in a level.', cls: '', text: d.text, price: 1 }; }
    const t = run.tiles.find((x) => x.uid === Number(arg));
    return t && { name: TILE[t.id].name, kind: 'Yours. Drag to change the order.', cls: `t${TILE[t.id].tier}`, text: TILE[t.id].text(t), price: E.sellPrice(t) };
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
    move(full ? $(`.${what}`, this.node.shelf) : this.node.coins, shaky, { duration: 320, easing: 'linear' });
    toast(!full ? 'Not enough coins.' : what === 'tiles' ? 'Your shelf is full. Tap one of your tiles to sell it.' : 'Your booster slots are full. Tap a booster to sell it.');
  }

  async buy() {
    const { run, picked } = this;
    if (!picked || this.busy) return;
    const [kind, arg] = picked.split(':');
    if (kind === 'pack') { this.openPack(Number(arg)); return; }
    const node = $(`.item[data-arg="${picked}"]`, this.root);
    const result = kind === 'tile' ? E.buyTile(run, Number(arg)) : E.buyPower(run);
    if (result !== 'ok') { this.refuse(result); return; }
    this.app.save();
    this.spend(node);
    this.picked = null;
    this.busy = true;
    const { token } = this;
    if (kind === 'tile') {
      const from = $('.art', node).getBoundingClientRect();
      move(node, [{ transform: 'none' }, { transform: 'scale(1.14, .8)', offset: 0.3 }, { transform: 'scale(0)' }], { duration: 260, easing: 'ease-in', fill: 'forwards' });
      fillShelf(this.node.shelf, run);
      await this.land('[data-tile]', from);
    } else await this.unleash(node, run.offer.id);
    this.busy = false;
    if (token === this.token) this.paint();
  }

  /** The newest tile or booster loops through the air, from where it was to its place on the shelf. */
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

  /** A superpower: it fills the screen, then bursts. */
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
    const price = kind === 'own' ? E.sellTile(this.run, Number(arg)) : E.sellBooster(this.run, Number(arg));
    if (!price) return;
    this.app.save();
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
    const result = E.openPack(this.run, i);
    if (result !== 'ok') { this.refuse(result, 'pockets'); return; }
    this.app.save();
    this.spend(node);
    this.picked = null;
    this.ceremony(node);
  }

  /** The full-screen part. Buttons in it call this.act, which changes with every step. */
  stage(html) {
    const kind = Object.keys(PACK_LOOK).indexOf(this.run.pack.kind);
    return openCover(`pack${kind}`, html, new Proxy({}, { get: (_, name) => (arg, b) => this.act[name]?.(Number(arg), b) }));
  }

  /** Shake, rip, fan out, flip. Without `node` the pack is already open. */
  async ceremony(node = null) {
    const { pack } = this.run;
    const token = ++this.token;
    const wait = (ms) => new Promise((ok, no) => { setTimeout(() => (token === this.token ? ok() : no(new Error('left'))), calm() ? ms / 4 : ms); });
    this.act = {};
    try {
      if (pack.effect) { this.whoGets(wait); return; }
      const left = node && await this.rip(node, wait);
      await this.deal(left, wait);
    } catch (err) { if (err.message !== 'left') throw err; }
  }

  /** The pack flies up, shakes and tears. Returns the torn pack, which is still falling. */
  async rip(node, wait) {
    const { fx, run: { pack } } = this;
    const from = node.getBoundingClientRect();
    const cover = this.stage(`<span class="pack huge">${packArt(pack.kind)}</span>`);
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

  /** Three cards fly out, then turn over one by one. */
  async deal(left, wait) {
    const { fx, run: { pack } } = this;
    const [a, b] = PACK_LOOK[pack.kind].colors;
    const cards = pack.options.map((o, k) => this.card(pack.kind, o, k));
    const cover = this.stage(`<h2 class="fat headline">Pick one!</h2><div class="fan" style="--a:${a};--b:${b}"></div><div class="told">Tap a card to see what it does</div><div class="acts"><button class="candy go off" data-do="take" data-quiet disabled><span>Take it</span></button><button class="candy blue small" data-do="skip"><span>Skip</span></button></div>`);
    if (left) cover.append(left);
    const fan = $('.fan', cover);
    fan.append(...cards);
    const mid = fan.getBoundingClientRect();
    cards.forEach((card, k) => {
      const box = card.getBoundingClientRect();
      move(card, [{ transform: `translate(${mid.left + mid.width / 2 - box.left - box.width / 2}px, 60px) scale(.25) rotate(${(k - 1) * -40}deg)` }, { transform: `translateY(-26px) rotate(${(k - 1) * 9}deg) scale(1.05)`, offset: 0.6 }, { transform: 'none' }], { duration: 520, delay: k * 60, fill: 'backwards', easing: 'ease-out' });
      move($('.flip', card), [{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(180deg) scale(1.08)', offset: 0.3 }, { transform: 'rotateY(0deg) scale(1.08)', offset: 0.8 }, { transform: 'none' }], { duration: 460, delay: 600 + k * 190, fill: 'backwards', easing: 'ease-in-out' });
    });
    for (const extra of $$('.told, .acts', cover)) move(extra, [{ transform: 'translateY(50px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, delay: 1150, fill: 'backwards' });
    let picked = -1;
    this.act = {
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
      take: () => { if (picked >= 0) { this.act = {}; this.take(pack, picked, cards[picked], wait).catch((err) => { if (err.message !== 'left') throw err; }); } },
    };
    for (let k = 0; k < cards.length; k++) { await wait(k ? 190 : 780); sound.flip(k); fx.stars(...middle(cards[k]), 6, { power: 1.5, spread: 30 }); }
  }

  card(kind, option, k) {
    const card = document.createElement('button');
    card.className = 'pick';
    card.dataset.do = 'pick';
    card.dataset.arg = k;
    const [art, name, small] = this.face(kind, option);
    card.innerHTML = `<span class="flip"><span class="front"><span class="art"></span><b>${name}</b><small>${small}</small></span><span class="rear">?</span></span>`;
    $('.art', card).append(art);
    card.setAttribute('aria-label', `${name}. ${small}`);
    return card;
  }

  face(kind, o) {
    if (kind === 'blocks') return [blockCanvas(o, 84, 3), SHAPES[o.shape].name, o.effect ? `${COLORS[o.color]} · ${EFFECT[o.effect].name}` : COLORS[o.color]];
    if (kind === 'effects') return [squareCanvas({ c: Object.keys(EFFECT).indexOf(o) % 5, g: o }, 66), EFFECT[o].name, 'Effect'];
    if (kind === 'boosters') {
      const art = document.createElement('span');
      art.className = 'prize';
      art.innerHTML = chip(o, 'round');
      return [art, BOOSTER[o].name, 'One use'];
    }
    return [patternCanvas(o, 76), PATTERN[o].name, `Level ${this.run.patterns[o]} to ${this.run.patterns[o] + 1}`];
  }

  tell(kind, o) {
    if (kind === 'blocks') return `Adds a ${COLORS[o.color].toLowerCase()} ${SHAPES[o.shape].name.toLowerCase()} to your bag. ${o.effect ? EFFECT[o.effect].text : ''}`;
    if (kind === 'effects') return EFFECT[o].text;
    if (kind === 'boosters') return BOOSTER[o].text;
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
    const before = pack.kind === 'patterns' ? E.patternValue(run, pack.options[k]) : null;
    if (pack.kind === 'patterns') this.stagePattern(pack.options[k], before);
    const result = E.pickPack(run, k);
    this.app.save();
    if (result.step === 2) {
      sound.level();
      this.spark(card);
      await wait(260);
      this.whoGets(wait);
    } else if (result.pattern) await this.levelUp(result.pattern, before, wait);
    else if (result.booster) await this.intoSlot(card, wait);
    else await this.intoBag(card, wait);
  }

  /** The second half of an Effect Pack: which of six blocks gets it. */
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
      give: async (n, b) => {
        this.act = {};
        const { piece } = E.pickPack(run, n);
        this.app.save();
        b.classList.add('on');
        move(b, [{ transform: 'scale(1)' }, { transform: 'scale(1.25) rotate(-8deg)', offset: 0.4 }, { transform: 'scale(1.07)' }], { duration: 420 });
        try {
          await wait(170);
          b.replaceChildren(blockCanvas(piece, 82, 3));
          this.spark(b, 2.2);
          sound.allClear();
          buzz.go([16, 24, 40]);
          $('.told', cover).innerHTML = `<span>${COLORS[piece.color]} ${SHAPES[piece.shape].name.toLowerCase()} now has <b class="k-k">${name}</b>!</span>`;
          await wait(1150);
          this.close();
        } catch (err) { if (err.message !== 'left') throw err; }
      },
    };
  }

  /** Shown before the pack is used up, while its color is still known. */
  stagePattern(id, before) {
    const cover = this.stage(`<div class="upgrade"><span class="pic"></span><h2 class="fat headline">${PATTERN[id].name}</h2><b class="fat lv">Level ${this.run.patterns[id]}</b><div class="eq"><b class="p"><span>${before.points}</span></b><i>×</i><b class="b"><span>${before.boost}</span></b></div></div>`);
    $('.pic', cover).append(patternCanvas(id, 118));
    move($('.pic', cover), [{ transform: 'scale(.3) rotate(-30deg)' }, { transform: 'none' }], { duration: 420 });
  }

  async levelUp(id, before, wait) {
    const now = E.patternValue(this.run, id);
    const [lv, p, b] = ['.lv', '.eq .p', '.eq .b'].map((s) => $(`#cover ${s}`));
    sound.tap();
    await wait(620);
    lv.textContent = `Level ${this.run.patterns[id]}`;
    lv.classList.add('up');
    move(lv, [{ transform: 'scale(2.2)' }, { transform: 'none' }], { duration: 380 });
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
    this.close();
  }

  /** A new booster: it jumps off its card and into a slot. */
  async intoSlot(card, wait) {
    this.spark(card, 1.6);
    sound.level();
    $('#cover .headline').textContent = 'Got it!';
    await wait(420);
    const from = $('.tile', card).getBoundingClientRect();
    this.close();
    this.busy = true;
    const { token } = this;
    await this.land('[data-booster]', from);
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
    acts.innerHTML = `<span class="sack">${icon('bag')}</span>`;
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
    this.close();
  }

  close() {
    this.token++;
    closeCover();
    this.paint();
  }
}
