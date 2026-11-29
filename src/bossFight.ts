// The fight with the Boss: one fight for everyone in the scene (src/fightNet.ts says how it is shared).
//
// You came to quit. Click him to hand in your notice and he will not let you leave before midnight. Nine blows win,
// three in each of three phases. You never hit him freely.
//
// ── The loop: survive and provoke, then punish a short earned window ──
//   1  He runs a fixed chain of attacks per phase; every one is aimed, telegraphed (his pose and a mark on the desk)
//      and dodged by moving or jumping. Nothing dodges for the player: a player who does nothing is hit by every
//      attack that passes over them (no knock-back, nothing steered away from a player just hurt). What runs, rolls
//      or sweeps along the desk is cleared only by a jump timed within DODGE_WINDOW (0.3 s in all) of the right moment
//      (hazards.ts clearHeight); a pound's fist and a stub landing at your feet are not jumped: step away. The fight
//      is fought inside a glowing line (FRONT_Z, SIDE_X) that keeps everybody within his reach.
//   2  His RAGE gauge (under his life in the HUD; and the fire in his eyes, from an iris to the full blaze) fills only
//      when players beat him with timing or position: his cold stub thrown back into his face, his fist baited down
//      onto something burning, a whole chain with nobody hurt. It drains when he hurts somebody.
//   3  Full, he throws a TANTRUM (clip `tantrum`): pounds the desk (shockwaves to jump), roars, then collapses, his
//      skull held low over the desk between his forearms for a few seconds, panting.
//   4  Only then can he be hurt: up from the desk onto a forearm (2.5 m), then onto the skull (about 2.2 m more) with
//      jumps (raised while his skull is down, JUMP_CLIMB; JUMP_FIGHT otherwise), and land ON TOP of it: the stomp.
//      The stomp bounces you straight up. On the way his right
//      forearm twitches and embers fall off his fire. One stomp per tantrum.
//   5  Stomped: he reels, throws you off, the chain resumes (the gauge a third full); three stomps and he rages into
//      the next phase. Not stomped in time: he gets up, mocks you, and the gauge starts again a third full.
// Checked against three questions. Can a first-time player see why the head came down and what to do? The gauge
// fills on screen with a flinch and a growl each time; the tantrum is named; the skull comes down in front of
// everybody with a hint and a prompt; his forearms beside it are the obvious steps. Can a skilled player be faster?
// The ember goes back at once, baits are set up on purpose, the skull is reached from the desk with a double jump
// instead of the forearm. Can it fail? Miss the ember, get hurt (the gauge drains), fall off a forearm, take the twitch
// or an ember, run out the window: he rises and mocks you; and midnight ends the run.
//
// ── His moves (src/hazards.ts holds what they leave on the desk) ──
//   FLICK   (clip flick) he takes his cigar, draws on it and flicks its stubs at the desk, rings where they fall (one
//           at each player's feet). One is COLD (white-blue): it lies there a few seconds. A click by it picks it up
//           (it burns blue over your head); a reticle follows the mouse; a click throws it along your aim, with an
//           arc and a travel time. Only a stub that strikes his skull counts (rage); a miss burns out and he laughs.
//   ROLL    a rack of his pens (assets/models/roll-pen.glb) rolls in from one side edge of the desk, one in each lane
//           across the arena's depth (the lanes light up at that edge first): jump them. More racks, faster, later.
//           The first roll after the lesson is his mug instead (clip swatMug): swatted off its place at you (it is
//           too tall to jump: step out of its way), it stops 3 m past you and stays, the cover from his breath.
//   SLAM    a POUND (clips `poundP` / `poundN`: one fist, a long wind-up): he turns and leans to a player, holds still
//           the last AIM_LOCK seconds, the fist lands on the red mark and a shockwave ring rolls out: jump it. From
//           phase 2 he FEINTS first (the fist stops short and hangs: an early jump lands as the real one comes).
//   STAMP   (phase 2 on) the same pound without the ring: the spot it lands on burns a while (floor taken away).
//           A pound brought down on fire with nobody under it burns his own fist (bait: rage). A player beyond his
//           reach (a corner of the arena) gets a short shockwave out of the fist instead.
//   SWEEP   (phase 2 on) his forearm dragged flat across the desk (clips scytheL / scytheR); he slides nearer or back
//           so that it runs over the player he is after: jump it as it reaches you. Left then right.
//   EYES    (phase 3, during the rolls) two beams from his eye sockets meet on the desk at a point that runs after a
//           player, burning a groove behind it (src/eyeFx.ts).
//   BREATH  (phase 3) a thick blast of fire swept across the desk: a jump does not clear it; hide in the shadow of the
//           telephone, the mug or the lamp's foot (shown green on the desk). A cover that took the blast burns, and
//           is no shelter next time.
//   SMOKE   (phase 3) he takes his cigar and blows a wall of smoke down the desk: get to the gap.
//   Between chains he gloats if he hurt somebody (taunt), leans in and laughs, and once (phase 2) reaches past you
//   and moves the clock on half a minute. He talks (src/voice.ts).
//
// ── Phases ──
//   1  FLICK, ROLL, SLAM. Slow, long tells.
//   2  rage (roar); the lamp flickers and dies, papers burn (less floor, lit by his fire); the clock theft.
//      FLICK, ROLL x2, STAMP, STAMP, SLAM (feint, 2 rings), SWEEP L, SWEEP R.
//   3  rage; the desk's edges burn, his eye-fire turns white-blue, the telephone rings (answer it: a heart back).
//      FLICK, ROLL x3 + EYES, STAMP, STAMP, SLAM (feint, 3 rings), SWEEP R, SWEEP L, BREATH (cover), SMOKE.
// The ninth stomp: the death cinematic and the elevator.
//
// Hearts are each player's own: three, one back at each phase change; hurt, nothing hurts you for MERCY (1 s; a blue
// pool of light blinks at your feet), and nothing else changes: you keep your place and the controls. A player with
// none is FIRED: down on the desk, out of the fight, until a teammate reaches them (back with one heart). With nobody
// left standing, or at midnight (five minutes of fighting), the fight starts again at once. More players: more embers
// in a volley, shorter windows; never more than nine blows. With two or more, a gold PIN ring appears by his head in
// the tantrum: a player standing on it holds his head down up to PIN_HOLD seconds longer while another climbs.
// The scene films the fight (src/fightCam.ts): a wide shot holding the desk and his skull, directed shots for the
// moments that matter.
//
// He is a model whose bones the scene cannot read: every place below is read from assets/models/boss.glb itself by
// `node tools/boss-bones.mjs <clip>` (forward kinematics over the clip's keys) and written in the pivot's own metres:
// x across (+ is his left, the player's right), y up from the desk's top, z toward him (the player is at negative z).
// The whole Boss hangs from a pivot on the desk's height 13 m behind its middle: turning it aims a blow, sliding it
// moves him toward the player, tipping it lunges him over the desk.
//
// ── What the HUD reads (src/ui/drive.ts reads `Fight`; fields are only ever added, never renamed) ──
//   state        'wait' (typing, waiting for your notice) | 'intro' | 'idle' | 'windup' (a move is coming) |
//                'strike' (it landed) | 'rest' (his skull is down: stomp it) | 'lean' (he gloats) | 'stagger' (he reels) |
//                'down' (unused now) | 'rise' (a phase's rage) | 'dying' | 'won' | 'fired'
//   phase 1..3, hp / maxHp (9 blows), hearts, clock (seconds to midnight), banner + bannerLeft (his words),
//   hurtFlash (seconds of red after you are hit), stagger (unused now, 0)
//   maxHearts    3
//   staggerMax   3 (unused now)
//   hint         a short instruction for right now ('' = none), hintLeft its seconds
//   move         the move he is making: '' | 'roll' | 'slam' | 'stamp' | 'flick' | 'sweep' | 'eyes' | 'breath' |
//                'smoke' | 'lean' | 'taunt' | 'clock' | 'reel' | 'tantrum' (pounding, then his skull down) | 'rage'
//                (a phase change) | 'rise' (he gets up unstomped)
//   warn         0..1, how close the current move is to landing (1 = now); 0 when nothing is coming
//   vulnerable   '' | 'skull' (his skull is down in a tantrum: stomp it) | 'ember' (send the cold ember back)
//   windowLeft / windowMax   seconds left of that chance, and its length (for a draining bar)
//   hitFlash     seconds of a white flash: a blow landed
//   shake        0..1, how hard the screen should shake (decays by itself)
//   hits         blows landed on him this run (counts up; 9 wins), lastHit: the kind of the last one ('stomp')
//   elapsed      seconds of fighting this run
//   round        how many chains of moves he has made this run
//   runs, wins   attempts and victories this session; best: the fastest win this session in seconds (0 = none)
//   cinematic    true while a cinematic camera is showing (hide or letterbox the HUD)
//   result       '' | 'won' | 'fired' for the run that just ended
//   clockedOut   the time on the clock when you won, e.g. '11:58:12 PM'
//   NEW (the nine-blow fight):
//   phaseHits    blows landed in this phase (0..3); hitsPerPhase 3
//   prompt       what to do right now ('CLICK TO GRAB'), '' = none
//   aimOn, aimX, aimY, aimHot   the throw's reticle (see the cold stub)
//   crew         players in the fight; down: this player is FIRED and waiting for a teammate; teamDown: how many are
//   clockSteal   seconds of the clock's flash when he steals time from it; stolen: the seconds he took
//   pinned       somebody stands on the pin (the tantrum's window does not run out)
//   rage         his RAGE gauge 0..1; provoked: seconds of its flare; provokedBy: 'ember' | 'bait' | 'clean'
import {
  Animator, AvatarLocomotionSettings, ColliderLayer, engine, Entity, GltfContainer, InputAction, inputSystem, MeshCollider, MeshRenderer, Physics, PointerEventType,
  pointerEventsSystem, PointerLock, PrimaryPointerInfo, Transform, UiCanvasInformation, AvatarModifierArea, AvatarModifierType, Billboard, BillboardMode
} from '@dcl/sdk/ecs'
import { Color3, Quaternion, Vector3 } from '@dcl/sdk/math'
import { movePlayerTo } from '~system/RestrictedActions'
import { DESK, eyeFireLevel, flareEyes, flashBoss, mugAtHome, setEyeFire, setParts } from './office'
import { bossBreath, bossSmoke, breathAt, cigarInHand, runCigar, runJet } from './bossFx'
import { beams, clearGroove, Eyes, grooveBreak, grooveBurns, grooveTo, prewarmEyeFx, runEyeFire, runGroove } from './eyeFx'
import { sockets } from './bossSockets'
import {
  burst, crackLight, decal, elevatorLight, felt, showLift, emitterOn, fireOn, flash, laneFire, lay, park, quad, setupFightFx, sfx, shockwave, smokeStretch,
  spotFire, embersAt, heatGlow, splashFire, TEX, warnCloser, warnEmbers, warnLane, warnRing
} from './fightFx'
import { cameraKick, cameraPunch, cinematic, endCinematic, followPose, Framing, inCinematic, pinPlayer, rayOf, screenOf, setupFightCam, stageCamera, WIDE_FOV } from './fightCam'
import {
  BACK_Z, anyLive, burningAt, carryStub, clearEmbers, hazardsPhase, mugComing, stubComing, wavesNow, clearHeight, FRONT_Z, SIDE_X, THROW_G, throwStub, clearHazards, coldEmber, propSwatted, swatProp, threatAt, EDGE_X, EDGE_Z, LANES, mugResting, nextPass, prewarmHazards, runHazards, spawnRing, spawnBurn, spawnEmber, spawnMug, spawnRoller,
  spawnWave, takeColdEmber
} from './hazards'
import { amDriver, fight, fightW, FightShared, myAddress, myReport, myReportR, positionOf, roster, setupFightNet } from './fightNet'
import { answerPhone, arena, PHONE, phoneRinging, ringPhone, setupArena } from './arena'
import { say, setupVoice, VoiceId } from './voice'
import { duckMusic } from './music'
import { emitter } from './budget'
import { Material, MaterialTransparencyMode, ParticleSystem, PBParticleSystem_BlendMode, PBParticleSystem_SimulationSpace } from '@dcl/sdk/ecs'
import { Color4 } from '@dcl/sdk/math'

type Phase = 1 | 2 | 3
type State = 'wait' | 'intro' | 'idle' | 'windup' | 'strike' | 'rest' | 'lean' | 'stagger' | 'down' | 'rise' | 'dying' | 'won' | 'fired'
type Move = 'roll' | 'slam' | 'stamp' | 'flick' | 'sweep' | 'eyes' | 'breath' | 'smoke' | 'lean' | 'taunt' | 'clock' | 'reel' | 'tantrum' | 'rage' | 'rise' | 'intro' | 'death'
type Step = { m: Move; n?: number; side?: number; feint?: boolean; eyes?: boolean; cover?: boolean; lesson?: boolean }
type Chance = '' | 'fists' | 'skull' | 'spring' | 'ember' | 'exposed'

/** THE FIVE-MINUTE RULE: the whole experience (his intro, the fight, the ending) must be completable in 5:00 from the
 *  first click. The intro takes about 25 s to the first move and the ending about 12 s to the card, so the fight's own
 *  clock is 250 s (his 20 s theft comes out of it): the latest possible win ends at about 4:47. The HUD shows the clock
 *  as the five minutes from 11:55 to midnight (it runs a fifth fast). */
export const FIGHT_SECS = 250
export const Fight = {
  state: 'wait' as State,
  phase: 1 as Phase,
  hp: 9,
  maxHp: 9,
  hearts: 3,
  /** seconds left until midnight */
  clock: FIGHT_SECS,
  /** the fight's clock in full (the HUD shows it as the five minutes to midnight) */
  clockMax: FIGHT_SECS,
  /** a line for the middle of the screen, and how long it stays */
  banner: '',
  bannerLeft: 0,
  /** the screen flashes red when you are hit */
  hurtFlash: 0,
  stagger: 0,
  maxHearts: 3,
  staggerMax: 3,
  hint: '',
  hintLeft: 0,
  move: '' as '' | Move,
  warn: 0,
  vulnerable: '' as Chance,
  windowLeft: 0,
  windowMax: 0,
  hitFlash: 0,
  shake: 0,
  /** the last blow: everything the fight drives crawls for this long (seconds) */
  crawl: 0,
  /** a hit taken: the screen's edge flares from the side the blow came from (seconds left; 'left' | 'right' | 'bottom') */
  hurtFlare: 0,
  hurtSide: 'bottom',
  /** seconds of mercy left (the hearts' row pulses quietly) */
  mercy: 0,
  hits: 0,
  lastHit: '' as string,
  elapsed: 0,
  round: 0,
  runs: 0,
  wins: 0,
  best: 0,
  cinematic: false,
  result: '' as '' | 'won' | 'fired',
  clockedOut: '',
  // ── the nine-blow fight ──
  phaseHits: 0,
  hitsPerPhase: 3,
  prompt: '',
  /** the throw's reticle: shown while this player carries the cold stub, at (aimX, aimY) of the screen (0..1 from the
   *  top-left); aimHot: it is on his skull */
  aimOn: false,
  aimX: 0.5,
  aimY: 0.45,
  aimHot: false,
  crew: 1,
  down: false,
  teamDown: 0,
  clockSteal: 0,
  stolen: 0,
  pinned: false,
  /** his RAGE gauge, 0..1: full, he throws a tantrum and his skull comes down (src/ui/hud.tsx draws it) */
  rage: 0,
  /** seconds of a flare on the gauge: you just provoked him */
  provoked: 0,
  /** what provoked him last ('ember' | 'bait' | 'clean'), for the HUD's word */
  provokedBy: '',
  /** times this player was hurt this run (shown when you win) */
  hurts: 0
}

// ───────────────────────── tuning ─────────────────────────
const CHAINS: Record<Phase, Step[]> = {
  1: [{ m: 'flick' }, { m: 'roll', n: 1 }, { m: 'slam', n: 1 }],
  2: [
    { m: 'flick' }, { m: 'roll', n: 2 }, { m: 'stamp' }, { m: 'stamp' }, { m: 'slam', n: 2, feint: true }, { m: 'sweep', side: -1 },
    { m: 'sweep', side: 1 }
  ],
  3: [
    { m: 'flick' }, { m: 'roll', n: 3, eyes: true }, { m: 'stamp' }, { m: 'stamp' }, { m: 'slam', n: 3, feint: true },
    { m: 'sweep', side: 1 }, { m: 'sweep', side: -1 }, { m: 'breath', cover: true }, { m: 'smoke' }
  ]
}
/** the first chain of every run teaches, one thing at a time: jump a slow rack, step off a pound's mark and jump its
 *  shockwave, send the cold ember back; with that the gauge is full and his first tantrum shows the rest */
const LESSON: Step[] = [{ m: 'roll', n: 1, lesson: true }, { m: 'slam', n: 1, lesson: true }, { m: 'flick', lesson: true }]
/** TEST: the player jumps by itself at the moment the next roller, shockwave or arm passes ('ideal'), 0.3 s before
 *  ('early') or after ('late'): proves the dodge windows ('off' in play) */
const TEST_AUTOJUMP: 'off' | 'ideal' | 'early' | 'late' = 'off'
/** TEST: the scene steps the player out of what is coming (a pound's mark, a stub landing at their feet, his eye
 *  beams, a burn, the burning edges) with a short dash, puts them behind the mug for his breath and in the smoke's gap,
 *  and goes to the cold stub at a person's pace (0.8 s, then 7 m/s) and sends it back: with TEST_AUTOJUMP 'ideal' and
 *  a script that answers the phone and climbs, a whole run with the real rules (false in play) */
const TEST_AUTOPLAY = false
/** TEST: in the tantrum's hold, a camera close on his neck from in front and to the players' left (false in play) */
const TEST_NECKCAM = false
/** TEST: three more "players" (plain positions, nothing drawn) spread on the desk, fed to the camera's framing, to see
 *  that four players stay in frame (false in play) */
const TEST_DUMMIES = false
const DUMMIES = [Vector3.create(DESK.x - 14, DESK.y, DESK.z - 3.2), Vector3.create(DESK.x + 14.5, DESK.y, DESK.z - 2.5), Vector3.create(DESK.x + 3, DESK.y, DESK.z + 7.5)]
/** TEST: a camera straight down over the desk (to check marks against fists) (false in play) */
const TEST_TOPCAM = false
/** TEST: one chain over and over in every phase, e.g. [{ m: 'stamp' }] (null in play) */
const TEST_CHAIN: Step[] | null = null
/** TEST: the phase a run starts in (1 in play) */
const TEST_PHASE: Phase = 1
/** TEST: every blow counts this many (1 in play) */
const TEST_HITS = 1
/** TEST: nothing hurts the player (false in play) */
const TEST_GOD = false
/** seconds on the desk before he notices you anyway */
const AUTO_START = 40

const SPEED: Record<Phase, number> = { 1: 0.85, 2: 1.0, 3: 1.15 } // how fast his clips play
/** THE RAMP: how much harder each of his attacks gets with every blow landed (0 to 8), on top of the phase's own
 *  numbers: one place to tune the fight's rise. roll: the pens' speed; racks: extra racks; both: pens from both sides
 *  at once (alternate lanes); wave: shockwaves' speed; waves: extra shockwaves (slam, tantrum); stubs: extra stubs;
 *  near: how close the extra stubs may land to a player (m); tell: his pounds' and sweeps' clip speed (a shorter
 *  tell); feint: every pound feints; beam: his eye beams' speed (8% at most: a runner must still outpace them);
 *  breath: the breath's arc */
const RAMP = [
  { roll: 1.0, racks: 0, both: false, wave: 1.0, waves: 0, stubs: 0, near: 6.5, tell: 1.0, feint: false, beam: 1.0, breath: 1.0 },
  { roll: 1.04, racks: 0, both: false, wave: 1.03, waves: 0, stubs: 0, near: 6.5, tell: 1.02, feint: false, beam: 1.01, breath: 1.0 },
  { roll: 1.08, racks: 0, both: false, wave: 1.06, waves: 0, stubs: 1, near: 6.0, tell: 1.04, feint: false, beam: 1.02, breath: 1.0 },
  { roll: 1.12, racks: 0, both: false, wave: 1.09, waves: 0, stubs: 1, near: 5.5, tell: 1.06, feint: false, beam: 1.03, breath: 1.05 },
  { roll: 1.16, racks: 1, both: false, wave: 1.12, waves: 0, stubs: 1, near: 5.0, tell: 1.08, feint: false, beam: 1.04, breath: 1.08 },
  { roll: 1.2, racks: 1, both: false, wave: 1.15, waves: 1, stubs: 2, near: 4.5, tell: 1.1, feint: true, beam: 1.05, breath: 1.1 },
  { roll: 1.25, racks: 1, both: true, wave: 1.18, waves: 1, stubs: 2, near: 4.0, tell: 1.13, feint: true, beam: 1.06, breath: 1.14 },
  { roll: 1.3, racks: 2, both: true, wave: 1.22, waves: 1, stubs: 3, near: 3.6, tell: 1.16, feint: true, beam: 1.07, breath: 1.18 },
  { roll: 1.36, racks: 2, both: true, wave: 1.26, waves: 2, stubs: 3, near: 3.2, tell: 1.2, feint: true, beam: 1.08, breath: 1.22 }
]
const ramp = () => RAMP[Math.max(0, Math.min(8, Fight.hits))]
const PAUSE: Record<Phase, number> = { 1: 0.8, 2: 0.6, 3: 0.45 } // breath between moves
// ── the RAGE gauge: what provokes him, how much (1 = a tantrum) ──
const RAGE = {
  ember: 0.7, // his cold ember sent back into his face (after a tantrum: one ember is a full gauge again)
  bait: 0.4, // his fist (stamp or slam) brought down on fire: a player stood there and stepped away in time
  clean: 0.45, // a whole chain of his moves with nobody hurt (with one ember: a full gauge)
  hurt: -0.1, // each time he hurts somebody
  after: 0.4, // where it starts again after a tantrum (stomped or not): one ember from full
  start: 0.3 // where it starts a run: the lesson's one ember fills it
}
/** TEST: the gauge starts here every run (0 in play) */
const TEST_RAGE = 0
// ── his TANTRUM: the animator's `tantrum` clip (295 frames at 30 fps, read with tools/boss-bones.mjs): pounds land at
//    frames 18, 32, 46; roars 56-84; collapses 86-94; HOLDS 100-250 (100 and 250 are the same pose); upright at 295 ──
const TANTRUM = { pounds: [18 / 30, 32 / 30, 46 / 30], roar: 56 / 30, down: 94 / 30, hold: 100 / 30, holdEnd: 250 / 30, len: 295 / 30 }
const POUNDS: Record<Phase, number> = { 1: 2, 2: 2, 3: 3 } // how many shockwaves his pounding sends
const TANTRUM_SPEED = 1.3 // (pacing: the pounding and the collapse a little faster; the hold runs at its own pace)
const WAVE_BEAT = 1.15 // seconds between them (a jump lasts about one)
/** where the pounding lands (between his fists, pivot's metres) */
const POUND_MID = Vector3.create(0, 0, -9) // between his fists, which land at (+-5.1, 0, -9.0)
const SLUMP_TIP = 0 // the clip does it all (kept to tip a placeholder pose)
const SLUMP_T: Record<Phase, number> = { 1: 9, 2: 8, 3: 7 } // seconds his skull stays down (time to run to his forearm from anywhere and climb)
const PIN_HOLD = 3 // a second player on the pin keeps it down this much longer at most
/** the hold (third export): he lies with his head on its right cheek on the desk, face and burning sockets toward the
 *  players, body slid 1.2 m to his right. The stomp is on his LEFT TEMPLE, facing up: top at (1.72, 3.65, -10.99),
 *  footprint x 0.76..2.72, z -12.2..-10.1. Its middle (what a thrown ember or the camera aims at) a little lower. */
