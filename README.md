# I QUIT!

A single-player boss fight for Decentraland (SDK7), made for the game jam **Game Over: Final Boss** (24-30 Nov 2026).

You are a tiny employee standing on a giant office desk at night. You came to quit. Behind the desk sits the Boss, a
skeleton in a business suit with fire in his eyes, and he will not let you leave before midnight. Survive his blows
(fists slammed on the desk, a backhand sweep, a burning gaze, a breath of fire, a wall of cigar smoke) and hit back when
he gives you a chance, through three phases, before the clock reaches 12:00. When he falls, the elevator at the far end
opens.

## Controls

- **W A S D**: move
- **Space**: jump (over the breath of fire)
- **Click**: hit (the Boss to start the fight, his fists when they are stuck in the desk, his skull when it is down)

The fight starts when you click the Boss, or by itself after a while on the desk. You have three hearts; losing them
all, or reaching midnight, starts the fight again.

## Run it locally

Needs Node.js and npm.

```
npm install
npm run start
```

`npm run start` builds the scene and opens a local preview. `npm run build` only builds it (to `bin/`, which is not
tracked).

## Code

- `src/index.ts`: entry point (`setupOffice`, `setupBossFight`, `setupFightUi`)
- `src/office.ts`: the set, the Boss's model and its lighting (baked light shown as emissive; black sky)
- `src/bossFight.ts`: the fight itself (attacks, phases, hits, hearts, the clock, the ending)
- `src/bossFx.ts`, `src/fightFx.ts`: fire, smoke, sparks, marks on the desk and the sounds
- `src/fightCam.ts`: the fight's short cinematic camera shots
- `src/fightUi.tsx`, `src/ui/`: the interface (his life, your hearts, the clock, the lettering)
- `src/budget.ts`, `src/device.ts`: keep particles and lights within the mobile app's limits

## How the assets are made

Every asset in `assets/` is built by a script in `tools/`. The third-party source files they read (the skeleton, the
suit, the animation clips, the font) are not in this repository: the scripts expect them under `art-src/` (ignored by
git) or in the environment variables noted at the top of each script.

- `assets/models/boss.glb`: `sh tools/blender/export_boss.sh` (Blender 4.5; runs `tools/blender/build_boss.py`)
- `assets/models/set-*.glb`: `blender --background --python tools/blender/build_set.py`
- `assets/textures/fire-sheet.png`, `fx-*.png`, `night-*`: `python -I tools/make_fire.py`, `make_flame_jet.py`,
  `make_fx_sheets.py`, `make_fight_fx.py`, `make_smoke.py`, `make_night_window.py`, `build-fx.py`
- `assets/sounds/fight-*.ogg`: `sh tools/make_fight_sfx.sh` (cut from CC0 recordings; needs ffmpeg);
  `assets/sounds/music-*.ogg`: `sh tools/make_music.sh`; `assets/sounds/voice-*.ogg`: `python -I tools/make_voice.py`
  (needs a Gemini API key in `GEMINI_API_KEY`)
- `assets/textures/fire-sheet-1..3.png`: `python -I tools/make_fire_sizes.py`
- `assets/textures/fx-flow*.png`, `fx-curtain.png`, `fx-firering.png`, `fx-beam.png`, `fx-groove.png`, `fx-warn.png`,
  `fx-closer.png`, `fx-pool.png`, `fx-impact.png`, `fx-shock.png` (the fire, beams and marks of the fight):
  `python -I tools/make_vfx.py` (run after `make_fight_fx.py`, it repaints some of the same files)
- `assets/models/fx-stub.glb`, `assets/textures/fx-coal*.png` (the burning stub of his cigar):
  `blender --background --python tools/blender/build_stub.py`
- `assets/models/fx-elevator-cab.glb`, `fx-elevator-door.glb` (the elevator opened at the end):
  `blender --background --python tools/blender/build_elevator.py`
- `src/bossSockets.ts` (where his eyes are in every clip, for the effects that come out of them):
  `node tools/boss-sockets.mjs`, again after every new export of `boss.glb`
- `assets/ui/*.png` and `src/ui/atlas.ts`: `python -I tools/ui2_art.py glyphs bar hearts clock sigils meta`, which runs
  the Blender scripts `tools/blender/ui2_*.py` (needs Libre Baskerville Bold: set `UI2_FONT` to its .ttf)

Set `BLENDER` to the Blender executable if `blender` is not on the PATH. The Python scripts need numpy, Pillow, and
for some of them scipy, OpenCV and fontTools. `design/` holds captures and previews made along the way.

## Licence and credits

The code and everything made for this game are under the [MIT License](LICENSE). Third-party models, recordings,
music and animations keep their own licences: they are listed in [CREDITS.md](CREDITS.md).
