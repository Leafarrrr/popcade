# Overkiln

A roguelite block puzzle for phones. Drag tile shapes onto the board, fill rows and columns to heat the kiln, and buy tools that multiply the heat. Seven days of firings stand between you and the festival.

**[Play it](https://leafarrrr.github.io/overkiln/)**. It installs from the browser, runs full screen and works offline.

<p>
  <img src="screenshots/title.jpg" width="30%" alt="The title screen">
  <img src="screenshots/play.jpg" width="30%" alt="A shape about to clear two rows">
  <img src="screenshots/market.jpg" width="30%" alt="The market between firings">
</p>

## Put it on your home screen

**iPhone or iPad:** open the link in Safari. Tap **Share** (if you don't see it, tap **•••** first), scroll down to **Add to Home Screen**, leave **Open as Web App** on, and tap **Add**.

**Android:** open the link in Chrome. Tap **⋮**, then **Add to Home screen**, then **Install**.

Runs are saved on your phone. On an iPhone, the home screen app and Safari keep separate saves, so add it first and start playing from the icon.

## How it plays

- A **tray** holds three shapes from your bag. Place all three to get the next one. You usually have eight trays to reach the kiln's target.
- A full row or column clears and makes heat: **Clay × Fire**. Clay comes from the tiles. Fire comes from how many lines you clear at once.
- Clear again within three shapes to grow a **streak**, which adds Fire to every clear.
- Between firings, the **market** sells tools that change your scoring, supplies for a tight spot, and crates that improve your bag.
- At dusk a **patron** bends the rules. Please them and their gift lasts the whole run.
- Once you reach the target, **seal** the kiln for a coin per unused tray, or keep going to double the target. That is an **overkiln**, and it wins a free crate.

There are 48 tools, 9 supplies, 6 glazes, 16 patrons, 6 workshops to unlock and 5 festival years of rising difficulty. The daily run is the same for everyone.

## Run it on a computer

There is no build step. With [Node](https://nodejs.org) installed:

```
npm start          # serves the game at http://localhost:8123
npm test           # checks the rules, and that the screen agrees with them
npm run balance    # bots play 200 runs and report how they did
```

`tests/ui-bot.js` plays the real interface by touch. Its first lines explain how to start it.

## Change it

Installed copies keep their own files, so **change `VERSION` in `sw.js` whenever you change anything else**. Phones then fetch the new version and offer a restart.

| File | What it holds |
| --- | --- |
| `js/content.js` | Tools, supplies, patrons, workshops and all their numbers |
| `js/engine.js` | The rules, with no drawing in them |
| `js/play.js` | The board, dragging and scoring animation |
| `js/screens.js` | Title, market, crates and every other screen |
| `js/art.js`, `js/icons.js`, `js/fx.js` | Tiles, icons and effects, all drawn in code |
| `js/sound.js` | Sound, also made in code |
| `tools/font.mjs` | Builds the display font |
