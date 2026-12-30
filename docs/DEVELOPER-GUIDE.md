# Pocket-Game-Maker Developer Guide

Version 0.9.29 · 29 December 2026 · Pocket-Designs

## About this guide

This guide is for anyone changing Pocket-Game-Maker's own code. It describes version 0.9.29. If you make games with Pocket-Game-Maker, read the [User Guide](USER-GUIDE.md) instead.

It covers setting up, how the code is laid out, the tests, the asset generators, building installers, **every place the version number is written**, a release checklist, and recipes for adding features.

Pocket-Game-Maker is an Electron desktop app (Windows, macOS, Linux) under the MIT Licence. Copyright is held by Pocket-Designs (pocket-designs@proton.me). The app icons are by MJO-Art and can't be altered or reused without the artist's permission. Repository: [github.com/Pocket-Designs/pocket-game-maker](https://github.com/Pocket-Designs/pocket-game-maker).

## Contents

1. [Setting up](#setting-up)
2. [How the project is laid out](#how-the-project-is-laid-out)
3. [How it fits together](#how-it-fits-together)
4. [Tests](#tests)
5. [Asset generators and the sample project](#asset-generators-and-the-sample-project)
6. [Building installers](#building-installers)
7. [Where the version number is](#where-the-version-number-is)
8. [Release checklist](#release-checklist)
9. [Adding features](#adding-features)

## Setting up

You need Node.js 24 or newer, npm, and Git. Python 3 with Pillow is only needed to re-run the picture generators.

| Tool | Version | Used for |
| --- | --- | --- |
| Node.js | 24 or newer (`engines` in package.json) | Running the editor, the tests and the build |
| Electron | 44 (`^44.9.3`, a dev dependency) | The desktop app and the Electron tests |
| electron-builder | 26 (`^26.15.3`, a dev dependency) | Making installers |
| Python 3 + Pillow | Any recent | `tools/gen-worldmaps.py`, `gen-art-templates.py` |
| ffmpeg | Any recent | `tools/gen-movie.py` (the sample TV movie) |

To get going:

1. Clone the repository: `git clone https://github.com/Pocket-Designs/pocket-game-maker.git`
2. Install the dependencies: `npm ci` (or `npm install`)
3. Start the editor: `npm start`
4. Run the quick tests: `npm test`

On Linux without a screen (a server or WSL), run Electron through a virtual screen: `xvfb-run -a npx electron --no-sandbox .`

## How the project is laid out

The code is plain JavaScript with no bundler: the editor and the game load their files with `<script>` tags.

| Path | What it holds |
| --- | --- |
| `main.js` | Electron main process: windows, the menu bar, file access, projects, saves, the asset library, playtest and export (IPC handlers) |
| `preload.js` | The safe bridge `window.api` that the editor and playtest pages call |
| `src/editor/` | The editor page (`index.html`, `editor.css`) and its modules: `editor.js` (App, toolbar, actions), `mapeditor.js`, `layers-panel.js`, `events.js` (event commands), `quickevents.js`, `database.js`, `library.js`, `importer.js`, `export.js`, `pixel-editor.js`, `scenes-editor.js`, `heights-panel.js` (Height mode, 2.5D), `ui.js` (the UI toolkit) |
| `src/runtime/` | The game engine that playtests and exported games run: `play.html`, `play.css`, `game.js`, `menus.js`, `battleScene.js`, `shop.js`, `home.js`, `scenes.js`, `worldmap.js`, `view25.js` (2.5D drawing), `touch.js`, `audio.js`, `ui.js`, `web-api.js`, `debugger.js` (playtest only) |
| `src/shared/` | Code used by both the editor and the game: `core.js`, `battle.js`, `tiles.js`, `layers.js`, `heights.js` (2.5D height levels and walking rules), `quick.js` (quick event builders), `gameconfig.js` (Database defaults), `credits.js`, `audio.js` |
| `lib/exporter.js` | Exports a game for Windows, macOS, Linux, the web and Android, plus store upload scripts |
| `lib/pixelscale.js` | Resizes pixel art for the project pixel size (8, 16, 32, 48 or 64), used by `main.js` |
| `library/` | The built-in Asset Library (tilesets, characters, monsters, pictures, music, sounds) with `library.json`, `CREDITS.md` and `credits.csv` |
| `templates/sample/` | The sample project, made by `tools/gen-sample.js` |
| `templates/art-templates/` | The art templates, made by `tools/gen-art-templates.py` |
| `tools/` | Generators for the library, the sample, audio, the movie, art templates and world maps, plus `check-project.js` |
| `test/` | Node tests and Electron tests (see [Tests](#tests)) |
| `build/` | Icons, `adhoc-sign.js` (macOS ad-hoc signing) and `build-win.sh` |
| `.github/workflows/build.yml` | Tests and installers on GitHub |
| `docs/` | This guide and the User Guide (`USER-GUIDE.md`, with its pictures in `docs/images/user-guide/`) |

## How it fits together

Pocket-Game-Maker has one Electron main process and two kinds of window, the editor and the playtest. Neither window can touch files directly: both call `window.api`, which `preload.js` sets up and `main.js` answers.

```
+----------------------------------------------+        +--------------------------+
| Main process · main.js                       | -----> | lib/exporter.js          |
| Windows, menu bar, projects, saves, asset    |        | Windows, macOS, Linux,   |
| library, playtest and export (IPC handlers)  |        | web and Android builds   |
+----------------------------------------------+        +--------------------------+
                      ^                                              |
                      v                                              v
+----------------------------------------------+        +--------------------------+
| preload.js · window.api                      |        | Exported game            |
|          (the pages' only way to files)      |        | runtime + shared code,   |
+----------------------------------------------+        | no editor, no debugger   |
          ^                         ^                    +--------------------------+
          v                         v                                |
+---------------------+   +---------------------+                    |
| Editor · src/editor |   | Playtest ·          |                    |
| Maps, events,       |   |   src/runtime       |                    |
| Database, pixel     |   | The game: maps,     |                    |
| editor, scenes,     |   | battles, menus,     |                    |
| export              |   | scenes; F9 debugger |                    |
+---------------------+   +---------------------+                    |
          |                         |                                |
+------------------------------------------------------------------------------------+
| src/shared · used by the editor, the playtest and exported games                   |
| core, battle maths, tiles, layers, quick event builders, Database defaults, credits|
+------------------------------------------------------------------------------------+
```

- **Main process (`main.js`):** creates the windows and the menu bar, and handles every file job through IPC: projects, saves (slot 0 is the autosave), the Asset Library, imports and exports. A menu item sends an action string (such as `'scenes'`) to the editor, which handles it in `App.action`.
- **Editor (`src/editor`):** one page, `index.html`. `editor.js` holds `App` and the project in memory (`App.proj`); other modules add global objects such as `DB`, `QuickEvent` and `ScenesEditor`. `ui.js` provides `UI.field`, `UI.modal`, the pickers and `h()` for building elements.
- **Playtest (`src/runtime`):** `play.html` loads the engine. `game.js` holds `G` (the game state, maps, events and commands); other files add `Menus`, `BattleScene`, `Scenes`, `WorldMap`, `Home` and the UI helpers `RUI`. `debugger.js` (F9, F10) is only loaded for playtests.
- **2.5D:** `src/shared/heights.js` holds the height data, the walking rules (`step`, `canReach`), the ready-made shapes and the view settings. `src/runtime/view25.js` draws maps with heights or the tilted camera: each map row is pre-drawn into a strip, strips are drawn back to front with each row's characters after it, and the tilted camera draws the frame into a larger canvas then squeezes it onto the screen line by line. Maps without heights and with the top-down camera use the original drawing in `game.js`.
- **Tile layers:** each tileset tile has `flags[i].layer` = `'ground'`, `'detail'` (objects on the ground) or `'above'`. `MF.Layers.layerForRole(map, role)` turns that into a layer index on a map (ground → 0, detail → the first blocking layer, above → the first layer drawn over the player), and `MF.Layers.guessTileLayer(flag, opaque)` gives the best guess for new tilesets. `src/editor/tile-layers.js` (`TileLayers`) works out which tiles are solid from the image, asks for a layer when an unset tile is picked (`ask`), shows the whole-tileset window (`setup`, also used after importing a tileset) and fills in missing layers on library tilesets when a project opens (`fillFromLibrary`). Map editor Select tool (`App.tool` = `'select'`; the map Eyedropper button was taken out of the main toolbar, so the eyedropper is only in the pixel editor): `MapEditor.sel` is the selection, `moveSelection(dx, dy, all)` and `clearSelection(all)` work on `selLayers(all)`: the current layer, or every shown, unlocked layer when `all` (Shift). When a selection is made with Auto layer on, `topLayerIn(sel)` switches to the top layer with tiles in the box. Empty squares in a moved selection don't overwrite what they land on, and `drawSelection()` draws it and the lifted tiles while dragging. Shift+Delete also deletes the events in the box, and `App.deleteEvent` pushes an undo step. Playtest sound: `GameAudio.test` ({ music, sounds, mute }) scales `bgmLevel()` / `sfxLevel()`; the 🔊 control and F8 are built by the playtest debugger (`Debug.buildSound`), remembered in browser storage `pgm.playtestSound`, and are not in exported games. Events inside the box move with it (unless an event or the map edge is in the way). Rulers: `MapEditor.drawRulers()` draws `#ruler-x` / `#ruler-y` over `#center` from the map canvas's position, after every render and on scroll and resize; `App.showRulers` (browser storage `pgm.rulers`) and `body.rulers` turn them on. Arrow keys nudge the selection; `App.toolLabel()` puts the Select / Eyedropper instructions in the label after the tools (`#tb-layer`). The Maps list is reordered by drag and drop through `App.moveMap(from, to)`. Several tilesets on one map: `src/editor/tileset-mix.js` (`TileMix`). A map still has one `tilesetId`; adding a tileset makes a combined tileset whose picture (`assets/tilesets/combined_….png`) stacks the sources' pictures top to bottom at the left edge, with `parts: [{ id, name, row, rows, cols }]` and `cols`. `TileMix.remapper(oldLayout, newLayout)` renumbers tiles whenever the layout changes (a tileset added or removed, a wider tileset changing the column count, or a source tileset growing, which `afterImageSaved` picks up after a pixel editor save). On rebuild, tiles that already existed keep the combined tileset's own settings. Map undo snapshots include `tilesetId`. The runtime and exporter need nothing special: a combined tileset is an ordinary tileset. Pixel editor tool buttons show `ICONS[id]` (SVG, shared with the map toolbar's Eyedropper and Select) or the glyph from `TOOLS`, with `TOOL_NAME[id]` underneath; the options bar starts with the tool's name and key and keeps its hint on one line (`.pe-hint`) so the picture doesn't move when the tool changes. The pixel editor's colour picker is `PixelEditor.buildPicker()` / `drawPicker()`; it keeps the colour as HSV in `S.hsv` (so greys keep their hue) and `colorChanged(update, 'picker')` skips the RGB → HSV step when the picker made the change. Adding tiles (`PixelEditor.addTiles(ts)`, `addTileRows(rows, img)`, `importTiles()`) only ever adds rows at the bottom, so tile numbers (row × columns + column) never change; undo snapshots carry the picture size. Toolbar layout (`src/editor/index.html`, `#topbar`): `#brand` is the icon only (its tooltip and the window title carry the app and project names), then `#file-seg` (New, Open, Save | Import, Export), `#history-seg` (Undo, Redo, Help), modes, tools, layer and view options, and the second row's buttons after `.tb-spacer`. `src/editor/autosave.js` (`AutoSave`) saves the project a set time after the last change: `App.markDirty()` records `App.lastChange` and bumps `App.changeSeq`, and a save only clears the unsaved mark if no change came in while it was writing. It skips saving while `App._suppressDirty` is set (a dialog part-way through a change). Its settings live in the browser storage key `pgm.autosave`, not the project. `src/editor/help.js` (`Help`) is the Help window: `App.TIPS` (also used by the inspector's Tips) and the User Guide, which main.js reads from `docs/USER-GUIDE.md` (`help:guide`) and a small Markdown renderer shows; `docs/**` is packaged with the app for this, and `tools/check-project.js` checks the guide is there. The Title & Credits window is `DB.openTitle()` (action `'title'`). Its title, Credits and Licence screen sections come from `DB.titleSections(S, redraw)`, which Database → Menus & screens also uses, so a new title-screen setting only needs adding there; `DB.entryList` and `DB.textChooser` are the shared helpers. `MapEditor.updateHistoryButtons()` greys out the top-bar ↶ Undo / ↷ Redo buttons; call it after changing `undoStack` or `redoStack` directly. `MapEditor.autoLayer()` runs after every palette pick and right-click pick; `MapEditor.brushLayerAt()` sends each tile of a mixed brush to its own layer. Library `*.tiles.json` files keep the layer in each tile's `layer` field, and `MF.Tiles.flagFromMapping` / `flagToMapping` carry it across.
- **Pixel size:** `system.pixelSize` (8, 16, 32, 48 or 64; missing = 16, so older projects are unchanged) is how many pixels wide one map square's art is. It is set once, in the New Project window (default 32, `lib/pixelscale.js` `DEFAULT_NEW`). `main.js` `applyPixelSize(dir, size)` resizes the new project's `tilesets`, `characters` and `decorations` pictures from the built-in 16-pixel art (`PX.SQUARE_KINDS`) with `scaleImageFile` (Electron `nativeImage` + `PX.scaleBuffer`: nearest-neighbour for whole-number enlargements (×2, ×3 for 48, ×4), a majority-colour shrink for ½ that keeps outlines; `PX.isScaleFactor` refuses factors such as ×1.5, and library art at such a factor is copied as it is) and sets every tileset's `tileSize`. `addFromLibrary` does the same for library art when the project has a pixel size (character frame size is read from the sheet). In the playtest, `G.px` = pixelSize ÷ 16 and the `#screen` canvas is `G.view` = screen × `G.px` pixels but shown at screen size, so the same number of squares fit; world drawing (`draw`, `View25`, the debugger overlay) uses `G.view`, and `G.toScreen` divides by `G.px` for page elements (balloons, labels). Menus and battles are page elements and don't change. In the editor `App.pixelSize()` gives the size; it drives the `#px-badge` chip, `#st-px`, Database → System, the starting zoom (`32 / size`, snapped to 50%, 67%, 100%…400%), new tilesets, and the pixel editor presets (`presetsFor(N)`; 16-pixel projects keep their old 32-pixel presets).
- **Features and the character creator:** Database → Features is `src/editor/features.js` (`Features`): `Features.list()` gives each feature's icon (`src/editor/features/*.png`, made by `tools/gen-creator.js`), `on(S)` / `set(S, v)` and the settings shown under its card (`DB.decoratingDetail`, `DB.wardrobeDetail`, `Features.creatorSummary`); `Features.page = 'creator'` shows the creator's set-up page. A new feature is one more entry in `list()`. The creator's settings (`system.creator`) and the recolouring are in `src/shared/creator.js` (`MF.Creator`: `withDefaults`, `offered`, `firstLook`, `layers`, `tint`, `hasGreys`, `compose`, `ART`); `MF.Config.withDefaults` fills them in as `G.cfg.creator`. Greys (r = g = b, 40–250) are multiplied by colour ÷ 200. Turning the creator on copies any missing `MF.Creator.ART` pictures in with `libraryAdd`. In the game, `src/runtime/creator.js` (`CreatorScreen.open`) is the screen, and `CreatorScreen.nameEntry(G, current, max)` the name screen behind its Name row (`askName`, `nameMax`): it listens for typed letters on `window` in the capture phase so they don't reach `Input`, and uses `Input.push` for arrows, controllers and touch. `CreatorScreen.rename` also updates `ot` on the player's monsters; `G.state.look` holds the look, `Home.lookSheet(G, look)` composes it (cached in `Home.cache`), and `Home.sheetFor` draws Wardrobe pieces over it (an outfit replaces it). `G.startNewGame` opens the creator after the new-game scenes when `atStart` is on; `Menus.open(G, 'creator')` and the Open a screen command open it at any time.
- **Farming:** the rules are in `src/shared/farming.js` (`MF.Farming`: `withDefaults`, `plantDefaults`, `seasonOf`, `label`, `grow(plot, plant, prevDay, season)`, `ready`, `stage`, `harvest`, `STARTER`), settings in `system.farming` (plants included), filled in as `G.cfg.farming`. The game side is `src/runtime/farm.js` (`Farm`): `G.state.farm` = `{ day, clock, held, plots: { mapId: { 'x,y': { w, p, age, dry, dead } } } }`. `Farm.tick` (from `G.update`) moves the clock, `Farm.nextDay` grows every plot on every map, `Farm.wants` / `Farm.act` run after events and furniture in `G.onKey`, `Farm.drawFloor` draws dug soil (and is called per row in `View25.draw`), and `Farm.sprites` adds plants to `G.charList` so they sort with characters. Choosing a seed or farm tool in the bag calls `Farm.hold` and returns `'travel'` so the menus close. The event command `farmDay` is Next day. Item kinds `seed` (`seedPlant`), `farmtool` (`farmTool`, `icon`) and `material` are in `MF.Config.ITEM_KINDS`, with a Farming pocket in `DEFAULT_POCKETS`. Editor: the Farming card and starter set (`Features.farmingDetail`, `Features.addFarmStarter`) and Database → Plants (`Features.plantsTab`) are in `features.js`; the map checkbox is `farmable`. The art comes from `tools/gen-farm.js` (`library/decorations/crop-*.png`, `library/pictures/tool-*.png`, `src/editor/features/farming.png`); the library's furniture button skips `crop-` pictures.
- **Crafting:** rules in `src/shared/crafting.js` (`MF.Crafting`: `withDefaults`, `recipeDefaults`, `needs`, `times`, `make`, `match`, `known`, `STARTER`), settings in `system.crafting` (stations, `freeCombine`, recipes), filled in as `G.cfg.crafting`. The game side is `src/runtime/craft.js` (`Craft.open(G, station)`, `Craft.combine`), with learned recipes in `G.state.recipes`. Event commands: `craft` (Open crafting) and `learnRecipe`. The Crafting station quick event (`station`) is built by `MF.Quick.build`; quick events with a `feature` only show when that feature is on. Editor: `Features.craftingDetail`, `Features.addCraftStarter` and `Features.recipesTab` (Database → Recipes) in `features.js`. Art from `tools/gen-craft.js`.
- **Mining:** rules in `src/shared/mining.js` (`MF.Mining`: `withDefaults`, `rockDefaults`, `roll`, `gone`, `forCrafting`, `forSelling`, `USES`, `STARTER`), settings in `system.mining.rocks`, filled in as `G.cfg.mining`. The game side is `src/runtime/mine.js` (`Mine.hit` for the `mine` command, `Mine.power` = the best pickaxe's `toolPower` in the bag, `Mine.hidden` used by `G.pageFor` so a broken rock has no page, `Mine.tick` once a second to bring rocks back). Broken rocks live in `G.state.mined` (`'mapId:eventId'` → `{ at, back }`). The pickaxe is a `farmtool` item with `farmTool: 'pickaxe'`. Materials have `use` (`craft`, `sell`, `both`): `Shop.sell` skips craft-only items and `Craft.combine` skips sell-only ones. The Mining rock quick event (`rock`) is built by `MF.Quick.build`. Editor: `Features.miningDetail`, `addMineStarter`, `rocksTab` in `features.js`. Art from `tools/gen-mine.js`.
- **Foraging:** rules in `src/shared/foraging.js` (`MF.Foraging`: `withDefaults`, `spotDefaults`, `roll` and `gone` from `MF.Mining`, `inSeason`, `STARTER`), settings in `system.foraging.spots`. The game side is `src/runtime/forage.js`: `Forage.pick` for the `forage` command, picked spots in `G.state.foraged` (like `G.state.mined`), `Forage.hidden` in `G.pageFor` (picked, no picked picture), `Forage.sprite` in `G.charList` (picked: show `emptySprite`), `Forage.tick` with `Mine.tick`. Seasons come from `Farm.season` when Farming is on. The Foraging spot quick event (`forage`) is built by `MF.Quick.build`. Editor: `Features.foragingDetail`, `addForageStarter`, `foragingTab`, and the shared `Features.dropsTable` / `dropItemOpts` (used by Rocks too). Art from `tools/gen-forage.js`.
- **Cooking:** settings in `src/shared/cooking.js` (`MF.Cooking`: `withDefaults`, `STATIONS`, `STARTER`), in `system.cooking` (stations, `freeCombine`, recipes), filled in as `G.cfg.cooking`. Recipes use the crafting rules (`MF.Crafting`), and the game side is `craft.js` with a kind: `Craft.open(G, station, { kind: 'cooking' })` for the `cook` command; `Craft.cfg(G, kind)` picks the settings, `Craft.find` looks a recipe up in both (Learn a recipe), and learned recipes share `G.state.recipes`, so recipe ids are kept unique across both. The Cooking station quick event (`kitchen`) is built by `MF.Quick.build`. Editor: `Features.cookingDetail`, `addCookStarter` (it adds foraged items by name if missing and Pumpkin Soup only when a Pumpkin item exists), `Features.recipesTab(layout, 'cooking')` (Database → Cooking), `stationsBox` and `allRecipes` shared with crafting. Art from `tools/gen-cook.js`.
- **The player fights:** settings and the player-as-a-battler in `src/shared/fighter.js` (`MF.Fighter`: `withDefaults`, `build(cfg, name, moveOf, old)`, `species(cfg, picture)`, `MOVES`, `DEFAULT_STATS`), in `system.playerFight`, filled in as `G.cfg.playerFight`. The game side is `src/runtime/fighter.js` (`PlayerFight`): `G.battle` calls `PlayerFight.joins` (wild battles, and no monster can fight or `stepIn`), then `begin` puts a made-up species `__player` into `db.monsters` and the player (`G.state.fighter`, a monster-like object with `fighter: true`) at the end of `G.state.party`, with `canCapture: false` when the player is alone; `end` takes them out again. `G.canFightWild()` lets encounters and the Wild battle command happen with no monsters. In `battle.js`, fighters never receive experience, their send-out message is "… steps up to fight!", and a ball thrown in a wild battle without capture isn't used. `G.asset` passes `data:` URLs through (the player's sprite from behind is drawn into a canvas). Healing commands and blackouts call `PlayerFight.heal`. Levelling up (`levelUp`): `build` keeps the saved level and experience, `statsAt(cfg, level)` adds `perLevel` for each level above the start, and `battle.js` gives fighters with `canLevel` experience through `MF.Fighter.gainExp` (not `MF.gainExp`, which would recalculate from base stats). Gear: items of the kind `gear` (`gear.slot`, `gear.bonus`), worn in `G.state.gear`; `PlayerFight.worn` / `gearBonus` feed `build`; `PlayerFight.screen(G, focusId)` is the Equipment screen (menu entry `equip`, `Open a screen → Equipment`, and using gear from the bag). Editor: `Features.setPlayerFight` (adds Punch, Kick and Brace the first time), `playerFightDetail`, `addStarterGear`, and the gear fields in Database → Items. Icon from `tools/gen-fight.js`.
- **Shared (`src/shared`):** code both sides need, loaded as `MF.*` in the browser and with `require` in Node tests. `gameconfig.js` (`withDefaults`) is where every Database setting gets its default.
- **Exported games:** `lib/exporter.js` copies the runtime and shared files listed in `RUNTIME_FILES` into a small Electron app, a web folder or an Android project. In the web version, `web-api.js` provides its own `window.api` that saves to browser storage.

## Tests

Run `npm test` after every change; run the Electron tests before a release. `npm test` takes seconds and needs no screen. The Electron tests open real windows, take screenshots into an output folder and print a JSON summary ending in `ERRORS: none`.

| Test | Run it with | What it checks |
| --- | --- | --- |
| Engine + exporter | `npm test` | Battle maths, tiles, layers, quick events, Database defaults, the sample project, the exporter |
| Smoke | `npx electron test/smoke-main.js smoke-out` | Opens the editor and plays the sample (also run on GitHub) |
| Editing | `npm run test:editing` | Painting, layers, maps, undo |
| Home | `npm run test:home` | Decorating and the wardrobe |
| Debugger | `npm run test:debugger` | The F9 playtest debugger finds broken events |
| Pixel editor | `npm run test:pixel` | Tools, layers, saving pictures |
| Cut scenes | `npm run test:cutscene` | The Cut scene quick event and movies |
| Features (0.9.6) | `npm run test:features` | Scenes window, World map tab, pockets, Options, saving, autosave, world map travel, the bed save point, the ending, Continue |
| Undo / Redo buttons | `npm run test:history` | The top-bar buttons turn on and off with the history, undo and redo a painted tile, and show the step count |
| The player fights | `npm run test:fight` | Database → Features (turning it on adds the moves, the starter gear), gear in Items, and in a playtest with no monsters: encounters, stepping up to fight with the player's own picture, no catching, no experience with levelling off, HP kept and shown in the menu, stepping in when all monsters have fainted, equipping gear from the bag and the Equipment screen, experience with levelling on, healing |
| Cooking | `npm run test:cook` | Database → Features (Cooking on, the starter set with and without Farming's Pumpkin, no copies), Database → Cooking, the Cooking station quick event, and in a playtest: buying supplies, cooking, finding a recipe by putting two things together, dishes as healing items, Learn a recipe |
| Foraging | `npm run test:forage` | Database → Features (Foraging on, the starter set, no copies), Database → Foraging, the Foraging spot quick event, and in a playtest: picking a bush (picked picture, nothing left, growing back), a mushroom patch disappearing, seasons with Farming on |
| Mining | `npm run test:mine` | Database → Features (Mining on, the starter set, no copies), Database → Rocks, Items (Used for, pickaxe strength), the Mining rock quick event, and in a playtest: no pickaxe, two swings, drops, the rock disappearing and coming back, a rock too hard, shops not buying crafting-only resources |
| Crafting | `npm run test:craft` | Database → Features (Crafting on, the starter set, no copies), Database → Recipes (a recipe players must find), the Crafting station quick event, and in a playtest: the recipe list, making, not enough, putting two things together (a new recipe, and nothing happening), Learn a recipe |
| Farming | `npm run test:farm` | Database → Features (Farming on, the starter set, no copies when added twice), Database → Plants, seeds in Items, the map checkbox, and in a playtest: holding tools, digging, planting, out-of-season seeds, watering, days passing, growing, harvesting, dying without water, the scythe, Next day |
| Character creator | `npm run test:creator` | Database → Features (icons, switches), turning the creator on copies its pictures, the set-up page (colour and picture lists, preview), the creator screen in a playtest (keys and clicks), the name screen (typing, Backspace, Enter, clicking letters), the player drawn with the chosen look, opening on a new game and with Open a screen |
| Pixel size | `npm run test:pixelsize` | Resizing (×2, ×3, ½), the New Project choices, new projects at 8, 16, 32, 48 and 64 (art sizes, tile sizes, badge, status bar, zoom, pixel editor presets, playtest canvas size), Database → System, and that older projects stay at 16 |
| Map tools | `npm run test:maptools` | Dragging maps in the Maps list, no map Eyedropper button, Select with real mouse drags (one layer, Shift for all, locked layers stay, events move along, Delete, Esc, arrow keys, undo), S key, the rulers, dragging and deleting events (with undo), the pixel editor's icons, the playtest 🔊 sound control and F8 |
| Several tilesets on a map | `npm run test:tilesetmix` | + Tileset and the palette tabs, the combined picture and copied settings, painting from the second tileset, rebuilding after a source grows, removing a tileset (with undo), a wider tileset changing the column count |
| Colour picker | `npm run test:colourpicker` | The square, hue and opacity bars with real mouse clicks, the R/G/B, A% and hex boxes, palette and eyedropper updating the picker, painting with the picked colour |
| Adding tiles | `npm run test:addtiles` | The Tileset panel ＋ button and Database button open the tileset with a new row, undo/redo of rows, importing tiles from a picture, saving a taller PNG, map tiles keeping their place, new tiles asking for a layer |
| Autosave | `npm run test:autosave` | Saves a few seconds after a change, waits while a dialog is open, the settings window and File menu item, turning it off, saving before a playtest, the Game saving options link |
| Help window | `npm run test:help` | The ? Help button, F1 menu item, the Tips tab, the User Guide with pictures, contents and search |
| Title & Credits | `npm run test:title` | The top-bar button and Scenes menu item open the window, its settings change the project, its buttons open the ending scenes and Database → Credits, Menus & screens keeps the same settings |
| Tile layers | `npm run test:tilelayers` | Auto layer on palette and right-click picks, mixed brushes split across layers, guessed layers for an imported tileset, asking before painting an unset tile, the Database Layer mode, older projects getting layers from the library |
| 2.5D (0.9.7) | `npm run test:view25` | Height mode tools, dragging shapes, undo, resize, the 2.5D view settings; in the game: tilted camera, cliffs, stairs, ledge jumps, talking on the lookout, debugger checks |
| Export | `npx electron test/export-main.js export-out` | Exports the sample to every platform |

On Linux without a screen, put `xvfb-run -a` in front and add `--no-sandbox --disable-gpu`, for example:

```
xvfb-run -a npx electron --no-sandbox --disable-gpu test/features-main.js features-out
```

The last argument is the folder for the screenshots. Output folders ending in `-out` are left out of the source zip.

`node tools/check-project.js` checks that every file the app needs is present; GitHub runs it first.

## Asset generators and the sample project

All the built-in art, music and the sample game are made by scripts in `tools/`, so they can be remade or changed in code. The results are committed, so you only run a generator when you change it.

| Script | Run it with | Makes |
| --- | --- | --- |
| `gen-library.js` + `gen-library-sprites.js` | `npm run gen-library` | The Asset Library: tilesets, characters, monsters, battle backgrounds, `library.json` and its credits |
| `gen-audio.js` | `npm run gen-audio` (needs ffmpeg with MP3); `node tools/gen-audio.js --only jump` remakes just the named sound effects | The preset music and sound effects |
| `gen-worldmaps.py` | `python3 tools/gen-worldmaps.py` | The three world map pictures and their `library.json` entries |
| `gen-movie.py` | `python3 tools/gen-movie.py` | The *Monster News* movie and the TV sprite |
| `gen-art-templates.py` | `python3 tools/gen-art-templates.py` | The tileset and sprite art templates |
| `gen-sample.js` | `node tools/gen-sample.js` | `templates/sample`, the sample game, copying art from the library |

`npm run gen-sample` remakes the library, then the sample, then the character creator pictures and feature icons (`tools/gen-creator.js`, also `npm run gen-creator`), which go into both, and the farming pictures (`tools/gen-farm.js`, `npm run gen-farm`, library only) the workbench (`tools/gen-craft.js`, `npm run gen-craft`) the rocks (`tools/gen-mine.js`, `npm run gen-mine`) the foraging spots (`tools/gen-forage.js`, `npm run gen-forage`) the cooking pot (`tools/gen-cook.js`, `npm run gen-cook`) and the player-fights icon (`tools/gen-fight.js`, `npm run gen-fight`); both add their credits to `library/library.json`. `pixel.js` (the Endesga 32 palette and drawing helpers) and `png.js` (a small PNG writer) are shared by the JavaScript generators.

Two things to keep in mind:

- `gen-library-sprites.js` rewrites `library.json`. It keeps picture entries added by other generators (such as the world maps) as long as their files exist.
- After changing the library's credits, regenerate `library/CREDITS.md` and `credits.csv` with `CR.fromLibraryMeta` from `src/shared/credits.js`. `npm run gen-library` does this itself; after `gen-worldmaps.py`, re-run `npm run gen-library` or call it by hand.

Everything in the library is original work, CC0, credited to Pocket-Designs with the status *Placeholder*.

## Building installers

Installers are made by electron-builder, configured in the `build` section of package.json. Their file names come from the package.json version.

| System | Command | Files in `dist/` |
| --- | --- | --- |
| Windows | `npm run dist:win` | `Pocket-Game-Maker-Setup-<version>.exe` (installer) and `Pocket-Game-Maker-Portable-<version>.exe` |
| macOS | `npm run dist:mac` (on a Mac) | `Pocket-Game-Maker-<version>-mac-<arch>.dmg` / `.zip`, Intel and Apple Silicon |
| Linux | `npm run dist:linux` | `Pocket-Game-Maker-<version>-linux-<arch>.AppImage` and `.deb` |

Windows installers can be built on Linux with `build/build-win.sh` (it needs wine64 and wine32 installed). Without signing certificates the builds are unsigned; on macOS, `build/adhoc-sign.js` gives the app a basic ad-hoc signature so it opens on Apple Silicon.

**On GitHub** (`.github/workflows/build.yml`):

- **Push to main or a pull request:** tests, then a build on all three systems. Nothing is kept.
- **Actions → Build → Run workflow:** the installers go to a draft release called *Test build N* on the Releases page. Only the newest 3 are kept.
- **Push a version tag** (`git tag v0.9.29 && git push origin v0.9.29`): the installers go to a draft release named after the tag. Check it, then click **Publish**.

Installers are never stored as Actions artifacts, so they don't use the account's Actions storage. Each run also deletes old artifacts. To sign builds, add the secrets listed at the top of the workflow: `WIN_CSC_LINK`, `WIN_CSC_KEY_PASSWORD`, `MAC_CSC_LINK`, `MAC_CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`.

## Where the version number is

The app's version is in **six places**. Places 1–4 must change for every release; 5 and 6 are only examples, worth updating. Everything else reads package.json.

| # | File | Where | Example | How to change it |
| --- | --- | --- | --- | --- |
| 1 | `package.json` | Line 4, `"version"` | `"version": "0.9.29"` | By hand, or `npm version 0.9.30 --no-git-tag-version` (also does #2) |
| 2 | `package-lock.json` | The first two `"version"` lines (top level and `packages[""]`) | `"version": "0.9.29"` | `npm install` after #1, or by hand. Leave the other `"version"` lines alone: they belong to dependencies |
| 3 | `src/editor/editor.js` | Line 44, the **Help → About** message | `Version 0.9.29 · © 2026 Pocket-Designs` | By hand (also update the year when it changes) |
| 4 | User Guide | The line under the title, in the User Guide doc and in `docs/USER-GUIDE.md` | `Version 0.9.29 · date · author` | By hand, and update the date |
| 5 | `README.md` | The example tag under "Building on GitHub" | `git tag v0.9.29` | Optional: it is only an example |
| 6 | `.github/workflows/build.yml` | Line 8, a comment with the example tag | `git tag v0.9.29` | Optional: it is only an example |

This guide's own version line (at the top) and the User Guide's (`docs/USER-GUIDE.md`) are worth updating too.

**What reads the version for you:**

- **Installer file names**, through `${version}` in package.json's `build` section (for example `Pocket-Game-Maker-Setup-0.9.29.exe`).
- **The GitHub release:** a tag release is named after the tag (`v0.9.29`), and a test build's title shows `v` + package.json's version.
- **The app at run time:** Electron's `app.getVersion()` returns package.json's version (nothing uses it yet; the About box has its own copy, place 3).

**Version numbers that are not the app's version** (don't change these for a release):

| Name | Where | Value | Meaning |
| --- | --- | --- | --- |
| `formatVersion` | `project.json` in each game project (written by `main.js` and `tools/gen-sample.js`) | 1 | The project file format. Raise it only when old projects need converting |
| Asset Library `version` | `library/library.json` (from `tools/gen-library-sprites.js`; `main.js` defaults to 1) | 1 | The library format |
| Game version | Each game's Export window (`src/editor/export.js` default, used by `lib/exporter.js`) | 1.0.0 | The version of a game someone exports, not of Pocket-Game-Maker |
| Node.js | package.json `engines` and `NODE_VERSION` in build.yml | 24 | The Node.js the build uses |
| Electron / electron-builder | package.json `devDependencies` | ^44.9.3 / ^26.15.3 | Tool versions |

Test comments such as "Electron test for 0.9.6" in `test/features-main.js`, `test/view25-main.js` and `test/engine.test.js` record when a test was added; leave them.

## Release checklist

A release is a version bump, a full test run, a tag push and a check of the draft release.

- [ ] Bump the version in places 1–4 (see [Where the version number is](#where-the-version-number-is)), and 5–6 if you like
- [ ] Update the README, the User Guide and this guide for anything new (the docs and the `.md` copies in `docs/`)
- [ ] `npm test` passes
- [ ] Every Electron test passes and its screenshots look right (smoke, editing, home, character creator, farming, crafting, mining, foraging, cooking, player fights, debugger, pixel editor, pixel size, cut scenes, features, 2.5D, export)
- [ ] If a generator changed, re-run it and commit what it made
- [ ] Commit, push to main and check the GitHub build is green on all three systems
- [ ] Tag and push: `git tag v0.9.29 && git push origin v0.9.29`
- [ ] Open the draft release, try the installers, then click **Publish**

To try installers before tagging, use **Actions → Build → Run workflow** and download them from the *Test build N* draft.

## Adding features

Most features touch the same handful of files. Each recipe lists them in the order to work through them, using a 0.9.6 feature as the example.

**A new event command** (example: `saveGame`, *Save the game (save point)*)

1. `src/editor/events.js`: add an entry to `COMMANDS` with `label`, `make()` (the new command's default fields), `form(c)` (its fields, built with `field` and `row`) and `sum(c)` (the one-line summary in the command list).
2. `src/runtime/game.js`: add a `case` for it in the command switch inside `exec`. Throw `new Abort()` to stop the event.
3. `src/runtime/debugger.js`: add its name to the command names, and a `case` in the event check if it can be set up wrongly (for example, an empty list).
4. A test: an assertion in `test/engine.test.js`, or a step in an Electron test.

**A new quick event** (example: `savepoint`)

1. `src/editor/quickevents.js`: add it to the types list (`label`, `icon`, `blurb`), its defaults, and its form branch. If it has no sprite to copy in, add it to the list that skips `ensureSprites`.
2. `src/shared/quick.js`: add a branch to `build()` that turns the settings into event pages and commands. It is shared, so the editor and the tests use the same code.
3. Test `Quick.build` in `test/engine.test.js`.

**A new Database tab** (example: `worldmap`, *World map*)

1. `src/shared/gameconfig.js`: give its settings defaults in `withDefaults`, so old projects get them too.
2. `src/editor/database.js`: add `[id, 'Name']` to `TABS` and write a `tab_<id>(layout)` method. Use `UI.field`, `UI.section` and the pickers in `src/editor/ui.js`.
3. `main.js`: add it to the **Database** menu in `buildMenu`.
4. `src/editor/editor.css`: any styles it needs.

**A new in-game screen** (example: `worldmap.js`)

1. Create `src/runtime/<name>.js` that adds one global object (`WorldMap.open(G)`), using `RUI.choose` and `RUI.message` from `src/runtime/ui.js`.
2. Add a `<script>` for it in `src/runtime/play.html`, before `game.js`.
3. Add it to `RUNTIME_FILES` in `lib/exporter.js`, or exported games won't have it.
4. Open it from `Menus.open()` in `src/runtime/menus.js`. If it belongs in the menu, add an entry to `MAIN_ITEMS` in `gameconfig.js`; to open it from events, add it to the `openScreen` command's options.
5. Styles go in `src/runtime/play.css`.

**A new editor window** (example: `scenes-editor.js`)

1. Create `src/editor/<name>.js` with a global object and an `open()` that calls `UI.modal`.
2. Add a `<script>` in `src/editor/index.html`, and a toolbar button with `data-act` if it needs one.
3. Handle the action in `App.action` in `src/editor/editor.js`, and add a menu item in `main.js` that sends the same action.

**Good habits:** keep `withDefaults` as the one place defaults live; new files under `src/` are packaged automatically; run `node --check` on a changed file before running the tests.
