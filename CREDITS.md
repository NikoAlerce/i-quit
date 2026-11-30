# Credits

Third-party material shipped in this scene keeps its own licence. Everything not listed here was made for this game
by the scripts in `tools/`.

## The Boss (`assets/models/boss.glb`)

- **"Free Pack - Human Skeleton"** by PolyOne Studio (https://sketchfab.com/polyone), licensed under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  Source: https://sketchfab.com/3d-models/free-pack-human-skeleton-950d0a46531f492ab8715777e312a5bf
  Changes: only the neck, forearms and hands are used; resized, rigged and light-baked by
  `tools/blender/build_boss.py`.
- **"Skull"** by Diego Luján García (https://sketchfab.com/diegoluga), licensed under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  Source: https://sketchfab.com/3d-models/skull-9118b734cc904d2db5b967a2c1b409f7
  Changes: split into cranium and jaw (the lower teeth with the jaw), thinned from 97,010 to about 25,000 triangles,
  resized, its colour brought to ivory, rigged and light-baked by the same script. This is the Boss's head.
- **"Eyeball - Photorealistic"** by TrentPierce (https://sketchfab.com/TrentPierce), licensed under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  Source: https://sketchfab.com/3d-models/eyeball-photorealistic-5c4565daf20e488fad8e0e4335c5c60a
  Changes: the eyeball and iris only (the clear cornea left out), re-oriented, sized to the skull's orbits, thinned to
  about 5,000 triangles an eye, the sclera's veins deepened and its white darkened, the iris turned to ice blue with a
  painted glint, rigged to look around by the same script. These are the Boss's eyes.
- **"Man Black Business Suit"** by Style3D CG (https://sketchfab.com/Style3DMeta), licensed under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  Source: https://sketchfab.com/3d-models/man-black-business-suit-7a669a06fb954d459985ccaa98672177
  Changes: jacket, waistcoat, shirt and tie only; thinned from 663,736 to about 33,000 triangles, refitted, skinned,
  re-shaded (pinstripe and twill drawn by code) and light-baked by the same script.
- **Animation clips** from **Mixamo** (Adobe, https://www.mixamo.com): the clips `idle`, `typing`, `slam`, `sweep`,
  `chop`, `eyes`, `hit`, `death`, `taunt` and `roar` are retargeted from Mixamo animations ("Standing Idle", "Typing",
  "Sword And Shield Attack", "Sword And Shield Slash", "Sword And Shield Attack (4)", "Standing 2H Magic Area
  Attack 02", "Standing React Large From Front", "Standing React Death Backward", "Being Cocky", "Yelling"; see
  `tools/blender/export_boss.sh`). Used under Adobe's Mixamo terms, not an open-source licence; the source files are not
  in this repository. The clips `lean`, `breath` and `cigar` are keyed by hand in `build_boss.py`.

## Music (`assets/sounds/music-*.ogg`)

- **Modest Mussorgsky, "Night on Bald Mountain"** (in Rimsky-Korsakov's orchestration; both long in the public
  domain), an orchestral recording published as **public domain** on Wikimedia Commons, credited there to Musopen:
  https://commons.wikimedia.org/wiki/File:Modest_Mussorgsky_-_night_on_bald_mountain.ogg
  Changes: three stretches cut, faded and levelled by `tools/make_music.sh`.

## Sound effects (`assets/sounds/fight-*.ogg`)

Cut and layered by `tools/make_fight_sfx.sh` from these recordings on Freesound, every one dedicated to the public
domain (CC0, checked on each sound's own page on 28 Nov 2026), so no credit is required; they are named here anyway:

- "thump_thud_slam_fist_heavy.wav" by bouncyballblue: https://freesound.org/people/bouncyballblue/sounds/529396/
- "DSGNImpt_Deep Cinematic Impact 3_ZAZZ" by zazz.sound.design: https://freesound.org/people/zazz.sound.design/sounds/754422/
- "Flamethrower_Weapon_Long_Bursts.wav" by AslakHostaker: https://freesound.org/people/AslakHostaker/sounds/395039/
- "Fire -massive no cracking.wav" by Aegersum: https://freesound.org/people/Aegersum/sounds/387924/
- "Dragon Roar.wav" by Dreeme: https://freesound.org/people/Dreeme/sounds/546391/
- "FX - Swoosh - Low Pitch" by bolkmar: https://freesound.org/people/bolkmar/sounds/475135/
- "BODY FALL - V HVY - DIRT" by leonelmail: https://freesound.org/people/leonelmail/sounds/504626/
- "Thud / Falling on wooden floor / Snapping, breaking neck" by Breviceps: https://freesound.org/people/Breviceps/sounds/447922/
- "Bone Crack (1)" by johnfolker: https://freesound.org/people/johnfolker/sounds/269025/
- "Wood_Bones_Break_Slow_Juicy - 02.ogg" by LamaMakesMusic: https://freesound.org/people/LamaMakesMusic/sounds/403646/
- "BodyHit1.wav" by Shakedown_M: https://freesound.org/people/Shakedown_M/sounds/685204/
- "Punch Land Medium 2" by CJspellsfish: https://freesound.org/people/CJspellsfish/sounds/686320/
- "Elevator Ding" by collierhs_colinlib: https://freesound.org/people/collierhs_colinlib/sounds/588718/
- "Foley_Object_Clock_Old_Tick_Sequence_Stereo" by Nox_Sound: https://freesound.org/people/Nox_Sound/sounds/790019/
- "Heartbeat Loop 73/146 BPM.wav" by 8bitmyketison: https://freesound.org/people/8bitmyketison/sounds/701100/
- "Glass Smash" by dwswords: https://freesound.org/people/dwswords/sounds/848312/
- "Lightbulb Break 3.wav" by jc.sg: https://freesound.org/people/jc.sg/sounds/565638/
- "Crumpling Paper" by aldenroth2: https://freesound.org/people/aldenroth2/sounds/272015/
- "R29-03-Long Rumble for Earthquake or Explosion.wav" by craigsmith: https://freesound.org/people/craigsmith/sounds/483287/
- "R05-02-Gong Hit.wav" by craigsmith: https://freesound.org/people/craigsmith/sounds/486240/
- "Sound Design Elements Impact SFX PS 001" by AudioPapkin: https://freesound.org/people/AudioPapkin/sounds/749465/
- "FireExtinguisher.wav" by Planet-Leader: https://freesound.org/people/Planet-Leader/sounds/155516/
- "Table Slam.wav" by KenRT: https://freesound.org/people/KenRT/sounds/364835/
- "Wooden Ship Break" by Kodack: https://freesound.org/people/Kodack/sounds/257752/
- A footstep from "100 CC0 SFX #2" by rubberduck: https://opengameart.org/content/100-cc0-sfx-2 (CC0).

The main blows come from ten sounds chosen by ear on **Pixabay** (https://pixabay.com/sound-effects/), used under
the [Pixabay Content License](https://pixabay.com/service/license-summary/) (free to use, no attribution required; it
is NOT an open-source licence and the files may not be redistributed on their own: they are part of this game only):

- "Flame thrower" by dennish18 (Pixabay id 128555): `fight-fire.ogg`
- "Swish Swoosh Woosh SFX 27" by StereoGenic Studio (id 357164): `fight-whoosh.ogg`
- "Explosion FX" by SoundReality (id 343683): `fight-burst.ogg`, `fight-boom.ogg`
- "Bone breaking effect" by DRAGON-STUDIO (id 393836): `fight-crack.ogg`
- "hugecrack" by freesound_community (id 86690): `fight-pow.ogg`
- "umph" by freesound_community (id 47201): `fight-hurt.ogg`
- "Hard heavy impact" by DRAGON-STUDIO (id 515256): `fight-slam.ogg`, `fight-boom.ogg`, `fight-pow.ogg`, `fight-hurt.ogg`
- "Car crash sound effect" by DRAGON-STUDIO (id 376874): `fight-crash.ogg`
- "rolling cart 002" by freesound_community (id 86702): `fight-roll.ogg`
- "laser weld" by freesound_community (id 103309): `fight-laser.ogg`

The Freesound recordings above remain in the other cues (roar, smoke, tick, heart, win, fired, ding, rumble, glass,
paper, gong).

`fight-laugh.ogg` is the Boss's spoken laugh (below).

## The voices (`assets/sounds/voice-*.ogg`)

- The lines were written for this game and spoken by Google's Gemini speech models (generative AI). The Boss is the
  prebuilt voice "Algenib", then lowered, doubled an octave down and roughened by `tools/make_voice.py`; the player
  (`voice-you-*.ogg`) is the prebuilt voice "Puck", only levelled. No recording of a person was used.

## The interface lettering (`assets/ui/type-*.png`)

- **Libre Baskerville** (Bold) by Impallari Type, licensed under the
  [SIL Open Font License 1.1](https://openfontlicense.org) (https://github.com/impallari/Libre-Baskerville).
  Only its outlines, advance widths and kerning are used, to render the cast-letter atlases with `tools/ui2_art.py`;
  the font file itself is not shipped.

## Original work

- The office set (`assets/models/set-*.glb`): desk, lamp, telephone, ashtray and cigar, pen, nameplate, mug, papers,
  elevator and window, modelled, shaded and light-baked by `tools/blender/build_set.py` with no outside models or
  textures.
- The banknotes and coins of the ending (`assets/textures/bill*.png`, `coin.png`): an original design drawn by code in
  `tools/make_bill.py`; not a reproduction of any real currency.
- The cover art (`images/scene-thumbnail.png`): the Boss's own model relit and rendered in Blender by
  `tools/blender/build_poster.py`.
- The Boss's eye fire (flames inside his model, `assets/textures/eyefire-atlas.png`), breath of fire, smoke, sparks, warnings and marks on the desk (`assets/textures/fire-sheet.png`,
  `assets/textures/fx-*.png`) and the night window (`assets/textures/night-*`), drawn by code in `tools/make_*.py` and
  `tools/build-fx.py`.
- (The first sound effects were synthesised by `tools/make_fight_sounds.py`; none of its sounds are in the game any more, see
  "Sound effects" above.)
- The interface pieces (`assets/ui/*.png`: life bar, clock, hearts, sigils, smoke, damage overlays), rendered by
  `tools/ui2_art.py` and `tools/blender/ui2_*.py`.

## Not shipped: `design/`

`design/` holds work captures and previews; it is not part of the scene (`.dclignore` excludes it). Some of these
pictures are screenshots of the Decentraland Explorer (its interface and the player's avatar), and the early preview
renders of the Boss made by `tools/blender/build_boss.py` (for example `design/boss-real.png`) show office props from
a Sketchfab model library whose individual authors and licences are not recorded here: **UNVERIFIED**.
