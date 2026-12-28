# Pocket-Game-Maker file tree

Version 0.9.16 · 28 December 2026 · Pocket-Designs

Every file and folder in the source, with what it's for. Folders full of pictures, music and sounds are shown as one line with how many files they hold. `node_modules/` (made by `npm install`) and `dist/` (made when building installers) aren't part of the source and aren't shown.

```
pocket-game-maker/
├── .github/
│   └── workflows/
│       └── build.yml                # GitHub build: tests, installers for Windows, macOS and Linux, draft releases
├── build/                           # Icons and build helpers for the installers
│   ├── adhoc-sign.js                # macOS ad-hoc signing after packaging
│   ├── build-win.sh                 # Build the Windows installer on Linux (needs Wine)
│   ├── icon-1024.png
│   ├── icon-source.png
│   ├── icon.ico
│   └── icon.png
├── docs/                            # The guides
│   ├── images/
│   │   └── user-guide/  (27 files)  # Pictures used in the User Guide
│   ├── DEVELOPER-GUIDE.md           # Developer Guide: changing Pocket-Game-Maker itself
│   ├── FILE-TREE.md                 # This file
│   └── USER-GUIDE.md                # User Guide: making games with Pocket-Game-Maker
├── lib/
│   └── exporter.js                  # Exports games: web, Windows, macOS, Linux, Android, store scripts
├── library/                         # The built-in Asset Library (original pixel art, music and sounds, CC0)
│   ├── battlebacks/  (6 files)
│   ├── characters/  (36 files)
│   ├── decorations/  (12 files)
│   ├── monsters/  (32 files)
│   ├── movies/  (1 file)
│   ├── music/  (10 files)
│   ├── pictures/  (5 files)
│   ├── sounds/  (20 files)
│   ├── tilesets/  (8 files)
│   ├── audio-meta.json              # Music and sound descriptions (from tools/gen-audio.js)
│   ├── credits.csv                  # Library credits as a spreadsheet (generated)
│   ├── CREDITS.md                   # Library credits (generated)
│   ├── library.json                 # List of every library asset with its credits
│   ├── LICENSE.txt                  # The library's CC0 licence
│   └── README.txt                   # What's in the library
├── src/                             # The app's source code
│   ├── editor/                      # The editor window
│   │   ├── autosave.js              # Autosave of the project while you build
│   │   ├── database.js              # Database window (monsters, moves, items, menus, world map…)
│   │   ├── editor.css               # Editor styles
│   │   ├── editor.js                # App: projects, toolbar actions, inspector, playtest
│   │   ├── events.js                # Event editor and event commands
│   │   ├── export.js                # Export window
│   │   ├── help.js                  # Help window: tips and the User Guide
│   │   ├── heights-panel.js         # Height mode (2.5D) and the 2.5D view settings
│   │   ├── icon.png                 # App icon (by MJO-Art)
│   │   ├── importer.js              # Import window
│   │   ├── index.html               # Editor page and toolbar
│   │   ├── layers-panel.js          # Layers panel
│   │   ├── library.js               # Asset Library window
│   │   ├── mapeditor.js             # Map canvas, tileset palette, painting, undo
│   │   ├── pixel-editor.js          # Pixel editor with layers
│   │   ├── quickevents.js           # Quick events (chests, signs, NPCs, exits, cut scenes, save points…)
│   │   ├── scenes-editor.js         # Opening & Ending Scenes window
│   │   ├── tile-layers.js           # Which layer each tile goes on: guesses, asking, Auto layer
│   │   ├── tileset-mix.js           # Several tilesets on one map (combined tilesets)
│   │   └── ui.js                    # UI toolkit: fields, modals, pickers
│   ├── runtime/                     # The game engine (playtests and exported games)
│   │   ├── audio.js                 # Music and sound playback
│   │   ├── battleScene.js           # Battle screen
│   │   ├── debugger.js              # Playtest debugger (F9, F10); not in exported games
│   │   ├── game.js                  # G: maps, movement, events, commands, saving, title screen
│   │   ├── home.js                  # Decorating and the wardrobe
│   │   ├── menus.js                 # In-game menus: party, bag, save, options
│   │   ├── play.css                 # Game styles
│   │   ├── play.html                # Game page
│   │   ├── scenes.js                # Opening, new-game and ending scenes
│   │   ├── shop.js                  # Shops
│   │   ├── touch.js                 # On-screen controls for touch screens
│   │   ├── ui.js                    # Game UI: messages, menus, input
│   │   ├── view25.js                # 2.5D drawing: raised ground, cliffs, shadows, tilted camera
│   │   ├── web-api.js               # window.api for web exports (browser storage)
│   │   └── worldmap.js              # World map and fast travel
│   └── shared/                      # Code used by the editor, the game and the tests
│       ├── audio.js                 # Music and sound slots
│       ├── battle.js                # Battle engine
│       ├── core.js                  # Stats, growth, experience, evolution, capture
│       ├── credits.js               # Asset credits lists
│       ├── gameconfig.js            # Database defaults (withDefaults)
│       ├── heights.js               # 2.5D height levels, stairs, ledges, shapes
│       ├── layers.js                # Map layers and collision
│       ├── quick.js                 # Quick event builders
│       └── tiles.js                 # Tile drawing, autotiles, animation
├── templates/                       # Starting files for new projects
│   ├── art-templates/  (26 files)   # Art templates (Help → Art Templates)
│   └── sample/                      # The sample game (made by tools/gen-sample.js)
│       ├── assets/  (98 files)
│       ├── data/
│       │   ├── maps/                # Starter Town, Route 1, Lakeside, Your Room, Hilltop Trail
│       │   │   ├── map001.json
│       │   │   ├── map002.json
│       │   │   ├── map003.json
│       │   │   ├── map004.json
│       │   │   └── map005.json
│       │   ├── credits.json
│       │   ├── items.json
│       │   ├── mapinfos.json
│       │   ├── monsters.json
│       │   ├── moves.json
│       │   ├── system.json
│       │   ├── tilesets.json
│       │   └── types.json
│       ├── CREDITS.md
│       └── project.json
├── test/                            # Tests
│   ├── addtiles-main.js             # Electron: adding tiles to a tileset
│   ├── autosave-main.js             # Electron: autosave
│   ├── colourpicker-main.js         # Electron: pixel editor colour picker
│   ├── cutscene-main.js             # Electron: cut scenes and movies
│   ├── debugger-main.js             # Electron: playtest debugger
│   ├── editing-main.js              # Electron: map editing
│   ├── engine.test.js               # Engine tests (npm test)
│   ├── export-main.js               # Electron: exports the sample to every platform
│   ├── exporter.test.js             # Exporter tests (npm test)
│   ├── features-main.js             # Electron: 0.9.6 features (scenes, saving, pockets, world map)
│   ├── help-main.js                 # Electron: Help window
│   ├── history-main.js              # Electron: Undo / Redo buttons
│   ├── home-main.js                 # Electron: decorating and wardrobe
│   ├── maptools-main.js             # Electron: map Eyedropper, Select, dragging maps
│   ├── pixel-editor-main.js         # Electron: pixel editor
│   ├── smoke-main.js                # Electron: opens the editor and plays the sample
│   ├── tilelayers-main.js           # Electron: tile layers and Auto layer
│   ├── tilesetmix-main.js           # Electron: several tilesets on one map
│   ├── title-main.js                # Electron: Title & Credits window
│   └── view25-main.js               # Electron: 2.5D
├── tools/                           # Generators and checks
│   ├── check-project.js             # Checks every needed file is present (run first on GitHub)
│   ├── gen-art-templates.py         # The art templates
│   ├── gen-audio.js                 # Preset music and sound effects
│   ├── gen-library-sprites.js       # Asset Library sprites, credits and library.json
│   ├── gen-library.js               # Asset Library tilesets
│   ├── gen-movie.py                 # The Monster News movie
│   ├── gen-sample.js                # The sample game
│   ├── gen-worldmaps.py             # The three world map pictures
│   ├── pixel.js                     # Palette and drawing helpers
│   └── png.js                       # Small PNG writer
├── .gitignore                       # Files Git ignores (node_modules, dist, smoke-out)
├── .nvmrc                           # Node.js version for nvm (24)
├── LICENSE                          # MIT Licence, plus the icon artwork notice
├── main.js                          # Electron main process: windows, menus, files, saves, playtest, export
├── package-lock.json                # Exact dependency versions (for npm ci)
├── package.json                     # App name, version, scripts, electron-builder settings
├── preload.js                       # The safe bridge (window.api) between pages and main.js
├── README.md                        # Overview, features, building, code layout, asset library
└── THIRD-PARTY-NOTICES.md           # Licences of bundled third-party components
```

See the [Developer Guide](DEVELOPER-GUIDE.md) for how these parts fit together.