const SLUMP_SKULL = Vector3.create(1.0, 2.1, -11.3)
const SKULL_TOP = Vector3.create(1.74, 3.65, -11.15)
const SKULL_HALF = { x: 1.25, z: 1.3 } // (a little wider than the bone: a landing a person in a hurry can hit)
/** the steps up to it: his forearms on the desk (centre on the desk, half width across, half length along, top) */
const SLUMP_FISTS = [
  { at: Vector3.create(-6.97, 0, -16.19), half: 0.75, long: 1.65, top: 2.33 },
  { at: Vector3.create(5.65, 0, -14.65), half: 1.2, long: 2.0, top: 1.92 } // (wider than the sleeve: an easy landing)
]
/** the way from his right forearm up to his temple: his sleeve rising from the back of the forearm toward his head,
 *  a walkable slope (27 degrees, 1.8 m wide; its middle line, the top 0.9 m above it) whose upper end is 0.25 m under
 *  the temple's top: from the forearm you run up it and hop onto the temple; from the desk it is out of reach */
const SLUMP_ARMS: { from: Vector3; to: Vector3 }[] = [{ from: Vector3.create(5.3, 1.02, -13.6), to: Vector3.create(2.95, 2.5, -11.7) }]
/** his hands flat on the desk in the hold (centre, top height): the first step up */
const SLUMP_HANDS = [Vector3.create(-7.41, 0.9, -16.66), Vector3.create(4.92, 0.9, -16.66)]
/** where the second player stands to hold his head down (his right side, on the desk) */
const PIN_AT = Vector3.create(-11, 0, -12)
// ── a POUND: the animator's `poundP` / `poundN` (160 frames): one fist wound up long, impact at 44, planted 49-124,
//    lifted 136, idle 160. Where the fist lies on the desk (wrist bone at the impact, the knuckles 2 m on) ──
const POUND = { at: 44 / 30, planted: 49 / 30, lift: 124 / 30, len: 160 / 30 }
const POUND_FIST: Record<string, Vector3> = { poundP: Vector3.create(1.2, 0, -11.4), poundN: Vector3.create(-1.2, 0, -11.4) } // the closed fist's middle (wrist -9.6, knuckles -11.4)
const POUND_R = 3.2 // what the fist itself hurts round where it lands
/** in the pound's hold he lifts his face and glares at the players */
const POUND_SKULL = Vector3.create(-0.4, 12.1, -9.2)
const POUND_HOLD_SPEED = 2.5 // the planted part of the clip runs this much faster (he does not wait there long)
/** the jump for the whole fight (the default is 1 m: too low for his scale) */
const JUMP_CLIMB = { jumpHeight: 3.0, runJumpHeight: 3.1, doubleJumpHeight: 0 }
/** the jump while he attacks: low enough that what rolls, runs or sweeps at you is cleared only near the top of it */
const JUMP_FIGHT = { jumpHeight: 1.6, runJumpHeight: 1.6, doubleJumpHeight: 0 } // desk (0) to temple (3.65): no; forearm (1.92) to temple: yes
const COLD_LIFE: Record<Phase, number> = { 1: 7, 2: 7.5, 3: 6.5 }
const BURN_LIFE: Record<Phase, number> = { 1: 6, 2: 7, 3: 9 }
const TRACK: Record<Phase, number> = { 1: 1.3, 2: 1.15, 3: 0.9 } // seconds a stamp's shadow follows you
const WAVE_SPEED: Record<Phase, number> = { 1: 6.5, 2: 9, 3: 11.5 } // (phase 1 slow enough to read and jump)
const WAVE_GAP: Record<Phase, number> = { 1: 1.2, 2: 1.15, 3: 0.85 }
const ROLL_SPEED: Record<Phase, number> = { 1: 8.5, 2: 10.5, 3: 12 }
// the scythe (clips scytheL / scytheR, 95 frames): forearm down at 22, dragged 30-60, lifted at 78. Its sleeve lies
// 0.15-0.26 m over the desk on its underside, 2.3-2.8 m on top: a jump has to be at its height as it passes
const SCYTHE = { down: 22 / 30, drag: 30 / 30, dragEnd: 60 / 30, lift: 78 / 30, len: 95 / 30, half: 1.1 }
const YAW_MAX = 62
/** draw the springboard targets (to check them against the model) */
const SHOW_TARGETS = false

// ── where things are, read from boss.glb by tools/boss-bones.mjs (pivot's metres, unturned) ──
const CLIP: Record<string, string> = {
  roll: 'sweep', slam: 'slam', stamp: 'chop', flick: 'chop', sweep: 'sweep', eyes: 'eyes', breath: 'breath', smoke: 'cigar',
  lean: 'lean', clock: 'lean', taunt: 'taunt', reel: 'hit', tantrum: 'roar'
}
// slam (2.37 s): the fists reach the desk at 1.26-1.30 and slide outward after
const SLAM_AT = 1.28
const SLAM_LEN = 2.33
const FEINT_AT = 1.06 // a feint stops the fists here (still 5 m over the desk)
const FEINT_HOLD = 0.6
const FISTS = [Vector3.create(-9.0, 0.9, -7.7), Vector3.create(9.0, 1.2, -7.7)]
const FIST_R = 4.0
const SLAM_YAW = 18
const AIM_LOCK = 0.45 // seconds before a blow lands that he stops turning (it can be dodged)
const SLAM_SKULL = Vector3.create(-0.9, 13.9, -5.4)
// sweep clip (1.53 s): the swat comes down at 0.6-0.8
const SWAT_AT = 0.62
// chop (1.03 s): the left hand comes over at 0.45-0.55, here: tipped forward this lands it on the desk
const CHOP_HAND = Vector3.create(2.0, 12.2, -9.9)
const CHOP_AT = 0.55
const CHOP_FROM = 0 // (a clip always starts from its beginning)
const CHOP_TIP = (Math.atan2(CHOP_HAND.y, -CHOP_HAND.z) * 180) / Math.PI // ~51 degrees
const CHOP_REACH = Math.hypot(CHOP_HAND.y, CHOP_HAND.z) // ~15.7 m out along the desk
const SLIDE_MIN = -9
const SLIDE_MAX = 5
const STAMP_R = 3.0
// ── his things (the animator's clips; frames at 30 fps; places in the pivot's metres) ──
//   flick (150): fingers close at 28, the cigar in them 29 (the ashtray's hidden) to 131 (let go into it); draws
//   56-70 with its end between his teeth; snaps at 84, 94, 104: a stub leaves the cigar's mouth end each time
const FLICK = { take: 29 / 30, draw: 56 / 30, drawEnd: 70 / 30, snaps: [84 / 30, 94 / 30, 104 / 30], back: 131 / 30, len: 150 / 30 }
const FLICK_COAL = Vector3.create(-3.95, 7.94, -10.3)
/** the cigar's mouth end at the snaps: where a stub leaves from */
const FLICK_TIP = Vector3.create(-2.99, 9.64, -8.9)
const FLICK_SPEED = 1.3 // (pacing: the clip played a little faster)
const FLICK_TEETH = Vector3.create(0.03, 11.07, -3.23)
//   swatMug (80): the back of his left hand meets the mug at 35, moving toward the players ~0.8 m a frame
const SWAT_MUG = { contact: 35 / 30, len: 80 / 30, at: Vector3.create(12.5, 0, -6.2) }
/** TEST: hold his clip still 2.5 s at each contact (to look at the hand on the thing) (false in play) */
const TEST_HOLD_CONTACTS = false
/** TEST: the cursor is locked as the stub is grabbed, to try the reticle steered by the mouse (false in play) */
const TEST_LOCK = false
/** TEST: the player's avatar hidden every other second (to see that the blink can hide it) (false in play) */
const TEST_HIDE = false
/** TEST: a flash where each throw's ray lands (false in play) */
const TEST_AIMMARK = false
// flick (chop clip): the hand lets go at 0.5, here
const FLICK_AT = 0.5
const FLICK_HAND = Vector3.create(-4.9, 13.3, -10.1)
const EMBER_FLIGHT = 1.05
/** the stubs fly longer early on: their landing rings show that much sooner */
const FLIGHT_BY_PHASE: Record<Phase, number> = { 1: 1.45, 2: 1.2, 3: 1 }
// eyes ('Standing 2H Magic Area Attack'): the fire burns from 1.0 s to the clip's end
const EYES_AT = 1.0
const EYES_LEN = 3.17
// breath (keyed, 135 frames at 30 fps): rears back to 46, fire 46-104; the stream meets the desk ~15 m from the pivot
const BREATH = { len: 175 / 30, on: 46 / 30, off: 104 / 30, winded: 114 / 30 }
const LANE_NEAR = 15
const LANE_HURT_FROM = 5
const LANE_SHOW_HALF = 2.0
const JUMP_CLEAR = 0.25
const LANE_GRACE = 0.2
const BREATH_SPEED: Record<Phase, number> = { 1: 0.8, 2: 0.8, 3: 0.9 }
const BREATH_ARC: Record<Phase, number> = { 1: 28, 2: 28, 3: 32 } // the pivot's share of the sweep (his head adds 14.5 each way)
const LANE_FAR = 42
const LANE_HALF = 2.6 // half the blast's width (thick: you cannot jump it)
const BLAST_FROM = 12 // where it burns along the desk from (his mouth is 14.9 m out, 5.4 m up, the stream lands ~5 m on)
/** what stands on the desk and stops the blast (office.ts `solid`, from the desk's middle): the telephone, the mug, the
 *  lamp's foot; behind each a shadow SHADOW_LEN long is safe, until the cover has taken one blast (then it burns) */
const COVERS = [
  { x: 19, z: 1.5, r: 2.6 },
  { x: 12.5, z: 6.8, r: 1.3 },
  { x: -13, z: 1, r: 2.2 }
]
const SHADOW_LEN = 9
// cigar (keyed, 190 frames): takes it 39, draws 72-104, blows 122-166, puts it back 183
const CIGAR = { len: 190 / 30, takes: 39 / 30, draws: 60 / 30, blow: 122 / 30, stop: 166 / 30, back: 183 / 30 }
const WALL_FROM = -4
const WALL_TO = -27
const WALL_HALF_GAP = 4.0
// lean (keyed, 120 frames): hands planted 22, skull out 34, laugh 38-92, upright 120
const LEAN = { len: 120 / 30, hands: 22 / 30, out: 34 / 30, laugh: 38 / 30, back: 96 / 30 }
const LEAN_SKULL = Vector3.create(0, 3.6, -14.6) // lowest at frame 65: the top at 4.7, the mouth 2.4 m over the desk
const LEAN_HANDS = [Vector3.create(-8.4, 0, -13.5), Vector3.create(8.4, 0, -13.5)]
// his skull in his other poses (idle, hit): what a thrown ember flies at
const IDLE_SKULL = Vector3.create(0.1, 14.0, -3.6)
// where the elevator is (tools/blender/build_set.py: EX 78, EY 46, the floor 20 m under the desk's top)
const LIFT = Vector3.create(DESK.x + 78, DESK.y - 20, DESK.z + 45.2)
/** where his face comes to rest at the end of `deathSlump` (on its cheek at the desk's back edge, facing the players) */
const DEATH_FACE = Vector3.create(2.2, 1.91, -3.57)

// ───────────────────────── this client's state ─────────────────────────
let boss: Entity | null = null
let pivot: Entity
let base = Vector3.create(DESK.x, DESK.y, DESK.z + 13)
let skullT: Entity
let notice: Entity
let liftT: Entity
let emberT: Entity
let skullBox!: Entity
let stepBoxes: Entity[] = []
let pinRing!: Entity
let rings: Entity[] = []
let embersFx: Entity[] = []
let closers: Entity[] = []
let coverFx: Entity[] = []
let downRings: Entity[] = []
let heat: Entity
let splash: Entity
let lane: Entity
let laneFireE: Entity
let scythe: Entity
let scytheLane: Entity
let scytheFan: Entity[] = []
let spot: Entity
let wall: Entity
let wallL: Entity
let wallR: Entity
let t = 0 // seconds in the current state
let mt = 0 // seconds since this move began (on this client)
let ct = 0 // the current clip's own time (seconds at speed 1), stopped while he is frozen
let step: Step = { m: 'intro' }
let seqSeen = -1
let runSeen = -1
let phaseSeen = 1
let landed = false
let yaw = 0
let yawTo = 0
let yawRate = 5
let tip = 0
let tipTo = 0
let tipRate = 4
let slide = 0
let slideTo = 0
let safe = 0
// ── the damage that stays on him: a crack on his skull for each blow, laid on the bone as his clip moves his head
// (his head's frame from the eye and head sockets: across his eyes, up his head, out of his face) ──
let cracks = 0
const crackQuads: Entity[] = []
/** where each crack lies on the cranium: (up, across, out of the face) in his head's frame */
// (the first ones on his brow and temples, toward the players and the arena's camera; the rest over his crown)
const CRACK_AT: [number, number, number][] = [
  [0.45, 0.3, 0.85], [0.5, -0.4, 0.8], [0.3, 0.85, 0.45], [0.75, 0.05, 0.65], [0.3, -0.85, 0.45], [1, 0.1, 0.25], [0.8, 0.55, 0.2],
  [0.8, -0.55, 0.2], [0.55, 0.15, 0.85]
]
function runCracks() {
  if (!cracks && !crackQuads.length) return
  // (his fire glows through them: orange lines on the bone read from across the desk)
  // (fissures with his fire in them, larger with each blow: by the ninth his skull is broken)
  while (crackQuads.length < cracks) crackQuads.push(quad(TEX('skullcrack'), Color3.create(1, 0.45, 0.15), 1.4, 1))
  const e = eyesNow()
  const mid = Vector3.lerp(e.P, e.N, 0.5)
  const u = Vector3.normalize(Vector3.subtract(e.up, e.head))
  const r = Vector3.normalize(Vector3.subtract(e.P, e.N))
  let f = Vector3.subtract(mid, e.head)
  f = Vector3.normalize(Vector3.subtract(f, Vector3.scale(u, Vector3.dot(f, u))))
  // (the cranium's middle: behind the eyes and above them)
  const c = Vector3.add(mid, Vector3.add(Vector3.scale(f, -1.0), Vector3.scale(u, 0.55)))
  crackQuads.forEach((q, i) => {
    if (i >= cracks) return hide(q)
    const [a, b, k] = CRACK_AT[i]
    const n = Vector3.normalize(Vector3.add(Vector3.scale(u, a), Vector3.add(Vector3.scale(r, b), Vector3.scale(f, k))))
    const at = Vector3.add(c, Vector3.scale(n, 1.95))
    const tr = Transform.getMutable(q)
    tr.position = at
    tr.rotation = Quaternion.fromLookAt(at, Vector3.add(at, n))
    const s = 2.1 + 0.08 * i
    tr.scale = Vector3.create(s, s, 1)
  })
}
/** the second of mercy shown: the player's avatar itself blinks, hidden and shown 8 times a second. (An area that
 *  hides avatars, around the player; a hiding area applies as it is made and deleting it shows them again, so each
 *  blink makes a new one and deletes it: the documented way to switch an area.) */
let mercyArea: Entity | null = null
function mercyFlicker() {
  const p = me()
  const hidden = (safe > 0 && !Fight.down && !!p && Math.floor(safe * 16) % 2 === 0) || (TEST_HIDE && Math.floor(now) % 2 === 0)
  if (hidden && p && !mercyArea) {
    mercyArea = engine.addEntity()
    Transform.create(mercyArea, { position: Vector3.create(p.x, p.y + 1, p.z), scale: Vector3.create(4, 5, 4) })
    AvatarModifierArea.create(mercyArea, { area: Vector3.create(4, 5, 4), modifiers: [AvatarModifierType.AMT_HIDE_AVATARS], excludeIds: [] })
  } else if (!hidden && mercyArea) {
    engine.removeEntity(mercyArea)
    mercyArea = null
  } else if (mercyArea && p) Transform.getMutable(mercyArea).position = Vector3.create(p.x, p.y + 1, p.z)
}
/** the arena's walls and lines (on while he fights) */
let bounds: { e: Entity; line: Entity; x: number; z: number; w: number; d: number }[] = []
let boundsOn = false
function arenaBounds(on: boolean, p: Vector3) {
  if (on === boundsOn) return
  boundsOn = on
  if (on && (p.z < FRONT_Z + 0.8 || Math.abs(p.x - DESK.x) > SIDE_X - 0.8) && onDesk(p)) {
    // (anyone outside it as he starts is put inside, before its walls rise)
    void movePlayerTo({ newRelativePosition: Vector3.create(clamp(p.x, DESK.x - SIDE_X + 2, DESK.x + SIDE_X - 2), DESK.y + 0.5, Math.max(p.z, FRONT_Z + 2.5)) })
  }
  for (const b of bounds) {
    Transform.getMutable(b.e).scale = on ? Vector3.create(b.w, 6, b.d) : Vector3.Zero()
    if (on) lay(b.line, b.x, b.z + (b.d === 1 ? 0.5 : 0) * 0, Math.max(b.w, 0.9), Math.max(b.d, 0.9), 0, 0.06)
    else hide(b.line)
  }
}
/** after a hit: this long nothing hurts the player again (only that: nothing aims elsewhere, nothing moves them), and
 *  their avatar flickers the while */
const MERCY = 1
let curSpeed = 1
let applied = -1
let frozen = 0
let stuck = false
let done = false // this move is over on this client (the driver moves on)
let rng = () => 0.5
let now = 0
let tickEvery = 0
let beatEvery = 0
let decalEvery = 0
let burnAt = Vector3.create(DESK.x, DESK.y, DESK.z)
let burnHurt = 0
let spotLeft = 0
let laneHurt = 0
let laneSide = 0
let dir = 1
let sweepFrom = 0
let gapX = 0
let wallZ = 0
let wallOn = false
let feintLeft = 0
let feinted = false
let wavesLeft: number[] = []
let stampAt = Vector3.create(DESK.x, DESK.y, DESK.z)
let stampLocked = false
let introLong = true
let hurtThisRun = false
let lastSeqHurt = -1
const taught = new Set<string>()

let emberSeq = -1
// the slump: where his skull's top is while it is down, whether this client may still stomp it
let slump: { crown: Vector3; open: boolean; seq: number } | null = null
let slumpGlow!: Entity
let routeFx: Entity[] = []
let routeT = -1
let stomped = false
// the driver's own memory (src/fightNet.ts: only the driver writes the shared fight)
const seen = { hit: new Map<string, number>(), quit: new Map<string, number>(), hurt: new Map<string, number>() }
let doneSeq = -1
let dClock = FIGHT_SECS
let dClockWrite = 0
let dWait = 0
let dOver = 0
let dDying = 0

const me = () => Transform.getOrNull(engine.PlayerEntity)?.position
const shout = (text: string, secs = 2.2) => {
  Fight.banner = text
  Fight.bannerLeft = secs
}
const hint = (text: string, secs = 3) => {
  Fight.hint = text
  Fight.hintLeft = secs
}
/** a prompt that stays until `done()` says the player did it (then it goes at once); `key`: once a session */
let lessonUntil: (() => boolean) | null = null
function lesson(text: string, done: () => boolean, key = '') {
  if (key) {
    if (taught.has(key)) return
    taught.add(key)
  }
  hint(text, 30)
  lessonUntil = done
}
/** a hint the first time only (each run teaches again only what this session has not seen) */
const teach = (key: string, text: string, secs = 3.4) => {
  if (taught.has(key)) return
  taught.add(key)
  hint(text, secs)
}
const shake = (k: number) => (Fight.shake = Math.max(Fight.shake, k))
const voice = (id: VoiceId, name = '') => say(id, name)
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

let curClip = 'typing'
let curLoop = true
function play(clip: string, speed = 1, loop = false, from = 0) {
  if (!boss) return
  curClip = clip
  curLoop = loop
  const a = Animator.getMutable(boss)
  for (const s of a.states) {
    s.playing = s.clip === clip
    s.loop = s.clip === clip ? loop : false
    s.speed = speed
    s.shouldReset = s.clip === clip
    s.weight = 1
  }
  curSpeed = speed
  applied = speed
  ct = from
  stuck = false
  // starting part-way through: run the clip ahead (it plays from its start; the scene cannot seek it)
  if (from > 0) frozen = 0
}
function applySpeed(s: number) {
  if (!boss || s === applied) return
  applied = s
  const a = Animator.getMutable(boss)
  for (const st of a.states) {
    st.shouldReset = false
    if (st.playing) st.speed = s
  }
}
const hitStop = (s: number) => (frozen = Math.max(frozen, s))
function go(next: State) {
  if (Fight.state !== next) console.log(`[fight] ${Fight.state} -> ${next} move=${Fight.move || '-'} phase=${Fight.phase} hits=${Fight.hits} hearts=${Fight.hearts} clock=${Math.round(Fight.clock)} t=${Math.round(Fight.elapsed)}`)
  Fight.state = next
  t = 0
}

