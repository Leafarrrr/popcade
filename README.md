# Popcade

A bright, bouncy block puzzle for phones where every run is different. Pick a map, drag blocks onto the board, pop rows and columns, chain combos, and collect crowns that send your score through the roof. Six stages and six bosses stand between you and the win.

**[Play it](https://leafarrrr.github.io/popcade/)**. It installs from the browser, runs full screen and works offline.

<p>
  <img src="screenshots/maps.jpg" width="24%" alt="Choosing a map and a token for a new run">
  <img src="screenshots/play.jpg" width="24%" alt="Popping four lines at once">
  <img src="screenshots/shop.jpg" width="24%" alt="The shop between levels">
  <img src="screenshots/pack.jpg" width="24%" alt="Opening a Booster Pack">
</p>

## Put it on your home screen

**iPhone or iPad:** open the link in Safari. Tap **Share** (if you don't see it, tap **•••** first), scroll down to **Add to Home Screen**, leave **Open as Web App** on, and tap **Add**.

**Android:** open the link in Chrome. Tap **⋮**, then **Add to Home screen**, then **Install**.

Runs are saved on your phone. On an iPhone, the home screen app and Safari keep separate saves, so add it first and start playing from the icon.

## How it plays

- A **tray** holds three blocks from your bag. Place all three to get the next one. You usually have eight trays to reach the level's goal.
- A full row or column pops and scores **Points × Boost**. Points come from the squares. Boost comes from how many lines you pop at once.
- Pop again with one of your next two blocks to grow your **combo**, which adds Boost to every clear.
- Reach the goal, then **cash in** for a coin per unused tray, or keep going. Double the goal is a **Superpop**, and it wins a free booster.
- Every third level is a **boss** with a nasty trick. The last one on each map is that map's **champion**, with its own story, song and moving background, and new moves for every token you climb. That fight is against the clock, and running out of trays doesn't end it: you lose some of your score and get a new set.
- Don't like a block? Tap **Swap**, then tap the block to trade it. You usually get three swaps a level.
- **Boosters** are one-time helpers, such as a hammer that smashes a 3×3 hole. Two fit beside your crowns, and every run starts with one.

### A new run

Every run starts with two choices:

- **A map.** Eight boards with their own shape and twist. The Skyscraper is narrow and tall, lines on the Donut jump over a hole, and the Heart has short lines but room for only four crowns. Four are open from the start, and the rest open as you play.
- **A token.** Five levels of challenge that add up: fewer swaps, higher goals, higher prices, stones on the board, and in the end bosses with two tricks. Every map starts with only the White Token. Win a run on a map with the hardest token you have there to open the next one, for that map.

### The shop

After every level there is something new on the shelves:

- **Two crowns.** They sit on your shelf and change how you score, all run long. Each belongs to a build, a way to play, and crowns of the same build work together. Pay a little to see two others, or a coin to hold one for the next shop.
- **One Blockprint per stage.** It lasts the whole run.
- **Two packs.** Pick one of three cards: a new block for your bag, a special effect for a block you own, a level-up for a pattern, a booster or a crown.

There are 204 crowns in 15 builds, from common Bricks to rare Monuments, plus 11 Blockprints, 21 boosters, 6 block effects, 17 bosses and 8 champions. Some crowns stay locked until you do something that suits them, and every boss you beat opens a crown of its own. The daily run is the same for everyone, map included, and you can share how you did as a picture.

### Big moments and achievements

- A clear that beats the whole goal by itself sets the score on fire: a **One shot**.
- Reaching the goal on your last tray is a **Clutch**.
- From a 5 combo the board glows and the pops climb higher: that's a **Fever**, and it lasts until the combo breaks.
- Every boss has something to say when it shows up, and pops when you beat it.
- 38 **achievements**, from your first pop to winning with the Gold Token. The medal on the title screen lists them. They change nothing in the game: they're there to chase.

## Run it on a computer

There is no build step. With [Node](https://nodejs.org) installed:

```
npm start          # serves the game at http://localhost:8130
npm test           # checks the rules, and that the screen agrees with them
npm run balance    # bots play 200 runs and report how they did
```

## Change it

Installed copies keep their own files, so **change `VERSION` in `sw.js` whenever you change anything else**. Phones then fetch the new version and offer a restart.

| File | What it holds |
| --- | --- |
| `js/tiles.js` | The crowns: their rarities, builds and what each one does |
| `js/unlocks.js` | Which crowns are locked, and what opens each one |
| `js/content.js` | Boosters, Blockprints, bosses, tokens and all their numbers |
| `js/maps.js` | The eight boards: their shapes and twists |
| `js/engine.js` | The rules, with no drawing in them |
| `js/play.js` | The board, dragging and scoring animation |
| `js/shop.js` | The shop and opening packs |
| `js/title.js`, `js/screens.js` | The title screen and every other screen |
| `js/art.js`, `js/fx.js` | The board, blocks, logo and effects, drawn in code |
| `js/icons.js`, `js/looks.js`, `js/stickers.js` | Item pictures, the mascot, scenery and icons |
| `img/` | The painted pictures, with the champions' props in `img/props`. `img/blocks` is kept but not shown: the board and blocks are drawn |
| `css/style.css`, `css/screens.css` | How everything looks and moves |
| `js/champs.js`, `js/champ-view.js` | The map champions: their moves and words, and how a champion fight looks |
| `music/`, `js/music.js` | Each champion's song, what plays it, and themes made in code for when a song can't be had. Phones download a song the first time a run needs it and keep it through updates, so a song that changes needs a new file name |
| `js/arena.js` | Each champion's moving background |
| `js/sound.js` | Sound effects, made in code |
| `tools/font.mjs` | Builds the display font |
| `tools/icons.html` | Draws the app icons |

## Credits

The champions' songs were made for Popcade with [Suno](https://suno.com).

The words on the Run over, Settings and stage screens are set in **Lilita One** (`fonts/LilitaOne-Regular.ttf`), Copyright (c) 2011 Juan Montoreano, with Reserved Font Name "Lilita One". It is licensed under the [SIL Open Font License, Version 1.1](https://openfontlicense.org), which travels inside the font file too.