// ── the pivot's geometry ──
const facing = (deg: number) => {
  const r = (deg * Math.PI) / 180
  return Vector3.create(-Math.sin(r), 0, -Math.cos(r))
}
const pivotPos = () => Transform.get(pivot).position
const pivotRot = () => Quaternion.multiply(Quaternion.fromEulerDegrees(0, yaw, 0), Quaternion.fromEulerDegrees(-(tip + joltTip()), 0, 0))
/** a point of his (pivot's metres, unturned) where it is in the world now, or with the pivot at `atYaw` (no tip, no slide) */
function world(local: Vector3, atYaw?: number): Vector3 {
  if (atYaw === undefined) return Vector3.add(pivotPos(), Vector3.rotate(local, pivotRot()))
  return Vector3.add(base, Vector3.rotate(local, Quaternion.fromEulerDegrees(0, atYaw, 0)))
}
/** the same with the tip, turn and slide the pivot is heading for */
function worldAt(local: Vector3, y: number, tp: number, sl: number): Vector3 {
  const q = Quaternion.multiply(Quaternion.fromEulerDegrees(0, y, 0), Quaternion.fromEulerDegrees(-tp, 0, 0))
  return Vector3.add(Vector3.add(base, Vector3.scale(facing(y), sl)), Vector3.rotate(local, q))
}
const angOf = (x: number, z: number) => (Math.atan2(x, z) * 180) / Math.PI
const wrap = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180
function aim(local: Vector3, p: Vector3): { yaw: number; miss: number } {
  const y = clamp(wrap(angOf(p.x - base.x, p.z - base.z) - angOf(local.x, local.z)), -YAW_MAX, YAW_MAX)
  const w = world(local, y)
  return { yaw: y, miss: Math.hypot(w.x - p.x, w.z - p.z) }
}
const xyz = (v: Vector3) => `${v.x.toFixed(1)},${v.y.toFixed(1)},${v.z.toFixed(1)}`
const flatDist = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z)
const onDesk = (p: Vector3) => Math.abs(p.x - DESK.x) < EDGE_X + 0.5 && Math.abs(p.z - DESK.z) < EDGE_Z + 0.5 && p.y > DESK.y - 1
/** where his eyes are now: the clip he plays, at its own time (src/bossSockets.ts), through the pivot */
function eyesNow(ahead = 0): Eyes {
  const q = sockets(curClip, ct + ahead * applied, curLoop).map((a) => world(Vector3.create(a[0], a[1], a[2])))
  return { P: q[0], N: q[1], up: q[2], head: q[3] }
}
/** the middle of his skull now (or `ahead` seconds on in his clip), as his clip moves it: between his eyes and the
 *  head bone, a little up the head */
function headNow(ahead = 0): Vector3 {
  const e = eyesNow(ahead)
  const mid = Vector3.lerp(e.P, e.N, 0.5)
  const c = Vector3.lerp(mid, e.head, 0.45)
  const up = Vector3.subtract(e.up, e.head)
  const n = Vector3.length(up) || 1
  return Vector3.add(c, Vector3.scale(up, 0.55 / n))
}
/** where his skull is now, roughly (what a thrown ember flies at) */
function skullNow(): Vector3 {
  if (slump) return world(SLUMP_SKULL)
  if (Fight.move === 'lean' || Fight.move === 'clock') return world(LEAN_SKULL)
  if ((Fight.move === 'slam' || Fight.move === 'stamp') && landed) return world(POUND_SKULL)
  return world(IDLE_SKULL)
}
// ── before the fight: smokeIdle (420 frames, loops): he smokes his cigar, blows out a lot of smoke and laughs ──
//   draws 30-60 and 290-312 (the coal at (1.21, 13.94, -3.03)); big exhale 70-130 from the mouth at (0.52, 14.88, 1.77)
//   along (0.12, 0.32, -0.94), up and forward; small exhale 320-350 from (0.56, 14.89, 0.76) along (0.135, 0.18, -0.975);
//   long laugh 140-214; chuckle 356-380; a glance at the players 220-248; ash taps 258 and 265.
const SMOKE_IDLE = { len: 420 / 30, draws: [[30, 60], [290, 312]], big: [70, 130], small: [320, 350], laugh: 140 }
let idleFx: { mouth: Entity; leak: Entity; collar: Entity; coal: Entity } | null = null
let idleLoop = -1
function playWait() {
  play('smokeIdle', 1, true)
  cigarInHand(true)
}
function smokePuffs(rate: number, life: number, size: number, speed: number, alpha: number): Parameters<typeof emitter>[1] {
  return {
    active: false, loop: true, rate, maxParticles: Math.ceil(rate * life) + 4, lifetime: life, gravity: -0.05,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
    shape: ParticleSystem.Shape.Sphere({ radius: 0.25 }),
    // (thick, slow, rolling, lit warm by the lamp from below and fading to the room's dark grey as it climbs)
    initialVelocitySpeed: { start: speed * 0.45, end: speed * 0.75 }, additionalForce: Vector3.create(0, 0.28, 0),
    limitVelocity: { speed: speed * 0.8, dampen: 0.25 },
    initialSize: { start: size * 0.8, end: size * 1.3 }, sizeOverTime: { start: 0.7, end: 3.6 },
    initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 18),
    initialColor: { start: Color4.create(1, 0.86, 0.66, alpha), end: Color4.create(0.96, 0.82, 0.66, alpha * 0.9) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(0.42, 0.4, 0.42, 0) },
    texture: { src: 'assets/textures/fx-smokepuff.png' }, spriteSheet: { tilesX: 4, tilesY: 4, framesPerSecond: 2.5 },
    blendMode: PBParticleSystem_BlendMode.PSB_ALPHA, billboard: true
  }
}
/** the wait's smoke: thick on his exhales from his mouth, leaking from his sockets and nose and up out of his collar;
 *  the coal glowing on his draws; his laugh on the long laugh, every second loop. (A thin thread off the coal all the
 *  time, and the exhale's direction, wait for a cigar socket in src/bossSockets.ts: the hooks are `coal` and `mouth`.) */
function runIdleSmoke() {
  const on = Fight.state === 'wait' && curClip === 'smokeIdle'
  if (!idleFx) {
    if (!on) return
    const mk = (def: Parameters<typeof emitter>[1]) => {
      const e = engine.addEntity()
      Transform.create(e, { position: DESK })
      emitter(e, def)
      return e
    }
    idleFx = {
      mouth: mk({ ...smokePuffs(30, 5.5, 2.6, 5.5, 1), shape: ParticleSystem.Shape.Cone({ angle: 12, radius: 0.15 }) }),
      leak: mk(smokePuffs(8, 3.5, 1.1, 0.5, 0.85)),
      collar: mk(smokePuffs(7, 4, 1.5, 0.6, 0.75)),
      coal: quad(TEX('glow'), Color3.create(1, 0.45, 0.12), 6, 1)
    }
    Billboard.create(idleFx.coal, { billboardMode: BillboardMode.BM_ALL })
  }
  const f = (ct % SMOKE_IDLE.len) * 30
  const loop = Math.floor(ct / SMOKE_IDLE.len)
  const big = on && f >= SMOKE_IDLE.big[0] && f < SMOKE_IDLE.big[1]
  const small = on && f >= SMOKE_IDLE.small[0] && f < SMOKE_IDLE.small[1]
  const draw = on && SMOKE_IDLE.draws.some(([a, b]) => f >= a && f < b)
  const mouth = small ? Vector3.create(0.56, 14.89, 0.76) : Vector3.create(0.52, 14.88, 1.77)
  const axis = small ? Vector3.create(0.135, 0.18, -0.975) : Vector3.create(0.12, 0.32, -0.94)
  const e = eyesNow()
  const mt0 = Transform.getMutable(idleFx.mouth)
  mt0.position = world(mouth)
  // (the cone blows along his breath's axis: up and forward, rising over the players)
  mt0.rotation = Quaternion.multiply(pivotRot(), Quaternion.fromLookAt(Vector3.Zero(), axis))
  Transform.getMutable(idleFx.leak).position = Vector3.lerp(e.P, e.N, 0.5)
  Transform.getMutable(idleFx.collar).position = Vector3.add(e.head, Vector3.create(0, -0.6, 0))
  emitterOn(idleFx.mouth, big || small)
  emitterOn(idleFx.leak, big || small)
  emitterOn(idleFx.collar, big)
  // (the coal itself, brightening on the draws, is src/bossFx.ts runCigar's)
  void draw
  hide(idleFx.coal)
  if (on && loop !== idleLoop && f >= SMOKE_IDLE.laugh) {
    idleLoop = loop
    if (loop % 2 === 0) say('laugh')
  }
}
/** how hard he draws on his cigar now, 0..1 (its coal brightens on the draws, src/bossFx.ts runCigar): the clips'
 *  own frames, smokeIdle 30-60 and 290-312, flick 56-70, cigar 72-104 */
const DRAWS: Record<string, number[][]> = { smokeIdle: SMOKE_IDLE.draws, flick: [[56, 70]], cigar: [[72, 104]] }
function cigarHeat(): number {
  const w = DRAWS[curClip]
  const flicker = 0.06 * Math.sin(now * 13) + 0.04 * Math.sin(now * 31)
  if (!w) return 0.2 + flicker
  const f = (curLoop && curClip === 'smokeIdle' ? ct % SMOKE_IDLE.len : ct) * 30
  let h = 0
  for (const [a, b] of w) h = Math.max(h, Math.min(1, Math.max(0, (f - a) / 4), Math.max(0, (b - f) / 6)))
  return Math.max(0.2 + flicker, h)
}
/** the lit end of the cigar in his hand, where his clip has it (src/bossSockets.ts); hidden with the cigar */
function runCigarTip(dt: number) {
  const s = sockets(curClip, ct + dt * 1.5 * applied, curLoop)
  const end = world(Vector3.create(s[4][0], s[4][1], s[4][2]))
  const bone = world(Vector3.create(s[5][0], s[5][1], s[5][2]))
  runCigar(Vector3.distance(end, bone) > 0.5 && boss ? end : null, cigarHeat())
}
/** what the arena camera must show (src/fightCam.ts): the living players, and the thing they must deal with now */
function framing(): { at: Vector3[]; must: Vector3[]; skull: Vector3; mode: Framing } {
  const s = fight()
  const at = roster().filter((m) => m.report && !m.report.down && m.report.run === s.run).map((m) => m.at)
  if (!at.length) {
    const p = me()
    if (p) at.push(p)
  }
  if (TEST_DUMMIES) at.push(...DUMMIES)
  const sk = headNow()
  const desk = (x: number, z: number) => Vector3.create(clamp(x, DESK.x - SIDE_X, DESK.x + SIDE_X), DESK.y, clamp(z, FRONT_Z, BACK_Z))
  const must: Vector3[] = []
  if (slump) {
    // the tantrum window: the whole way up, from where to jump to the temple
    const f = worldAt(SLUMP_FISTS[1].at, 0, 0, 0)
    const arm = SLUMP_ARMS[0]
    must.push(Vector3.create(f.x - SLUMP_FISTS[1].half - 1.3, DESK.y, f.z), Vector3.create(f.x, DESK.y + SLUMP_FISTS[1].top, f.z - SLUMP_FISTS[1].long))
    must.push(worldAt(Vector3.create(arm.to.x, arm.to.y + 0.9, arm.to.z), 0, 0, 0), Vector3.create(slump.crown.x, slump.crown.y + 1, slump.crown.z))
  } else {
    must.push(Vector3.create(sk.x, sk.y + 1.7, sk.z), Vector3.create(sk.x, sk.y - 1.7, sk.z))
    const m = Fight.move
    // a roll: the side its rack comes in from, across the lanes
    if (m === 'roll' && !swatKind && !done) for (const z of LANES) must.push(desk(DESK.x - dir * SIDE_X, z))
    // a shockwave: its ring where it crosses the desk
    for (const w of wavesNow()) for (const [dx, dz] of [[1, 0], [-1, 0], [0, -1]]) must.push(desk(w.x + dx * w.r, w.z + dz * w.r))
    // his eye beams: the sockets and the burning point
    if (spotLeft > 0) {
      const e = eyesNow()
      must.push(e.P, e.N, burnAt)
    }
    // his breath: his mouth and the covers
    if (m === 'breath' && !done) {
      const mug = mugResting()
      if (mug) must.push(mug)
      must.push(Vector3.create(DESK.x - 13, DESK.y, DESK.z + 1))
    }
  }
  const mode: Framing = TEST_NECKCAM && slump ? 'neck' : TEST_TOPCAM ? 'top' : Fight.state === 'wait' ? 'title' : 'follow'
  return { at, must, skull: sk, mode }
}
/** the player his aimed blows go for (the shared target if present, else this client's own) */
function targetPos(): Vector3 {
  const a = fight().target
  return (a && positionOf(a)) || me() || DESK
}
const iAmTarget = () => fight().target === myAddress() || !fight().target

// ───────────────────────── markers ─────────────────────────
function target(hover: string, onHit: () => void, reach: number, button = InputAction.IA_POINTER): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: Vector3.create(DESK.x, DESK.y - 40, DESK.z), scale: Vector3.Zero() })
  MeshCollider.setSphere(e, ColliderLayer.CL_POINTER)
  pointerEventsSystem.onPointerDown({ entity: e, opts: { button, hoverText: hover, maxDistance: reach } }, onHit)
  return e
}
function place(e: Entity, at: Vector3, r: number) {
  const tr = Transform.getMutable(e)
  tr.position = at
  tr.scale = Vector3.create(r * 2, r * 2, r * 2)
}
const hide = (e: Entity) => park(e)

// ───────────────────────── you are hit ─────────────────────────
function fighting(): boolean {
  const s = Fight.state
  return s === 'idle' || s === 'windup' || s === 'strike' || s === 'rest' || s === 'lean' || s === 'stagger' || s === 'rise'
}
function hurtPlayer(from: Vector3, power: number, what: string) {
  if (TEST_GOD && safe <= 0 && fighting()) {
    // (the test switch: nothing hurts, but say what would have, with the same grace period and the same show)
    safe = MERCY
    const q = me()
    if (q) hurtShow(q, from)
    console.log(`[fight] hurt by ${what} (god: no heart lost) (${Fight.move})`)
    return
  }
  if (TEST_GOD || safe > 0 || Fight.hearts <= 0 || Fight.down || !fighting()) return
  const p = me()
  if (!p) return
  safe = MERCY
  lastHurtAt = now
  Fight.hearts -= 1
  Fight.hurts += 1
  hurtThisRun = true
  lastSeqHurt = fight().seq
  console.log(`[fight] hurt by ${what} (${Fight.move}) at ${xyz(p)} hearts=${Fight.hearts}`)
  const r = myReport()
  if (r) {
    r.hearts = Fight.hearts
    r.hurtN += 1
  }
  hurtShow(p, from)
  if (Fight.hearts <= 0) knockedOut()
  else if (Fight.hearts === 1) hint('LAST HEART!', 2)
}
/** a hit taken, as Tropical Freeze tells it: a tenth of a second where everything he drives holds, a tight burst of
 *  sparks and a shock ring at the player's feet, a small hop in place (no travel: nothing dodges for them), the hurt
 *  sound, a jolt of the camera; then the player blinks for the second of mercy, and the HUD's heart breaks and falls */
function hurtShow(p: Vector3, from?: Vector3) {
  hitStop(0.1)
  burst(Vector3.create(p.x, p.y + 1.1, p.z), 'embers', 0.8)
  burst(Vector3.create(p.x, p.y + 0.6, p.z), 'fire', 0.5)
  shockwave(p.x, p.z, 3.6)
  felt('hurt', 1, 1)
  felt('pow', 0.8, 0.9)
  duckMusic()
  cameraKick(0.8)
  Physics.applyImpulseToPlayer(Vector3.create(0, 4.5, 0))
  // the screen's edge catches fire from the side the blow came from (src/ui: the impact frame)
  const pose = followPose()
  const sp = screenOf(pose.at, pose.look, p, WIDE_FOV, scrAspect())
  const sf = from ? screenOf(pose.at, pose.look, Vector3.create(from.x, p.y, from.z), WIDE_FOV, scrAspect()) : sp
  Fight.hurtSide = sf.x < sp.x - 0.04 ? 'left' : sf.x > sp.x + 0.04 ? 'right' : 'bottom'
  Fight.hurtFlare = 0.8
  hurtFx(p)
}
/** a hit taken, on the player: dust and splinters kicked up off the desk round their feet, a ring of sparks */
function hurtFx(p: Vector3) {
  burst(Vector3.create(p.x, DESK.y + 0.3, p.z), 'dust', 0.6)
  burst(Vector3.create(p.x, DESK.y + 0.4, p.z), 'chips', 0.5)
}
/** the stub on his face: a fireball wrapping his skull, bone dust and embers, and he smokes for a second after */
let headSmoke: Entity | null = null
let headSmokeLeft = 0
function stubHitFx(at: Vector3) {
  burst(Vector3.create(at.x, at.y + 1.2, at.z + 0.8), 'fire', 1.4)
  burst(at, 'chips', 1)
  headSmokeLeft = 1.8
  if (!headSmoke) {
    headSmoke = engine.addEntity()
    Transform.create(headSmoke, { position: at })
    emitter(headSmoke, {
      active: false, loop: true, rate: 18, maxParticles: 40, lifetime: 2.2, gravity: -0.1,
      simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD, shape: ParticleSystem.Shape.Sphere({ radius: 1.4 }),
      initialVelocitySpeed: { start: 0.2, end: 0.7 }, additionalForce: Vector3.create(0, 1.1, 0),
      initialSize: { start: 1.5, end: 2.6 }, sizeOverTime: { start: 0.6, end: 2.4 },
      initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 30),
      initialColor: { start: Color4.create(0.2, 0.17, 0.15, 0.75), end: Color4.create(0.3, 0.26, 0.22, 0.6) },
      colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(0.7, 0.7, 0.72, 0) },
      texture: { src: TEX('smokepuff') }, spriteSheet: { tilesX: 4, tilesY: 4, framesPerSecond: 16 / 2.2 },
      blendMode: PBParticleSystem_BlendMode.PSB_ALPHA, billboard: true
    })
  }
}
/** a stomp on his temple: a white-hot crack of light out of it, a ring of fire across the desk (harmless) */
function stompFx(at: Vector3) {
  crackLight(Vector3.create(at.x, at.y + 0.4, at.z - 0.6), 16)
  spawnRing(at.x, Math.min(at.z, BACK_Z - 0.5), 16)
}
function runHeadSmoke(dt: number) {
  if (!headSmoke) return
  headSmokeLeft = Math.max(0, headSmokeLeft - dt)
  if (headSmokeLeft > 0) Transform.getMutable(headSmoke).position = skullNow()
  emitterOn(headSmoke, headSmokeLeft > 0)
}
/** his pivot jolted: tipped back `deg` and swung back over `secs` (a blow on his face, a stomp) */
let joltLeft = 0
let joltLen = 1
let joltDeg = 0
function jolt(deg: number, secs: number) {
  joltDeg = deg
  joltLen = secs
  joltLeft = secs
}
const joltTip = () => (joltLeft > 0 ? -joltDeg * Math.sin((1 - joltLeft / joltLen) * Math.PI) * (joltLeft / joltLen) * 2.2 : 0)
/** the stub in his face: his head snaps back, a burst on his face, his body flashes, he roars in pain, his eye fire
 *  flares, the gauge leaps, the camera jolts, a heavy sound */
function stubHitShow(at: Vector3) {
  jolt(9, 0.55)
  hitStop(0.06)
  burst(at, 'fire', 1.8)
  burst(at, 'embers', 1.4)
  flash(at, 9)
  flashBoss(0.16)
  flareEyes(1.4)
  felt('burst', 1, 1)
  felt('roar', 1, 0.9)
  duckMusic(0.3)
  cameraKick(0.5)
  voice(rng() < 0.5 ? 'insolent' : 'skull')
  stubHitFx(at)
}
/** out of hearts: down on the desk until a teammate comes (alone: the run is lost) */
function knockedOut() {
  Fight.down = true
  const r = myReport()
  if (r) r.down = true
  const others = roster().filter((m) => m.address !== myAddress() && m.report && !m.report.down && m.report.run === fight().run)
  const name = myReportR()?.name || ''
  if (others.length) {
    voice('named', name)
    hint('FIRED! WAIT FOR HELP', 6)
    pinPlayer(true)
  } else voice(name ? 'named' : 'fired', name)
}
function revived() {
  Fight.down = false
  Fight.hearts = 1
  safe = 2.5
  const r = myReport()
  if (r) {
    r.down = false
    r.hearts = 1
  }
  pinPlayer(false)
  hint('BACK ON YOUR FEET!', 2.5)
  sfx('ding', undefined, 0.8, 1.2)
}

// ───────────────────────── you provoke him, you hit him ─────────────────────────
/** tell the driver what this client's player did to him (`kind`: 'stomp' is a blow, 'ember' fills his rage) */
function report(kind: string, seq: number) {
  const r = myReport()
  if (r) {
    r.hitN += 1
    r.hitSeq = seq
    r.hitKind = kind
    r.run = fight().run
  }
  console.log(`[fight] ${kind.toUpperCase()} seq=${seq}`)
}
/** everybody sees him provoked: he flinches, growls, his fire flares (the gauge itself is the driver's) */
let lastFlinch = -10
let rageSeen = 0
function flinch(by: string) {
  lastFlinch = now
  const sk = skullNow()
  burst(sk, 'embers', 1.1)
  flash(sk, 6)
  felt('roar', 1, 1)
  shake(0.35)
  Fight.provoked = 1.2
  Fight.provokedBy = by
}

// ───────────────────────── the slump: his skull down, the stomp ─────────────────────────
/** his skull comes down: the colliders of the route go where the pose puts them (fists as steps, the skull's top) */
function slumpDown(seq: number) {
  const c = worldAt(SKULL_TOP, 0, SLUMP_TIP, 0)
  const top = c.y
  slump = { crown: Vector3.create(c.x, top, c.z), open: true, seq }
  stomped = false
  // the skull: a box you can stand on, its top at the skull's top
  const bottom = DESK.y
  const tr = Transform.getMutable(skullBox)
  tr.position = Vector3.create(c.x, (top + bottom) / 2, c.z)
  tr.scale = Vector3.create(SKULL_HALF.x * 2, top - bottom, SKULL_HALF.z * 2)
  // his fists beside it: steps up
  SLUMP_FISTS.forEach((f, i) => {
    const w = worldAt(f.at, 0, 0, 0)
    const st = Transform.getMutable(stepBoxes[i])
    st.position = Vector3.create(w.x, DESK.y + f.top / 2, w.z)
    st.scale = Vector3.create(f.half * 2, f.top, f.long * 2)
  })
  SLUMP_HANDS.forEach((h, i) => {
    const w = worldAt(Vector3.create(h.x, 0, h.z), 0, 0, 0)
    const st = Transform.getMutable(stepBoxes[SLUMP_FISTS.length + i])
    st.position = Vector3.create(w.x, DESK.y + h.y / 2, w.z)
    st.scale = Vector3.create(1.6, h.y, 2)
  })
  SLUMP_ARMS.forEach((a, i) => {
    const f = worldAt(a.from, 0, 0, 0)
    const t = worldAt(a.to, 0, 0, 0)
    const st = Transform.getMutable(stepBoxes[SLUMP_FISTS.length + SLUMP_HANDS.length + i])
    st.position = Vector3.lerp(f, t, 0.5)
    st.rotation = Quaternion.fromLookAt(f, t)
    st.scale = Vector3.create(1.8, 1.8, Vector3.distance(f, t))
  })
  if (Fight.crew > 1) {
    const pw = worldAt(PIN_AT, 0, 0, 0)
    lay(pinRing, pw.x, pw.z, 5, 5, 0, 0.1)
  }
  // the desk lit by his fire under and in front of his face
  lay(slumpGlow, c.x, c.z - 3.5, 14, 11, 0, 0.06)
  // the way up, shown once a tantrum: desk, hand, forearm, crown, one after the other
  routeT = 0
  console.log(`[fight] slump: skull top ${xyz(slump.crown)} steps ${SLUMP_FISTS.map((f) => xyz(worldAt(f.at, 0, 0, 0))).join(' ')} (top ${SLUMP_FISTS[0].top})`)
}
function slumpUp() {
  slump = null
  if (Fight.vulnerable === 'skull') Fight.vulnerable = ''
  // (shrunk where they stand, never moved away: a collider moved from under a player carries them with it)
  for (const e of [skullBox, ...stepBoxes]) Transform.getMutable(e).scale = Vector3.Zero()
  hide(pinRing)
  hide(slumpGlow)
  for (const e of routeFx) hide(e)
  routeT = -1
  Fight.pinned = false
  const r = myReport()
  if (r && r.pin) r.pin = false
}
/** the way up, lit one step after another (twice), on the real surfaces: the desk by his hand, his hand, his forearm,
 *  the top of his skull */
function runRoute(dt: number) {
  if (!slump || routeT < 0) return
  routeT += dt
  const side = SLUMP_FISTS[1]
  const f = worldAt(side.at, 0, 0, 0)
  const arm = SLUMP_ARMS[0]
  const up = worldAt(Vector3.create(arm.to.x + (arm.from.x - arm.to.x) * 0.25, 0, arm.to.z + (arm.from.z - arm.to.z) * 0.25), 0, 0, 0)
  const c = slump.crown
  // where to jump from (the desk on the near side of his forearm, toward his head), the forearm, up his sleeve, the temple
  const steps = [
    { x: f.x - side.half - 1.3, z: f.z, y: 0.02, size: 2.6 },
    { x: f.x, z: f.z, y: side.top + 0.05, size: 2.4 },
    { x: up.x, z: up.z, y: arm.to.y + 0.9 - (arm.to.y - arm.from.y) * 0.25 + 0.05, size: 2.2 },
    { x: c.x, z: c.z, y: c.y - DESK.y + 0.05, size: 2.6 }
  ]
  const per = 0.45
  const i = Math.floor(routeT / per)
  steps.forEach((st, k) => {
    const on = i % 4 === k && routeT < per * 8
    if (on) lay(routeFx[k], st.x, st.z, st.size, st.size, 0, st.y)
    else hide(routeFx[k])
  })
  if (routeT > 0 && routeT - 0.02 < 0.02) lesson('CLIMB HIS ARM!', () => routeT >= per * 4 || !slump, 'climb')
  // the prompt once the way up has been shown
  if (routeT >= per * 4 && Fight.vulnerable !== 'skull') Fight.vulnerable = 'skull'
  if (routeT >= per * 8) routeT = -1
}

/** this client's player on top of his skull: the stomp */
function runSlump(p: Vector3) {
  if (!slump) return
  const r = myReport()
  // the pin: a second player standing on the gold ring holds him down longer
  if (Fight.crew > 1) {
    const pw = worldAt(PIN_AT, 0, 0, 0)
    const on = flatDist(p, pw) < 2.5 && p.y < DESK.y + 1 && !Fight.down
    if (r && r.pin !== on) r.pin = on
  }
  Fight.pinned = roster().some((m) => m.report?.pin)
  if (!slump.open || stomped || Fight.down) return
  const c = slump.crown
  if (Math.abs(p.x - c.x) < SKULL_HALF.x + 0.6 && Math.abs(p.z - c.z) < SKULL_HALF.z + 0.6 && p.y > c.y - 0.6 && p.y < c.y + 2.5) {
    stomped = true
    slump.open = false
    report('stomp', slump.seq)
    // the biggest moment of the fight: everything he drives holds a fifth of a second, a white-hot flash, a ring, bone
    // chips and sparks off his temple, the heaviest sounds together, the camera punched toward it, his whole body
    // white-hot for a few frames, a new crack that stays on his skull; the player thrown up and back onto the desk
    Fight.hitFlash = 0.3
    shake(1.3)
    hitStop(0.26)
    flash(c, 14)
    burst(c, 'chips', 3)
    burst(Vector3.create(c.x, c.y + 0.5, c.z), 'fire', 1.6)
    burst(Vector3.create(c.x, c.y + 0.3, c.z), 'embers', 2)
    shockwave(c.x, c.z, 12)
    felt('pow', 1, 0.9)
    felt('crack', 1, 0.9)
    felt('boom', 1, 1)
    duckMusic(0.45)
    cameraPunch(c)
    cameraKick(1.2)
    flashBoss(0.22)
    // he convulses; the desk shakes and what is on it jumps
    jolt(14, 0.8)
    for (const [x, z] of [[-13, 1], [19, 1.5], [-8.5, 6], [12.5, 6.8], [0, -4]]) burst(Vector3.create(DESK.x + x, DESK.y + 0.6, DESK.z + z), 'dust', 0.8)
    stompFx(c)
    cracks = Math.min(9, cracks + 1)
    if (Fight.hits >= 8) Fight.crawl = 1.1
    Physics.applyImpulseToPlayer(Vector3.create(0, 10, -6))
    safe = 2.5
  }
}

// ───────────────────────── a new run, a new move ─────────────────────────
function resetLocal() {
  carrying = false
  deadT = 0
  fightT = 0
  cracks = 0
  for (const q of crackQuads) hide(q)
  Fight.crawl = 0
  Fight.aimOn = false
  clearMove()
  clearHazards()
  slumpUp()
  endCinematic()
  Fight.cinematic = false
  Fight.rage = 0
  Fight.hp = 9
  Fight.phase = 1
  Fight.hearts = 3
  Fight.down = false
  Fight.clock = FIGHT_SECS
  Fight.hits = 0
  Fight.phaseHits = 0
  Fight.elapsed = 0
  Fight.round = 0
  Fight.result = ''
  Fight.vulnerable = ''
  Fight.clockedOut = ''
  Fight.stolen = 0
  Fight.hurts = 0
  Fight.prompt = ''
  phaseSeen = 1
  emberSeq = -1
  hurtThisRun = false
  scorched.clear()
  clearGroove()
  refreshProps()
  pinPlayer(false)
  tipTo = 0
  yawTo = 0
  slideTo = 0
  hide(liftT)
  elevatorLight(0)
  showLift(false)
  arena(1, true)
  const r = myReport()
  if (r) {
    r.hearts = 3
    r.down = false
    r.pin = false
  }
}

function clearMove() {
  for (const e of [...rings, ...closers, lane, heat, scytheLane, ...scytheFan]) hide(e)
  for (const e of embersFx) embersAt(e, null)
  fireOn(splash, false)
  if (boss) {
    bossBreath(boss, false)
    bossSmoke(boss, false)
  }
  cigarInHand(false)
  fireOn(laneFireE, false)
  emitterOn(scythe, false)
  if (spotLeft <= 0) {
    emitterOn(spot, false)
    beams(null, DESK, 'off', 0)
  }
  emitterOn(wallL, false)
  emitterOn(wallR, false)
  wallOn = false
  Fight.warn = 0
}

const chainOf = (phase: Phase, loop: number): Step[] => TEST_CHAIN ?? (phase === 1 && loop === 0 ? LESSON : CHAINS[phase])
const stepOf = (phase: Phase, idx: number, loop = fight().loop): Step => {
  const chain = chainOf(phase, loop)
  return chain[idx % chain.length]
}
function mulberry(a: number) {
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let x = Math.imul(a ^ (a >>> 15), 1 | a)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

/** every client: the shared fight says he starts something new */
function begin() {
  const s = fight()
  const ph = Math.max(1, Math.min(3, s.phase)) as Phase
  rng = mulberry(s.seed * 7919 + s.seq * 104729)
  done = false
  mt = 0
  landed = false
  feinted = false
  stampLocked = false
  slumpDone = false
  clearMove()
  if (slump && s.move !== 'reel') slumpUp()
  Fight.crew = Math.max(1, s.crew)
  if (ph !== phaseSeen) {
    phaseSeen = ph
  }
  Fight.phase = ph
  hazardsPhase(ph)
  Fight.hits = s.hits
  Fight.hp = 9 - s.hits
  Fight.phaseHits = s.hits - (ph - 1) * 3
  step = ['reel', 'tantrum', 'rage', 'rise', 'clock', 'taunt', 'lean', 'intro', 'death'].includes(s.move) ? { m: s.move as Move } : stepOf(ph, s.idx)
  Fight.move = step.m
  const sp = SPEED[ph]
  const p = targetPos()
  yawRate = 5
  console.log(`[fight] move ${step.m} seq=${s.seq} phase=${ph} idx=${s.idx} target=${s.target.slice(0, 8)} crew=${s.crew}`)
  switch (step.m) {
    case 'intro':
      return beginIntro()
    case 'death':
      return die()
    case 'reel': {
      // he reels: everybody sees the blow land (and the skull comes up)
      slumpUp()
      stuck = false
      tipTo = 0
      slideTo = 0
      Fight.lastHit = s.lastHitKind
      Fight.hitFlash = Math.max(Fight.hitFlash, 0.3)
      Fight.round = s.loop
      play('hit', 1)
      const sk = skullNow()
      burst(sk, 'embers', 1.2)
      flash(sk, 9)
      felt('roar', 1, 1)
      shake(0.6)
      // he yells: in turn
      if (s.hits % 3 !== 0) voice((['skull', 'insolent', 'regret'] as VoiceId[])[(s.hits - 1) % 3])
      gutter = 1.3
      go('stagger')
      return
    }
    case 'tantrum':
      // full of rage: he pounds the desk, roars, then slumps with his skull low over it
      pounds = 0
      yawTo = 0
      slideTo = 0
      clearEmbers()
      voice('roar')
      lesson('JUMP THE POUNDING!', () => pounds >= POUNDS[Fight.phase] || slump !== null, 'tantrum')
      play('tantrum', TANTRUM_SPEED)
      go('windup')
      return
    case 'rise':
      // nobody stomped him: he gets up and mocks you
      yawTo = 0
      play('taunt', 1)
      voice(rng() < 0.5 ? 'laugh' : 'backtowork')
      go('lean')
      return
    case 'rage':
      play('roar', 1.4)
      voice(ph === 2 ? 'regret' : 'overtime')
      felt('roar', 1, 0.95)
      shake(1)
      yawTo = 0
      arena(ph)
      if (Fight.hearts < Fight.maxHearts && !Fight.down) Fight.hearts += 1
      if (Fight.down) revived()
      const r = myReport()
      if (r) r.hearts = Fight.hearts
      hint('+1 HEART', 2)
      if (ph === 3) ringPhone(14)
      faceShot(world(IDLE_SKULL), 3.6, 26, 16)
      go('rise')
      return
    case 'clock':
      yawTo = 0
      play('lean', 0.9)
      leanShot = true
      go('lean')
      return
    case 'taunt':
      play('taunt', 1)
      voice('laugh')
      go('lean')
      return
    case 'lean':
      yawTo = aim(LEAN_SKULL, p).yaw
      yawRate = 4
      play('lean', 0.9)
      leanShot = true
      go('lean')
      return
    case 'roll': {
      const n = step.n ?? 1
      let side = rng() < 0.5 ? 1 : -1
      yawTo = 0
      slideTo = 0
      // the first roll after the lesson is his mug: he swats it off its place at the player, it rolls and stays there
      // (the cover from his breath later); every other roll is a rack of his pens from the desk's sides, lane by lane
      swatKind = !step.lesson && !propSwatted('mug') ? 'mug' : ''
      swatDone = false
      rollTaunt = false
      let delay = 0
      if (swatKind) rollEnd = SWAT_MUG.len + 1.8
      else {
        const rp = ramp()
        const racks = step.lesson ? n : n + rp.racks
        for (let w = 0; w < racks; w++) {
          const speed = (step.lesson ? 5.5 : ROLL_SPEED[ph] * rp.roll) + (w > 0 ? rng() * 2 - 0.5 : 0)
          // (by the end: from both sides at once, lane by lane)
          LANES.forEach((z, i) => spawnRoller('pen', z, rp.both && !step.lesson && i % 2 === 1 ? -side : side, speed, delay + (rng() - 0.5) * 0.12))
          delay += (1.5 + rng() * 0.8 - (ph === 3 ? 0.3 : 0)) / rp.roll
          side = racks === 3 && w === 0 && rng() < 0.4 ? side : -side
        }
        rollEnd = delay + 1.0 + (EDGE_X * 2 + 6) / (ROLL_SPEED[ph] * rp.roll)
        dir = side
      }
      if (step.eyes) {
        spotLeft = rollEnd
        spotAge = 0
        beamHeading = Math.PI
        burnAt = Vector3.create(DESK.x, DESK.y + 0.08, DESK.z + 3)
        burnHurt = 0
        flareEyes(1.2)
      }
      if (s.idx === 0 && rng() < 0.6) voice('paperwork')
      if (ph === 3 && s.loop === 0 && s.idx === 0) ringPhone(14)
      if (step.lesson) lesson('JUMP IT! (SPACE)', () => me()!.y > DESK.y + 0.8 || nextPass(me()!) === Infinity)
      else if (swatKind) teach('mug', 'DODGE THE MUG!', 3)
      else teach('roll', 'JUMP WHAT ROLLS! (SPACE)', 3)
      play(swatKind ? 'swatMug' : 'sweep', swatKind ? 1 : sp)
      go('windup')
      return
    }
    case 'slam':
    case 'stamp': {
      // a pound: one fist, aimed at a player (he turns and leans to them, then holds still before it lands)
      poundClip = rng() < 0.5 ? 'poundP' : 'poundN'
      feintLeft = step.feint || (ramp().feint && !step.lesson) ? FEINT_HOLD : 0
      stampAt = Vector3.create(p.x, DESK.y, p.z)
      if (step.m === 'stamp' && s.idx > 0 && stepOf(ph, s.idx - 1).m !== 'stamp') voice('deadline')
      if (step.lesson) lesson('MOVE!', () => landed || flatDist(me()!, stampAt) > POUND_R + 0.6)
      else if (step.m === 'slam') teach('slam', 'JUMP THE SHOCKWAVE!', 3)
      else teach('stamp', 'GET OUT FROM UNDER!', 3)
      play(poundClip, sp * ramp().tell)
      go('windup')
      return
    }
    case 'flick':
      // he takes his cigar from the ashtray, draws on it, and flicks its stubs at you, three snaps of the wrist
      yawTo = clamp(aim(FLICK_COAL, p).yaw * 0.5, -20, 20)
      slideTo = 0
      flickSpots = []
      flickSnap = 0
      flickTook = false
      play('flick', FLICK_SPEED)
      go('windup')
      return
    case 'sweep': {
      // his forearm laid flat and dragged across the desk (scytheL from the players' left, scytheR from their right)
      dir = step.side ?? 1
      yawTo = 0
      // he slides nearer or back so that his dragged forearm runs over the player he is after, wherever they stand
      slideTo = sweepSlide(p)
      scytheHit = false
      scytheSide = 0
      scytheSd = null
      play(dir < 0 ? 'scytheL' : 'scytheR', sp * 0.9 * ramp().tell)
      if (s.idx > 0 && stepOf(ph, s.idx - 1).m !== 'sweep') voice('cleanout')
      teach('sweep', 'JUMP HIS ARM!', 3)
      go('windup')
      return
    }
    case 'eyes':
      yawTo = 0
      burnAt = Vector3.create(DESK.x, DESK.y + 0.08, DESK.z + 3)
      burnHurt = 0
      spotLeft = EYES_LEN + 0.9
      spotAge = 0
      beamHeading = Math.PI
      flareEyes(EYES_AT / sp)
      teach('eyes', 'KEEP MOVING!')
      play('eyes', sp)
      go('windup')
      return
    case 'breath':
      // (his head sweeps from the players' left to their right in the clip: the pivot turns the same way, wider)
      dir = -1
      sweepFrom = BREATH_ARC[ph] * ramp().breath
      yawTo = sweepFrom
      yawRate = 3
      laneHurt = 0
      voice('company')
      // (one instruction: the move's own cue says to get behind cover)
      play('breath', BREATH_SPEED[ph])
      go('windup')
      return
    case 'smoke':
      yawTo = 0
      wallOn = false
      voice('smokebreak')
      teach('smoke', 'FIND THE GAP!', 3)
      play('cigar', 1)
      go('windup')
      return
  }
}
let rollEnd = 0
let rollTaunt = false
let swatKind: '' | 'mug' = ''
let swatDone = false
let holdFor = 0
/** the props model as it stands: with or without the pen and the mug in their places */
function refreshProps() {
  const e = setParts['set-props']
  if (!e) return
  const pen = propSwatted('pen')
  const mug = propSwatted('mug')
  const src = `assets/models/set-props${pen && mug ? '-bare' : pen ? '-nopen' : mug ? '-nomug' : ''}.glb`
  mugAtHome(!mug)
  if (GltfContainer.get(e).src !== src) GltfContainer.getMutable(e).src = src
}
let leanShot = false
/** a directed shot of his face: from in front of it, a little below, gliding in; the players' controls are taken for
 *  it (only his rage roar between phases uses it: nothing attacks then) */
function faceShot(sk: Vector3, len: number, far: number, near: number) {
  const from = Vector3.create(sk.x + 4, Math.max(DESK.y + 1.6, sk.y - 3), sk.z - far)
  const to = Vector3.create(sk.x + 2, Math.max(DESK.y + 1.8, sk.y - 1.5), sk.z - near)
  cinematic(from, sk, len, { to, lookTo: sk, fov: 50, blend: 0.45, hold: true })
}

/** one frame of the move under way on this client; sets `done` when it is over */
function runMove(dt: number, p: Vector3) {
  const ph = Fight.phase
  const sp = SPEED[ph]
  const tgt = targetPos()
  switch (step.m) {
    case 'reel':
      if (mt > 1.7) done = true
      return
    case 'rage':
      if (mt > 1.2 && mt - dt <= 1.2) burst(world(IDLE_SKULL), 'embers', 1.4)
      if (mt > 3.8) {
        done = true
        if (inCinematic()) endCinematic()
      }
      return
    case 'tantrum':
      return runTantrum(dt, p)
    case 'rise':
      if (ct >= 2.9) done = true
      return
    case 'clock':
      // surprise: he reaches past you for the clock and moves it on
      if (ct >= LEAN.laugh && ct - dt * applied < LEAN.laugh) {
        felt('laugh', 1)
        Fight.clockSteal = 2.2
        Fight.stolen += 20
        Fight.clock = Math.max(5, Fight.clock - 20)
        if (amDriver()) dClock = Math.max(5, dClock - 20)
        voice('pay')
        hint('HE STOLE 20 SECONDS!', 3)
        shake(0.5)
        sfx('tick', undefined, 1, 0.7)
      }
      if (ct >= LEAN.len) done = true
      return
    case 'taunt':
      if (ct >= 2.9) done = true
      return
    case 'lean':
      if (ct >= LEAN.hands && ct - dt * applied < LEAN.hands) {
        for (const h of LEAN_HANDS) {
          const w = world(h)
          shockwave(w.x, w.z, 8)
        }
        felt('slam', 0.9, 1)
        shake(0.3)
      }
      if (ct >= LEAN.laugh && ct - dt * applied < LEAN.laugh) felt('laugh', 1)
      if (ct >= LEAN.len) done = true
      return
    case 'roll': {
      if (spotLeft > 0) runSpot(dt, p, tgt, swatKind !== '' || mt > 0.9)
      if (swatKind) {
        Fight.warn = !swatDone ? Math.min(1, ct / SWAT_MUG.contact) : 0
        if (!swatDone && ct >= SWAT_MUG.contact) {
          // his hand meets it: it leaves his hand toward the player he is after
          swatDone = true
          const from = worldAt(SWAT_MUG.at, yaw, 0, slide)
          const to = targetPos()
          const dx = to.x - from.x
          const dz = Math.min(-2, to.z - from.z)
          const d = Math.hypot(dx, dz)
          // (it stops 3 m past the player, or 3 m short of them where past would leave the arena: never on them, and it
          // stays as the cover from his breath later)
          let room = 0
          while (room < 40) {
            const q = Vector3.create(from.x + (dx / d) * (room + 0.5), 0, from.z + (dz / d) * (room + 0.5))
            if (q.z < FRONT_Z + 1.5 || Math.abs(q.x - DESK.x) > SIDE_X - 1.5) break
            room += 0.5
          }
          const dist = d + 3 <= room ? d + 3 : Math.max(3, d - 3)
          swatProp('mug', Vector3.create(from.x, DESK.y, from.z), dx, dz, step.lesson ? 9 : 15, dist)
          refreshProps()
          felt('pow', 1, 0.85)
          sfx('crash', undefined, 0.9)
          shake(0.3)
          if (Fight.state === 'windup') go('strike')
          if (TEST_HOLD_CONTACTS) holdFor = 2.5
          console.log(`[fight] swat mug at ${xyz(from)}`)
        }
      } else {
        // the rack: his hand sweeps the desk's side and the pens come
        if (mt > 0.9 && Fight.state === 'windup') {
          sfx('slam', world(Vector3.create(dir * 9, 1, -7)), 0.6, 1.2)
          go('strike')
        }
        Fight.warn = Fight.state === 'windup' ? Math.min(1, mt / 0.9) : 0
        // (while his pens roll he does not stand frozen: he laughs at you, then watches you, his head following)
        if (mt > 1.7 && !rollTaunt) {
          rollTaunt = true
          play('taunt', 1)
        }
        if (mt > 4.6) yawTo = clamp(aim(IDLE_SKULL, tgt).yaw * 0.5, -25, 25)
      }
      if (mt > rollEnd) done = true
      return
    }
    case 'slam':
      return runSlam(dt, p, sp)
    case 'stamp':
      return runSlam(dt, p, sp)
    case 'flick':
      return runFlick(dt, p, tgt)
    case 'sweep':
      return runSweep(dt, p)
    case 'eyes':
      runSpot(dt, p, tgt, ct >= EYES_AT)
      Fight.warn = ct < EYES_AT ? ct / EYES_AT : 0
      if (ct >= EYES_AT && Fight.state === 'windup') go('strike')
      if (spotLeft <= 0) done = true
      return
    case 'breath':
      return runBreath(dt, p)
    case 'smoke':
      return runSmoke(dt, p)
  }
}

/** pounds (each a shockwave to jump), a roar, then the slump: his skull down between his fists until the window ends */
let pounds = 0
let slumpT = 0
let twitch = 0
let emberRain = 0
function runTantrum(dt: number, p: Vector3) {
  const ph = Fight.phase
  // his pounds: a shockwave each (the first POUNDS of them), to jump
  if (pounds < TANTRUM.pounds.length && ct >= TANTRUM.pounds[pounds]) {
    const mid = world(POUND_MID)
    // (his slaps come every half second; the shockwaves leave on a steady beat a jump can follow: one per WAVE_BEAT)
    if (pounds === 0) for (let k = 0; k < POUNDS[ph] + ramp().waves; k++) spawnWave(mid.x, Math.min(mid.z, BACK_Z - 0.5), WAVE_SPEED[ph] * ramp().wave, k * WAVE_BEAT)
    shockwave(mid.x, mid.z, 12)
    decal('crack', mid.x, mid.z, 6, 40)
    if (flatDist(p, mid) < POUND_R + 1 && p.y < DESK.y + 3) hurtPlayer(mid, 1, 'pound')
    felt('slam', 1, Math.min(1, 0.85 + pounds * 0.05))
    if (pounds === 0) felt('boom', 1, 1)
    duckMusic(0.25)
    shake(0.7)
    pounds += 1
  }
  Fight.warn = ct < TANTRUM.pounds[2] ? Math.min(1, ct / TANTRUM.pounds[0]) : 0
  if (Fight.state === 'windup' && ct >= TANTRUM.pounds[2]) {
    go('strike')
  }
  if (ct >= TANTRUM.down && ct - dt * applied < TANTRUM.down) {
    felt('slam', 1, 0.8)
    felt('boom', 0.8, 1)
    sfx('crash', undefined, 1)
    shake(0.5)
    voice('wheeze')
  }
  // his skull is down: the window. The clip's hold lasts 5 s; it runs faster for a shorter window, and stops near its
  // end for a longer one (or while a second player holds the pin)
  if (!slump && !slumpDone && ct >= TANTRUM.hold) {
    slumpDown(fight().seq)
    slumpLeft = SLUMP_T[ph] / (1 + 0.12 * (Fight.crew - 1))
    pinLeft = PIN_HOLD
    Fight.windowMax = slumpLeft
    holdSpeed = Math.min(2, (TANTRUM.holdEnd - TANTRUM.hold) / slumpLeft)
    curSpeed = Math.max(1, holdSpeed)
    go('rest')
  }
  if (slump) {
    if (Fight.pinned && pinLeft > 0) pinLeft -= dt
    else slumpLeft -= dt
    Fight.windowLeft = Math.max(0, slumpLeft)
    // the clip waits near the hold's end while the window still runs
    stuck = slumpLeft > 0.15 && ct >= TANTRUM.holdEnd - 0.25
    // on the way up: his right forearm twitches (a little shockwave off it), embers fall off his fire round his head
    twitch -= dt
    if (twitch <= 0) {
      twitch = 1.5
      const f = SLUMP_FISTS[0]
      const w = worldAt(f.at, 0, 0, 0)
      shockwave(w.x, w.z, 7)
      felt('slam', 0.7, 1)
      if (Math.abs(p.x - w.x) < f.half + 0.5 && Math.abs(p.z - w.z) < f.long + 0.5 && p.y > DESK.y + f.top - 0.6 && p.y < DESK.y + f.top + 1.2) {
        hurtPlayer(Vector3.create(w.x + 2, DESK.y, w.z), 0.7, 'twitch')
      }
    }
    // (none in the first phase: the climb is learnt there)
    emberRain -= ph > 1 ? dt : 0
    if (emberRain <= 0) {
      // (on the way up only: between his skull and his forearms, never in front of his face where you wait)
      emberRain = 1.4
      const c = slump.crown
      const side = rng() < 0.5 ? -1 : 1
      spawnEmber(Vector3.create(c.x, c.y + 6, c.z), c.x + side * (2.6 + rng() * 2), c.z + (rng() - 0.5) * 2, 0, 0.8, false, 0)
    }
    if (slumpLeft <= 0 || !slump.open) {
      slumpUp()
      slumpDone = true
      stuck = false
      curSpeed = 1
      go('strike')
    }
    return
  }
  if (slumpDone && ct >= TANTRUM.len - 0.05) {
    play('idle', 1, true)
    done = true
  }
}
let holdSpeed = 1
let slumpDone = false
let slumpLeft = 0
let pinLeft = 0
let poundClip = 'poundP'
/** where his pounding fist lands for a target at `q`: turned to it, slid toward or away so his reach meets it */
function poundReach(q: Vector3) {
  const f = POUND_FIST[poundClip]
  const reach = Math.hypot(f.x, f.z)
  const ya = clamp(wrap(angOf(q.x - base.x, q.z - base.z) - angOf(f.x, f.z)), -YAW_MAX, YAW_MAX)
  const d = Math.hypot(q.x - base.x, q.z - base.z)
  const sl = clamp(d - reach, SLIDE_MIN, SLIDE_MAX)
  return { ya, sl, land: worldAt(f, ya, 0, sl) }
}
function runSlam(dt: number, p: Vector3, sp: number) {
  const stamp = step.m === 'stamp'
  if (!landed) {
    // aimed: he turns and leans toward the player he is after, then holds still the last moment so it can be dodged
    const left = (POUND.at - ct) / Math.max(0.1, sp)
    if (left > AIM_LOCK && !feinted) {
      const r = poundReach(targetPos())
      yawTo = r.ya
      slideTo = r.sl
      yawRate = 5
      stampAt = Vector3.lerp(stampAt, Vector3.create(r.land.x, DESK.y, r.land.z), Math.min(1, dt * 8))
    } else if (!stampLocked) {
      stampLocked = true
      const r = poundReach(stampAt)
      yawTo = r.ya
      slideTo = r.sl
      stampAt = Vector3.create(r.land.x, DESK.y, r.land.z)
      sfx('whoosh', stampAt, 0.8, 0.8)
    }
    // the feint: the fist stops short and hangs there
    if ((step.feint || (ramp().feint && !step.lesson)) && !feinted && ct >= POUND.at - 0.25) {
      feinted = true
      stuck = true
      shake(0.25)
    }
    if (feinted && stuck && feintLeft > 0) {
      feintLeft -= dt
      if (feintLeft <= 0) stuck = false
    }
    Fight.warn = Math.min(1, ct / POUND.at)
    const g = Fight.warn
    const R = stamp ? POUND_R : POUND_R + 0.6
    lay(rings[0], stampAt.x, stampAt.z, R * 2 * (0.5 + 0.5 * g), R * 2 * (0.5 + 0.5 * g), 0, 0.07)
    lay(closers[0], stampAt.x, stampAt.z, R * 2 * (2.2 - 1.2 * g), R * 2 * (2.2 - 1.2 * g), 0, 0.09)
    if (mt < 0.1) embersAt(embersFx[0], stampAt.x, stampAt.z)
    else Transform.getMutable(embersFx[0]).position = Vector3.create(stampAt.x, DESK.y + 0.2, stampAt.z)
    if (ct >= POUND.at) {
      landed = true
      Fight.warn = 0
      hide(rings[0])
      hide(closers[0])
      embersAt(embersFx[0], null)
      const fist = world(POUND_FIST[poundClip])
      console.log(`[fight] pound ${poundClip} lands: mark ${xyz(stampAt)} fist ${xyz(fist)} yaw ${yaw.toFixed(1)} slide ${slide.toFixed(1)}`)
      // (the fist stands about 1.6 m: feet over 2 m clear it)
      const under = flatDist(p, stampAt) < R && p.y < DESK.y + 2
      if (under) hurtPlayer(stampAt, 1.1, stamp ? 'stamp' : 'fist')
      // brought down on fire (a player stood there and got away from under it): he burns his own fist
      if (!under && burningAt(stampAt.x, stampAt.z, 1.5)) provoke('bait')
      shockwave(stampAt.x, stampAt.z, stamp ? 10 : 14)
      decal('crack', stampAt.x, stampAt.z, 7, 40)
      burst(Vector3.create(stampAt.x, DESK.y + 0.5, stampAt.z), 'dust', 1)
      felt('slam', 1, stamp ? 1 : 0.9)
      felt('boom', stamp ? 0.8 : 1, 1)
      duckMusic()
      shake(0.8)
      hitStop(0.08)
      if (step.lesson) lesson('JUMP THE WAVE!', () => me()!.y > DESK.y + 0.8 || nextPass(me()!) === Infinity)
      if (stamp) {
        spawnBurn(stampAt.x, stampAt.z, STAMP_R * 0.85, BURN_LIFE[Fight.phase], 'stamp')
        // the player he went for is beyond his reach (a corner of the arena): a short shockwave out of the fist runs
        // to them and a little past
        const tp = targetPos()
        const far = Math.hypot(tp.x - stampAt.x, tp.z - stampAt.z)
        if (far > R - 0.3) spawnWave(stampAt.x, Math.min(stampAt.z, BACK_Z - 0.5), WAVE_SPEED[Fight.phase], 0.05, far + 3)
      }
      else {
        const n = (step.n ?? 1) + (step.lesson ? 0 : ramp().waves)
        const crew = Fight.crew
        for (let i = 0; i < n; i++) spawnWave(stampAt.x, Math.min(stampAt.z, BACK_Z - 0.5), WAVE_SPEED[Fight.phase] * ramp().wave + (crew > 2 ? 1 : 0), i * WAVE_GAP[Fight.phase])
        shout('SLAM!', 0.6)
      }
      go('strike')
    }
    return
  }
  // planted a moment (that part of the clip runs fast), then he pulls it back
  const planted = ct >= POUND.planted && ct < POUND.lift
  const want = planted ? sp * POUND_HOLD_SPEED : sp
  if (curSpeed !== want) curSpeed = want
  if (ct >= POUND.lift) slideTo = 0
  if (ct >= POUND.len - 0.1) {
    curSpeed = 1
    play('idle', 1, true)
    done = true
  }
}

/** he burnt his own fist, or ate his own ember: everybody sees it; the driver fills his gauge */
function provoke(kind: 'bait' | 'clean' | 'ember') {
  flinch(kind)
  if (kind === 'bait') hint('HE BURNT HIS OWN FIST!', 2.5)
  if (amDriver()) addRage(RAGE[kind], kind)
}
function addRage(k: number, why: string) {
  const s = fightW()
  s.rage = clamp(s.rage + k, 0, 1)
  console.log(`[fight] rage ${k > 0 ? '+' : ''}${k.toFixed(2)} (${why}) -> ${s.rage.toFixed(2)}`)
}

let flickSpots: { at: Vector3; cold: boolean }[] = []
let flickSnap = 0
let flickTook = false
function runFlick(dt: number, p: Vector3, tgt: Vector3) {
  // the cigar leaves the ashtray for his fingers, and goes back
  if (!flickTook && ct >= FLICK.take) {
    flickTook = true
    cigarInHand(true)
    if (TEST_HOLD_CONTACTS) holdFor = 2.5
  }
  if (ct >= FLICK.draw && ct - dt * applied < FLICK.draw) {
    // he draws: the coal glows at his teeth, a wisp of smoke
    const teeth = world(FLICK_TEETH)
    burst(teeth, 'embers', 0.35)
    sfx('smoke', teeth, 0.5, 1.3)
    if (TEST_HOLD_CONTACTS) holdFor = 2.5
  }
  if (ct >= FLICK.drawEnd && ct - dt * applied < FLICK.drawEnd) burst(world(FLICK_TEETH), 'dust', 0.3)
  if (ct >= FLICK.back && ct - dt * applied < FLICK.back) cigarInHand(false)
  Fight.warn = ct < FLICK.snaps[0] ? Math.min(1, ct / FLICK.snaps[0]) : 0
  if (!flickSpots.length && ct >= FLICK.snaps[0] - 0.3) {
    // where they will fall: one at each player's feet (near enough that they must move), the rest on the open desk;
    // one of them cold (6 to 10 m from the player he is after): the one to send back
    const ph = Fight.phase
    const crew = Fight.crew
    const n = step.lesson ? 1 : (ph === 3 ? 4 : 3) + crew + ramp().stubs
    const people = roster().filter((m) => m.report && !m.report.down && m.report.run === fight().run).map((m) => m.at)
    if (!people.length) people.push(tgt)
    const spots: Vector3[] = []
    // (far enough apart that the burn one leaves does not lie on the next, nor on the cold one)
    const free = (x: number, z: number) => spots.every((q) => Math.hypot(q.x - x, q.z - z) > 5.5)
    if (!step.lesson) for (const q of people) spots.push(Vector3.create(clamp(q.x + (rng() - 0.5) * 3, DESK.x - SIDE_X + 1.5, DESK.x + SIDE_X - 1.5), DESK.y, clamp(q.z + (rng() - 0.5) * 3, FRONT_Z + 1.5, BACK_Z - 2)))
    if (step.lesson) {
      const a = rng() * Math.PI * 2
      spots.push(Vector3.create(clamp(tgt.x + Math.cos(a) * 7, DESK.x - SIDE_X + 2, DESK.x + SIDE_X - 2), DESK.y, clamp(tgt.z + Math.sin(a) * 5, FRONT_Z + 2, BACK_Z - 2)))
    }
    for (let k = 0; spots.length < n && k < 60; k++) {
      const x = DESK.x + (rng() * 2 - 1) * (SIDE_X - 2)
      const z = FRONT_Z + 1.5 + rng() * (BACK_Z - FRONT_Z - 3.5)
      // (only the one aimed at a player lands near them: the rest fall well clear of everybody)
      if (free(x, z) && people.every((q) => flatDist(Vector3.create(x, 0, z), q) > ramp().near)) spots.push(Vector3.create(x, DESK.y, z))
    }
    let cold = 0
    let best = -1e9
    spots.forEach((q, i) => {
      if (i < people.length && !step.lesson) return
      const d = flatDist(q, tgt)
      const score = d > 6 && d < 11 ? 10 - Math.abs(d - 8) : -Math.abs(d - 8)
      if (score > best) {
        best = score
        cold = i
      }
    })
    // the cold one goes with the first snap (so it is lying there long enough to be sent back)
    flickSpots = spots.map((q, i) => ({ at: q, cold: i === cold }))
    flickSpots.sort((a, b) => (a.cold ? -1 : b.cold ? 1 : 0))
    emberSeq = fight().seq
  }
  // a snap of the wrist: stubs leave the coal
  while (flickSnap < FLICK.snaps.length && ct >= FLICK.snaps[flickSnap]) {
    const from = world(FLICK_TIP)
    const per = Math.ceil(flickSpots.length / FLICK.snaps.length)
    const group = flickSpots.slice(flickSnap * per, (flickSnap + 1) * per)
    for (const g of group) spawnEmber(from, g.at.x, g.at.z, 0, EMBER_FLIGHT * FLIGHT_BY_PHASE[Fight.phase], g.cold, COLD_LIFE[Fight.phase] / (1 + 0.12 * (Fight.crew - 1)))
    if (group.length) {
      sfx('whoosh', from, 1, 1.2 + flickSnap * 0.1)
      burst(from, 'embers', 0.4)
    }
    if (flickSnap === 0) {
      if (Fight.state === 'windup') go('strike')
      teach('flick', 'OUT OF THE RINGS!', 2.5)
      if (TEST_HOLD_CONTACTS) holdFor = 2.5
    }
    flickSnap++
  }
  if (ct >= FLICK.len - 0.05) {
    play('idle', 1, true)
    done = true
  }
}

/** where his dragged forearm lies at drag fraction u (0..1): elbow and fingertips on the desk (pivot's metres) */
function scytheArm(u: number): [Vector3, Vector3] {
  const [e, f] = scytheLocal(u)
  return [world(e), world(f)]
}
function scytheLocal(u: number): [Vector3, Vector3] {
  const m = dir < 0 ? 1 : -1 // scytheR is scytheL mirrored
  // (the animator's second pass: elbow (-10.2, -5.5) to (3.9, -10.5), fist (-16.5, -6.8) to (9.7, -10.9) over the drag)
  const e = Vector3.create(m * (-10.2 + 14.1 * u), 0, -5.5 - 5.0 * u)
  const f = Vector3.create(m * (-16.5 + 26.2 * u), 0, -6.8 - 4.1 * u)
  return [e, f]
}
/** the arm at `u` with the pivot slid `sl` and not turned */
function scytheArmAt(u: number, sl: number): [Vector3, Vector3] {
  const [e, f] = scytheLocal(u)
  return [worldAt(e, 0, 0, sl), worldAt(f, 0, 0, sl)]
}
/** the slide (pivot along -z) that brings the dragged forearm's path closest over `q`: tried every quarter metre */
function sweepSlide(q: Vector3): number {
  let best = 0
  let bestD = Infinity
  for (let sl = SLIDE_MIN; sl <= SLIDE_MAX; sl += 0.25) {
    for (let u = 0; u <= 1.001; u += 0.05) {
      const [e, f] = scytheArmAt(u, sl)
      const ex = f.x - e.x
      const ez = f.z - e.z
      const k = clamp(((q.x - e.x) * ex + (q.z - e.z) * ez) / (ex * ex + ez * ez || 1), 0.15, 0.85)
      const d = Math.hypot(q.x - (e.x + ex * k), q.z - (e.z + ez * k)) + Math.abs(sl) * 0.01
      if (d < bestD) {
        bestD = d
        best = sl
      }
    }
  }
  return best
}
let scytheHit = false
let scytheSide = 0
let scytheSd: number | null = null
let scythePass = Infinity
function runSweep(dt: number, p: Vector3) {
  const S = SCYTHE
  const u = clamp((ct - S.drag) / (S.dragEnd - S.drag), 0, 1)
  // the fan of its path lights up on the desk during the wind-up
  if (ct < S.drag) {
    Fight.warn = Math.min(1, ct / S.drag)
    for (let i = 0; i < scytheFan.length; i++) {
      const [e, f] = scytheArm(i / (scytheFan.length - 1))
      const mid = Vector3.lerp(e, f, 0.5)
      const len = Vector3.distance(e, f) + 2
      lay(scytheFan[i], mid.x, mid.z, 2.2, len, (Math.atan2(f.x - e.x, f.z - e.z) * 180) / Math.PI, 0.07 + i * 0.002)
    }
  } else {
    Fight.warn = 0
    for (const q of scytheFan) hide(q)
  }
  if (ct >= S.down && Fight.state === 'windup') {
    sfx('whoosh', world(Vector3.create(0, 1, -10)), 1, 0.75)
    go('strike')
  }
  // (for the test switch: when the arm will cross the player, from the clip's own timing)
  scythePass = Infinity
  if (ct < S.lift) {
    const p0 = p
    const sideNow = (() => {
      const [e, f] = scytheArm(u)
      return Math.sign((f.x - e.x) * (p0.z - e.z) - (f.z - e.z) * (p0.x - e.x))
    })()
    for (let k = 1; k <= 60; k++) {
      const tc = ct + k * 0.02 * applied
      const uu = clamp((tc - S.drag) / (S.dragEnd - S.drag), 0, 1)
      const [e, f] = scytheArm(uu)
      const ex = f.x - e.x
      const ez = f.z - e.z
      const kk = ((p0.x - e.x) * ex + (p0.z - e.z) * ez) / (ex * ex + ez * ez || 1)
      if (Math.sign(ex * (p0.z - e.z) - ez * (p0.x - e.x)) !== sideNow && kk > 0 && kk < 1) {
        scythePass = k * 0.02
        break
      }
    }
  }
  // the arm on the desk hurts in a low band: only a jump at the right moment clears its sleeve
  if (ct >= S.down && ct <= S.lift && !scytheHit) {
    const [e, f] = scytheArm(u)
    const ex = f.x - e.x
    const ez = f.z - e.z
    const L2 = ex * ex + ez * ez || 1
    const k = clamp(((p.x - e.x) * ex + (p.z - e.z) * ez) / L2, 0, 1)
    const d = Math.hypot(p.x - (e.x + ex * k), p.z - (e.z + ez * k))
    const side = Math.sign(ex * (p.z - e.z) - ez * (p.x - e.x))
    const crossed = scytheSide !== 0 && side !== scytheSide && k > 0 && k < 1
    // (how fast the sleeve sweeps over where the player is: the time it takes to pass decides the height it clears)
    const sd = (ex * (p.z - e.z) - ez * (p.x - e.x)) / Math.sqrt(L2)
    const v = scytheSd === null ? 8 : Math.max(2, Math.abs(sd - scytheSd) / Math.max(dt, 0.001))
    scytheSd = sd
    if ((d < S.half || crossed) && p.y < DESK.y + clearHeight((S.half * 2) / v)) {
      scytheHit = true
      hurtPlayer(Vector3.create(e.x + ex * k, DESK.y, e.z + ez * k), 0.9, 'sweep')
    }
    scytheSide = side
    decalEvery -= dt
    if (decalEvery <= 0 && ct < S.dragEnd) {
      decalEvery = 0.06
      const q = Vector3.lerp(e, f, Math.random())
      if (Math.abs(q.x - DESK.x) < EDGE_X - 1 && Math.abs(q.z - DESK.z) < EDGE_Z - 1) decal('crack', q.x, q.z, 2.5 + Math.random() * 2, 30)
    }
  }
  if (ct >= S.len - 0.05) {
    play('idle', 1, true)
    scythePass = Infinity
    done = true
  }
}
function layLaneAt(atYaw: number, e: Entity) {
  const r = (atYaw * Math.PI) / 180
  const far = deskEnd(atYaw)
  const near = 7
  const mid = (near + far) / 2
  const piv = pivotPos()
  lay(e, piv.x - Math.sin(r) * mid, piv.z - Math.cos(r) * mid, LANE_SHOW_HALF * 2, far - near, atYaw)
}

/** his eyes' beams: their point on the desk runs after the player he is after, a little slower than you run. Before
 *  they fire (`burning` false) a thin aiming line from each eye for the last AIM_T seconds; then the beams, sparks and a
 *  molten glow where they touch, and a burning groove left behind. What hurts: the point itself (BEAM_R) and the
 *  groove while it is hot (src/eyeFx.ts GROOVE_HURT). */
const AIM_T = 0.5
const BEAM_TURN = 110 // degrees a second the beams' point can turn
let beamHeading = Math.PI
const BEAM_R = 1.9
let spotAge = 0
function runSpot(dt: number, p: Vector3, tgt: Vector3, burning: boolean) {
  spotLeft -= dt
  spotAge += dt
  // they hunt a little slower than a player runs, and turn at most BEAM_TURN degrees a second: a sharp turn shakes them
  const speed = (Fight.phase === 3 ? 6.8 : 6) * ramp().beam
  const dx = tgt.x - burnAt.x
  const dz = tgt.z - burnAt.z
  const n = Math.hypot(dx, dz)
  if (n > 0.01) {
    const want = Math.atan2(dx, dz)
    let d = want - beamHeading
    while (d > Math.PI) d -= Math.PI * 2
    while (d < -Math.PI) d += Math.PI * 2
    const turn = (BEAM_TURN * Math.PI) / 180
    beamHeading += Math.max(-turn * dt, Math.min(turn * dt, d))
    const go = Math.min(speed * dt, n)
    burnAt = Vector3.create(clamp(burnAt.x + Math.sin(beamHeading) * go, DESK.x - SIDE_X, DESK.x + SIDE_X), burnAt.y, clamp(burnAt.z + Math.cos(beamHeading) * go, FRONT_Z, BACK_Z))
  }
  // (during a rack of rollers the beams come at once: their aiming line is their first half second)
  const aiming = step.m === 'eyes' ? !burning && (EYES_AT - ct) / Math.max(0.1, SPEED[Fight.phase]) < AIM_T : spotAge < AIM_T
  const fire = burning && !(step.m !== 'eyes' && spotAge < AIM_T)
  beams(eyesNow(), burnAt, spotLeft <= 0 ? 'off' : fire ? 'fire' : aiming ? 'aim' : 'off', dt)
  if (fire && !spotOn) {
    spotOn = true
    emitterOn(spot, true)
    sfx('fire', burnAt, 0.8, 1.6)
    shake(0.2)
  }
  Transform.getMutable(spot).position = Vector3.create(burnAt.x, DESK.y + 0.3, burnAt.z)
  if (spotOn) {
    grooveTo(burnAt.x, burnAt.z)
    decalEvery -= dt
    if (decalEvery <= 0) {
      decalEvery = 0.5
      decal('scorch', burnAt.x, burnAt.z, 3, 6)
    }
    if ((flatDist(p, burnAt) < BEAM_R || grooveBurns(p.x, p.z)) && p.y < DESK.y + 2.5) {
      burnHurt += dt
      if (burnHurt > 0.3) {
        burnHurt = 0
        hurtPlayer(Vector3.create(burnAt.x, 0, burnAt.z + 0.5), 0.8, 'eyes')
      }
    } else burnHurt = 0
  }
  if (spotLeft <= 0) {
    spotOn = false
    grooveBreak()
    emitterOn(spot, false)
  }
}
let spotOn = false

/** the lane of the breath (and the sweep) at the pivot's present turn: how far along and across it you are */
function inLane(p: Vector3, atYaw = yaw): { along: number; across: number } {
  const piv = pivotPos()
  const r = (atYaw * Math.PI) / 180
  const px = p.x - piv.x
  const pz = p.z - piv.z
  return { along: -px * Math.sin(r) - pz * Math.cos(r), across: px * Math.cos(r) - pz * Math.sin(r) }
}
function deskEnd(atYaw: number): number {
  const r = (atYaw * Math.PI) / 180
  const front = (pivotPos().z - (DESK.z - EDGE_Z)) / Math.max(0.05, Math.cos(r))
  const side = EDGE_X / Math.max(0.05, Math.abs(Math.sin(r)))
  return Math.min(front, side) - 0.5
}
function layLane(atYaw: number) {
  const r = (atYaw * Math.PI) / 180
  const far = deskEnd(atYaw)
  const near = LANE_HURT_FROM + 2
  const mid = (near + far) / 2
  const piv = pivotPos()
  lay(lane, piv.x - Math.sin(r) * mid, piv.z - Math.cos(r) * mid, LANE_SHOW_HALF * 2, far - near, atYaw)
}

/** where the blast comes from for the shadows: his mouth, over the desk at the turn `atYaw` */
const blastFrom = (atYaw: number) => Vector3.add(pivotPos(), Vector3.scale(facing(atYaw), 15.1))
/** is `p` in the shadow of a cover (a prop between it and the blast's source), and which cover */
function coverAt(i: number) {
  const c = COVERS[i]
  const m = mugResting()
  if (i === 1 && m) return { x: m.x - DESK.x, z: m.z - DESK.z, r: 1.1 }
  if (i === 1 && mugSwatted) return { x: 999, z: 999, r: 0 }
  return c
}
function shelter(p: Vector3, src: Vector3): number {
  for (let i = 0; i < COVERS.length; i++) {
    const c = coverAt(i)
    if (scorched.has(i)) continue
    const cx = DESK.x + c.x
    const cz = DESK.z + c.z
    // behind it (from the source), within the shadow's length, and the line from the source passes through it
    const dx = p.x - src.x
    const dz = p.z - src.z
    const len = Math.hypot(dx, dz) || 1
    const ux = dx / len
    const uz = dz / len
    const along = (cx - src.x) * ux + (cz - src.z) * uz
    if (along <= 0 || along >= len) continue
    const off = Math.abs((cx - src.x) * uz - (cz - src.z) * ux)
    if (off < c.r && len - along < SHADOW_LEN) return i
  }
  return -1
}
/** lay each cover's shadow on the desk, pointing away from the blast's source (green: safe) */
function layShadows(src: Vector3) {
  COVERS.forEach((c0, i) => {
    const c = coverAt(i)
    if (scorched.has(i) || c.r === 0) return hide(coverFx[i])
    const cx = DESK.x + c.x
    const cz = DESK.z + c.z
    const a = Math.atan2(cx - src.x, cz - src.z)
    const mid = SHADOW_LEN / 2 + c.r * 0.6
    lay(coverFx[i], cx + Math.sin(a) * mid, cz + Math.cos(a) * mid, c.r * 2, SHADOW_LEN, (a * 180) / Math.PI, 0.085)
  })
}
const scorched = new Set<number>()
let blastYaw = 0
const sheltered = new Set<number>()

function runBreath(dt: number, p: Vector3) {
  if (ct < BREATH.on) {
    Fight.warn = ct / BREATH.on
    layLane(sweepFrom)
    layShadows(blastFrom(yaw))
    return
  }
  if (ct < BREATH.off) {
    if (!landed) {
      landed = true
      Fight.warn = 0
      hide(lane)
      if (boss) bossBreath(boss, true)
      fireOn(laneFireE, true)
      fireOn(splash, true)
      felt('fire', 1, 0.95)
      shake(0.3)
      laneSide = 0
      sheltered.clear()
      go('strike')
    }
    breathAt(ct)
    const k = (ct - BREATH.on) / (BREATH.off - BREATH.on)
    yawTo = sweepFrom + dir * 2 * Math.abs(sweepFrom) * k
    yaw = yawTo
    // the blast's own direction: the pivot's turn plus his head's, 14.5 degrees each way in the clip
    blastYaw = yaw + 14.5 - 29 * k
    {
      // the flames along the desk follow the blast's own direction (his head turns inside the pivot's turn)
      const a = 14.5 - 29 * k
      const r = (a * Math.PI) / 180
      const mid = (BLAST_FROM + LANE_FAR) / 2
      const tr = Transform.getMutable(laneFireE)
      tr.position = Vector3.create(-Math.sin(r) * mid, 0.4, -Math.cos(r) * mid)
      tr.rotation = Quaternion.fromEulerDegrees(0, a, 0)
      // it splashes where the stream meets the desk, thrown on along it
      const sp = Transform.getMutable(splash)
      sp.position = Vector3.create(-Math.sin(r) * 25, 0.5, -Math.cos(r) * 25)
      sp.rotation = Quaternion.multiply(Quaternion.fromEulerDegrees(0, a, 0), Quaternion.fromEulerDegrees(-12, 180, 0))
    }
    const src = blastFrom(blastYaw)
    layShadows(src)
    {
      const r = (yaw * Math.PI) / 180
      const piv = pivotPos()
      const d = (BLAST_FROM + LANE_FAR) / 2
      const rb = (blastYaw * Math.PI) / 180
      lay(heat, piv.x - Math.sin(rb) * d, piv.z - Math.cos(rb) * d, LANE_HALF * 3, LANE_FAR - BLAST_FROM, blastYaw, 0.11)
    }
    // the blast: a thick tongue of fire along the desk; only cover stops it (a jump does not clear it)
    const l = inLane(p, blastYaw)
    const cover = shelter(p, src)
    if (l.along > BLAST_FROM - 1 && l.along < LANE_FAR && Math.abs(l.across) < LANE_HALF && p.y < DESK.y + 3) {
      if (cover >= 0) sheltered.add(cover)
      else {
        laneHurt += dt
        if (laneHurt > LANE_GRACE) {
          laneHurt = 0
          const r = (yaw * Math.PI) / 180
          const sgn = Math.sign(l.across || 1)
          hurtPlayer(Vector3.create(p.x - Math.cos(r) * sgn * 3, 0, p.z + Math.sin(r) * sgn * 3), 0.9, 'breath')
        }
      }
    } else laneHurt = 0
    decalEvery -= dt
    if (decalEvery <= 0) {
      decalEvery = 0.12
      const r = (yaw * Math.PI) / 180
      const d = BLAST_FROM + Math.random() * (LANE_FAR - BLAST_FROM - 8)
      const piv = pivotPos()
      const x = piv.x - Math.sin(r) * d
      const z = piv.z - Math.cos(r) * d
      if (Math.abs(x - DESK.x) < EDGE_X - 1 && Math.abs(z - DESK.z) < EDGE_Z - 1) decal('scorch', x, z, 4 + Math.random() * 2, 30)
    }
    return
  }
  if (landed) {
    landed = false
    if (boss) bossBreath(boss, false)
    fireOn(laneFireE, false)
    fireOn(splash, false)
    hide(heat)
    for (const e of coverFx) hide(e)
    // (a cover that took the blast is scorched black, but still shelters: there is not much on the desk)
    for (const i of sheltered) {
      const c = coverAt(i)
      decal('scorch', DESK.x + c.x, DESK.z + c.z, c.r * 3, 120)
    }
    yawTo = 0
    yawRate = 2.5
  }
  if (ct >= BREATH.len) done = true
}

function runSmoke(dt: number, p: Vector3) {
  const speed = 1
  if (ct >= CIGAR.takes && ct - dt * speed < CIGAR.takes) cigarInHand(true)
  if (ct >= CIGAR.draws && !wallOn && !landed) {
    wallOn = true
    const piv = pivotPos()
    const side = rng() < 0.5 ? -1 : 1
    const tp = targetPos()
    let g = tp.x - DESK.x + side * (7 + rng() * 6)
    if (Math.abs(g) > EDGE_X - 6) g = tp.x - DESK.x - side * (7 + rng() * 6)
    gapX = clamp(g, -EDGE_X + 6, EDGE_X - 6)
    wallZ = piv.z + WALL_FROM
    const left = gapX - WALL_HALF_GAP - 3 + (EDGE_X + 3)
    const right = EDGE_X + 3 - (gapX + WALL_HALF_GAP + 3)
    Transform.getMutable(wall).position = Vector3.create(DESK.x, DESK.y + 2.2, wallZ)
    Transform.getMutable(wallL).position = Vector3.create(-(EDGE_X + 3) + left / 2, 0, 0)
    Transform.getMutable(wallR).position = Vector3.create(gapX + WALL_HALF_GAP + 3 + right / 2, 0, 0)
    smokeStretch(wallL, left)
    smokeStretch(wallR, right)
    emitterOn(wallL, true)
    emitterOn(wallR, true)
    console.log(`[fight] smoke gap at ${(DESK.x + gapX).toFixed(1)}`)
  }
  if (wallOn && !landed) Fight.warn = Math.min(1, Math.max(0, (ct - CIGAR.draws) / (CIGAR.blow - CIGAR.draws)))
  if (ct >= CIGAR.blow && !landed) {
    landed = true
    Fight.warn = 0
    sfx('smoke', world(Vector3.create(0, 10, -5)), 1)
    yawTo = -40
    yaw = -40
    go('strike')
  }
  if (landed && ct < CIGAR.stop) {
    const k = (ct - CIGAR.blow) / (CIGAR.stop - CIGAR.blow)
    yawTo = -40 + 80 * k
    yaw = yawTo
    const gapAng = angOf(gapX, -(pivotPos().z - (DESK.z - 2)))
    if (boss) bossSmoke(boss, Math.abs(wrap(180 + yaw - gapAng)) > 9)
  }
  if (landed && ct >= CIGAR.stop && ct - dt * speed < CIGAR.stop) {
    if (boss) bossSmoke(boss, false)
    yawTo = 0
  }
  if (ct >= CIGAR.back && ct - dt * speed < CIGAR.back) cigarInHand(false)
  if (landed && wallOn) {
    wallZ -= (Fight.phase === 3 ? 7 : 6) * dt
    Transform.getMutable(wall).position = Vector3.create(DESK.x, DESK.y + 2.2, wallZ)
    const inGap = Math.abs(p.x - (DESK.x + gapX)) < WALL_HALF_GAP + 0.6
    if (!inGap && Math.abs(p.z - wallZ) < 1.4 && p.y < DESK.y + 4.5) hurtPlayer(Vector3.create(p.x, 0, wallZ + 3), 1, 'smoke')
    if (wallZ < pivotPos().z + WALL_TO) {
      wallOn = false
      emitterOn(wallL, false)
      emitterOn(wallR, false)
    }
  }
  if (ct >= CIGAR.len && !wallOn) done = true
}

// ───────────────────────── the beginning ─────────────────────────
function beginIntro() {
  hide(notice)
  // (he holds the moment: the cigar goes back to the ashtray as the fight's intro takes over)
  cigarInHand(false)
  Fight.runs += 1
  const s = fight()
  introLong = s.run <= 1 || Fight.result === ''
  if (Fight.result === 'fired' || s.run > 1) introLong = false
  resetLocal()
  const r = myReport()
  if (r) r.run = s.run
  play('roar', 1.6)
  voice(introLong ? 'quit' : 'backtowork', '')
  if (introLong) {
    // his head snaps up from the typing: a close shot on his face as he says it
    const k = world(IDLE_SKULL)
    cinematic(Vector3.create(k.x + 2, DESK.y + 4, k.z - 16), k, 1.5, { to: Vector3.create(k.x + 1, DESK.y + 6, k.z - 11), lookTo: k, fov: 45, blend: 0.25, hold: true })
    Fight.cinematic = true
  }
  felt('roar', 1, 0.95)
  hint('', 0)
  shake(0.5)
  go('intro')
}
function runIntro(dt: number) {
  const p = me() ?? DESK
  if (!introLong) {
    if (t > 2.2) {
      play('idle', 1, true)
      done = true
      go('idle')
    }
    return
  }
  if (t >= 1.6 && t - dt < 1.6) {
    const a = aim(LEAN_SKULL, p).yaw
    const skullAt = world(LEAN_SKULL, a)
    yawTo = a
    yawRate = 4
    play('lean', 0.9)
    const side = p.x > DESK.x ? -1 : 1
    const camFrom = Vector3.create(p.x + side * 8, DESK.y + 2, p.z - 11)
    cinematic(camFrom, Vector3.create(skullAt.x, skullAt.y + 1, skullAt.z), 4.2, {
      to: Vector3.create(p.x + side * 5, DESK.y + 3, p.z - 8), lookTo: Vector3.create(skullAt.x, skullAt.y - 1.5, skullAt.z), fov: 62, blend: 0.7
    })
    Fight.cinematic = true
  }
  if (t >= 1.6 + LEAN.laugh / 0.9 && t - dt < 1.6 + LEAN.laugh / 0.9) {
    felt('laugh', 1)
    voice('intro')
  }
  if (t >= 1.6 + LEAN.len / 0.9) {
    endCinematic()
    Fight.cinematic = false
    yawTo = 0
    play('idle', 1, true)
    done = true
    go('idle')
  }
}

// ───────────────────────── the end ─────────────────────────
function clockText(): string {
  // (the fight's clock shown as the last five minutes before midnight)
  const s = Math.max(0, Math.ceil((Fight.clock * 300) / FIGHT_SECS))
  const gone = 300 - s
  const mm = 55 + Math.floor(gone / 60)
  const ss = gone % 60
  return s <= 0 ? '12:00:00 AM' : `11:${mm}:${ss < 10 ? '0' : ''}${ss} PM`
}
function die() {
  Fight.hp = 0
  Fight.hits = 9
  clearMove()
  clearHazards()
  slumpUp()
  stuck = false
  Fight.vulnerable = ''
  tipTo = 0
  yawTo = 0
  slideTo = 0
  hitStop(0.5)
  shake(1)
  Fight.hitFlash = 0.6
  // (he lies in the tantrum's hold: `deathSlump` starts from it: a last gasp at 12, the jaw drops at 22, he slides
  //  from 40 to 84 while his fire dies to embers, still from 84 with the skull on its cheek at (2.2, 1.91, -3.57))
  play('deathSlump', 1)
  sfx('crack', undefined, 1, 0.7)
  sfx('pow', undefined, 1, 0.6)
  // the last stomp splits his skull: bone and fire burst out of it
  const sk = skullNow()
  burst(sk, 'chips', 1.6)
  burst(sk, 'embers', 1.8)
  flash(sk, 14)
  decal('crack', sk.x, Math.min(sk.z, BACK_Z - 1), 12, 120)
  hint('', 0)
  Fight.result = 'won'
  Fight.wins += 1
  if (!Fight.best || Fight.elapsed < Fight.best) Fight.best = Math.round(Fight.elapsed)
  Fight.clockedOut = clockText()
  console.log(`[fight] WON in ${Fight.elapsed.toFixed(1)} s of fighting, clock ${Fight.clockedOut}; dead air ${deadT.toFixed(1)} of ${fightT.toFixed(1)} s`)
  // close on his face, low, following it as he slides back down the desk
  const f0 = world(SLUMP_SKULL)
  const f1 = world(DEATH_FACE)
  cinematic(Vector3.create(f0.x + 2.5, DESK.y + 1.6, f0.z - 8), f0, 4.2, {
    to: Vector3.create(f1.x + 2, DESK.y + 1.8, f1.z - 9), lookTo: f1, fov: 42, blend: 0.35
  })
  Fight.cinematic = true
  go('dying')
}
function runEnding(dt: number) {
  // (the clip's own clock: last gasp 0.4 s, jaw 0.73, the slide 1.33-2.8, still from 2.8)
  // his fire gutters down to embers through the slide and goes out
  if (t < 1.33) setEyeFire(2)
  else if (t < 2.8) setEyeFire(Math.sin(t * 30) > 0.3 - (t - 1.33) / 1.5 ? 1 : 0)
  else setEyeFire(-1)
  if (t >= 0.73 && t - dt < 0.73) say('death', '', true)
  if (t >= 2.8 && t - dt < 2.8) {
    sfx('crack', world(DEATH_FACE), 0.6, 0.6)
    burst(world(DEATH_FACE), 'embers', 0.5)
  }
  if (t >= 4.2 && t - dt < 4.2) sfx('win', undefined, 0.9)
  // the elevator: a ding, its doors part on light that spills across the dark office floor toward you
  if (t >= 5.2 && t - dt < 5.2) {
    showLift(true)
    endCinematic()
    cinematic(Vector3.create(DESK.x + 26, DESK.y + 2, DESK.z - 4), Vector3.create(LIFT.x, LIFT.y + 14, LIFT.z), 4.6, {
      to: Vector3.create(LIFT.x - 26, LIFT.y + 9, LIFT.z - 70), lookTo: Vector3.create(LIFT.x, LIFT.y + 12, LIFT.z), fov: 55, blend: 1.4
    })
    sfx('ding', Vector3.create(LIFT.x, LIFT.y + 20, LIFT.z - 4), 1)
    shout('THE ELEVATOR IS HERE.', 2.4)
  }
  if (t > 5.8) elevatorLight(Math.min(1, (t - 5.8) / 2.2))
  if (t >= 8 && t - dt < 8) {
    void movePlayerTo({ newRelativePosition: Vector3.create(LIFT.x, LIFT.y + 0.5, LIFT.z - 24), cameraTarget: Vector3.create(LIFT.x, LIFT.y + 10, LIFT.z) })
  }
  if (t >= 10) {
    endCinematic()
    Fight.cinematic = false
    place(liftT, Vector3.create(LIFT.x, LIFT.y + 6, LIFT.z - 1.5), 8)
    hint('WALK INTO THE LIGHT', 30)
    go('won')
  }
}
function anotherNight() {
  hide(liftT)
  sfx('ding', undefined, 0.6, 1.2)
  void movePlayerTo({ newRelativePosition: Vector3.create(DESK.x, DESK.y + 1, FRONT_Z + 2.5), cameraTarget: Vector3.create(DESK.x, DESK.y + 10, DESK.z + 13) })
  // tell the driver (a click in the won state means: another night)
  const r = myReport()
  if (r) r.quitN += 1
}

// ───────────────────────── the driver: moves the shared fight on ─────────────────────────
function pickTarget(seq: number): string {
  const live = roster().filter((m) => m.report && !m.report.down && m.report.run === fight().run && m.report.onDesk)
  const all = live.length ? live : roster()
  return all.length ? all[seq % all.length].address : ''
}
function crewCount(): number {
  return Math.max(1, roster().filter((m) => m.report && !m.report.down && m.report.run === fight().run).length)
}
/** the driver writes the next thing he does */
function next(move: Move | 'chain', idx = 0) {
  const s = fightW()
  s.seq += 1
  s.idx = idx
  s.move = move === 'chain' ? stepOf(Math.max(1, Math.min(3, s.phase)) as Phase, idx).m : move
  s.target = pickTarget(s.seq)
  s.crew = crewCount()
  s.clock = dClock
}
function newRun(mode: 'intro' | 'wait') {
  const s = fightW()
  s.run += 1
  s.mode = mode
  s.phase = TEST_PHASE
  s.hits = (TEST_PHASE - 1) * 3
  s.usedSeq = s.seq
  s.loop = 0
  s.seed = Math.floor(Math.random() * 1e6)
  s.gloat = false
  s.lastHitBy = ''
  s.lastHitKind = ''
  s.why = ''
  s.rage = TEST_RAGE || RAGE.start
  dClock = FIGHT_SECS
  // hurts from the run before do not count against this one
  for (const m of roster()) if (m.report) seen.hurt.set(m.address, m.report.hurtN)
  next(mode === 'intro' ? 'intro' : 'intro', 0)
  if (mode === 'wait') s.move = ''
}
function direct(dt: number) {
  if (!amDriver()) return
  const s = fight()
  const w = fightW
  const meA = myAddress()
  if (s.driver !== meA) {
    w().driver = meA
    dClock = s.clock
    // a new driver remembers what has already been counted
    // (blows are counted once by the opening they used, clicks start a run only while he waits)
    for (const m of roster()) if (m.report) seen.hurt.set(m.address, m.report.hurtN)
  }
  const people = roster()
  // clicks on him: to quit (wait), or for another night (won)
  let clicked = false
  for (const m of people) {
    if (!m.report) continue
    const q = seen.quit.get(m.address) ?? 0
    if (m.report.quitN > q) {
      seen.quit.set(m.address, m.report.quitN)
      clicked = true
    }
  }
  if (s.mode === 'wait') {
    if (people.some((m) => m.report?.onDesk)) dWait += dt
    if (clicked || dWait > AUTO_START) {
      dWait = 0
      newRun('intro')
    }
    return
  }
  if (s.mode === 'won') {
    if (clicked) {
      newRun('wait')
    }
    return
  }
  if (s.mode === 'over') {
    dOver += dt
    if (dOver > 3.4) {
      dOver = 0
      newRun('intro')
    }
    return
  }
  if (s.mode === 'dying') {
    dDying += dt
    if (dDying > 8.6) {
      dDying = 0
      w().mode = 'won'
    }
    return
  }
  // ── the fight ──
  if (s.mode === 'intro' && doneSeq === s.seq) {
    w().mode = 'fight'
    next('chain', 0)
    return
  }
  if (s.mode !== 'fight') return
  dClock = Math.max(0, dClock - dt)
  dClockWrite -= dt
  if (dClockWrite <= 0) {
    dClockWrite = 1
    const ww = w()
    ww.clock = dClock
    ww.elapsed += 1
  }
  if (dClock <= 0) {
    const ww = w()
    ww.mode = 'over'
    ww.why = 'midnight'
    ww.seq += 1
    return
  }
  // everybody down
  const inFight = people.filter((m) => m.report && m.report.run === s.run)
  if (inFight.length && inFight.every((m) => m.report!.down)) {
    const ww = w()
    ww.mode = 'over'
    ww.why = 'hearts'
    ww.seq += 1
    return
  }
  // he hurt somebody: he will gloat
  for (const m of people) {
    if (!m.report) continue
    const h = seen.hurt.get(m.address) ?? 0
    if (m.report.hurtN > h) {
      seen.hurt.set(m.address, m.report.hurtN)
      if (m.report.run === s.run) {
        if (!s.gloat) w().gloat = true
        if (s.move !== 'tantrum') addRage(RAGE.hurt * (m.report.hurtN - h), 'hurt')
      }
    }
  }
  // what the players did to him: an ember back in his face fills his rage (once per flick); a stomp on his slumped
  // skull is a blow (once per tantrum)
  for (const m of people) {
    if (!m.report) continue
    const h = seen.hit.get(m.address) ?? 0
    if (m.report.hitN > h) {
      seen.hit.set(m.address, m.report.hitN)
      if (m.report.run !== s.run || m.report.hitSeq <= s.usedSeq) continue
      const ww = w()
      ww.usedSeq = m.report.hitSeq
      if (m.report.hitKind === 'ember') {
        addRage(RAGE.ember, 'ember')
        continue
      }
      if (m.report.hitKind !== 'stomp' || s.move !== 'tantrum') continue
      const ceil = Math.min(9, s.phase * 3)
      ww.hits = Math.min(ceil, s.hits + TEST_HITS)
      ww.lastHitBy = m.address
      ww.lastHitKind = m.report.hitKind
      ww.rage = TEST_RAGE || RAGE.after
      console.log(`[fight] driver: blow ${ww.hits}/9 by ${m.address.slice(0, 8)} (${m.report.hitKind})`)
      if (ww.hits >= 9) {
        ww.mode = 'dying'
        next('death', 0)
      } else next('reel', -1)
      return
    }
  }
  // full of rage in the middle of a flick: the tantrum comes at once (what he flicked keeps going)
  if (s.rage >= 0.999 && s.move === 'flick' && mt > 1.5) return next('tantrum', s.idx)
  if (doneSeq !== s.seq) return
  // the move is over: what comes next
  const ph = Math.max(1, Math.min(3, s.phase)) as Phase
  if (s.move === 'reel') {
    if (s.hits >= 9) {
      const ww = w()
      ww.mode = 'dying'
      next('death', 0)
      return
    }
    if (s.hits >= ph * 3) {
      w().phase = ph + 1
      next('rage', 0)
      return
    }
    return next('chain', 0)
  }
  if (s.move === 'tantrum') {
    // nobody stomped him: he gets up, mocks you, and it starts again a third full
    w().rage = TEST_RAGE || RAGE.after
    return next('rise', 0)
  }
  if (s.move === 'rage') {
    w().loop = 0
    if (s.phase === 2) return next('clock', 0)
    return next('chain', 0)
  }
  if (s.move === 'clock' || s.move === 'taunt' || s.move === 'lean' || s.move === 'rise') return next('chain', 0)
  // full of rage: the tantrum comes now, between two moves
  if (s.rage >= 0.999 && s.move !== 'intro') return next('tantrum', s.idx)
  advance(s.idx)
}
/** on to the move after `idx` in the chain; at its end, a moment of personality and round again */
function advance(idx: number) {
  const s = fight()
  const chain = chainOf(Math.max(1, Math.min(3, s.phase)) as Phase, s.loop)
  if (idx + 1 < chain.length) return next('chain', idx + 1)
  const ww = fightW()
  ww.loop += 1
  const gloat = s.gloat
  ww.gloat = false
  // a whole chain and nobody hurt: that provokes him
  if (!gloat) addRage(RAGE.clean, 'clean')
  if (TEST_CHAIN) return next('chain', 0)
  if (gloat) return next('taunt', 0)
  if (s.loop % 2 === 1) return next('lean', 0)
  next('chain', 0)
}

// ───────────────────────── the clock of the fight ─────────────────────────
export function setupBossFight() {
  setupFightFx()
  setupFightCam()
  setupFightNet()
  setupArena()
  setupVoice(shout)
  pivot = engine.addEntity()
  Transform.create(pivot, { position: base })
  prewarmHazards()
  prewarmEyeFx()
  rings = [warnRing(), warnRing()]
  closers = [warnCloser(), warnCloser()]
  embersFx = [warnEmbers(), warnEmbers()]
  // the cover's shadows (green: safe from the blast)
  coverFx = COVERS.map(() => quad(TEX('pool'), Color3.create(0.3, 0.55, 1), 0.5, 0.8))
  pinRing = quad(TEX('closer'), Color3.create(1, 0.8, 0.35), 4, 1)
  downRings = [0, 1, 2, 3].map(() => quad(TEX('closer'), Color3.create(0.5, 1, 0.55), 3, 1))
  heat = heatGlow()
  splash = engine.addEntity()
  Transform.create(splash, { parent: pivot, position: Vector3.create(0, 0.5, -LANE_NEAR), rotation: Quaternion.fromEulerDegrees(-12, 180, 0) })
  splashFire(splash)
  // the arena: walls along the front line and both sides, a line of hot coals laid on the wood at their foot
  bounds = [
    { x: DESK.x, z: FRONT_Z - 0.5, w: SIDE_X * 2 + 2, d: 1 },
    { x: DESK.x - SIDE_X - 0.5, z: (FRONT_Z + BACK_Z) / 2, w: 1, d: BACK_Z - FRONT_Z + 1 },
    { x: DESK.x + SIDE_X + 0.5, z: (FRONT_Z + BACK_Z) / 2, w: 1, d: BACK_Z - FRONT_Z + 1 }
  ].map((b) => {
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.create(b.x, DESK.y + 3, b.z), scale: Vector3.Zero() })
    MeshCollider.setBox(e, ColliderLayer.CL_PHYSICS)
    const line = quad(TEX('groove'), Color3.create(1, 0.45, 0.15), 3, 1)
    return { e, line, ...b }
  })
  // behind the fists' reach the desk is his: an invisible wall keeps you from walking in under his chin
  const chin = engine.addEntity()
  Transform.create(chin, { position: Vector3.create(DESK.x, DESK.y + 3, BACK_Z), scale: Vector3.create(EDGE_X * 2, 6, 1) })
  MeshCollider.setBox(chin, ColliderLayer.CL_PHYSICS)
  // the route onto his slumped skull: the skull itself (stand on its top) and his fists beside it (steps)
  const solidBox = () => {
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.create(DESK.x, DESK.y - 40, DESK.z), scale: Vector3.Zero() })
    MeshCollider.setBox(e, ColliderLayer.CL_PHYSICS)
    if (SHOW_TARGETS) {
      MeshRenderer.setBox(e)
      Material.setPbrMaterial(e, { albedoColor: Color4.create(0.3, 1, 0.4, 0.3), transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND, emissiveColor: Color3.create(0.2, 0.8, 0.3), emissiveIntensity: 0.6 })
    }
    return e
  }
  skullBox = solidBox()
  stepBoxes = [...SLUMP_FISTS, ...SLUMP_HANDS, ...SLUMP_ARMS].map(() => solidBox())
  slumpGlow = quad(TEX('pool'), Color3.create(1, 0.55, 0.3), 1.2, 0.7)
  routeFx = [0, 1, 2, 3].map(() => quad(TEX('closer'), Color3.create(1, 0.9, 0.6), 4, 1))
  lane = warnLane()
  scytheLane = warnLane()
  scytheFan = [0, 1, 2, 3, 4].map(() => warnLane())
  laneFireE = engine.addEntity()
  Transform.create(laneFireE, { parent: pivot, position: Vector3.create(0, 0.4, -(BLAST_FROM + LANE_FAR) / 2) })
  laneFire(laneFireE, LANE_FAR - BLAST_FROM, LANE_HALF * 1.4)
  // the shock of his sweep: splinters and dust thrown up along a line from under him to the desk's edge
  scythe = engine.addEntity()
  Transform.create(scythe, { parent: pivot, position: Vector3.create(0, 0.5, -19) })
  emitter(scythe, {
    active: false, loop: true, rate: 160, maxParticles: 160, lifetime: 0.7, gravity: 1.5,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD, shape: ParticleSystem.Shape.Box({ size: Vector3.create(0.8, 0.3, 26) }),
    initialVelocitySpeed: { start: 2, end: 5 }, additionalForce: Vector3.create(0, 2, 0),
    initialSize: { start: 0.78, end: 2.34 }, sizeOverTime: { start: 1, end: 0.3 },
    initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 300),
    initialColor: { start: Color4.create(1, 0.85, 0.5, 1), end: Color4.create(1, 0.5, 0.15, 1) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(1, 0.3, 0.05, 0) },
    texture: { src: TEX('streak') }, blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: false, faceTravelDirection: true
  })
  spot = engine.addEntity()
  Transform.create(spot, { position: Vector3.create(DESK.x, DESK.y - 40, DESK.z) })
  spotFire(spot)
  wall = engine.addEntity()
  Transform.create(wall, { position: Vector3.create(DESK.x, DESK.y - 40, DESK.z) })
  wallL = engine.addEntity()
  wallR = engine.addEntity()
  Transform.create(wallL, { parent: wall })
  Transform.create(wallR, { parent: wall })
  smokeStretch(wallL, 20)
  smokeStretch(wallR, 20)
  skullT = engine.addEntity()
  notice = target('I QUIT!', () => {
    const r = myReport()
    if (r && fight().mode === 'wait') r.quitN += 1
  }, 40)
  liftT = target('WORK ANOTHER NIGHT', () => {
    if (Fight.state === 'won') anotherNight()
  }, 30)
  // the cold ember can also be clicked (E or the mouse) when you stand by it
  emberT = target('GRAB IT', () => grabStub(), 5)
  // what a click while carrying the stub lands on: his head (a ball HEAD_R round it, following his clip) and, behind
  // him, a wall that catches every other click: the stub flies to exactly what is under the reticle
  const catcher = (box: boolean) => {
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.create(DESK.x, DESK.y - 60, DESK.z), scale: Vector3.Zero() })
    if (box) MeshCollider.setBox(e, ColliderLayer.CL_POINTER)
    else MeshCollider.setSphere(e, ColliderLayer.CL_POINTER)
    // (the click itself is read in the frame it lands: see the cold stub, carried)
    pointerEventsSystem.onPointerDown({ entity: e, opts: { button: InputAction.IA_POINTER, hoverText: box ? '' : 'THROW', maxDistance: 200, showFeedback: false } }, () => {})
    return e
  }
  headCatch = catcher(false)
  backCatch = catcher(true)

  engine.addSystem((dt) => {
    if (!boss) {
      for (const [e, g] of engine.getEntitiesWith(GltfContainer, Transform)) {
        if (!g.src.endsWith('boss.glb')) continue
        boss = e
        const tr = Transform.getMutable(e)
        const at = tr.position
        base = Vector3.create(at.x, DESK.y, at.z)
        Transform.getMutable(pivot).position = base
        tr.parent = pivot
        tr.position = Vector3.create(0, at.y - DESK.y, 0)
        playWait()
        place(notice, world(Vector3.create(0, 9, -1)), 7)
        // (his breath's stream made now, so its pictures are loaded long before he first breathes)
        bossBreath(e, false)
      }
      if (!boss) return
    }
    const p = me()
    if (!p) return
    now += dt
    t += dt
    mt += dt
    safe = Math.max(0, safe - dt)
    Fight.mercy = safe
    // between moves his head follows the player he is after (he is never a frozen pose)
    if (Fight.state === 'idle' && fight().mode === 'fight' && !slump) {
      const q = targetPos()
      yawTo = clamp(aim(IDLE_SKULL, q).yaw * 0.5, -25, 25)
    }
    // dead air: in the fight, nothing of his winding up, travelling or landing, no taunt, his skull not down
    if (fight().mode === 'fight' && !slump) {
      fightT += dt
      const busy = Fight.state === 'windup' || Fight.state === 'strike' || Fight.state === 'lean' || Fight.state === 'rest' || Fight.state === 'stagger' || anyLive() || spotLeft > 0
      if (!busy) deadT += dt
      deadLog -= dt
      if (deadLog <= 0) {
        deadLog = 20
        console.log(`[fight] dead air ${deadT.toFixed(1)} of ${fightT.toFixed(1)} s (${((100 * deadT) / Math.max(1, fightT)).toFixed(0)}%)`)
      }
    }
    Fight.hurtFlare = Math.max(0, Fight.hurtFlare - dt)
    joltLeft = Math.max(0, joltLeft - dt)
    mercyFlicker()
    frozen = Math.max(0, frozen - dt)
    Fight.bannerLeft = Math.max(0, Fight.bannerLeft - dt)
    Fight.hintLeft = Math.max(0, Fight.hintLeft - dt)
    if (lessonUntil && lessonUntil()) {
      lessonUntil = null
      Fight.hintLeft = 0
    }
    if (Fight.hintLeft <= 0) Fight.hint = ''
    Fight.hurtFlash = Math.max(0, Fight.hurtFlash - dt)
    Fight.hitFlash = Math.max(0, Fight.hitFlash - dt)
    Fight.clockSteal = Math.max(0, Fight.clockSteal - dt)
    Fight.shake = Math.max(0, Fight.shake - dt * 2.5)
    holdFor = Math.max(0, holdFor - dt)
    Fight.crawl = Math.max(0, Fight.crawl - dt)
    const slow = Fight.crawl > 0 ? 0.15 : 1
    const eff = frozen > 0 || stuck || holdFor > 0 ? 0 : curSpeed * slow
    applySpeed(eff)
    ct += dt * eff
    runIdleSmoke()
    // (a frame ahead: what we send now is drawn a frame from now)
    runEyeFire(eyesNow(dt * 1.5), dt)
    runCigarTip(dt)
    runHeadSmoke(dt)
    runJet(dt)
    runGroove(dt)

    // my report: on the desk or not
    const rep = myReport()
    const desk = onDesk(p)
    if (rep && rep.onDesk !== desk) rep.onDesk = desk

    direct(dt)
    follow(dt, p)
    stageCamera(Fight.state !== 'won', framing)

    // the pivot eases to where the fight wants it
    yaw += (yawTo - yaw) * Math.min(1, dt * yawRate)
    tip += (tipTo - tip) * Math.min(1, dt * (tipTo > tip ? 7 : tipRate))
    slide += (slideTo - slide) * Math.min(1, dt * 4)
    const f = facing(yaw)
    Transform.getMutable(pivot).position = Vector3.add(base, Vector3.scale(f, slide))
    Transform.getMutable(pivot).rotation = pivotRot()
    // a fall off the desk puts you back on it
    if (p.y < DESK.y - 4 && Fight.state !== 'won' && Fight.state !== 'dying') {
      void movePlayerTo({ newRelativePosition: Vector3.create(DESK.x, DESK.y + 1.5, FRONT_Z + 2.5), cameraTarget: Vector3.create(DESK.x, DESK.y + 10, DESK.z + 13) })
    }
  })
}

// ── the cold stub: a click by it picks it up (it burns blue over the player's head); while it is carried a reticle
// follows the mouse (the cursor itself when it is free; when it is locked, the reticle starts mid-screen and the mouse's
// movement steers it); another click throws it along the aim, with an arc and a travel time. It is a hit only if it
// strikes his skull (a ball HEAD_R round his head as his clip moves it); a miss falls, burns out and he mocks you.
let carrying = false
let deadT = 0
let fightT = 0
let deadLog = 20
let headCatch: Entity | null = null
let backCatch: Entity | null = null
let thrownAt = -10
let clickPending = 0
let grabbedAt = -10
/** how big a target his head is (his eyes are 1.5 m apart: the bone round them about 3.4 m across) */
const HEAD_R = 1.6
const THROW_SPEED = 21
function grabStub() {
  const p = me()
  const c = coldEmber()
  if (carrying || !p || !c || Fight.down || !fighting()) return
  if (Math.hypot(p.x - c.x, p.z - c.z) > 3.2) return
  if (!takeColdEmber()) return
  carrying = true
  grabbedAt = now
  if (TEST_LOCK) PointerLock.createOrReplace(engine.CameraEntity, { isPointerLocked: true })
  hide(emberT)
  // (aiming starts where his skull is, or mid-screen)
  Fight.aimX = 0.5
  Fight.aimY = 0.4
  sfx('fire', p, 0.6, 1.6)
  console.log(`[fight] grabbed the stub at ${xyz(p)}`)
  lesson('AIM AT HIS HEAD!', () => !carrying, 'aim')
}
/** the camera's ray through the reticle */
// (the bug the owner hit: this ray was built from engine.CameraEntity's transform, which under the scene's virtual
// camera is not the camera that draws the picture, so a click on his skull flew somewhere else. Now: the client's own
// ray of the click itself; failing that, the cursor's world ray from the arena camera; failing that (a locked cursor)
// the arena camera's own pose and lens through the reticle.)
function aimRay(click = false): { from: Vector3; dir: Vector3 } | null {
  const pose = followPose()
  if (click) {
    const cmd = inputSystem.getInputCommand(InputAction.IA_POINTER, PointerEventType.PET_DOWN)
    const h = cmd?.hit
    if (h?.globalOrigin && h.direction && Vector3.length(h.direction) > 0.01) return { from: Vector3.create(h.globalOrigin.x, h.globalOrigin.y, h.globalOrigin.z), dir: Vector3.normalize(Vector3.create(h.direction.x, h.direction.y, h.direction.z)) }
  }
  const locked = PointerLock.getOrNull(engine.CameraEntity)?.isPointerLocked ?? false
  const w = PrimaryPointerInfo.getOrNull(engine.RootEntity)?.worldRayDirection
  if (!locked && w && Vector3.length(w) > 0.01) return { from: pose.at, dir: Vector3.normalize(Vector3.create(w.x, w.y, w.z)) }
  const cv = UiCanvasInformation.getOrNull(engine.RootEntity)
  return rayOf(Fight.aimX, Fight.aimY, cv && cv.height > 0 ? cv.width / cv.height : 16 / 9)
}
let lockSeen: boolean | null = null
function runAim() {
  const pi = PrimaryPointerInfo.getOrNull(engine.RootEntity)
  const cv = UiCanvasInformation.getOrNull(engine.RootEntity)
  const locked = PointerLock.getOrNull(engine.CameraEntity)?.isPointerLocked ?? false
  if (locked !== lockSeen) {
    lockSeen = locked
    console.log(`[fight] aiming with the cursor ${locked ? 'locked (the mouse steers the reticle)' : 'free (the reticle is the cursor)'}`)
  }
  const w = cv && cv.width > 0 ? cv.width : 1920
  const h = cv && cv.height > 0 ? cv.height : 1080
  if (!locked && pi?.screenCoordinates) {
    Fight.aimX = clamp(pi.screenCoordinates.x / w, 0, 1)
    Fight.aimY = clamp(pi.screenCoordinates.y / h, 0, 1)
  } else if (pi?.screenDelta) {
    Fight.aimX = clamp(Fight.aimX + pi.screenDelta.x / w, 0.04, 0.96)
    Fight.aimY = clamp(Fight.aimY + pi.screenDelta.y / h, 0.04, 0.96)
  }
  const r = aimRay()
  const hd = headNow()
  if (r) {
    const k = Vector3.dot(Vector3.subtract(hd, r.from), r.dir)
    const q = Vector3.add(r.from, Vector3.scale(r.dir, Math.max(0, k)))
    Fight.aimHot = Vector3.distance(q, hd) < HEAD_R
  }
  // (for the tests: where the reticle and his head are on the screen, twice a second)
  aimLog -= 1 / 30
  if (aimLog <= 0) {
    aimLog = 0.5
    const pose = followPose()
    const sh = screenOf(pose.at, pose.look, hd, WIDE_FOV, scrAspect())
    console.log(`[fight] aim ${Fight.aimX.toFixed(3)},${Fight.aimY.toFixed(3)} ${Fight.aimHot ? 'ON his head' : 'off'}; his head on screen ${sh.x.toFixed(3)},${sh.y.toFixed(3)}`)
  }
}
let aimLog = 0
/** send the carried stub toward `to` from over the player's head: an arc that comes down through `to` */
function throwAt(p: Vector3, to: Vector3, atHead = false) {
  const from = Vector3.create(p.x, p.y + 2.6, p.z)
  const T = clamp(Vector3.distance(from, to) / THROW_SPEED, 0.35, 1.6)
  const v = Vector3.create((to.x - from.x) / T, (to.y - from.y) / T + (THROW_G * T) / 2, (to.z - from.z) / T)
  carrying = false
  Fight.aimOn = false
  carryStub(null)
  const seq = emberSeq
  console.log(`[fight] threw the stub from ${xyz(from)} at ${xyz(to)} (his head at ${xyz(headNow())}), ${T.toFixed(2)} s to get there`)
  throwStub(from, v, () => ({ at: headNow(), r: HEAD_R }), (at) => {
    // it burns him: everybody sees it (flinch), the driver fills his gauge (one ember per flick)
    console.log(`[fight] the stub HIT his skull at ${xyz(at)}`)
    report('ember', seq)
    flinch('ember')
    stubHitShow(at)
  }, (at) => {
    console.log(`[fight] the stub missed: it fell at ${xyz(at)}`)
    voice('laugh')
    hint('MISSED!', 1.5)
  }, atHead ? T : 0)
  Fight.prompt = ''
}
/** the throw along the reticle: aimed at the point of the camera's ray as deep as his skull */
/** the throw at the point the click landed on (`what` for the log) */
function throwAtPoint(p: Vector3, to: Vector3, what: string, atHead = false) {
  thrownAt = now
  clickPending = 0
  const pose = followPose()
  const s2 = screenOf(pose.at, pose.look, to, WIDE_FOV, scrAspect())
  console.log(`[fight] the click landed on ${what} at ${xyz(to)} (${s2.x.toFixed(3)},${s2.y.toFixed(3)} on screen), ${Vector3.distance(to, headNow()).toFixed(2)} m from his head`)
  if (TEST_AIMMARK) flash(to, 2.5)
  thrownAt = now
  throwAt(p, to, atHead)
}
const scrAspect = () => {
  const cv = UiCanvasInformation.getOrNull(engine.RootEntity)
  return cv && cv.height > 0 ? cv.width / cv.height : 16 / 9
}
function throwAlongAim(p: Vector3) {
  const r = aimRay(true)
  if (!r) return
  const hd = headNow()
  const k = Math.max(6, Vector3.dot(Vector3.subtract(hd, r.from), r.dir))
  const to = Vector3.add(r.from, Vector3.scale(r.dir, k))
  // (for the tests: where the ray lands on screen, filmed by the arena camera, against where his head is)
  const pose = followPose()
  const sTo = screenOf(pose.at, pose.look, to, WIDE_FOV, scrAspect())
  const sHd = screenOf(pose.at, pose.look, hd, WIDE_FOV, scrAspect())
  console.log(`[fight] aim ray lands ${sTo.x.toFixed(3)},${sTo.y.toFixed(3)} on screen, ${Vector3.distance(to, hd).toFixed(2)} m from his head (head on screen ${sHd.x.toFixed(3)},${sHd.y.toFixed(3)})`)
  if (TEST_AIMMARK) flash(to, 2.5)
  throwAt(p, to)
}

/** every client: play the shared fight */
function follow(dt: number, p: Vector3) {
  const s = fight()
  // a new run (or the first look at one in progress)
  if (s.run !== runSeen) {
    runSeen = s.run
    if (s.mode === 'wait') {
      resetLocal()
      playWait()
      place(notice, world(Vector3.create(0, 9, -1)), 7)
      Fight.move = ''
      go('wait')
    } else {
      resetLocal()
      const r = myReport()
      if (r) r.run = s.run
    }
  }
  if (s.mode === 'wait') {
    setEyeFire(0)
    if (Fight.state !== 'wait') {
      resetLocal()
      playWait()
      place(notice, world(Vector3.create(0, 9, -1)), 7)
      go('wait')
    }
    if (onDesk(p) && Fight.hintLeft <= 0) hint('CLICK HIM: I QUIT!', 4)
    seqSeen = s.seq
    return
  }
  if (s.mode === 'over') {
    if (Fight.result !== 'fired') {
      clearMove()
      clearHazards()
      slumpUp()
      Fight.result = 'fired'
      Fight.vulnerable = ''
      stuck = false
      tipTo = 0
      slideTo = 0
      yawTo = 0
      hint('', 0)
      sfx('fired', undefined, 0.9)
      play('taunt', 1)
      if (s.why === 'midnight') voice('midnight')
      else if (!Fight.down) voice('fired')
      shout(s.why === 'midnight' ? "MIDNIGHT. YOU'RE FIRED!" : "YOU'RE FIRED!", 3.2)
      Fight.clock = s.why === 'midnight' ? 0 : Fight.clock
      pinPlayer(false)
      go('fired')
    }
    seqSeen = s.seq
    return
  }
  if (s.mode === 'won') {
    if (Fight.state === 'dying') runEnding(dt)
    else if (Fight.state === 'won' && Math.abs(p.x - LIFT.x) < 9 && p.z > LIFT.z - 3 && p.y < DESK.y - 10) anotherNight()
    return
  }
  // his rage: shown as the driver writes it; a rise nobody here saw caused (a clean chain) still makes him flinch
  if (s.rage > rageSeen + 0.01 && now - lastFlinch > 0.8 && s.mode === 'fight') flinch('clean')
  rageSeen = s.rage
  Fight.rage = s.rage
  Fight.provoked = Math.max(0, Fight.provoked - dt)
  // his eyes tell his rage: an iris at first, growing with the gauge and the phase, the full blaze in a tantrum;
  // a stomp makes it gutter a moment; dead, it goes out
  {
    let lv = 0
    if (Fight.state === 'dying' || Fight.state === 'won') lv = Fight.state === 'dying' && t < 1.2 ? 1 : -1
    else if (s.mode === 'fight') {
      lv = Math.min(3, Fight.phase - 1 + (s.rage >= 0.66 ? 2 : s.rage >= 0.33 ? 1 : 0))
      if (Fight.move === 'tantrum' || Fight.move === 'rage') lv = 3
      if (gutter > 0) {
        gutter -= dt
        lv = Math.max(0, lv - 1 - (Math.sin(gutter * 30) > 0 ? 1 : 0))
      }
    }
    if (lv > eyeFireLevel() && lv >= 1 && gutter <= 0) {
      // it steps up: a gout of fire out of his sockets and a shower of embers (src/eyeFx.ts flares the flames)
      const e = eyesNow()
      const mid = Vector3.lerp(e.P, e.N, 0.5)
      burst(mid, 'fire', 0.5 + lv * 0.25)
      burst(mid, 'embers', 0.4 + lv * 0.2)
      sfx('fire', mid, 0.5, 1.2)
    }
    setEyeFire(lv)
  }
  // the fight's jump: higher than the default, for his scale (only while the fight is on)
  const jump = s.mode === 'fight' || s.mode === 'intro' ? (slump ? 'climb' : 'fight') : ''
  arenaBounds(s.mode === 'fight' || s.mode === 'intro', p)
  if (jump !== jumpSet) {
    jumpSet = jump
    if (jump) AvatarLocomotionSettings.createOrReplace(engine.PlayerEntity, jump === 'climb' ? JUMP_CLIMB : JUMP_FIGHT)
    else AvatarLocomotionSettings.deleteFrom(engine.PlayerEntity)
  }
  // a late joiner drops into a fight in progress
  const r = myReport()
  if (r && r.run !== s.run && (s.mode === 'fight' || s.mode === 'intro')) {
    r.run = s.run
    r.hearts = Fight.hearts
  }
  if (s.seq !== seqSeen) {
    const first = seqSeen === -1 && s.mode === 'fight'
    seqSeen = s.seq
    if (!first || s.move === 'intro') begin()
  }
  if (s.mode === 'dying') {
    if (Fight.state === 'dying') runEnding(dt)
    return
  }
  // the clock: counted here, put right when the driver writes it
  if (s.mode === 'fight') {
    Fight.elapsed += dt
    Fight.clock = Math.max(0, Fight.clock - dt)
    if (Math.abs(Fight.clock - s.clock) > 1.5) Fight.clock = s.clock
    if (Fight.clock < 30) {
      tickEvery -= dt
      if (tickEvery <= 0) {
        tickEvery = 1
        sfx('tick', undefined, 0.6)
      }
    }
    if (Fight.hearts === 1 && !Fight.down) {
      beatEvery -= dt
      if (beatEvery <= 0) {
        beatEvery = 1.1
        sfx('heart', undefined, 0.7)
      }
    }
  }
  if (Fight.state === 'intro') runIntro(dt)
  else if (!done) {
    runMove(dt, Fight.down ? Vector3.create(0, -100, 0) : p)
    if (done) {
      if (inCinematic()) endCinematic()
      clearMove()
      if (Fight.state !== 'idle') {
        play('idle', 1, true)
        go('idle')
      }
      yawTo = 0
    }
  }
  // the pause between moves belongs to the driver's clock: this client reports done after it
  if (done && t > PAUSE[Fight.phase] && doneSeq !== s.seq) doneSeq = s.seq

  // (for tuning: how high each of this player's jumps went)
  // (a jump: rising from where the player stood, logged when they come down again, on anything)
  if (p.y > airTop) {
    airTop = p.y
    airTopT = now
  }
  if (p.y > airBase + 0.03 && airUp < 0) airUp = now
  if (airTop - p.y > 0.05 && p.y - airPrev > -0.001 && airTop - airBase > 0.6) {
    console.log(`[fight] jump: up ${(airTop - airBase).toFixed(2)} m from ${(airBase - DESK.y).toFixed(2)}, landed at ${(p.y - DESK.y).toFixed(2)}, ${(now - airUp).toFixed(2)} s in the air, top after ${(airTopT - airUp).toFixed(2)} s, left the desk ${(airUp - autoAsked).toFixed(2)} s after the test asked`)
    airUp = -1
    airBase = p.y
    airTop = p.y
  } else if (Math.abs(p.y - airPrev) < 0.001) {
    airStill += dt
    if (airStill > 0.25) {
      airBase = p.y
      airTop = p.y
      airUp = -1
    }
  }
  if (Math.abs(p.y - airPrev) >= 0.001) airStill = 0
  airPrev = p.y
  // (TEST_AUTOJUMP: the scene jumps for the player at the moment the next thing to jump reaches them)
  if (TEST_AUTOJUMP !== 'off' && !Fight.down) {
    autoCool = Math.max(0, autoCool - dt)
    // (a pound's fist hurts feet lower than 2.5 m: at its impact a jump's peak clears it)
    const sp = SPEED[Fight.phase]
    const poundPass = (step.m === 'slam' || step.m === 'stamp') && !landed && ct > 0.2 && flatDist(p, stampAt) < POUND_R + 1 ? Math.max(0, (POUND.at - ct) / sp) : Infinity
    const pass = Math.min(nextPass(p), scythePass, poundPass)
    const lead = JUMP_APEX_T + (TEST_AUTOJUMP === 'early' ? TEST_JITTER : TEST_AUTOJUMP === 'late' ? -TEST_JITTER : 0)
    if (autoCool <= 0 && p.y < DESK.y + 0.2 && pass < 99 && pass <= lead + 0.02 && (TEST_AUTOJUMP === 'ideal' || pass > lead - 0.08)) {
      autoCool = 0.9
      Physics.applyImpulseToPlayer(Vector3.create(0, JUMP_V, 0))
      autoAsked = now
      console.log(`[fight] autojump ${TEST_AUTOJUMP}: ${pass.toFixed(2)} s before it passes`)
    }
  }
  if (TEST_AUTOPLAY && !Fight.down && s.mode === 'fight') autoplay(dt, p)
  // what lives on after a move: hazards, the eye spot, the cold ember, the slumped skull
  const hp = Fight.down || !fighting() ? null : p
  // (what he drives holds in a hit-stop and crawls after the last blow)
  runHazards(frozen > 0 ? 0 : dt * (Fight.crawl > 0 ? 0.15 : 1), hp, (from, power, what) => hurtPlayer(from, power, what))
  runCracks()
  if (spotLeft > 0 && step.m !== 'roll' && step.m !== 'eyes') runSpot(dt, p, targetPos(), true)
  else if (spotLeft <= 0 && hp && grooveBurns(p.x, p.z) && p.y < DESK.y + 2.5) {
    burnHurt += dt
    if (burnHurt > 0.3) {
      burnHurt = 0
      hurtPlayer(Vector3.create(p.x, 0, p.z - 1), 0.8, 'eyes')
    }
  }
  runSlump(p)
  runRoute(dt)
  // the cold stub: a click by it picks it up; carried, the reticle follows the mouse and a click throws it
  const click = inputSystem.isTriggered(InputAction.IA_POINTER, PointerEventType.PET_DOWN)
  if (carrying && (Fight.down || !fighting())) {
    carrying = false
    carryStub(null)
  }
  if (!carrying) {
    clickPending = 0
    for (const e of [headCatch, backCatch]) if (e) Transform.getMutable(e).scale = Vector3.Zero()
  }
  const c = coldEmber()
  if (carrying) {
    carryStub(Vector3.create(p.x, p.y + 2.6, p.z), now * 160)
    Fight.aimOn = true
    runAim()
    if (Fight.vulnerable === 'ember') Fight.vulnerable = ''
    Fight.prompt = 'CLICK TO THROW'
    // the catchers in place (a click on them throws, see setup); a click on anything else throws along the cursor's ray
    if (headCatch && backCatch) {
      const hd = headNow()
      const htr = Transform.getMutable(headCatch)
      htr.position = hd
      htr.scale = Vector3.create(HEAD_R * 2, HEAD_R * 2, HEAD_R * 2)
      const btr = Transform.getMutable(backCatch)
      btr.position = Vector3.create(DESK.x, DESK.y + 14, hd.z + 6)
      btr.scale = Vector3.create(140, 60, 0.5)
    }
    if (click && now - grabbedAt > 0.2) {
      // what the click landed on: his head, the wall behind him, or (neither) the cursor's own ray
      const onHead = headCatch ? inputSystem.getInputCommand(InputAction.IA_POINTER, PointerEventType.PET_DOWN, headCatch) : null
      const onWall = backCatch ? inputSystem.getInputCommand(InputAction.IA_POINTER, PointerEventType.PET_DOWN, backCatch) : null
      const wp = onWall?.hit?.position
      if (onHead) throwAtPoint(p, headNow(), 'his head', true)
      else if (wp) throwAtPoint(p, Vector3.create(wp.x, wp.y, wp.z), 'the wall behind him')
      else throwAlongAim(p)
    }
  } else if (c) {
    Fight.aimOn = false
    if (Fight.vulnerable !== 'ember' && !slump) {
      Fight.vulnerable = 'ember'
      Fight.windowMax = c.left
    }
    if (Fight.vulnerable === 'ember') Fight.windowLeft = c.left
    place(emberT, Vector3.create(c.x, DESK.y + 1.1, c.z), 1.6)
    const near = Math.hypot(p.x - c.x, p.z - c.z) < 3.2 && !Fight.down
    Fight.prompt = near ? 'CLICK TO GRAB' : ''
    if (!near && !lessonUntil) lesson('GRAB THE BLUE FLAME!', () => !coldEmber() || Math.hypot(me()!.x - c.x, me()!.z - c.z) < 3.2, 'ember')
    if (near && click) grabStub()
  } else {
    Fight.aimOn = false
    if (Fight.vulnerable === 'ember') Fight.vulnerable = ''
    hide(emberT)
    if (Fight.prompt === 'CLICK TO GRAB' || Fight.prompt === 'CLICK TO THROW') Fight.prompt = ''
  }
  // the telephone (phase 3)
  if (phoneRinging() && !Fight.down) {
    const near = Math.hypot(p.x - PHONE.x, p.z - PHONE.z) < 4.5
    if (near) Fight.prompt = 'E  ANSWER THE PHONE'
    else teach('phone', 'ANSWER THE PHONE!', 3)
    if (near && inputSystem.isTriggered(InputAction.IA_PRIMARY, PointerEventType.PET_DOWN) && answerPhone()) {
      if (Fight.hearts < Fight.maxHearts) Fight.hearts += 1
      const rr = myReport()
      if (rr) rr.hearts = Fight.hearts
      hint('HR CALLED: +1 HEART', 3)
      voice('denied')
      Fight.prompt = ''
    }
  } else if (Fight.prompt === 'E  ANSWER THE PHONE') Fight.prompt = ''
  // teammates: who is down, and picking them up
  const people = roster().filter((m) => m.report && m.report.run === s.run)
  Fight.crew = Math.max(1, people.filter((m) => !m.report!.down).length)
  let k = 0
  Fight.teamDown = 0
  for (const m of people) {
    if (!m.report!.down) continue
    Fight.teamDown += 1
    if (k < downRings.length) lay(downRings[k++], m.at.x, m.at.z, 4, 4, 0, 0.1)
    if (m.address !== myAddress() && !Fight.down && r && flatDist(p, m.at) < 2.4 && now - lastRevive > 2) {
      lastRevive = now
      r.reviveN += 1
      r.reviveOf = m.address
      hint('YOU PICKED THEM UP!', 2)
    }
  }
  for (; k < downRings.length; k++) hide(downRings[k])
  if (Fight.down) {
    for (const m of roster()) {
      const rr = m.report
      if (!rr || rr.reviveOf !== myAddress()) continue
      const n = reviveSeen.get(m.address) ?? 0
      if (rr.reviveN > n) {
        reviveSeen.set(m.address, rr.reviveN)
        revived()
      }
    }
  } else for (const m of roster()) if (m.report && m.report.reviveOf === myAddress()) reviveSeen.set(m.address, m.report.reviveN)
}
let lastRevive = -10
let lastHurtAt = -10
let autoCool = 0
let dashCool = 0
let autoMoved = -1
/** TEST_AUTOPLAY: how long the cold ember has lain there (the test player runs to it as a person would, then E) */
let autoEmber = 0
/** TEST_AUTOPLAY: one frame of the test player's dodging (see the switch) */
function autoplay(dt: number, p: Vector3) {
  dashCool = Math.max(0, dashCool - dt)
  const sp = SPEED[Fight.phase]
  let away: { x: number; z: number } | null = null
  const from = (q: Vector3) => {
    const d = flatDist(p, q) || 1
    return { x: (p.x - q.x) / d, z: (p.z - q.z) / d }
  }
  // a pound's mark under them, and it is about to land
  // (a pound is jumped: TEST_AUTOJUMP)
  // the tantrum's pounding
  if (!away && step.m === 'tantrum' && pounds < TANTRUM.pounds.length && TANTRUM.pounds[pounds] - ct < 0.5) {
    const mid = world(POUND_MID)
    if (flatDist(p, mid) < POUND_R + 2) away = from(mid)
  }
  // a pound's fist coming down on them (it is not jumped: step out from under it)
  if (!away && (step.m === 'slam' || step.m === 'stamp') && !landed && (POUND.at - ct) / sp < 0.7 && flatDist(p, stampAt) < POUND_R + 1) away = from(stampAt)
  // the mug rolling at them (too tall to jump): sideways out of its path
  const mc = mugComing(p)
  if (!away && mc) away = mc
  // a stub coming down on them (it is not jumped: step out of its ring)
  const sc = stubComing(p)
  if (!away && sc && sc.t < 0.8) away = from(Vector3.create(sc.x, DESK.y, sc.z))
  // his eye beams' point
  if (!away && spotOn && (flatDist(p, burnAt) < BEAM_R + 4 || grooveBurns(p.x, p.z))) away = from(burnAt)
  if (!away) away = threatAt(p)
  if (away && dashCool <= 0 && p.y < DESK.y + 1.2 && !slump) {
    // (kept on the desk: away from the edges)
    let ax = away.x
    let az = away.z
    if (Math.abs(p.x + ax * 4 - DESK.x) > SIDE_X - 1.5) ax = -ax * 0.5 - Math.sign(p.x - DESK.x) * 0.5
    if (p.z + az * 4 < FRONT_Z + 1.5 || p.z + az * 4 > BACK_Z - 2) az = -az
    const n = Math.hypot(ax, az) || 1
    dashCool = 0.6
    // (low and quick: back on the desk in time for what comes next)
    Physics.applyImpulseToPlayer(Vector3.create((ax / n) * 20, 3, (az / n) * 20))
    console.log(`[fight] autoplay: dash`)
  }
  // the cold stub: a reaction (0.8 s), the run to it at 7 m/s, then the grab as a click would (grabStub and its rules);
  // it is thrown 0.6 s later straight at his head
  const c = coldEmber()
  autoEmber = c ? autoEmber + dt : 0
  if (c && !slump && autoEmber > 0.8 + Math.hypot(p.x - c.x, p.z - c.z - 1.2) / 7 && !threatAt(Vector3.create(c.x, DESK.y, c.z - 1.2))) {
    if (Math.hypot(p.x - c.x, p.z - c.z) < 3) grabStub()
    else if (autoEmber < 9 || autoEmber > 10) {
      autoEmber = 9 // (one move there; E next frames)
      void movePlayerTo({ newRelativePosition: Vector3.create(c.x, DESK.y + 0.5, c.z - 1.2), cameraTarget: Vector3.create(c.x, DESK.y + 1, c.z) })
    }
  }
  if (carrying && now - grabbedAt > 0.6) {
    // (led: where his head will be when the stub gets there)
    const T = clamp(Vector3.distance(Vector3.create(p.x, p.y + 2.6, p.z), headNow()) / THROW_SPEED, 0.35, 1.6)
    throwAt(p, headNow(T))
  }
  // his breath: behind the mug where it lies; his smoke: into the gap
  const seq = fight().seq
  if (autoMoved !== seq && step.m === 'breath' && ct < BREATH.on) {
    autoMoved = seq
    const m = mugResting()
    if (m) void movePlayerTo({ newRelativePosition: Vector3.create(m.x, DESK.y + 0.5, m.z - 2.1) })
  }
  if (autoMoved !== seq && step.m === 'smoke' && wallOn) {
    autoMoved = seq
    void movePlayerTo({ newRelativePosition: Vector3.create(DESK.x + gapX, DESK.y + 0.5, p.z) })
  }
}
/** the test switch's jump: an impulse with the same arc as the fight's jump (up ~2.8 m), and when it peaks */
/** (the test jump: an impulse whose time above the hurt heights matches the fight's own jump, about 1.35 m up; it
 *  leaves the desk 0.14 s after it is asked (measured) and is at its top 0.36 s later: asked JUMP_APEX_T before the
 *  middle of a thing passes, it is at its top then) */
const JUMP_V = 7.3
const JUMP_APEX_T = 0.52
/** TEST_AUTOJUMP 'early' / 'late': by this much (s) */
const TEST_JITTER = 0.3
let mugSwatted = false
/** where his mug stands on the desk (office.ts solid(12.5, 6.8, ...)) */
const MUG_HOME = Vector3.create(DESK.x + 12.5, DESK.y + 0.9, DESK.z + 6.8)
/** the props with or without the mug in its place */
function swapProps(withMug: boolean) {
  const e = setParts['set-props']
  if (!e) return
  const src = withMug ? 'assets/models/set-props.glb' : 'assets/models/set-props-nomug.glb'
  if (GltfContainer.get(e).src !== src) GltfContainer.getMutable(e).src = src
}
let airBase = 0
let airTop = 0
let airPrev = 0
let airStill = 0
let airUp = -1
let airTopT = 0
let autoAsked = -1
let gutter = 0
let jumpSet: '' | 'fight' | 'climb' = ''
const reviveSeen = new Map<string, number>()
