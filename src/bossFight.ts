// The fight with the Boss: one fight for everyone in the scene (src/fightNet.ts says how it is shared).
//
// You came up to ask the Boss for a RAISE; he laughs and says nobody gets one. Payroll closes at midnight: make him
// sign before it does (six blows, two in each of three phases; you never hit him freely) and the raise is yours, the
// dollars raining down (src/payday.ts); lose, and it is back to work. The lobby holds on him until you click; the
// opening tells it (beginIntro).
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
//   3  rage; the desk's edges burn, his eye-fire burns at its fullest, the telephone rings (answer it: a heart back).
//      FLICK, ROLL x3 + EYES, STAMP, STAMP, SLAM (feint, 3 rings), SWEEP R, SWEEP L, BREATH (cover), SMOKE.
// The sixth stomp: his last words (he signs), PAYDAY: money raining over the desk while you celebrate, the card.
//
// Hearts are each player's own: three, one back at each phase change; hurt, nothing hurts you for MERCY (2 s; your
// avatar blinks), and nothing else changes: you keep your place and the controls. A player with
// none is FIRED: down on the desk, out of the fight, until a teammate reaches them (back with one heart). With nobody
// left standing, or at midnight (five minutes of fighting), the fight starts again at once. More players: more embers
// in a volley, shorter windows; never more than six blows. With two or more, a gold PIN ring appears by his head in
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
//   phase 1..3, hp / maxHp (BLOWS: 6), hearts, clock (seconds to midnight), banner + bannerLeft (his words),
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
//   hits         blows landed on him this run (counts up; BLOWS wins), lastHit: the kind of the last one ('stomp')
//   elapsed      seconds of fighting this run
//   round        how many chains of moves he has made this run
//   runs, wins   attempts and victories this session; best: the fastest win this session in seconds (0 = none)
//   cinematic    true while a cinematic camera is showing (hide or letterbox the HUD)
//   result       '' | 'won' | 'fired' for the run that just ended
//   clockedOut   the time on the clock when you won, e.g. '11:58:12 PM'
//   NEW (the six-blow fight):
//   phaseHits    blows landed in this phase (0..2); hitsPerPhase PER_PHASE (2)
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
import { movePlayerTo, triggerEmote } from '~system/RestrictedActions'
import { DESK, eyeFireLevel, fireModels, flareEyes, hideHeldCigar, setHoldBlaze, quietRisers, flashBoss, mugAtHome, preloadSkullDamage, setEyeFire, setParts, setSkullDamage } from './office'
import { bossBreath, bossSmoke, breathAt, cigarInHand, runCigar, runJet } from './bossFx'
import { beams, clearGroove, Eyes, quietEyes, grooveBreak, grooveBurns, grooveTo, prewarmEyeFx, runEyeFire, runGroove, socketsShown } from './eyeFx'
import { sockets, SOCKETS } from './bossSockets'
import { bodyAt } from './bossBody'
import { Device, forceMobile } from './device'
import { tapped, setupTouch, uiTap } from './touch'
import {
  burst, crackLight, decal, elevatorLight, felt, holdSfx, showLift, emitterOn, fireOn, flash, laneFire, lay, park, quad, setupFightFx, sfx, shockwave, smokeStretch,
  spotFire, embersAt, heatGlow, splashFire, TEX, warnCloser, warnEmbers, warnLane, warnRing
} from './fightFx'
import { cameraKick, cameraPunch, cinematic, endCinematic, followPose, Framing, inCinematic, pinPlayer, rayOf, screenOf, setupFightCam, stageCamera, WIDE_FOV } from './fightCam'
import {
  BACK_Z, anyLive, BURN_GRACE, burningAt, jumpPass, rollersComing, stubsFalling, carryStub, clearEmbers, hazardsPhase, mugComing, stubComing, wavesNow, clearHeight, FRONT_Z, SIDE_X, THROW_G, throwStub, clearHazards, coldEmber, propSwatted, swatProp, threatAt, EDGE_X, EDGE_Z, LANES, mugResting, nextPass, prewarmHazards, runHazards, spawnRing, spawnBurn, spawnEmber, spawnMug, spawnRoller,
  spawnWave, takeColdEmber
} from './hazards'
import { amDriver, fight, fightW, FightShared, myAddress, myReport, myReportR, positionOf, roster, setupFightNet } from './fightNet'
import { answerPhone, arena, PHONE, phoneRinging, ringPhone, setupArena } from './arena'
import { say, setupVoice, VoiceId } from './voice'
import { volumeClickAt } from './volume'
import { submitScore } from './board'
import { payBurst, startPayday, stopPayday } from './payday'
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
/** blows to win, and how many in each of the three phases (the phase changes after blows 2 and 4; his skull shows a
 *  damage state at 2, 4 and 6). Nine (three a phase) was far too long for a person (29 Nov 2026). */
export const BLOWS = 6
export const PER_PHASE = 2
/** the most hearts a player can have (mercy's top level); the HUD's row is made for this many */
export const MAX_HEARTS = 10
export const Fight = {
  state: 'wait' as State,
  phase: 1 as Phase,
  hp: BLOWS,
  maxHp: BLOWS,
  hearts: 3,
  /** seconds left until midnight */
  clock: FIGHT_SECS,
  /** the fight's clock in full (the HUD shows it as the five minutes to midnight) */
  clockMax: FIGHT_SECS,
  /** a line for the middle of the screen, and how long it stays */
  banner: '',
  bannerLeft: 0,
  /** who says the line: him (his fire) or you (the lamp's light) */
  bannerWho: 'him' as 'him' | 'you',
  /** seconds left of the story's stakes on screen (after his threat in the opening) */
  stakes: 0,
  /** the screen fades to black and back (0..1): the safety net putting you back on the desk */
  fade: 0,
  stakesMax: 1,
  /** the screen flashes red when you are hit */
  hurtFlash: 0,
  stagger: 0,
  maxHearts: 4,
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
  /** the words pinned over safe spots on the desk (HIDE HERE, RUN HERE): where they fall on the screen (0..1), drawn by the HUD in its own lettering */
  tags: [] as { x: number; y: number; text: string }[],
  // ── the six-blow fight ──
  phaseHits: 0,
  hitsPerPhase: PER_PHASE,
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
    { m: 'sweep', side: 1 }, { m: 'eyes' }
  ],
  3: [
    { m: 'flick' }, { m: 'roll', n: 2 }, { m: 'stamp' }, { m: 'stamp' }, { m: 'slam', n: 2, feint: true },
    { m: 'sweep', side: 1 }, { m: 'eyes' }, { m: 'breath', cover: true }, { m: 'smoke' }
  ]
}
/** the first chain of every run teaches, one thing at a time: jump a slow rack, step off a pound's mark and jump its
 *  shockwave, send the cold ember back; with that the gauge is full and his first tantrum shows the rest */
const LESSON: Step[] = [{ m: 'roll', n: 1, lesson: true }, { m: 'slam', n: 1, lesson: true }, { m: 'flick', lesson: true }]
/** every phase's first lap shows what is new in it (Niko, 30 Nov 2026: no mechanic may be missed in a win). Phase 3's
 *  first lap opens with what is new in it (his breath, the mug to hide behind; the wall of smoke), then the
 *  chain as always: with two blows a phase, a lap that opened with the flick could reach his tantrum (the ember sent
 *  back) before they ever showed */
const SHOWCASE3: Step[] = [{ m: 'breath', cover: true }, { m: 'smoke' }, { m: 'eyes' }, ...CHAINS[3].filter((q) => q.m !== 'breath' && q.m !== 'smoke' && q.m !== 'eyes')]
/** and phase 2's: his fist, his arm and the beams of his eyes first (with two blows a phase they could all be skipped) */
const SHOWCASE2: Step[] = [{ m: 'stamp' }, { m: 'sweep', side: -1 }, { m: 'eyes' }, { m: 'flick' }, { m: 'roll', n: 2 }, { m: 'stamp' }, { m: 'slam', n: 2, feint: true }, { m: 'sweep', side: 1 }]
/** how many steps open those laps (nothing fills his gauge before they are done: every one is shown) */
const SHOW_N = 3
/** TEST: the player jumps by itself at the moment the next roller, shockwave or arm passes ('ideal'), 0.3 s before
 *  ('early') or after ('late'): proves the dodge windows ('off' in play) */
const TEST_AUTOJUMP: 'off' | 'ideal' | 'early' | 'late' = 'off'
/** TEST: the scene steps the player out of what is coming (a pound's mark, a stub landing at their feet, his eye
 *  beams, a burn, the burning edges) with a short dash, puts them behind the mug for his breath and in the smoke's gap,
 *  and goes to the cold stub at a person's pace (0.8 s, then 7 m/s) and sends it back: with TEST_AUTOJUMP 'ideal' and
 *  a script that answers the phone and climbs, a whole run with the real rules (false in play) */
const TEST_AUTOPLAY = false
/** TEST: a player played by the scene itself, with a person's limits: it reacts `react` s after a thing shows, times its
 *  jumps within +-`jitter` s of the right moment, walks and runs no faster than an avatar (6.5 m/s, in small steps),
 *  throws the stub with `aim` m of error, and climbs with real jumps. It acts through what a person uses (the test jump,
 *  the grab and the throw, movePlayerTo steps). Each run's result is logged ([bot] run). null in play. */
const TEST_BOT: Bot | null = null
/** the bots' players: competent { react: 0.3, jitter: 0.08, aim: 0.6 }; first-timer { react: 0.55, jitter: 0.15,
 *  aim: 1.2 }; casual { react: 0.7, jitter: 0.2, aim: 1.2, miss: 1 / 3, slow: 1.2 } (misses one throw in three, starts
 *  the climb 2.4 s late, the long way, and stops 1.2 s on his arm before the hop onto his skull) */
type Bot = { react: number; jitter: number; aim: number; name: string; miss?: number; slow?: number; late?: number }
/** TEST: in the tantrum's hold, a camera close on his neck from in front and to the players' left (false in play) */
const TEST_NECKCAM = false
/** TEST: the camera close on his face all the time, from in front or from his left ('' in play) */
const TEST_EYECAM: '' | 'face' | 'side' = ''
/** TEST: the fire in his eyes held at this level, -1..3, or 9: cycling 0..3 (null in play) */
const TEST_EYELEVEL: number | null = null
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
/** TEST: a scene reload starts at the lobby (the shared night otherwise carries on through a reload) */
const TEST_LOBBY = false
let lobbyForced = false
const TEST_MERCY: number | null = null // the mercy level forced (0-3; null: earned by losing)
/** TEST: play the phone's way on this computer (walk onto the stub to take it, a click throws it at his head) (false in play) */
const TEST_PHONE = false
/** the phone's way of playing: no mouse (the stub is taken by walking onto it and thrown at his head by a tap) */
const touch = () => Device.mobile

const SPEED: Record<Phase, number> = { 1: 0.8, 2: 1.0, 3: 1.1 } // how fast his clips play
/** THE RAMP: how much harder each of his attacks gets with every blow landed (0 to BLOWS - 1: blows 0-1 are phase 1, the gentle
 *  tutorial; the nine-blow ramp's rows 0, 2, 3, 4, 5, 6, so it peaks two steps below where the old one did), on top of the phase's own
 *  numbers: one place to tune the fight's rise. roll: the pens' speed; racks: extra racks; both: pens from both sides
 *  at once (alternate lanes); wave: shockwaves' speed; waves: extra shockwaves (slam, tantrum); stubs: extra stubs;
 *  near: how close the extra stubs may land to a player (m); tell: his pounds' and sweeps' clip speed (a shorter
 *  tell); feint: every pound feints; beam: his eye beams' speed (8% at most: a runner must still outpace them);
 *  breath: the breath's arc */
const RAMP = [
  { roll: 1.0, racks: 0, both: false, wave: 1.0, waves: 0, stubs: 0, near: 6.5, tell: 1.0, feint: false, beam: 1.0, breath: 1.0 },
  { roll: 1.0, racks: 0, both: false, wave: 1.0, waves: 0, stubs: 0, near: 6.5, tell: 1.0, feint: false, beam: 1.0, breath: 1.0 },
  { roll: 1.03, racks: 0, both: false, wave: 1.02, waves: 0, stubs: 0, near: 6.5, tell: 1.02, feint: false, beam: 1.01, breath: 1.0 },
  { roll: 1.05, racks: 0, both: false, wave: 1.04, waves: 0, stubs: 1, near: 6.0, tell: 1.03, feint: false, beam: 1.02, breath: 1.03 },
  { roll: 1.07, racks: 0, both: false, wave: 1.06, waves: 0, stubs: 1, near: 6.0, tell: 1.04, feint: false, beam: 1.02, breath: 1.05 },
  { roll: 1.1, racks: 1, both: false, wave: 1.08, waves: 0, stubs: 1, near: 5.5, tell: 1.05, feint: true, beam: 1.03, breath: 1.06 }
]
/** MERCY, never said on screen: each run a player loses since their last win pulls the ramp's multipliers toward 1
 *  (its extra racks, waves and stubs toward none, its closest landing toward the first blow's) and lengthens his
 *  tells (his pounds' and sweeps' clips, and the time he holds the aim still); five hearts from the start (every move of his is shown now: more
 *  to survive), a sixth from the 1st loss, from the 2nd a quicker temper (the rage gauge fills faster: he exposes his skull sooner). A win resets it. In a group:
 *  the gentlest owed among the players here (the driver writes it into each run) */
// (30 Nov, the owner lost four runs out of four: from the first run his tells are 30% longer, the ramp half pulled
// back, seven hearts and a quicker temper; each loss one heart more, up to ten)
const KINDNESS = [
  { pull: 0.5, tell: 0.3, hearts: 7, rage: 1.15 },
  { pull: 0.6, tell: 0.35, hearts: 8, rage: 1.2 },
  { pull: 0.7, tell: 0.4, hearts: 9, rage: 1.3 },
  { pull: 0.8, tell: 0.45, hearts: MAX_HEARTS, rage: 1.4 }
]
let losses = 0 // this player's lost runs since their last win
let lossRun = -1 // the last run counted for it (a loss or a win, once each)
const mercyLvl = () => Math.max(0, Math.min(3, TEST_MERCY ?? fight().easy ?? 0))
const mercy = () => KINDNESS[mercyLvl()]
const rampKind = new Map<number, (typeof RAMP)[number]>()
const ramp = () => {
  const i = Math.max(0, Math.min(BLOWS - 1, Fight.hits))
  const lv = mercyLvl()
  if (lv === 0) return RAMP[i]
  const key = lv * 10 + i
  let r = rampKind.get(key)
  if (!r) {
    const a = RAMP[i]
    const { pull, tell } = KINDNESS[lv]
    const k = (v: number) => 1 + (v - 1) * (1 - pull)
    const n = (v: number) => Math.round(v * (1 - pull))
    r = {
      ...a,
      roll: k(a.roll),
      racks: n(a.racks),
      wave: k(a.wave),
      waves: n(a.waves),
      stubs: n(a.stubs),
      near: a.near + (RAMP[0].near - a.near) * pull,
      tell: k(a.tell) / (1 + tell),
      beam: k(a.beam),
      breath: k(a.breath)
    }
    rampKind.set(key, r)
  }
  return r
}
const PAUSE: Record<Phase, number> = { 1: 0.5, 2: 0.4, 3: 0.3 } // breath between moves (short: every blow must fit the clock)
// ── the RAGE gauge: what provokes him, how much (1 = a tantrum) ──
const RAGE = {
  ember: 0.8, // his cold ember sent back into his face (after a tantrum: one ember is a full gauge again, even after he hurt you twice)
  dodge: 0.12, // each attack of his that hurts nobody
  miss: 0.35, // thrown at him and missed: he laughs, but the cheek of it still gets to him (a missed throw no longer costs a whole lap)
  bait: 0.6, // his fist (stamp or slam) brought down on fire: a player stood there and stepped away in time
  clean: 0.7, // a whole chain of his moves with nobody hurt (with one ember: a full gauge)
  hurt: -0.03, // each time he hurts somebody
  after: 0.5, // where it starts again after a tantrum (stomped or not): one ember from full (a little more: the showcase laps take time)
  start: 0.4 // where it starts a run: the lesson's one ember fills it
}
/** his attacks (what `dodge` counts) */
const ATTACKS = new Set(['roll', 'slam', 'stamp', 'flick', 'sweep', 'eyes', 'breath', 'smoke'])
let hurtInSeq = -1
/** TEST: the gauge starts here every run (0 in play) */
const TEST_RAGE = 0
// ── his TANTRUM: the animator's `tantrum` clip (295 frames at 30 fps, read with tools/boss-bones.mjs): pounds land at
//    frames 18, 32, 46; roars 56-84; collapses 86-94; HOLDS 100-250 (100 and 250 are the same pose); upright at 295 ──
const TANTRUM = { pounds: [18 / 30, 32 / 30, 46 / 30], roar: 56 / 30, down: 94 / 30, hold: 100 / 30, holdEnd: 250 / 30, len: 295 / 30 }
const POUNDS: Record<Phase, number> = { 1: 1, 2: 2, 3: 3 } // how many shockwaves his pounding sends
const TANTRUM_SPEED = 1.3 // (pacing: the pounding and the collapse a little faster; the hold runs at its own pace)
const WAVE_BEAT = 1.15 // seconds between them (a jump lasts about one)
/** where the pounding lands (between his fists, pivot's metres) */
const POUND_MID = Vector3.create(0, 0, -9) // between his fists, which land at (+-5.1, 0, -9.0)
const SLUMP_TIP = 0 // the clip does it all (kept to tip a placeholder pose)
const SLUMP_T: Record<Phase, number> = { 1: 12, 2: 11, 3: 10 } // seconds his skull stays down (time to run to his forearm from anywhere and climb)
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
const POUND_R = 2.7 // what the fist itself hurts round where it lands
/** in the pound's hold he lifts his face and glares at the players */
const POUND_SKULL = Vector3.create(-0.4, 12.1, -9.2)
const POUND_HOLD_SPEED = 2.5 // the planted part of the clip runs this much faster (he does not wait there long)
/** the jump for the whole fight (the default is 1 m: too low for his scale) */
const JUMP_CLIMB = { jumpHeight: 3.0, runJumpHeight: 3.1, doubleJumpHeight: 0 }
/** the jump while he attacks: low enough that what rolls, runs or sweeps at you is cleared only near the top of it */
const JUMP_FIGHT = { jumpHeight: 1.6, runJumpHeight: 1.6, doubleJumpHeight: 0 } // desk (0) to temple (3.65): no; forearm (1.92) to temple: yes
const COLD_LIFE: Record<Phase, number> = { 1: 11, 2: 12, 3: 12 }
const BURN_LIFE: Record<Phase, number> = { 1: 6, 2: 7, 3: 9 }
const TRACK: Record<Phase, number> = { 1: 1.3, 2: 1.15, 3: 0.9 } // seconds a stamp's shadow follows you
const WAVE_SPEED: Record<Phase, number> = { 1: 4.7, 2: 6.8, 3: 8 } // (phase 1 slow enough to read and jump)
/** the beat between a fist landing and its shockwave bursting out */
const WAVE_BEAT_OUT = 0.8
const WAVE_GAP: Record<Phase, number> = { 1: 1.2, 2: 1.15, 3: 0.85 }
const ROLL_SPEED: Record<Phase, number> = { 1: 6.4, 2: 8, 3: 9.3 }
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
const AIM_LOCK = 1.75 // seconds before a blow lands that he stops turning: time for a person to react and run out of the mark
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
const FLIGHT_BY_PHASE: Record<Phase, number> = { 1: 1.75, 2: 1.45, 3: 1.2 }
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
const LANE_HALF = 1.3 // half the blast's width (thin and low: a jump clears it)
const BLAST_FROM = 12 // where it burns along the desk from (his mouth is 14.9 m out, 5.4 m up, the stream lands ~5 m on)
/** what stands on the desk and stops the blast (office.ts `solid`, from the desk's middle): the telephone, the mug, the
 *  lamp's foot; behind each a shadow SHADOW_LEN long is safe, until the cover has taken one blast (then it burns) */
const COVERS = [
  { x: 19, z: 1.5, r: 2.6 },
  { x: 12.5, z: 6.8, r: 1.3 },
  { x: -13, z: 1, r: 2.2 }
]
const SHADOW_LEN = 15
/** the shadows wider than the props that cast them (30 Nov: easy to find, easy to stay in) */
const SHADOW_W = 1.7
// cigar (keyed, 190 frames): takes it 39, draws 72-104, blows 122-166, puts it back 183
const CIGAR = { len: 190 / 30, takes: 39 / 30, draws: 60 / 30, blow: 122 / 30, stop: 166 / 30, back: 183 / 30 }
const WALL_FROM = -4
const WALL_TO = -27
const WALL_HALF_GAP = 6.5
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
let skullHitsSeen = 0
let skullBeat = 0
const crackQuads: Entity[] = []
/** where each crack lies on the cranium: (up, across, out of the face) in his head's frame */
// (the first ones on his brow and temples, toward the players and the arena's camera; the rest over his crown)
const CRACK_AT: [number, number, number][] = [
  [0.45, 0.3, 0.85], [0.5, -0.4, 0.8], [0.3, 0.85, 0.45], [0.75, 0.05, 0.65], [0.3, -0.85, 0.45], [1, 0.1, 0.25], [0.8, 0.55, 0.2],
  [0.8, -0.55, 0.2], [0.55, 0.15, 0.85]
]
function runCracks() {
  // (the damage on his skull is now the skull's own picture, swapped at the end of each phase's third stomp: the drawn
  // crack net is gone. Here: the beat of that swap, a moment after the blow lands)
  if (Fight.hits !== skullHitsSeen) {
    const was = skullHitsSeen
    skullHitsSeen = Fight.hits
    if (Fight.hits > was && Fight.hits % PER_PHASE === 0) skullBeat = 0.35
    if (Fight.hits === 0) setSkullDamage(0)
  }
  if (skullBeat > 0) {
    skullBeat -= 1 / 30
    if (skullBeat <= 0) {
      const at = slump ? slump.crown : headNow()
      flash(at, 12)
      burst(at, 'chips', 2.4)
      setSkullDamage(Math.floor(Fight.hits / PER_PHASE))
      console.log(`[fight] his skull shows damage state ${Math.floor(Fight.hits / PER_PHASE)}`)
    }
  }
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
const MERCY = 3 // (seconds: one mistake costs one heart, never two)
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
/** the breath's strip of fire (30 Nov): its half width, length (the desk's depth), speed, how far to the side of the
 *  target it starts and how far it runs; where it is (from the desk's middle), which way it goes, where it ends */
const BAND_HALF = 0.8
const BAND_LEN = 17
const BAND_SPEED = 2.8
/** his mouth bowed low in the breath (pivot's metres): the strip starts under it */
const MOUTH_LOW = Vector3.create(0.05, 0, -15.07)
/** the turn starts this far (degrees) to one side of his target and runs this far past them */
const BAND_LEAD_DEG = 14
const BAND_PAST_DEG = 10
let bandRate = 8
let bandX = 0
let bandDir = 1
let bandEnd = 0
let bandOn = false
/** how long the pass has run (s): it ends after 7 s at most */
let bandT = 0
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
let stampFar = 0
let introLong = true
/** how the last night was lost ('' after a win): the next night's line follows it */
let lastLoss: '' | 'hearts' | 'midnight' = ''
let waitSince = 0
let waitClicked = false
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
let dOver = 0
let dDying = 0

const me = () => Transform.getOrNull(engine.PlayerEntity)?.position
const shout = (text: string, secs = 2.2) => {
  Fight.banner = text
  Fight.bannerLeft = secs
  Fight.bannerWho = 'him'
}
/** a line of yours, in the opening (the lamp's light, under the shot) */
const youSay = (text: string, secs: number) => {
  Fight.banner = text
  Fight.bannerLeft = secs
  Fight.bannerWho = 'you'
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
/** every change of clip is a crossfade: the clip he leaves keeps playing while its weight falls to nothing and the new
 *  one's rises, over FADE seconds (never a hard cut) */
const FADE = 0.32
/** into or out of his smoke idle (the cigar at his chest, a big move from rest): a slow blend, the cigar handed
 *  between his hand and the ashtray at its middle (the model's own cigar shrinks out of his hand or grows into it as
 *  the weights cross; the ashtray's appears or goes then), never seen flying */
const FADE_SMOKE = 0.9
let fadeFrom = ''
/** when play() last wrote a clip (the fight's clock `now`): its reset goes out with that tick's write only */
let playAt = -1
let fadeT = 1
let fadeLen = FADE
let cigarSwap: boolean | null = null
/** the clip states of his Animator and of the fire models' (src/office.ts fireModels): written alike, in the same tick */
function animStates() {
  const out = boss ? [...Animator.getMutable(boss).states] : []
  for (const e of fireModels) {
    const a = Animator.getMutableOrNull(e)
    if (a) out.push(...a.states)
  }
  return out
}
function play(clip: string, speed = 1, loop = false, from = 0) {
  if (!boss) return
  // (the reset goes out with this tick's write only: see runFade)
  playAt = now
  const prev = curClip
  curClip = clip
  curLoop = loop
  const cross = prev !== clip && prev !== ''
  for (const s of animStates()) {
    if (s.clip === clip) {
      s.playing = true
      s.loop = loop
      s.speed = speed
      s.shouldReset = true
      s.weight = cross ? 0 : 1
    } else if (cross && s.clip === prev) {
      // (the one he leaves: on as it is, fading out)
      s.shouldReset = false
      s.weight = 1
    } else {
      s.playing = false
      s.loop = false
      s.shouldReset = false
      s.weight = 0
    }
  }
  fadeFrom = cross ? prev : ''
  fadeT = cross ? 0 : 1
  const smoky = cross && (prev === 'smokeIdle' || clip === 'smokeIdle')
  fadeLen = smoky ? FADE_SMOKE : FADE
  cigarSwap = smoky ? clip === 'smokeIdle' : null
  curSpeed = speed
  applied = speed
  ct = from
  stuck = false
  // starting part-way through: run the clip ahead (it plays from its start; the scene cannot seek it)
  if (from > 0) frozen = 0
}
/** the crossfade's weights, every frame while one is under way */
function runFade(dt: number) {
  if (!boss || fadeT >= 1) return
  fadeT = Math.min(1, fadeT + dt / fadeLen)
  if (cigarSwap !== null && fadeT >= 0.5) {
    cigarInHand(cigarSwap)
    cigarSwap = null
  }
  const w = fadeT * fadeT * (3 - 2 * fadeT)
  // (the Explorer puts a clip whose state says shouldReset back to its first frame on EVERY write of the Animator, not
  // only the first: left true, the new clip stood on frame 0 through the whole blend while the fight's clock `ct` ran,
  // and his fist landed 0.3 s after it hurt. The reset is sent once, with play's own write; every later write clears it)
  const keepReset = playAt === now
  for (const s of animStates()) {
    if (!keepReset) s.shouldReset = false
    if (s.clip === curClip) s.weight = w
    else if (s.clip === fadeFrom) {
      s.weight = 1 - w
      if (fadeT >= 1) s.playing = false
    }
  }
}
/** never a frozen last frame: a clip that does not loop and has run out while the fight still waits on him eases into
 *  his living idle (logged: which clip, in which state; the animator's list of still poses) */
function runStillGuard() {
  if (!boss || curLoop || slump || frozen > 0 || stuck || holdFor > 0) return
  const st = Fight.state
  if (st === 'dying' || st === 'won' || st === 'wait') return
  const len = SOCKETS[curClip]?.len ?? 0
  if (len <= 0 || ct < len + 0.25) return
  console.log(`[fight] still pose: ${curClip} ran out (${len.toFixed(1)} s) in state ${st}, move ${Fight.move || '-'}: eased into the idle`)
  play('idle', 1, true)
}
function applySpeed(s: number) {
  if (!boss || s === applied) return
  applied = s
  for (const st of animStates()) {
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
  // (his skeleton's real blended pose when src/eyeFx.ts knows it: during a crossfade the beams and hit tests come from where his head is drawn)
  const q = (socketsShown(ahead) ?? sockets(curClip, ct + ahead * applied, curLoop)).map((a) => world(Vector3.create(a[0], a[1], a[2])))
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
  // (the cigar goes into his hand halfway through the blend: play)
  if (cigarSwap === null) cigarInHand(true)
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
  const mode: Framing = TEST_EYECAM ? TEST_EYECAM : TEST_NECKCAM && slump ? 'neck' : TEST_TOPCAM ? 'top' : Fight.state === 'wait' ? 'title' : 'follow'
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
  // (the first time each of his moves shows in a run it only teaches: the hit shows, no heart is lost)
  if (fight().seq === teachSeq) {
    safe = MERCY
    hurtShow(p, from)
    hint('CAREFUL! NEXT TIME THAT HURTS', 2.5)
    console.log(`[fight] hurt by ${what} (${Fight.move}): its first time, no heart lost`)
    return
  }
  safe = MERCY
  lastHurtAt = now
  Fight.hearts -= 1
  Fight.hurts += 1
  hurtThisRun = true
  lastSeqHurt = fight().seq
  console.log(`[fight] hurt by ${what} (${Fight.move}) at ${xyz(p)} hearts=${Fight.hearts}`)
  botHits[what] = (botHits[what] ?? 0) + 1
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
  // the avatar flinches (the Explorer's own embedded 'getHit' emote: it plays once; moving cuts it short)
  void triggerEmote({ predefinedEmote: 'getHit' })
  // the screen's edge catches fire from the side the blow came from (src/ui: the impact frame)
  const pose = followPose()
  const sp = screenOf(pose.at, pose.look, p, WIDE_FOV, scrAspect())
  const sf = from ? screenOf(pose.at, pose.look, Vector3.create(from.x, p.y, from.z), WIDE_FOV, scrAspect()) : sp
  Fight.hurtSide = sf.x < sp.x - 0.04 ? 'left' : sf.x > sp.x + 0.04 ? 'right' : 'bottom'
  Fight.hurtFlare = 0.8
  hurtFx(p)
}
// ── the desk's things jump: when his fists land and when he is stomped, everything standing on his desk (the props
// model: telephone, ashtray, nameplate, mug, pen, papers) hops a few tens of centimetres with a little spin and settles,
// harder the nearer the blow; the lamp rocks on its foot and settles. (The props are one model: they hop together.) ──
let hopT = -1
let hopK = 0
let hopSpin = 0
let lampT = -1
let lampK = 0
function deskJolt(at: Vector3, k: number) {
  const d = flatDist(at, DESK)
  const near = clamp(1.25 - d / 24, 0.35, 1)
  hopK = Math.max(hopT >= 0 ? hopK * (1 - hopT / 0.55) : 0, k * near)
  hopT = 0
  hopSpin = (rng() * 2 - 1) * 1.2
  const dl = flatDist(at, Vector3.create(DESK.x - 13, DESK.y, DESK.z + 1))
  lampK = Math.max(lampT >= 0 ? lampK * (1 - lampT / 1.4) : 0, k * clamp(1.3 - dl / 20, 0.3, 1))
  lampT = 0
}
// ── HIS BODY: invisible boxes that follow his bones, so he is solid (src/bossBody.ts, from tools/boss-sockets.mjs) ──
// Skull, torso, upper arms, forearms and hands. They are where his clip puts the bones now (the same clock as his eyes),
// solid to stand on where a person would (his forearm on the desk, his head in the tantrum, his hands at rest) and in
// the way everywhere else. A part that moves fast (a strike, a sweep, a pound coming down) lets go for a moment rather
// than shove or swallow a player: the strike hurts by its own hit test; and a part that would come back around a
// player waits until they are out of it.
/** joints (BODY_JOINTS): 0 spine, 1 chest, 2 neck, 3-6 his right shoulder, elbow, wrist, knuckles, 7-10 his left */
const BODY_PARTS: { name: string; a: number; b: number; w: number; d: number; ext: number }[] = [
  { name: 'torso', a: 0, b: 2, w: 5.6, d: 3.4, ext: 0.4 },
  { name: 'upperarmP', a: 3, b: 4, w: 1.5, d: 1.5, ext: 0.3 },
  { name: 'forearmP', a: 4, b: 5, w: 1.4, d: 1.3, ext: 0.2 },
  { name: 'handP', a: 5, b: 6, w: 2.0, d: 0.9, ext: 0.9 },
  { name: 'upperarmN', a: 7, b: 8, w: 1.5, d: 1.5, ext: 0.3 },
  { name: 'forearmN', a: 8, b: 9, w: 1.4, d: 1.3, ext: 0.2 },
  { name: 'handN', a: 9, b: 10, w: 2.0, d: 0.9, ext: 0.9 }
]
/** his skull: a box round the middle of it (headNow), turned with his head */
const SKULL_BOX = { w: 2.5, h: 2.6, d: 2.7 }
/** faster than this (m/s) a part lets go: he is solid where he holds still (a hand at rest, the forearm on the desk,
 *  the skull in the hold); a part on the move would carry a player standing on it up and away (a fist rising after a
 *  pound lifted one 10 m and out over his shoulder) */
const BODY_FAST = 1.2
const TEST_SHOWBODY = false
/** TEST: his body not solid at all (to tell its effect on the test player apart) */
const TEST_NOBODY = false
type BodyBox = { e: Entity; at: Vector3 | null; off: number; on: boolean; c: Vector3; r: Quaternion; s: Vector3 }
let bodyBoxes: BodyBox[] = []
function setupBody() {
  bodyBoxes = [...BODY_PARTS, { name: 'skull' }].map(() => {
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.create(DESK.x, DESK.y - 60, DESK.z), scale: Vector3.Zero() })
    MeshCollider.setBox(e, ColliderLayer.CL_PHYSICS)
    if (TEST_SHOWBODY) {
      MeshRenderer.setBox(e)
      Material.setPbrMaterial(e, { albedoColor: Color4.create(1, 0.4, 0.2, 0.25), transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND })
    }
    return { e, at: null, off: 0, on: false, c: Vector3.Zero(), r: Quaternion.Identity(), s: Vector3.Zero() }
  })
}
/** is `p` (a player's feet, and their head 1.8 m up) inside box `b`, with `m` metres to spare? */
function inBox(b: BodyBox, p: Vector3, m: number): boolean {
  const inv = Quaternion.create(-b.r.x, -b.r.y, -b.r.z, b.r.w)
  for (const h of [0.2, 1.0, 1.8]) {
    const q = Vector3.rotate(Vector3.subtract(Vector3.create(p.x, p.y + h, p.z), b.c), inv)
    if (Math.abs(q.x) < b.s.x / 2 + m && Math.abs(q.y) < b.s.y / 2 + m && Math.abs(q.z) < b.s.z / 2 + m) return true
  }
  return false
}
function runBody(dt: number) {
  if (!boss || !bodyBoxes.length || TEST_NOBODY) return
  const j = bodyAt(curClip, ct, curLoop).map((a) => world(Vector3.create(a[0], a[1], a[2])))
  const rot = pivotRot()
  const ahead = Vector3.rotate(Vector3.create(0, 0, -1), rot)
  const people = roster().map((m) => m.at)
  // (his body is solid only while he is calm: at rest, smoking, in the tantrum's hold; through any attack, even its
  // slow wind-up, it lets go: his body swinging slowly into a player threw one 6 m up, three times)
  // (in the tantrum's hold only his skull is solid: the way up to it is the hold's own steps, his hand, forearm and
  // sleeve; his arms' boxes there blocked the way and left a climber standing on his upper arm)
  const calm = (curClip === 'idle' || curClip === 'smokeIdle' || curClip === 'typing' || Fight.state === 'wait') && !slump
  const hold = slump !== null
  const place = (b: BodyBox, c: Vector3, r: Quaternion, s: Vector3, limb = false) => {
    // (how fast it moves: a strike lets go)
    const v = b.at && dt > 0 ? Vector3.distance(c, b.at) / dt : 0
    b.at = c
    b.c = c
    b.r = r
    b.s = s
    if (v > BODY_FAST) b.off = 0.5
    // (moving into a player at all, it lets go too: a box pushed into a person throws them, one was thrown 6 m up)
    else if (v > 0.3 && b.on && people.some((q) => inBox(b, q, 0.9))) b.off = 0.5
    b.off = Math.max(0, b.off - dt)
    // (it comes back only where no player stands in it)
    let on = b.off <= 0 && !Fight.down && (!limb || calm)
    if (on && !b.on && people.some((q) => inBox(b, q, 1.0))) on = false
    // (a part that lets go shrinks to nothing where it is and stays there until it is solid again: moved away, it
    // carried a player standing on it down with it, out under the desk; a collider set to no layer still collided)
    b.on = on
    const tr = Transform.getMutable(b.e)
    if (on) {
      tr.position = c
      tr.rotation = r
      tr.scale = s
    } else tr.scale = Vector3.Zero()
  }
  BODY_PARTS.forEach((pt, i) => {
    const a = j[pt.a]
    const b = j[pt.b]
    const dir = Vector3.subtract(b, a)
    const len = Vector3.length(dir) || 0.01
    const u = Vector3.scale(dir, 1 / len)
    // (the box's length along the bone, its width across his body, its depth front to back)
    const r = pt.name === 'torso' ? Quaternion.lookRotation(ahead, u) : Quaternion.lookRotation(u, Math.abs(u.y) > 0.9 ? ahead : Vector3.Up())
    const c = Vector3.add(Vector3.lerp(a, b, 0.5), Vector3.scale(u, pt.ext / 2))
    const s = pt.name === 'torso' ? Vector3.create(pt.w, len + pt.ext, pt.d) : Vector3.create(pt.w, pt.d, len + pt.ext)
    place(bodyBoxes[i], c, r, s, true)
  })
  // the skull, turned with his head (its up from the head bone toward the point above it)
  const e = eyesNow()
  const up = Vector3.normalize(Vector3.subtract(e.up, e.head))
  const face = Vector3.normalize(Vector3.subtract(Vector3.lerp(e.P, e.N, 0.5), e.head))
  place(bodyBoxes[BODY_PARTS.length], headNow(), Quaternion.lookRotation(face, up), Vector3.create(SKULL_BOX.w, SKULL_BOX.h, SKULL_BOX.d), !hold)
  bodyLog -= dt
  if (TEST_SHOWBODY && bodyLog <= 0) {
    bodyLog = 3
    console.log(`[fight] body ${curClip}: ${bodyBoxes.map((b, i) => `${i === BODY_PARTS.length ? 'skull' : BODY_PARTS[i].name}${b.on ? '' : '(off)'} ${xyz(b.c)}`).join(' | ')}`)
  }
}
let bodyLog = 0

// ── THE SAFETY NET: nobody leaves the arena, nobody is stranded ──
// THE PLAYABLE VOLUME, defined once: the desk inside the arena's fence (its front line, both sides, the back line in
// front of him), from just under the desk's top to 10 m over it. Anyone outside it for NET_GRACE seconds, at any
// height and in any state of the night but the ending (beyond the front line, beside or behind him, on his shoulders,
// on the phone, on a wall, in the dark under the desk), is put back in front of him behind a short fade; so no wall
// ever holds a player on its outer side for longer than that. And a stuck detector: standing still more than 2.6 m
// over the desk for NET_STUCK seconds (on the lamp, on a wall's top, on his body) outside the tantrum's way up to his
// skull puts a player back the same way.
const NET_GRACE = 0.7
const NET_STUCK = 3
const PLAY = { x0: DESK.x - SIDE_X - 0.5, x1: DESK.x + SIDE_X + 0.5, z0: FRONT_Z - 0.5, z1: BACK_Z + 0.5, y0: DESK.y - 1.5, y1: DESK.y + 10 }
const inPlay = (p: Vector3) => p.x > PLAY.x0 && p.x < PLAY.x1 && p.z > PLAY.z0 && p.z < PLAY.z1 && p.y > PLAY.y0 && p.y < PLAY.y1
let netT = -1
let netOut = 0
let netStill = 0
let netPrevY = 0
let netWhy = ''
function runNet(dt: number, p: Vector3) {
  if (netT >= 0) {
    netT += dt
    Fight.fade = netT < 0.3 ? netT / 0.3 : netT < 0.55 ? 1 : Math.max(0, 1 - (netT - 0.55) / 0.35)
    if (netT >= 0.3 && netT - dt < 0.3) {
      void movePlayerTo({ newRelativePosition: Vector3.create(DESK.x, DESK.y + 0.6, FRONT_Z + 3), cameraTarget: Vector3.create(DESK.x, DESK.y + 8, DESK.z + 10) })
    }
    if (netT > 0.9) {
      netT = -1
      Fight.fade = 0
      netOut = 0
      netStill = 0
    }
    return
  }
  const st = Fight.state
  // (not in the ending: the elevator is under the desk; not while a directed shot holds the player)
  if (st === 'dying' || st === 'won' || Fight.cinematic) {
    netOut = 0
    netStill = 0
    return
  }
  netOut = inPlay(p) ? 0 : netOut + dt
  const still = Math.abs(p.y - netPrevY) < 0.01
  netPrevY = p.y
  // (the tantrum's way up to his skull, and only that: his hand, forearm, sleeve and skull, near it)
  const onRoute = slump !== null && slump.open && flatDist(p, slump.crown) < 9
  netStill = still && p.y > DESK.y + 2.6 && !onRoute ? netStill + dt : 0
  netWhy = netOut > NET_GRACE ? 'outside the playable volume' : netStill > NET_STUCK ? 'standing where nothing leads back' : ''
  if (netWhy) {
    netT = 0
    console.log(`[fight] safety net: ${xyz(p)} ${netWhy}; put back in front of him (state ${st})`)
  }
}

/** (for the capture of the desk's things hopping: their hop and the lamp's rock this many times slower) */
const TEST_HOP_SLOW = 1
function runDeskJolt(dt0: number) {
  const dt = dt0 / TEST_HOP_SLOW
  const props = setParts['set-props']
  const lamp = setParts['set-lamp']
  if (props && hopT >= 0) {
    hopT += dt
    // up and down in 0.4 s, a small bounce after, then still
    const u = hopT / 0.4
    const h = u < 1 ? Math.sin(u * Math.PI) : hopT < 0.55 ? Math.sin(((hopT - 0.4) / 0.15) * Math.PI) * 0.18 : 0
    const tr = Transform.getMutable(props)
    tr.position = Vector3.add(DESK, Vector3.create(0, hopK * 0.38 * h, 0))
    tr.rotation = Quaternion.multiply(Quaternion.fromEulerDegrees(0, 180, 0), Quaternion.fromEulerDegrees(hopK * h * 0.25, hopK * h * hopSpin, hopK * h * 0.2 * hopSpin))
    if (hopT >= 0.55) {
      hopT = -1
      tr.position = Vector3.clone(DESK)
      tr.rotation = Quaternion.fromEulerDegrees(0, 180, 0)
    }
  }
  if (lamp && lampT >= 0) {
    lampT += dt
    // (the lamp rocks about its foot: the model turns about the desk's middle, so a tilt is paired with the shift that
    // keeps the foot in place)
    const a = lampK * 2.2 * Math.sin(lampT * 13) * Math.exp(-lampT * 3.2)
    const foot = Vector3.create(DESK.x - 13, DESK.y, DESK.z + 1)
    const q = Quaternion.fromEulerDegrees(a * 0.6, 0, a)
    const off = Vector3.subtract(DESK, foot)
    const tr = Transform.getMutable(lamp)
    tr.position = Vector3.add(foot, Vector3.rotate(off, q))
    tr.rotation = Quaternion.multiply(q, Quaternion.fromEulerDegrees(0, 180, 0))
    if (lampT > 1.4) {
      lampT = -1
      tr.position = Vector3.clone(DESK)
      tr.rotation = Quaternion.fromEulerDegrees(0, 180, 0)
    }
  }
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
  // (down: the embedded 'knockOut' emote)
  void triggerEmote({ predefinedEmote: 'knockOut' })
  const r = myReport()
  if (r) r.down = true
  const others = roster().filter((m) => m.address !== myAddress() && m.report && !m.report.down && m.report.run === fight().run)
  const name = myReportR()?.name || ''
  if (others.length) {
    voice('named', name)
    hint('DOWN! WAIT FOR HELP', 6)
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
  setHoldBlaze(false)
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
  // (generous: whoever comes onto his skull from any side, the desk, his forearm, his hand or his shoulder, lands in it)
  if (Math.abs(p.x - c.x) < SKULL_HALF.x + 1.1 && Math.abs(p.z - c.z) < SKULL_HALF.z + 1.1 && p.y > c.y - 0.8 && p.y < c.y + 2.5) {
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
    deskJolt(c, 1)
    stompFx(c)
    cracks = Math.min(9, cracks + 1)
    if (Fight.hits >= BLOWS - 1) Fight.crawl = 1.1
    Physics.applyImpulseToPlayer(Vector3.create(0, 10, -6))
    safe = 2.5
  }
}

// ───────────────────────── a new run, a new move ─────────────────────────
/** the moves already shown this run, and the move (by its seq) showing for the first time: it hurts nobody */
const movesShown = new Set<string>()
let teachSeq = -1
function resetLocal() {
  movesShown.clear()
  teachSeq = -1
  carrying = false
  deadT = 0
  fightT = 0
  cracks = 0
  for (const q of crackQuads) hide(q)
  setSkullDamage(0)
  skullHitsSeen = 0
  Fight.crawl = 0
  Fight.aimOn = false
  // (his eye beams stop with the run: a beam left sweeping hurt players as the next one began)
  spotLeft = 0
  clearMove()
  clearHazards()
  slumpUp()
  endCinematic()
  Fight.cinematic = false
  Fight.rage = 0
  Fight.hp = BLOWS
  Fight.phase = 1
  Fight.maxHearts = mercy().hearts
  Fight.hearts = Fight.maxHearts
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
  // (the test player's look-ahead at his arm ends with the move: left over, it saw an arm coming for ever)
  scythePass = Infinity
  for (const e of [...rings, ...closers, lane, heat, scytheLane, ...scytheFan]) hide(e)
  for (const e of embersFx) embersAt(e, null)
  fireOn(splash, false)
  if (boss) {
    bossBreath(boss, false)
    bossSmoke(boss, false)
  }
  if (curClip !== 'smokeIdle' && cigarSwap === null) cigarInHand(false)
  fireOn(laneFireE, false)
  emitterOn(scythe, false)
  if (spotLeft <= 0) {
    emitterOn(spot, false)
    beams(null, DESK, 'off', 0)
    holdSfx('laser', false)
  }
  emitterOn(wallL, false)
  emitterOn(wallR, false)
  wallOn = false
  tagsOff()
  Fight.warn = 0
}

const chainOf = (phase: Phase, loop: number): Step[] => TEST_CHAIN ?? (phase === 1 && loop === 0 ? LESSON : phase === 2 && loop === 0 ? SHOWCASE2 : phase === 3 && loop === 0 ? SHOWCASE3 : CHAINS[phase])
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
  Fight.hp = BLOWS - s.hits
  Fight.phaseHits = s.hits - (ph - 1) * PER_PHASE
  step = ['reel', 'tantrum', 'rage', 'rise', 'clock', 'taunt', 'lean', 'intro', 'death'].includes(s.move) ? { m: s.move as Move } : stepOf(ph, s.idx)
  Fight.move = step.m
  if (!movesShown.has(step.m)) {
    movesShown.add(step.m)
    teachSeq = s.seq
  }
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
      // a heart back with every stomp (30 Nov: the phases alone gave too few)
      if (Fight.hearts < Fight.maxHearts && !Fight.down) {
        Fight.hearts += 1
        const rh = myReport()
        if (rh) rh.hearts = Fight.hearts
        hint('+1 HEART', 2)
      }
      const sk = skullNow()
      burst(sk, 'embers', 1.2)
      flash(sk, 9)
      felt('roar', 1, 1)
      shake(0.6)
      // he yells: in turn
      if (s.hits % PER_PHASE !== 0) voice((['skull', 'insolent', 'regret'] as VoiceId[])[Math.floor((s.hits - 1) / PER_PHASE) % 3])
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
      felt('roar', 1, 0.95)
      lesson('JUMP THE POUNDING!', () => pounds >= POUNDS[Fight.phase] || slump !== null, 'tantrum')
      play('tantrum', TANTRUM_SPEED)
      go('windup')
      return
    case 'rise':
      // nobody stomped him: he gets up and mocks you
      yawTo = 0
      play('taunt', 1)
      voice(rng() < 0.4 ? 'pay' : rng() < 0.5 ? 'laugh' : 'backtowork')
      go('lean')
      return
    case 'rage':
      play('roar', 1.4)
      if (ph === 2) voice('regret')
      felt('roar', 1, 0.95)
      shake(1)
      yawTo = 0
      arena(ph)
      // a heart back with every new phase (after stomps 3 and 6): it flies into the row with its own sound
      if (Fight.hearts < Fight.maxHearts && !Fight.down) {
        Fight.hearts += 1
        sfx('heart', undefined, 1)
        felt('ding', 0.8)
      }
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
      const side = rng() < 0.5 ? 1 : -1
      // (a cart rolling: once per rack, never stacked)
      holdSfx('roll', false)
      holdSfx('roll', true, 0.7)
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
          const speed = (step.lesson ? 5.5 : ROLL_SPEED[ph] * rp.roll) - (w > 0 ? rng() * 1.2 : 0)
          // (by the end: from both sides at once, lane by lane)
          LANES.forEach((z, i) => spawnRoller('pen', z, rp.both && !step.lesson && i % 2 === 1 ? -side : side, speed, delay + (rng() - 0.5) * 0.12))
          // (at least 1.8 s between racks wherever you stand: time to land from one jump and jump again)
          delay += 1.8 + rng() * 0.6
          // (all from one side: from both, the racks' spacing would shrink wherever you stand off the middle)
        }
        rollEnd = delay + 1.0 + (EDGE_X * 2 + 6) / (ROLL_SPEED[ph] * rp.roll)
        dir = side
      }
      if (step.eyes) {
        spotLeft = rollEnd
        spotAge = 0
        beamHeading = Math.PI
        // (it comes down 9 m to the side of the player he is after, never on them: time to see it and run)
        const tp0 = targetPos()
        burnAt = Vector3.create(clamp(tp0.x + (tp0.x > DESK.x ? -9 : 9), DESK.x - SIDE_X + 2, DESK.x + SIDE_X - 2), DESK.y + 0.08, DESK.z + 3)
        burnHurt = 0
        flareEyes(1.2)
      }
      if (s.idx === 0 && rng() < 0.6) voice('paperwork')
      if (ph === 3 && s.loop === 0 && s.idx === 0) ringPhone(14)
      if (step.lesson) lesson(touch() ? 'JUMP IT!' : 'JUMP IT! (SPACE)', () => me()!.y > DESK.y + 0.8 || nextPass(me()!) === Infinity)
      else if (swatKind) teach('mug', 'DODGE THE MUG!', 3)
      else teach('roll', touch() ? 'JUMP WHAT ROLLS!' : 'JUMP WHAT ROLLS! (SPACE)', 3)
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
      teach('sweep', 'JUMP HIS ARM!', 3)
      go('windup')
      return
    }
    case 'eyes': {
      yawTo = 0
      // (the beams come down 9 m to the side of the player he is after, never on them: a clear tell, then a slow hunt
      // a walking player stays ahead of)
      const tp = targetPos()
      burnAt = Vector3.create(clamp(tp.x + (tp.x > DESK.x ? -9 : 9), DESK.x - SIDE_X + 2, DESK.x + SIDE_X - 2), DESK.y + 0.08, DESK.z + 3)
      burnHurt = 0
      spotLeft = EYES_LEN + 0.9
      spotAge = 0
      beamHeading = Math.PI
      flareEyes(EYES_AT / sp)
      teach('eyes', 'KEEP MOVING!')
      play('eyes', sp)
      go('windup')
      return
    }
    case 'breath':
      // (his head sweeps from the players' left to their right in the clip: the pivot turns the same way, wider)
      dir = -1
      sweepFrom = BREATH_ARC[ph] * ramp().breath
      yawTo = sweepFrom
      yawRate = 3
      laneHurt = 0
      // (the move's own cue, and in plain words: hide behind a prop, in its green shadow; he holds his breath 1.6 s
      // first, so the warning lasts over 3 s)
      hint(touch() ? 'JUMP THE FLAME!' : 'JUMP THE FLAME! (SPACE)', 4.5)
      play('breath', BREATH_SPEED[ph])
      holdFor = 1.6
      go('windup')
      return
    case 'smoke':
      yawTo = 0
      wallOn = false
      voice('smokebreak')
      hint('GET TO THE CLEAR SIDE!', 4.5)
      smokeIn = 0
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
      if (mt > 1.3) done = true
      return
    case 'rage':
      if (mt > 1.2 && mt - dt <= 1.2) burst(world(IDLE_SKULL), 'embers', 1.4)
      if (mt > 2.8) {
        done = true
        if (inCinematic()) endCinematic()
      }
      return
    case 'tantrum':
      return runTantrum(dt, p)
    case 'rise':
      if (ct >= 2.2) done = true
      return
    case 'clock':
      // surprise: he reaches past you for the clock and moves it on
      if (ct >= LEAN.laugh && ct - dt * applied < LEAN.laugh) {
        felt('laugh', 1)
        Fight.clockSteal = 2.2
        // (10 s: 20 left a fight of nine blows no time to be won in; six now)
        Fight.stolen += 10
        Fight.clock = Math.max(5, Fight.clock - 10)
        if (amDriver()) dClock = Math.max(5, dClock - 10)
        voice('pay')
        hint('HE MOVED THE CLOCK!', 3)
        shake(0.5)
        sfx('tick', undefined, 1, 0.7)
      }
      if (ct >= LEAN.len) done = true
      return
    case 'taunt':
      if (ct >= 2.2) done = true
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
          swatProp('mug', Vector3.create(from.x, DESK.y, from.z), dx, dz, step.lesson ? 9 : Fight.phase === 3 ? 13 : 11, dist)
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
    if (pounds === 0) for (let k = 0; k < POUNDS[ph] + ramp().waves; k++) spawnWave(mid.x, Math.min(mid.z, BACK_Z - 0.5), WAVE_SPEED[ph] * ramp().wave, WAVE_BEAT_OUT + k * WAVE_BEAT)
    shockwave(mid.x, mid.z, 12)
    decal('crack', mid.x, mid.z, 6, 40)
    if (flatDist(p, mid) < POUND_R + 1 && p.y < DESK.y + 3) hurtPlayer(mid, 1, 'pound')
    felt('slam', 1, Math.min(1, 0.85 + pounds * 0.05))
    if (pounds === 0) felt('boom', 1, 1)
    duckMusic(0.25)
    deskJolt(mid, 0.7)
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
    // the full blaze of the fire models in his sockets, only while his skull lies still: from half a second into the
    // hold until 0.3 s before it ends (src/office.ts; never in a move or a crossfade, where its cards strayed)
    // (and gone once a player is up on his arm: the stomp is coming, and the blaze must be gone before it lands)
    const up = p.y > DESK.y + 1.2 || roster().some((m) => m.at.y > DESK.y + 1.2)
    setHoldBlaze(slump.open && Fight.state === 'rest' && Fight.windowMax - slumpLeft > 0.5 && slumpLeft > 0.3 && !up)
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
    if (left > AIM_LOCK * (1 + mercy().tell) && !feinted) {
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
      // (beyond his reach where they stood as he locked it: his stamp will send a short shockwave out to them)
      const tp0 = targetPos()
      stampFar = Math.hypot(tp0.x - stampAt.x, tp0.z - stampAt.z) > POUND_R - 0.3 ? Math.hypot(tp0.x - stampAt.x, tp0.z - stampAt.z) : 0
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
    const R = POUND_R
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
      deskJolt(stampAt, stamp ? 0.6 : 0.8)
      shake(0.8)
      hitStop(0.08)
      if (step.lesson) lesson('JUMP THE WAVE!', () => me()!.y > DESK.y + 0.8 || nextPass(me()!) === Infinity)
      if (stamp) {
        spawnBurn(stampAt.x, stampAt.z, STAMP_R * 0.85, BURN_LIFE[Fight.phase], 'stamp')
        // the player he went for was beyond his reach as he locked it (a corner of the arena): a short shockwave out of
        // the fist runs to where they stood and a little past (one who stepped out of the mark is not chased by it)
        if (stampFar > 0) spawnWave(stampAt.x, Math.min(stampAt.z, BACK_Z - 0.5), WAVE_SPEED[Fight.phase], WAVE_BEAT_OUT, stampFar + 3)
      }
      else {
        const n = (step.n ?? 1) + (step.lesson ? 0 : ramp().waves)
        const crew = Fight.crew
        // (a beat after the fist lands, then the shockwave bursts out: time to have stepped away and to jump it)
        for (let i = 0; i < n; i++) spawnWave(stampAt.x, Math.min(stampAt.z, BACK_Z - 0.5), WAVE_SPEED[Fight.phase] * ramp().wave + (crew > 2 ? 1 : 0), WAVE_BEAT_OUT + i * WAVE_GAP[Fight.phase])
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
  // (full is full: once his gauge is full, hurting you does not calm him before his tantrum)
  if (k < 0 && s.rage >= 0.999) return
  s.rage = clamp(s.rage + (k > 0 ? k * mercy().rage : k), 0, 1)
  // (the first lap teaches the ember last: nothing before its flick fills the gauge)
  if (!TEST_CHAIN && s.phase === 1 && s.loop === 0 && s.move !== 'flick' && why !== 'ember' && why !== 'miss') s.rage = Math.min(s.rage, 0.9)
  // (and phases 2 and 3 show their new moves before anything can bring on his tantrum)
  if (!TEST_CHAIN && s.phase >= 2 && s.loop === 0 && s.idx < SHOW_N && why !== 'ember' && why !== 'miss') s.rage = Math.min(s.rage, 0.9)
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
/** when the breath's band passes the player (s), Infinity when it will not; did it touch them this pass */
let breathPass = Infinity
let bandIn = false
let bandHit = false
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
  // (phase 3's no faster than 6.3 m/s: with his pens rolling at the same time a runner must still get away)
  // (while his pens roll too, slower: you jump them and run from it at once)
  // (his eyes' own move: a slow sweep a walking player gets out of; with his pens or as a hunter, faster)
  // (slower than a walk by a wide margin: 30 Nov)
  const speed = (step.m === 'eyes' ? 2.5 : step.m === 'roll' ? 3.2 : Fight.phase === 3 ? 4.4 : 4.2) * ramp().beam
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
  // (the laser's hum while they burn)
  holdSfx('laser', spotLeft > 0 && fire, 0.55, true)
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
      if (burnHurt > BURN_GRACE) {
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
    if (off < c.r * SHADOW_W && len - along < SHADOW_LEN) return i
  }
  return -1
}
// ── words pinned over the safe spots on the desk: HIDE HERE behind each cover from his breath, on its far side from
// the blast; RUN HERE over the clean third in his smoke. The HUD draws them in the game's own lettering, at the spot's
// place on the screen (the follow camera's pose) ──
const tagSlots: ({ x: number; y: number; text: string } | null)[] = []
function safeTag(i: number, at: Vector3 | null, text: string) {
  while (tagSlots.length <= i) tagSlots.push(null)
  if (!at) tagSlots[i] = null
  else {
    const pose = followPose()
    const sp = screenOf(pose.at, pose.look, at, WIDE_FOV, scrAspect())
    tagSlots[i] = sp.z > 0 && sp.x > 0.02 && sp.x < 0.98 && sp.y > 0.02 && sp.y < 0.98 ? { x: sp.x, y: sp.y, text } : null
  }
  Fight.tags = tagSlots.filter((t): t is { x: number; y: number; text: string } => !!t)
}
function tagsOff() {
  for (let i = 0; i < tagSlots.length; i++) tagSlots[i] = null
  Fight.tags = []
}
/** HIDE HERE behind each cover still standing, on the side away from the blast's source */
function tagCovers(src: Vector3) {
  COVERS.forEach((c0, i) => {
    const c = coverAt(i)
    if (scorched.has(i) || c.r === 0) return safeTag(i, null, '')
    const cx = DESK.x + c.x
    const cz = DESK.z + c.z
    const dx = cx - src.x
    const dz = cz - src.z
    const d = Math.hypot(dx, dz) || 1
    const back = c.r + 2.2
    const at = Vector3.create(cx + (dx / d) * back, DESK.y + 3.2, cz + (dz / d) * back)
    safeTag(i, at, 'HIDE HERE')
    if (!tagsLogged) console.log(`[fight] hide here ${i} at ${xyz(Vector3.create(at.x, DESK.y, at.z))}`)
  })
  tagsLogged = true
}
let tagsLogged = false
/** lay each cover's shadow on the desk, pointing away from the blast's source (green: safe) */
function layShadows(src: Vector3) {
  COVERS.forEach((c0, i) => {
    const c = coverAt(i)
    if (scorched.has(i) || c.r === 0) return hide(coverFx[i])
    const cx = DESK.x + c.x
    const cz = DESK.z + c.z
    const a = Math.atan2(cx - src.x, cz - src.z)
    const mid = SHADOW_LEN / 2 + c.r * 0.6
    lay(coverFx[i], cx + Math.sin(a) * mid, cz + Math.cos(a) * mid, c.r * 2 * SHADOW_W, SHADOW_LEN, (a * 180) / Math.PI, 0.2)
  })
}
const scorched = new Set<number>()
let blastYaw = 0
const sheltered = new Set<number>()

function runBreath(dt: number, p: Vector3) {
  // (a watchdog: the move never outlasts 16 s, whatever happens to its pass)
  if (mt > 16) {
    if (bandOn || landed) console.log(`[fight] breath: ended by the watchdog`)
    bandOn = false
    landed = false
    fireOn(laneFireE, false)
    if (boss) bossBreath(boss, false)
    hide(heat)
    breathPass = Infinity
    yawTo = 0
    Fight.warn = 0
    done = true
    return
  }
  if (ct < BREATH.on) {
    Fight.warn = Math.max(0.05, ct / BREATH.on)
    layLane(sweepFrom)
    return
  }
  // THE BURN (30 Nov, the owner: out of his mouth, flush with the desk, slow): his head bowed to the desk, a strip of
  // fire from under his mouth along the wood out to the front edge, BAND_HALF each side, and he turns his head with
  // it like a clock hand, slowly (about BAND_SPEED m/s where his target stands), one pass: jump it as it arrives (feet
  // over 0.45 m clear it). He holds his breathing pose while it runs.
  // (only once per breath: after the pass the clip plays out to BREATH.off, its clean-up clears `landed`, and a second
  // pass must not start then — 30 Nov, it did, again and again, and held a whole run to midnight)
  if (!landed && ct < BREATH.off) {
    landed = true
    Fight.warn = 0
    hide(lane)
    fireOn(laneFireE, true)
    if (boss) bossBreath(boss, true)
    felt('fire', 1, 0.95)
    shake(0.3)
    laneHurt = 0
    const tp = targetPos()
    const at = aim(MOUTH_LOW, tp).yaw
    bandDir = at >= yaw ? 1 : -1
    bandX = clamp(at - bandDir * BAND_LEAD_DEG, -YAW_MAX, YAW_MAX)
    bandEnd = clamp(at + bandDir * BAND_PAST_DEG, -YAW_MAX, YAW_MAX)
    const dist = Math.max(10, Math.hypot(tp.x - pivotPos().x, tp.z - pivotPos().z))
    bandRate = ((BAND_SPEED / dist) * 180) / Math.PI
    bandOn = true
    bandT = 0
    go('strike')
  }
  if (bandOn) {
    holdFor = Math.max(holdFor, 0.05)
    bandT += dt
    bandX += bandDir * bandRate * dt
    yawTo = bandX
    yaw = bandX
    blastYaw = bandX
    // the flame on the wood: from under his mouth out to the desk's edge, along his facing
    const near = -MOUTH_LOW.z
    const far = Math.max(near + 4, deskEnd(bandX))
    const r = (bandX * Math.PI) / 180
    const piv = pivotPos()
    const mid = (near + far) / 2
    const tr = Transform.getMutable(laneFireE)
    tr.position = Vector3.create(piv.x - Math.sin(r) * mid, DESK.y + 0.36, piv.z - Math.cos(r) * mid)
    tr.rotation = Quaternion.fromEulerDegrees(0, bandX, 0)
    lay(heat, piv.x - Math.sin(r) * mid, piv.z - Math.cos(r) * mid, BAND_HALF * 1.6, far - near, bandX, 0.11)
    // the hit: feet low inside the strip
    const l = inLane(p, bandX)
    const inLen = l.along > near - 1 && l.along < far + 1
    const inBand = inLen && Math.abs(l.across) < BAND_HALF
    // (when it will reach the player: the test player jumps it like a shockwave; across shrinks as he turns toward them)
    const sweep = ((bandRate * Math.PI) / 180) * Math.max(1, l.along)
    const after = inLane(p, bandX + bandDir * 0.5)
    const coming = Math.abs(after.across) < Math.abs(l.across)
    breathPass = inLen && (coming || inBand) ? Math.max(0, (Math.abs(l.across) - BAND_HALF) / Math.max(0.5, sweep)) : Infinity
    if (inBand && !bandIn) bandIn = true
    if (!inBand && bandIn) {
      bandIn = false
      console.log(`[fight] breath: ${bandHit ? 'hit' : 'cleared by jump'} (feet ${(p.y - DESK.y).toFixed(2)} m)`)
      bandHit = false
    }
    if (inBand && p.y < DESK.y + 0.45) {
      laneHurt += dt
      if (laneHurt > LANE_GRACE) {
        laneHurt = 0
        bandHit = true
        const sgn = Math.sign(l.across || 1)
        hurtPlayer(Vector3.create(p.x - Math.cos(r) * sgn * 3, 0, p.z + Math.sin(r) * sgn * 3), 0.9, 'breath')
      }
    } else laneHurt = 0
    // scorched wood behind it
    decalEvery -= dt
    if (decalEvery <= 0) {
      decalEvery = 0.25
      const d = near + Math.random() * (far - near)
      const x = piv.x - Math.sin(r) * d
      const z = piv.z - Math.cos(r) * d
      if (Math.abs(x - DESK.x) < EDGE_X - 1 && Math.abs(z - DESK.z) < EDGE_Z - 1) decal('scorch', x, z, 2.5 + Math.random() * 1.5, 30)
    }
    if ((bandDir > 0 && bandX >= bandEnd) || (bandDir < 0 && bandX <= bandEnd) || bandT > 7 || !isFinite(bandX)) {
      console.log(`[fight] breath: the pass is over after ${bandT.toFixed(1)} s`)
      bandOn = false
      fireOn(laneFireE, false)
      if (boss) bossBreath(boss, false)
      hide(heat)
      breathPass = Infinity
      yawTo = 0
    }
    return
  }
  if (ct < BREATH.off) return
  breathPass = Infinity
  if (landed) {
    landed = false
    if (boss) bossBreath(boss, false)
    fireOn(laneFireE, false)
    fireOn(splash, false)
    hide(heat)
    for (const e of coverFx) hide(e)
    tagsOff()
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

let smokeIn = 0
/** THE SMOKE (30 Nov, the owner: "you cannot tell where it hurts"): a third of the arena, read from his look. From the
 *  start he turns to the side he will blow at (the third where his target stands) and a faint haze gathers there; at
 *  the blow thick smoke fills only that third, from the front of the desk to the back, lingers 3 s and thins. It hurts
 *  only inside that third (after 0.6 s in it): the cloud's sprites are kept inside it, so what you see is what hurts */
const SECTOR_HALF = SIDE_X / 2
let sectorX = 0
let smokeT = 0
function smokeCloud(alpha: number, rate: number, max: number, s0: number, s1: number) {
  const half = touch() ? 0.5 : 1
  const big = touch() ? 1.35 : 1
  const r = Math.max(s0, s1) * big * 0.5
  return {
    active: false, loop: true, rate: rate * half, maxParticles: Math.round(max * half), lifetime: 2.6, gravity: 0,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_LOCAL,
    // (the box shrunk by a sprite's half size: the cloud's soft edge is the sector's edge)
    shape: ParticleSystem.Shape.Box({ size: Vector3.create(Math.max(1, 2 * (SECTOR_HALF - r)), 2.2, Math.max(1, BACK_Z - FRONT_Z - 2 * r)) }),
    initialVelocitySpeed: { start: 0.1, end: 0.5 }, additionalForce: Vector3.create(0, 0.25, 0),
    initialSize: { start: s0 * big, end: s1 * big }, sizeOverTime: { start: 0.8, end: 1.15 },
    initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 25),
    initialColor: { start: Color4.create(0.46, 0.42, 0.38, alpha), end: Color4.create(0.36, 0.34, 0.32, alpha) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(0.8, 0.8, 0.82, 0) },
    texture: { src: TEX('smokepuff') }, spriteSheet: { tilesX: 4, tilesY: 4, framesPerSecond: 16 / 2.6 },
    blendMode: PBParticleSystem_BlendMode.PSB_ALPHA, billboard: true
  }
}
function runSmoke(dt: number, p: Vector3) {
  const speed = 1
  if (ct >= CIGAR.takes && ct - dt * speed < CIGAR.takes) cigarInHand(true)
  // the tell: he turns to the third of the desk where his target stands; a faint haze gathers over it
  if (!wallOn && !landed) {
    wallOn = true
    const tp = targetPos()
    // (30 Nov, the owner: a lot of smoke on one half of the desk, none on the other: the half his target stands in)
    const s = tp.x >= DESK.x ? 1 : -1
    sectorX = s * SECTOR_HALF
    // (gapX: the clear half, where the bot goes)
    gapX = -s * SECTOR_HALF
    const cz = (FRONT_Z + BACK_Z) / 2
    Transform.getMutable(wall).position = Vector3.create(DESK.x + sectorX, DESK.y + 1.4, cz)
    Transform.getMutable(wallL).position = Vector3.Zero()
    Transform.getMutable(wallR).position = Vector3.Zero()
    emitter(wallL, smokeCloud(1, 140, 300, 10, 14))
    emitter(wallR, smokeCloud(0.4, 10, 26, 6, 8))
    emitterOn(wallR, true)
    yawTo = clamp(aim(IDLE_SKULL, Vector3.create(DESK.x + sectorX, DESK.y, cz)).yaw * 1.4, -30, 30)
    yawRate = 2
    smokeT = 0
    smokeIn = 0
    // (the first time a longer tell)
    if (fight().seq === teachSeq) holdFor = 1
    console.log(`[fight] smoke over the third at ${(DESK.x + sectorX).toFixed(1)} (+-${SECTOR_HALF.toFixed(1)}), clean at ${(DESK.x + gapX).toFixed(1)}`)
  }
  if (!landed) Fight.warn = Math.min(1, Math.max(0.05, ct / CIGAR.blow))
  if (ct >= CIGAR.blow && !landed) {
    landed = true
    Fight.warn = 0
    sfx('smoke', world(Vector3.create(0, 10, -5)), 1)
    emitterOn(wallR, false)
    emitterOn(wallL, true)
    if (boss) bossSmoke(boss, true)
    go('strike')
  }
  if (landed && wallOn) {
    smokeT += dt
    if (smokeT >= 2.2 && smokeT - dt < 2.2 && boss) bossSmoke(boss, false)
    if (smokeT >= 3 && smokeT - dt < 3) emitterOn(wallL, false)
    const inSector = Math.abs(p.x - (DESK.x + sectorX)) < SECTOR_HALF && p.z > FRONT_Z - 1.5 && p.z < BACK_Z + 1.5 && p.y < DESK.y + 5
    smokeIn = inSector && smokeT < 4 ? smokeIn + dt : 0
    if (smokeIn > 0.6) hurtPlayer(Vector3.create(DESK.x + sectorX, DESK.y + 2, p.z), 1, 'smoke')
    if (smokeT > 4.3) {
      wallOn = false
      tagsOff()
      yawTo = 0
    }
  }
  if (ct >= CIGAR.back && ct - dt * speed < CIGAR.back) cigarInHand(false)
  if (landed && !wallOn) done = true
}

// ───────────────────────── the beginning ─────────────────────────
/** THE OPENING. You came up to ask for a raise; he laughs and denies it; you insist; his eyes light: nobody gets a
 *  raise. Payroll closes at midnight: make him sign. The first night of a visit tells it (about 22 s of real cuts; a
 *  click skips it after 2 s); later nights only "Back to work." STORY: when each beat starts, in seconds after the click. */
// (timed to the recordings: you-raise 4.5 s, the laugh cut by DENIED (2.15 s), you-insist 4.3, araise 3.7,
// nobodyraise 4.3; the fist lands 1.05 s after the pound starts)
const STORY = { laugh: 4.7, pound: 5.65, denied: 6.7, quit: 8.9, rage: 13.3, nobody: 17.1, stakes: 18.4, end: 21.8 }
let introEyes = false
let introSkip = false
function beginIntro() {
  Fight.runs += 1
  const s = fight()
  introLong = Fight.runs === 1
  introEyes = false
  introSkip = false
  lobbyOn = false
  resetLocal()
  const r = myReport()
  if (r) r.run = s.run
  hint('', 0)
  if (!introLong) {
    endCinematic()
    play('roar', 1.6)
    // (after a loss on hearts he has just said it: the paperwork instead)
    voice(lastLoss === 'hearts' ? 'paperwork' : 'backtowork', '')
    lastLoss = ''
    felt('roar', 1, 0.95)
    shake(0.5)
    go('intro')
    return
  }
  // you ask: close on his face, the cigar still in his hand, smoke rolling (he is still in his smoke idle)
  const k = world(IDLE_SKULL)
  cinematic(Vector3.create(k.x + 2.5, k.y - 3.2, k.z - 13), k, 4.6, { to: Vector3.create(k.x + 1.6, k.y - 2.4, k.z - 10.5), lookTo: k, fov: 42, blend: 0, hold: true })
  Fight.cinematic = true
  say('you-raise', '', true)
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
  const at = (x: number) => t >= x && t - dt < x
  const k = world(IDLE_SKULL)
  // (a click after the first two seconds skips to the fight; the stakes still show)
  if (!introSkip && t > 2 && t < STORY.end && screenClick()) {
    introSkip = true
    console.log(`[fight] opening skipped at ${t.toFixed(1)} s${tapped() ? ' (a tap on the screen)' : ''}`)
    if (Fight.stakes <= 0) Fight.stakes = Fight.stakesMax = 2.6
    return introDone()
  }
  if (at(STORY.laugh)) {
    // he laughs: a low angle from where you stand, tiny under him
    play('taunt', 1)
    say('laugh', '', true)
    cinematic(Vector3.create(p.x + 2.4, DESK.y + 0.5, p.z - 2.6), Vector3.create(k.x, k.y - 1, k.z), 1.0, { to: Vector3.create(p.x + 2.1, DESK.y + 0.45, p.z - 2.2), lookTo: Vector3.create(k.x, k.y - 0.6, k.z), fov: 58, blend: 0, hold: true })
  }
  if (at(STORY.pound)) {
    // ...and brings his fist down like a rubber stamp: the camera on his hand as it lands
    play('poundP', 1.4)
    const f = world(Vector3.create(5.1, 0, -9))
    const fist = Vector3.create(f.x, DESK.y + 0.6, f.z)
    cinematic(Vector3.create(fist.x - 3, DESK.y + 2.6, fist.z - 10), Vector3.create(fist.x, DESK.y + 2, fist.z), 2.6, { to: Vector3.create(fist.x - 2.6, DESK.y + 2.2, fist.z - 9), lookTo: Vector3.create(fist.x, DESK.y + 1, fist.z), fov: 56, blend: 0, hold: true })
  }
  if (at(STORY.denied)) {
    say('denied', '', true)
    felt('slam', 1, 0.9)
    shake(0.7)
    const f = world(Vector3.create(5.1, 0, -9))
    burst(Vector3.create(f.x, DESK.y + 0.3, f.z), 'dust', 1.2)
    deskJolt(Vector3.create(f.x, DESK.y, f.z), 1)
  }
  if (at(STORY.quit)) {
    // you insist: the wide low shot, you small on the desk and him towering behind it
    play('idle', 1, true)
    say('you-insist', '', true)
    cinematic(Vector3.create(p.x - 3.5, DESK.y + 1.4, p.z - 7.5), Vector3.create(p.x * 0.5 + k.x * 0.5, DESK.y + 4, p.z * 0.4 + k.z * 0.6), 4.4, { to: Vector3.create(p.x - 3, DESK.y + 1.2, p.z - 6.5), fov: 60, blend: 0, hold: true })
  }
  if (at(STORY.rage)) {
    // "A... RAISE?!": close on his skull, the fire lighting in his sockets
    play('roar', 1.2)
    say('araise', '', true)
    introEyes = true
    // (lit now, so the flare a size up shows in this close shot)
    setEyeFire(1)
    flareEyes(1.5)
    felt('roar', 1, 0.95)
    shake(0.6)
    cinematic(Vector3.create(k.x - 1.5, k.y - 1.6, k.z - 9.5), k, 3.8, { to: Vector3.create(k.x - 0.8, k.y - 1, k.z - 7), lookTo: k, fov: 40, blend: 0, hold: true })
  }
  if (at(STORY.nobody)) {
    // "Nobody gets a raise.": he leans down to you over the desk
    const a = aim(LEAN_SKULL, p).yaw
    const skullAt = world(LEAN_SKULL, a)
    yawTo = a
    yawRate = 4
    // (slow: he stays down over you through the line and the stakes)
    play('lean', 0.62)
    say('nobodyraise', '', true)
    const side = p.x > DESK.x ? -1 : 1
    cinematic(Vector3.create(p.x + side * 8, DESK.y + 2, p.z - 11), Vector3.create(skullAt.x, skullAt.y + 1, skullAt.z), 6.8, {
      to: Vector3.create(p.x + side * 5, DESK.y + 3, p.z - 8), lookTo: Vector3.create(skullAt.x, skullAt.y - 1.5, skullAt.z), fov: 62, blend: 0, hold: true
    })
  }
  if (at(STORY.stakes)) Fight.stakes = Fight.stakesMax = STORY.end - STORY.stakes + 1.6
  if (t >= STORY.end) introDone()
}
/** the opening is over (or skipped): back to the fight's camera, him to his idle */
function introDone() {
  endCinematic()
  Fight.cinematic = false
  Fight.banner = ''
  Fight.bannerLeft = 0
  introEyes = false
  yawTo = 0
  play('idle', 1, true)
  done = true
  go('idle')
}
/** THE LOBBY: on arrival (and before every night) the camera holds on him smoking his cigar and laughing at his
 *  desk, the title over it, until somebody clicks. */
let lobbyOn = false
function lobbyShot(on: boolean) {
  if (on === lobbyOn) return
  lobbyOn = on
  if (on) {
    const k = world(IDLE_SKULL)
    cinematic(Vector3.create(k.x - 10, DESK.y + 2.6, k.z - 24), Vector3.create(k.x - 7.5, k.y - 3.5, k.z), 20, {
      to: Vector3.create(k.x - 8.5, DESK.y + 3.4, k.z - 21), lookTo: Vector3.create(k.x - 7, k.y - 3, k.z), fov: 50, blend: 0, hold: true, keep: true
    })
  } else endCinematic()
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
/** THE SCORE of a win (the plaque shows it, the leaderboard ranks it): 1000 + 10 per second left on the fight's clock
 *  - 50 per hit taken - 200 per night lost before this win, never under 100 */
export function raiseScore(): number {
  const lost = Math.max(0, Fight.runs - Fight.wins)
  return Math.max(100, 1000 + 10 * Math.round(Math.max(0, Fight.clock)) - 50 * Fight.hurts - 200 * lost)
}
function die() {
  // (the ninth: his skull's last damage state, with the blow)
  setSkullDamage(3)
  Fight.hp = 0
  Fight.hits = BLOWS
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
  // the leaderboard (src/board.ts): the plaque's own SCORE; never from a test that changes the fight's rules
  const rulesAsPlayed = !TEST_GOD && TEST_PHASE === 1 && TEST_HITS === 1 && !TEST_CHAIN && FIGHT_SECS === 250 && TEST_MERCY === null
  if (rulesAsPlayed) submitScore(raiseScore(), Fight.elapsed, Fight.hurts)
  else console.log('[fight] a test run: no score sent to the board')
  // close on his face, low, following it as he heaves himself up again to pay you
  const f0 = world(SLUMP_SKULL)
  const f1 = world(IDLE_SKULL)
  cinematic(Vector3.create(f0.x + 2.5, DESK.y + 1.6, f0.z - 8), f0, 4.2, {
    to: Vector3.create(f0.x + 2, DESK.y + 1.8, f0.z - 11), lookTo: f1, fov: 46, blend: 0.35
  })
  payN = 0
  paySnap = 0
  Fight.cinematic = true
  go('dying')
}
function runEnding(dt: number) {
  // (the slump's own clock: last gasp 0.4 s, jaw 0.73; at PAY_AT he heaves himself up into the flick, beaten: his fire
  // down to an iris)
  setEyeFire(t < 1.33 ? 2 : 0)
  // his last words: he gives in and signs
  if (t >= 0.5 && t - dt < 0.5) say('takeit', '', true)
  // PAYDAY: the dollars come down over the whole desk (src/payday.ts), and he pays you with his own hand: his cigar
  // flick, a fistful of bills off his fingers at each snap (no stub, no ember, no ring, no cue)
  if (t >= PAY_AT && t - dt < PAY_AT) {
    startPayday()
    sfx('win', undefined, 0.9)
    yawTo = clamp(aim(FLICK_COAL, CHEER_AT).yaw * 0.5, -20, 20)
    payN = 1
    paySnap = 0
    play('flick', FLICK_SPEED)
    // (his hand is empty: it is money he throws, not his cigar's stubs)
    hideHeldCigar(true)
    // (a slow blend up out of the slump: he gets up, he does not pop up)
    fadeLen = 1
  }
  payFlicks()
  // a wide low shot: you celebrating in the rain of money, him fallen on the desk behind you
  if (t >= 4.2 && t - dt < 4.2) {
    const at = CHEER_AT
    // (wide enough to hold him behind you, his paying hand and his skull in the frame)
    const camAt = Vector3.create(at.x + 4, DESK.y + 1.2, at.z - 10)
    void movePlayerTo({ newRelativePosition: at, cameraTarget: Vector3.create(at.x, DESK.y + 2, at.z + 8), avatarTarget: camAt })
    endCinematic()
    cinematic(camAt, Vector3.create(at.x + 0.5, DESK.y + 5.5, at.z + 6), 7, {
      to: Vector3.create(at.x + 3.2, DESK.y + 1.1, at.z - 8.5), lookTo: Vector3.create(at.x + 0.5, DESK.y + 5.8, at.z + 6), fov: 64, blend: 0.5, hold: true, keep: true
    })
    cheerN = 0
    cheerT = 0.4
  }
  if (t >= 4.2) cheer(dt)
  if (t >= 6.6 && t - dt < 6.6) say('you-win', '', true)
  // the card over the shot (the shot holds until you ask again), once the payout and the first rain have played
  if (t >= 12) {
    Fight.cinematic = false
    hint('', 0)
    go('won')
  }
}
/** where you celebrate (the wide low shot of the win), and when he starts paying (s after the last stomp) */
const CHEER_AT = Vector3.create(DESK.x - 2, DESK.y + 0.3, DESK.z + 1)
const PAY_AT = 1.3
/** he pays: the flick played this many times, a fistful of bills at each snap; then he stands there, beaten */
const PAY_FLICKS = 3
let payN = 0
let paySnap = 0
function payFlicks() {
  if (payN < 1 || payN > PAY_FLICKS || curClip !== 'flick') return
  while (paySnap < FLICK.snaps.length && ct >= FLICK.snaps[paySnap]) {
    paySnap++
    payBurst(world(FLICK_TIP), Vector3.create(CHEER_AT.x, DESK.y + 1.5, CHEER_AT.z))
  }
  if (ct >= FLICK.len - 0.05) {
    payN++
    paySnap = 0
    if (payN <= PAY_FLICKS) play('flick', FLICK_SPEED)
    else play('idle', 1, true)
  }
}
/** your avatar celebrates the raise: a few built-in emotes in a row */
const CHEERS = ['fistpump', 'money', 'clap', 'handsair', 'money', 'disco']
let cheerN = 0
let cheerT = 0
function cheer(dt: number) {
  if (cheerN >= CHEERS.length) return
  cheerT -= dt
  if (cheerT > 0) return
  cheerT = 2.6
  void triggerEmote({ predefinedEmote: CHEERS[cheerN++] })
}
let clickAtMs = -1
/** a click anywhere (or a tap) that was not on the volume controls: taken a beat late, once their own handler has had
 *  the chance to mark the same press as theirs (src/volume.ts) */
function screenClick(): boolean {
  if (inputSystem.isTriggered(InputAction.IA_POINTER, PointerEventType.PET_DOWN) || inputSystem.isTriggered(InputAction.IA_PRIMARY, PointerEventType.PET_DOWN) || tapped()) clickAtMs = Date.now()
  if (clickAtMs < 0 || Date.now() - clickAtMs < 150) return false
  const onVolume = Math.abs(volumeClickAt() - clickAtMs) < 500
  clickAtMs = -1
  return !onVolume
}
/** asked again (a click on the card, or the bot): the lobby again; once only until the lobby shows */
let askedAgain = false
function anotherNight() {
  if (askedAgain) return
  askedAgain = true
  hide(liftT)
  stopPayday()
  hideHeldCigar(false)
  endCinematic()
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
  s.hits = (TEST_PHASE - 1) * PER_PHASE
  s.usedSeq = s.seq
  s.loop = 0
  s.seed = Math.floor(Math.random() * 1e6)
  s.gloat = false
  s.lastHitBy = ''
  s.lastHitKind = ''
  s.why = ''
  s.rage = TEST_RAGE || RAGE.start
  // the quiet mercy: the gentlest owed among the players here who have lost since their last win
  s.easy = Math.min(3, Math.max(0, ...roster().map((m) => m.report?.easy ?? 0)))
  console.log(`[fight] mercy level ${s.easy}${TEST_MERCY !== null ? ` (the test forces ${TEST_MERCY})` : ''}`)
  // (the run's own fighting time: the card's TIME counts this run only)
  s.elapsed = 0
  s.clock = FIGHT_SECS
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
  // (the test switch: a scene reload goes back to the lobby, whatever night was on)
  if (TEST_LOBBY && !lobbyForced) {
    lobbyForced = true
    if (s.mode !== 'wait') return newRun('wait')
  }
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
    // (nothing starts until somebody clicks: the lobby waits)
    if (clicked) {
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
    if (dOver > (s.why === 'midnight' ? 6.6 : 3.4)) {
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
        hurtInSeq = s.seq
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
      if (m.report.hitKind === 'miss') {
        addRage(RAGE.miss, 'miss')
        continue
      }
      if (m.report.hitKind !== 'stomp' || s.move !== 'tantrum') continue
      const ceil = Math.min(BLOWS, s.phase * PER_PHASE)
      ww.hits = Math.min(ceil, s.hits + TEST_HITS)
      ww.lastHitBy = m.address
      ww.lastHitKind = m.report.hitKind
      ww.rage = TEST_RAGE || RAGE.after
      console.log(`[fight] driver: blow ${ww.hits}/${BLOWS} by ${m.address.slice(0, 8)} (${m.report.hitKind})`)
      if (ww.hits >= BLOWS) {
        ww.mode = 'dying'
        next('death', 0)
      } else next('reel', -1)
      return
    }
  }
  // full of rage in the middle of a flick: the tantrum comes at once (what he flicked keeps going)
  if (s.rage >= 0.999 && s.move === 'flick' && mt > 1.5) return next('tantrum', s.idx)
  // (and in the middle of his pens: as soon as none is still coming at anybody, the rest roll on away from you)
  if (s.rage >= 0.999 && s.move === 'roll' && mt > 1.5 && !swatKind && !rollersComing(people.filter((m) => !m.report?.down).map((m) => m.at))) return next('tantrum', s.idx)
  if (doneSeq !== s.seq) return
  // the move is over: what comes next
  const ph = Math.max(1, Math.min(3, s.phase)) as Phase
  // (every attack of his that hurts nobody gets to him a little: a lap with a hurt in it is no longer a lap for nothing)
  if (ATTACKS.has(s.move) && hurtInSeq !== s.seq) addRage(RAGE.dodge, 'dodged')
  if (s.move === 'reel') {
    if (s.hits >= BLOWS) {
      const ww = w()
      ww.mode = 'dying'
      next('death', 0)
      return
    }
    if (s.hits >= ph * PER_PHASE) {
      w().phase = ph + 1
      next('rage', 0)
      return
    }
    // (phases 2 and 3 open with their showcase lap once: after a blow in them, the plain chain)
    if (ph >= 2) w().loop = Math.max(1, s.loop)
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
  // (his lean on the desk only every fourth round: the time is better spent fighting)
  if (s.loop % 4 === 3) return next('lean', 0)
  next('chain', 0)
}

// ───────────────────────── the clock of the fight ─────────────────────────
export function setupBossFight() {
  setupTouch()
  if (TEST_PHONE) forceMobile(true)
  preloadSkullDamage()
  setupFightFx()
  setupFightCam()
  setupFightNet()
  setupArena()
  setupVoice((text, secs, who) => (who === 'you' ? youSay(text, secs) : shout(text, secs)))
  pivot = engine.addEntity()
  Transform.create(pivot, { position: base })
  prewarmHazards()
  prewarmEyeFx()
  rings = [warnRing(), warnRing()]
  closers = [warnCloser(), warnCloser()]
  embersFx = [warnEmbers(), warnEmbers()]
  // the cover's shadows (green: safe from the blast)
  // (bright green: 30 Nov, the blue-grey shadows were not seen)
  coverFx = COVERS.map(() => quad(TEX('pool'), Color3.create(0.25, 1, 0.35), 1.3, 0.9))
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
  setupBody()
  stepBoxes = [...SLUMP_FISTS, ...SLUMP_HANDS, ...SLUMP_ARMS].map(() => solidBox())
  slumpGlow = quad(TEX('pool'), Color3.create(1, 0.55, 0.3), 1.2, 0.7)
  routeFx = [0, 1, 2, 3].map(() => quad(TEX('closer'), Color3.create(1, 0.9, 0.6), 4, 1))
  lane = warnLane()
  scytheLane = warnLane()
  scytheFan = [0, 1, 2, 3, 4].map(() => warnLane())
  laneFireE = engine.addEntity()
  Transform.create(laneFireE, { position: Vector3.create(DESK.x, DESK.y - 40, DESK.z) })
  // (the breath's band: as wide as it hurts, knee-high)
  laneFire(laneFireE, 24, BAND_HALF, 0.12)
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
  // (no clickable label on him: the lobby starts with a click anywhere, and a label that does nothing in the fight
  // was what players saw over him)
  liftT = target('ASK AGAIN', () => {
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
    Fight.stakes = Math.max(0, Fight.stakes - dt)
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
    runFade(dt)
    runStillGuard()
    quietRisers(Fight.cinematic || Fight.state === 'wait')
    quietEyes(Fight.cinematic || Fight.state === 'wait')
    runIdleSmoke()
    runDeskJolt(dt)
    runBody(dt)
    runNet(dt, p)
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
/** the telephone's prompt (on a phone the E is the round button marked E) */
const PHONE_PROMPT = () => (touch() ? 'TAP E: ANSWER IT' : 'E  ANSWER THE PHONE')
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
  lesson(touch() ? 'TAP TO THROW!' : 'AIM AT HIS HEAD!', () => !carrying, 'aim')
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
let lockAimFrom = -1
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
  } else {
    // a locked cursor: the reticle starts on his head (where it is on screen as the stub is grabbed) and the mouse's
    // movement, when the client reports it, nudges it; a click throws at the reticle (aimRay: the arena camera's own
    // pose and lens through it)
    if (lockAimFrom !== grabbedAt) {
      lockAimFrom = grabbedAt
      const pose = followPose()
      const sh = screenOf(pose.at, pose.look, headNow(), WIDE_FOV, scrAspect())
      Fight.aimX = clamp(sh.x, 0.1, 0.9)
      Fight.aimY = clamp(sh.y, 0.1, 0.9)
    }
    if (pi?.screenDelta) {
      Fight.aimX = clamp(Fight.aimX + pi.screenDelta.x / w, 0.04, 0.96)
      Fight.aimY = clamp(Fight.aimY + pi.screenDelta.y / h, 0.04, 0.96)
    }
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
    report('miss', seq)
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
function throwAlongAim(p: Vector3, useClick = true) {
  const r = aimRay(useClick)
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
      Fight.move = ''
      go('wait')
      waitSince = now
      waitClicked = false
    } else {
      resetLocal()
      const r = myReport()
      if (r) r.run = s.run
    }
  }
  if (s.mode === 'wait') {
    // (no fire in the lobby: it lights when you provoke him, at "A... RAISE?!")
    setEyeFire(-1)
    if (Fight.state !== 'wait') {
      askedAgain = false
      stopPayday()
      hideHeldCigar(false)
      resetLocal()
      playWait()
          go('wait')
      waitSince = now
      waitClicked = false
    }
    lobbyShot(true)
    // (one click anywhere starts the night: the title says so; on a phone, a tap anywhere on the screen)
    const click = screenClick()
    if (!waitClicked && (click || (TEST_BOT && now - waitSince > 3))) {
      waitClicked = true
      const r = myReport()
      if (r) r.quitN += 1
      console.log(`[fight] lobby: clicked, the night starts${tapped() ? ' (a tap on the screen)' : ''}`)
    }
    seqSeen = s.seq
    return
  }
  if (lobbyOn && s.mode !== 'intro') lobbyShot(false)
  if (s.mode === 'over') {
    if (TEST_BOT) botEnd(s)
    // (a run you were in, lost: the mercy owed to you grows, once per run)
    if (lossRun !== s.run && myReport()?.run === s.run) {
      lossRun = s.run
      losses = Math.min(3, losses + 1)
      const r = myReport()
      if (r) r.easy = losses
      console.log(`[fight] mercy: lost ${losses} since the last win`)
    }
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
      // (midnight: payroll is closed, no raise, back to work (the next night's opening says it); out of hearts: back to work)
      // (forced: the night's last line is never skipped for a taunt still playing)
      lastLoss = s.why === 'midnight' ? 'midnight' : 'hearts'
      say(s.why === 'midnight' ? 'payrollclosed' : 'backtowork', '', true)
      shout(s.why === 'midnight' ? 'PAYROLL IS CLOSED.' : 'BACK TO WORK.', 3.2)
      Fight.clock = s.why === 'midnight' ? 0 : Fight.clock
      pinPlayer(false)
      go('fired')
    }
    seqSeen = s.seq
    return
  }
  if (s.mode === 'won') {
    if (TEST_BOT) botEnd(s)
    if (lossRun !== s.run) {
      lossRun = s.run
      losses = 0
      const r = myReport()
      if (r) r.easy = 0
      console.log('[fight] mercy: won, reset')
    }
    if (Fight.state === 'dying') runEnding(dt)
    else if (Fight.state === 'won') {
      cheer(dt)
      payFlicks()
      // (a click anywhere, or a tap, asks again: the lobby)
      const click = screenClick()
      if (click && t > 1.5) anotherNight()
    }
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
    else if (Fight.state === 'intro') lv = introEyes ? 1 : -1
    else if (s.mode === 'fight') {
      // (a small flame from the first blow on, bigger each phase, a size up when his gauge is nearly full; phase 3:
      // his whole sockets ablaze, all the time)
      lv = Math.min(3, Fight.phase + (s.rage >= 0.66 ? 1 : 0))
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
      // (embers only: the gout of fire was a puff that floated off outside his skull)
      if (!Fight.cinematic) burst(mid, 'embers', 0.3 + lv * 0.15)
      sfx('fire', mid, 0.5, 1.2)
    }
    if (TEST_EYELEVEL === 9) {
      // (the test's cycle: 0, 1, 2, 3, six seconds each)
      const c = Math.floor(now / 6) % 4
      if (c !== eyeFireLevel()) console.log(`[fight] eye level ${c}`)
      setEyeFire(c)
    } else setEyeFire(TEST_EYELEVEL ?? lv)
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
    // (a net: no attack of his ever holds a run to midnight; the longest, a breath or a roll with its racks, lasts
    // about 12 s; the tantrum, the opening and the ending are not attacks and are left alone)
    if (!done && mt > 25 && ['roll', 'slam', 'stamp', 'flick', 'sweep', 'eyes', 'breath', 'smoke'].includes(step.m)) {
      console.log(`[fight] ${step.m}: ended by the global watchdog after 25 s`)
      bandOn = false
      landed = false
      breathPass = Infinity
      if (boss) bossBreath(boss, false)
      done = true
    }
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
  if ((TEST_AUTOJUMP !== 'off' || TEST_BOT) && !Fight.down) {
    autoCool = Math.max(0, autoCool - dt)
    // (a pound's fist hurts feet lower than 2.5 m: at its impact a jump's peak clears it)
    const sp = SPEED[Fight.phase]
    const poundPass = (step.m === 'slam' || step.m === 'stamp') && !landed && ct > 0.2 && flatDist(p, stampAt) < POUND_R + 1 ? Math.max(0, (POUND.at - ct) / sp) : Infinity
    // (the bot jumps only what a jump clears: rollers, shockwaves, his arm)
    const pass = TEST_BOT ? Math.min(jumpPass(p), scythePass, breathPass) : Math.min(nextPass(p), scythePass, poundPass, breathPass)
    // (the bot: it has seen the thing coming for its reaction time, and its timing is off by up to its jitter)
    if (pass < 99 && botSeen < 0) botSeen = now
    if (pass >= 99) botSeen = -1
    const seenLong = !TEST_BOT || (botSeen >= 0 && now - botSeen >= TEST_BOT.react)
    const lead = JUMP_APEX_T + (TEST_BOT ? botErr - (TEST_BOT.late ?? 0) : TEST_AUTOJUMP === 'early' ? TEST_JITTER : TEST_AUTOJUMP === 'late' ? -TEST_JITTER : 0)
    // (the bot's feet must have settled on the desk first: a jump asked in the very frame it lands is swallowed by
    // the landing, which a person's jump key is not)
    if (TEST_BOT) botGround = p.y < DESK.y + 0.15 && Math.abs(p.y - botPrevY) < 0.01 ? botGround + dt : 0
    botPrevY = p.y
    if (seenLong && autoCool <= 0 && p.y < DESK.y + 0.2 && (!TEST_BOT || (botGround >= 0.08 && !botStepBusy)) && pass < 99 && pass <= lead + 0.02 && (TEST_AUTOJUMP === 'ideal' || TEST_BOT || pass > lead - 0.08)) {
      if (TEST_BOT) botErr = (rng() * 2 - 1) * TEST_BOT.jitter
      autoCool = 0.9
      // (the bot's own jump: the fight jump's arc laid out frame by frame, see botArc)
      // (running from his beam it jumps on the run, as a person does: the jump carries it on the way it was going)
      if (TEST_BOT) botJump(p, botFlee && now - botFlee.at < 0.4 ? Vector3.create(clamp(p.x + botFlee.x * BOT_SPEED * BOT_ARC.air, DESK.x - SIDE_X + 1, DESK.x + SIDE_X - 1), p.y, clamp(p.z + botFlee.z * BOT_SPEED * BOT_ARC.air, FRONT_Z + 1, BACK_Z - 1)) : undefined)
      else Physics.applyImpulseToPlayer(Vector3.create(0, JUMP_V, 0))
      autoAsked = now
      console.log(`[fight] autojump ${TEST_AUTOJUMP}: ${pass.toFixed(2)} s before it passes${TEST_BOT ? `, last step sent ${(now - botWalked).toFixed(2)} s ago, done ${(now - botStepDone).toFixed(2)} s ago${botStepBusy ? ' (one still pending)' : ''}, steps take ${botStepLag.toFixed(2)} s` : ''}`)
    }
  }
  if (TEST_BOT) runBotArc(p)
  // (the bot's jumps traced: feet over the desk every frame for a second after it asks)
  if (TEST_BOT && autoAsked >= 0 && now - autoAsked < 1.0) jumpTrace.push(`${(now - autoAsked).toFixed(2)}:${(p.y - DESK.y).toFixed(2)}`)
  else if (TEST_BOT && jumpTrace.length) {
    console.log(`[bot] jump trace ${jumpTrace.join(' ')}`)
    jumpTrace = []
  }
  if (TEST_AUTOPLAY && !TEST_BOT && !Fight.down && s.mode === 'fight') autoplay(dt, p)
  if (TEST_BOT) runBot(dt, p, s)
  // what lives on after a move: hazards, the eye spot, the cold ember, the slumped skull
  const hp = Fight.down || !fighting() ? null : p
  // (what he drives holds in a hit-stop and crawls after the last blow)
  runHazards(frozen > 0 ? 0 : dt * (Fight.crawl > 0 ? 0.15 : 1), hp, (from, power, what) => hurtPlayer(from, power, what))
  runCracks()
  if (spotLeft > 0 && step.m !== 'roll' && step.m !== 'eyes') runSpot(dt, p, targetPos(), true)
  else if (spotLeft <= 0 && hp && grooveBurns(p.x, p.z) && p.y < DESK.y + 2.5) {
    burnHurt += dt
    if (burnHurt > BURN_GRACE) {
      burnHurt = 0
      hurtPlayer(Vector3.create(p.x, 0, p.z - 1), 0.8, 'eyes')
    }
  }
  runSlump(p)
  runRoute(dt)
  // the cold stub: a click by it picks it up; carried, the reticle follows the mouse and a click throws it
  // (on a phone: walking onto it picks it up, and a tap, the pointer button or E throws it at his head)
  const click = inputSystem.isTriggered(InputAction.IA_POINTER, PointerEventType.PET_DOWN)
  const tap = touch() && (click || tapped() || inputSystem.isTriggered(InputAction.IA_PRIMARY, PointerEventType.PET_DOWN))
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
    if (Fight.vulnerable === 'ember') Fight.vulnerable = ''
    if (touch()) {
      // the phone: no reticle (nothing to steer it with); a tap throws it at his head, as a click on his skull does
      Fight.aimOn = false
      Fight.prompt = 'TAP TO THROW'
      if (tap && now - grabbedAt > 0.2) throwAtPoint(p, headNow(), 'his head (a tap on the phone)', true)
    } else {
    Fight.aimOn = true
    runAim()
    Fight.prompt = 'CLICK TO THROW'
    }
    // the catchers in place (a click on them throws, see setup); a click on anything else throws along the cursor's ray
    if (!touch() && carrying && headCatch && backCatch) {
      const hd = headNow()
      const htr = Transform.getMutable(headCatch)
      htr.position = hd
      htr.scale = Vector3.create(HEAD_R * 2, HEAD_R * 2, HEAD_R * 2)
      const btr = Transform.getMutable(backCatch)
      btr.position = Vector3.create(DESK.x, DESK.y + 14, hd.z + 6)
      btr.scale = Vector3.create(140, 60, 0.5)
    }
    if (!touch() && carrying && click && now - grabbedAt > 0.2) {
      // what the click landed on: his head, the wall behind him, or (neither) the cursor's own ray
      // (a locked cursor: the click's own ray goes through the screen's centre, not the reticle: throw along the reticle)
      const lockedNow = PointerLock.getOrNull(engine.CameraEntity)?.isPointerLocked ?? false
      const onHead = !lockedNow && headCatch ? inputSystem.getInputCommand(InputAction.IA_POINTER, PointerEventType.PET_DOWN, headCatch) : null
      const onWall = backCatch ? inputSystem.getInputCommand(InputAction.IA_POINTER, PointerEventType.PET_DOWN, backCatch) : null
      const wp = lockedNow ? undefined : onWall?.hit?.position
      if (onHead) throwAtPoint(p, headNow(), 'his head', true)
      else if (wp) throwAtPoint(p, Vector3.create(wp.x, wp.y, wp.z), 'the wall behind him')
      else throwAlongAim(p, !lockedNow)
    }
  } else if (c) {
    Fight.aimOn = false
    if (Fight.vulnerable !== 'ember' && !slump) {
      Fight.vulnerable = 'ember'
      Fight.windowMax = c.left
    }
    if (Fight.vulnerable === 'ember') Fight.windowLeft = c.left
    const near = Math.hypot(p.x - c.x, p.z - c.z) < 3.2 && !Fight.down
    if (touch()) {
      // the phone: walk onto it and it is yours (no label to tap, no prompt)
      hide(emberT)
      if (Fight.prompt === 'CLICK TO GRAB') Fight.prompt = ''
      if (!near && !lessonUntil) lesson('WALK TO THE BLUE FLAME!', () => !coldEmber() || Math.hypot(me()!.x - c.x, me()!.z - c.z) < 3.2, 'ember')
      if (Math.hypot(p.x - c.x, p.z - c.z) < 2.6 && !Fight.down) grabStub()
    } else {
    place(emberT, Vector3.create(c.x, DESK.y + 1.1, c.z), 1.6)
    Fight.prompt = near ? 'CLICK TO GRAB' : ''
    if (!near && !lessonUntil) lesson('GRAB THE BLUE FLAME!', () => !coldEmber() || Math.hypot(me()!.x - c.x, me()!.z - c.z) < 3.2, 'ember')
    if (near && click) grabStub()
    }
  } else {
    Fight.aimOn = false
    if (Fight.vulnerable === 'ember') Fight.vulnerable = ''
    hide(emberT)
    if (Fight.prompt === 'CLICK TO GRAB' || Fight.prompt === 'CLICK TO THROW' || Fight.prompt === 'TAP TO THROW') Fight.prompt = ''
  }
  // the telephone (phase 3)
  if (phoneRinging() && !Fight.down) {
    const near = Math.hypot(p.x - PHONE.x, p.z - PHONE.z) < 4.5
    if (near) Fight.prompt = PHONE_PROMPT()
    else teach('phone', 'ANSWER THE PHONE!', 3)
    if (near && (inputSystem.isTriggered(InputAction.IA_PRIMARY, PointerEventType.PET_DOWN) || botPhone) && answerPhone()) {
      if (Fight.hearts < Fight.maxHearts) Fight.hearts += 1
      const rr = myReport()
      if (rr) rr.hearts = Fight.hearts
      hint('HR CALLED: +1 HEART', 3)
      voice('denied')
      Fight.prompt = ''
    }
    botPhone = false
  } else if (Fight.prompt === PHONE_PROMPT()) Fight.prompt = ''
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
let botSeen = -1
let botErr = 0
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
// ── TEST_BOT: the scene's own player ──
let botHits: Record<string, number> = {}
let botPhone = false
let botRun = 0
let botStep = 0
let botGoalLog = 0
let botFlee: { x: number; z: number; at: number } | null = null
let botPlanLog = 0
let botThreat: { key: string; at: number } | null = null
let botClimb: 'start' | 'jump1' | 'sleeve' | 'hop' | 'done' = 'start'
let botAtTop = false
let botAtStart = false
let botWait = 0
let botWonAt = -1
let botCarryAt = -1
let botRunStart = -1
const BOT_SPEED = 8 // (a person's run over a short leg, measured: about 8 m/s; sustained it reaches 10-12.5)
/** the bot's run toward `goal` at a person's running speed (BOT_SPEED): it carries its own position along at
 *  that speed and puts the avatar there every frame (the avatar's reported position lags a little; this does not), only
 *  on the ground and never in the moment of a jump; on his sleeve (`onY`) at the slope's height */
let botPos: Vector3 | null = null
let botWalked = -1
/** (each step waits for the one before to be done: steps sent every frame queue up in the Explorer and land late, one
 *  of them putting the avatar back on the desk in the middle of a jump) */
let botStepBusy = false
let botStepSent = -1
let botStepDone = -1
let botStepLag = 0
function botWalk(p: Vector3, goal: Vector3, dt: number, onY?: number): string {
  if (now - autoAsked < 0.95) return 'in a jump'
  if (botStepBusy) {
    // (one that never answers is let go after a second)
    if (now - botStepSent < 1) return 'step pending'
    botStepBusy = false
  }
  if (!botPos || now - botWalked > 0.3 || flatDist(botPos, p) > 3.5) botPos = Vector3.clone(p)
  const step = Math.min(0.25, Math.max(dt, now - botWalked))
  botWalked = now
  const gx = clamp(goal.x, DESK.x - SIDE_X + 0.8, DESK.x + SIDE_X - 0.8)
  const gz = clamp(goal.z, FRONT_Z + 0.8, BACK_Z - 0.8)
  // (never pull the avatar back: if it is already further along than the carried point, carry on from it)
  if (Math.hypot(gx - p.x, gz - p.z) < Math.hypot(gx - botPos.x, gz - botPos.z)) botPos = Vector3.create(p.x, botPos.y, p.z)
  const dx = gx - botPos.x
  const dz = gz - botPos.z
  const d = Math.hypot(dx, dz)
  if (d < 0.2) return 'there'
  const k = Math.min(d, BOT_SPEED * step) / d
  const y = onY ?? (p.y < DESK.y + 0.6 ? DESK.y + 0.06 : p.y)
  botPos = Vector3.create(botPos.x + dx * k, y, botPos.z + dz * k)
  botStepBusy = true
  botStepSent = now
  void movePlayerTo({ newRelativePosition: botPos }).then(() => {
    botStepBusy = false
    botStepDone = now
    botStepLag = botStepLag * 0.9 + (now - botStepSent) * 0.1
  })
  return 'step'
}
/** the bot plans like a careful person: how soon (s) the next thing it must jump passes it, counting the shockwave a
 *  pound that has not landed yet will send (a slam's always; a stamp's once he locked it out of reach) and his
 *  tantrum's pounding still to come. It stops moving BOT_PLAN s before that, stands, jumps, then moves again. */
// (its own jump starts from wherever it stands: a person's settling before the jump is enough, 0.25 s still, the jump
// asked JUMP_APEX_T before the thing passes)
const BOT_PLAN = 0.25 + 0.52
function botSoon(p: Vector3): number {
  let t = Math.min(jumpPass(p), scythePass, breathPass)
  const wv = WAVE_SPEED[Fight.phase] * ramp().wave
  if ((step.m === 'slam' || (step.m === 'stamp' && stampLocked && stampFar > 0)) && !landed) {
    const land = Math.max(0, (POUND.at - ct) / Math.max(0.1, curSpeed))
    t = Math.min(t, land + WAVE_BEAT_OUT + Math.max(0, flatDist(p, stampAt) - 0.5) / wv)
  }
  if (step.m === 'tantrum' && pounds < TANTRUM.pounds.length) {
    const land = Math.max(0, (TANTRUM.pounds[pounds] - ct) / Math.max(0.1, curSpeed))
    t = Math.min(t, land + WAVE_BEAT_OUT + Math.max(0, flatDist(p, world(POUND_MID)) - 0.5) / wv)
  }
  return t
}
/** The TEST player's own jumps (never the real player's): impulse jumps of the test player were cut short now and
 *  then (the avatar put back on the desk at the top of a jump, always after a long frame), so the test player's jumps
 *  are laid out frame by frame. Its fight jump is the fight jump's own arc: it leaves the desk 0.13 s after it is asked
 *  (as a real jump does, measured), goes 1.42 m up and is 0.77 s in the air (JUMP_APEX, JUMP_G); its climb jumps (onto
 *  his fist, onto his skull) go from where it stands to where it lands, no higher than the climb's jump. A blow ends
 *  one. (lag: a step shows about 0.1 s after it is sent, so the arc is sent that much ahead) */
const BOT_ARC = { lag: 0.03, h: 1.42, air: 2 * Math.sqrt((2 * 1.42) / 19.2) }
let botArc: { t0: number; from: Vector3; to: Vector3; h: number; air: number } | null = null
function botJump(p: Vector3, to?: Vector3, h = BOT_ARC.h, air = BOT_ARC.air) {
  botArc = { t0: now, from: Vector3.clone(p), to: to ? Vector3.clone(to) : Vector3.clone(p), h, air }
}
function runBotArc(p: Vector3) {
  if (!botArc) return
  if (lastHurtAt > botArc.t0 || Fight.down) {
    botArc = null
    return
  }
  const t = now - botArc.t0 - BOT_ARC.lag
  // (a step that does not answer is not waited for long: the jump goes on)
  if (t < 0 || (botStepBusy && now - botStepSent < 0.12)) return
  const u = Math.min(1, t / botArc.air)
  const a = botArc.from
  const b = botArc.to
  // (a symmetric arc between them, h over the line from one to the other at its middle: for a jump on the spot, the
  // fight jump's parabola)
  const at = Vector3.create(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u + 4 * botArc.h * u * (1 - u), a.z + (b.z - a.z) * u)
  if (u >= 1) botArc = null
  botStepBusy = true
  botStepSent = now
  void movePlayerTo({ newRelativePosition: at }).then(() => {
    botStepBusy = false
    botStepDone = now
  })
  void p
}
/** the bot's run ends: lost (fired, midnight) or won (then, after the card, another night) */
function botEnd(s: ReturnType<typeof fight>) {
  const B = TEST_BOT!
  if (s.mode === 'over' && botRunStart >= 0) {
    console.log(`[bot] run ${botRun} (${B.name}): LOST (${s.why || 'fired'}) after ${s.elapsed.toFixed(0)} s of fighting, blows ${s.hits}/${BLOWS}, hits ${JSON.stringify(botHits)}`)
    botRunStart = -1
  }
  if (s.mode === 'won' && Fight.state === 'won') {
    if (botWonAt < 0) {
      botWonAt = now
      console.log(`[bot] run ${botRun} (${B.name}): WON in ${Fight.elapsed.toFixed(1)} s of fighting, ${(now - botRunStart).toFixed(1)} s from the intro to the card, hits ${JSON.stringify(botHits)}`)
      botRunStart = -1
    }
    if (now - botWonAt > 14) {
      botWonAt = -1
      anotherNight()
    }
  }
}
function runBot(dt: number, p: Vector3, s: ReturnType<typeof fight>) {
  const B = TEST_BOT!
  // runs: a new one starts with the intro; a win or a firing ends it
  if (s.mode === 'fight' && botRunStart < 0 && Fight.state !== 'won' && botWonAt < 0) {
    botRunStart = now
    botRun += 1
    botHits = {}
    botClimb = 'start'
  }
  if (Fight.down || s.mode !== 'fight' || !fighting()) return
  // (on the desk, on his fist, or standing still on anything else: thrown onto his hand by a stomp, it walks off it)
  botStillT = Math.abs(p.y - botStillY) < 0.005 && !botArc ? botStillT + dt : 0
  botStillY = p.y
  const grounded = p.y < DESK.y + 0.25 || (slump !== null && Math.abs(p.y - DESK.y - SLUMP_FISTS[1].top) < 0.3) || botStillT > 0.4
  // ── the climb: walk to where the route starts, jump onto his forearm, run up his sleeve, hop onto his temple ──
  if (slump && slump.open) {
    const f = worldAt(SLUMP_FISTS[1].at, 0, 0, 0)
    const start = Vector3.create(f.x - SLUMP_FISTS[1].half - 1.0, DESK.y, f.z)
    const arm = SLUMP_ARMS[0]
    const top = worldAt(Vector3.create(arm.to.x + 0.3, arm.to.y + 0.9, arm.to.z - 0.3), 0, 0, 0)
    const low = worldAt(Vector3.create(arm.from.x, arm.from.y + 0.9, arm.from.z), 0, 0, 0)
    const c = slump.crown
    botWait = Math.max(0, botWait - dt)
    if (botClimb === 'done') botClimb = 'start'
    if (botClimb === 'start' && botSoon(p) < BOT_PLAN && p.y < DESK.y + 0.3) return
    // (a slow player sees the chance late and takes the long way to it: the climb starts 2 x `slow` s late)
    if (B.slow && !botAtStart) {
      botAtStart = true
      botWait = B.slow * 2
    }
    if (botClimb === 'start' && B.slow && botWait > 0 && p.y < DESK.y + 0.3) return
    if (botClimb === 'start') {
      if (p.y > DESK.y + 1.6) botClimb = 'sleeve'
      else if (flatDist(p, start) > 0.35) botWalk(p, start, dt, DESK.y + 0.1)
      else if (botWait <= 0) {
        botClimb = 'jump1'
        botWait = B.react + 0.9
        // (onto the top of his fist)
        botJump(p, Vector3.create(f.x - SLUMP_FISTS[1].half + 0.7, DESK.y + SLUMP_FISTS[1].top + 0.06, f.z), 0.9, 0.8)
      }
    } else if (botClimb === 'jump1') {
      if (botWait <= 0) botClimb = p.y > DESK.y + 1.6 ? 'sleeve' : 'start'
    } else if (botClimb === 'sleeve') {
      if (p.y < DESK.y + 1.2) botClimb = 'start'
      else if (flatDist(p, top) > 0.4) {
        // (up the slope: the height of its top surface where the next step lands)
        const k = clamp(1 - flatDist(p, top) / Math.max(0.1, flatDist(low, top)), 0, 1)
        botWalk(p, top, dt, low.y + (top.y - low.y) * Math.min(1, k + 0.25) + 0.1)
      } else if (B.slow && !botAtTop) {
        botAtTop = true
        botWait = B.slow
      } else if (botWait <= 0) {
        botClimb = 'hop'
        botAtTop = false
        botWait = 1.2
        const dx = c.x - p.x
        const dz = c.z - p.z
        const n = Math.hypot(dx, dz) || 1
        // (onto his skull)
        botJump(p, Vector3.create(c.x - (dx / n) * 0.3, c.y + 0.1, c.z - (dz / n) * 0.3), 0.9, 0.7)
      }
    } else if (botClimb === 'hop' && botWait <= 0) botClimb = p.y > DESK.y + 1.2 ? 'sleeve' : 'start'
    return
  }
  botClimb = 'start'
  botAtTop = false
  botAtStart = false
  // ── what threatens: a pound's mark, a stub coming down, the mug's path, his beams, burns and burning edges ──
  const sp = SPEED[Fight.phase]
  let threat: { key: string; from?: Vector3; dir?: { x: number; z: number } } | null = null
  if (step.m === 'tantrum' && pounds < TANTRUM.pounds.length && flatDist(p, world(POUND_MID)) < POUND_R + 2) threat = { key: 'tantrum', from: world(POUND_MID) }
  // (a pound's mark follows you until he locks it: then run out of it)
  else if ((step.m === 'slam' || step.m === 'stamp') && !landed && stampLocked && flatDist(p, stampAt) < POUND_R + 1.2) threat = { key: 'pound' + fight().seq, from: stampAt }
  else {
    const mc = mugComing(p)
    const sc = stubComing(p)
    if (mc) threat = { key: 'mug', dir: mc }
    else if (sc) threat = { key: 'stub' + Math.round(sc.x) + ',' + Math.round(sc.z), from: Vector3.create(sc.x, DESK.y, sc.z) }
    else if (spotOn && (flatDist(p, burnAt) < BEAM_R + 4 || grooveBurns(p.x, p.z))) threat = { key: 'beam', from: burnAt }
    // (the burning groove his beam cut: off it, to whichever side is clear)
    else if (grooveBurns(p.x, p.z)) {
      const off = [{ x: 1, z: 0 }, { x: -1, z: 0 }, { x: 0, z: -1 }, { x: 0, z: 1 }].find((d) => !grooveBurns(p.x + d.x * 1.8, p.z + d.z * 1.8)) ?? { x: 0, z: -1 }
      threat = { key: 'groove', dir: off }
    }
    else {
      const a = threatAt(p)
      if (a) threat = { key: 'burn', dir: a }
    }
  }
  if (!threat) botThreat = null
  else if (!botThreat || botThreat.key !== threat.key) botThreat = { key: threat.key, at: now }
  if (threat && botThreat && now - botThreat.at >= B.react && grounded) {
    // (feet planted for a jump that is about to be needed)
    // (planned: it stops moving in time to stand and jump what is coming; only out of a pound's mark does it run on,
    // and if that leaves it no time to jump, it takes the hit)
    if (botSoon(p) < BOT_PLAN && !(threat.key.startsWith('pound') || threat.key === 'beam' || threat.key === 'groove')) {
      botPlanLog -= dt
      if (botPlanLog <= 0) {
        botPlanLog = 0.5
        console.log(`[bot] stands in ${threat.key} for a jump in ${botSoon(p).toFixed(2)} s (rollers/waves ${jumpPass(p).toFixed(2)}, arm ${scythePass.toFixed(2)})`)
      }
      return
    }
    let ax = threat.dir ? threat.dir.x : p.x - threat.from!.x
    let az = threat.dir ? threat.dir.z : p.z - threat.from!.z
    // (out of a stub's ring, away from every ring on the desk, as a person who sees them all)
    if (threat.key.startsWith('stub')) {
      ax = 0
      az = 0
      for (const q of stubsFalling()) {
        const d = Math.max(0.5, Math.hypot(p.x - q.x, p.z - q.z))
        if (d < 7) {
          ax += (p.x - q.x) / (d * d)
          az += (p.z - q.z) / (d * d)
        }
      }
    }
    // (out from under a fist: away from him too, toward the front of the desk, where his arm and hand do not stand
    // in the way)
    if (threat.key.startsWith('pound') || threat.key === 'tantrum') {
      const n0 = Math.hypot(ax, az) || 1
      ax /= n0
      az = az / n0 - 0.8
    }
    if (Math.hypot(ax, az) < 0.1) ax = 1
    if (Math.abs(p.x + ax * 3 - DESK.x) > SIDE_X - 2) ax = -Math.sign(p.x - DESK.x)
    if (p.z + az * 3 < FRONT_Z + 1.5 || p.z + az * 3 > BACK_Z - 2) az = -az
    // (and never out of one thing into another: of the ways near the one it wants, the first with no fire on it)
    {
      const n0 = Math.hypot(ax, az) || 1
      const hot = (x: number, z: number) => burningAt(x, z, 0.8) || grooveBurns(x, z) || Math.abs(x - DESK.x) > SIDE_X - 1 || z < FRONT_Z + 0.8 || z > BACK_Z - 0.8
      for (const deg of [0, 35, -35, 70, -70, 110, -110]) {
        const a = (deg * Math.PI) / 180
        const ux = (ax / n0) * Math.cos(a) - (az / n0) * Math.sin(a)
        const uz = (ax / n0) * Math.sin(a) + (az / n0) * Math.cos(a)
        if (!hot(p.x + ux * 1.5, p.z + uz * 1.5) && !hot(p.x + ux * 3, p.z + uz * 3)) {
          ax = ux
          az = uz
          break
        }
      }
    }
    const n = Math.hypot(ax, az) || 1
    const moved = botWalk(p, Vector3.create(p.x + (ax / n) * 4, p.y, p.z + (az / n) * 4), dt)
    if (threat.key === 'beam') botFlee = { x: ax / n, z: az / n, at: now }
    botGoalLog -= dt
    if (botGoalLog <= 0) {
      botGoalLog = 0.4
      console.log(`[bot] away from ${threat.key} (${moved}) at ${xyz(p)}${threat.from ? ', it is ' + flatDist(p, threat.from).toFixed(1) + ' m off' : ''} (carried at ${botPos ? xyz(botPos) : '-'})`)
    }
    return
  }
  // (something to jump is coming: plant the feet and wait for it, as a person does)
  if (botSoon(p) < BOT_PLAN + 0.3) return
  // ── the stub: thrown at his head a reaction after it is in hand, with the aim's error ──
  if (carrying) {
    if (botCarryAt < 0) botCarryAt = now
    if (now - botCarryAt > B.react + 0.35) {
      botCarryAt = -1
      const hd = headNow()
      const e = Vector3.create((rng() * 2 - 1) * B.aim, (rng() * 2 - 1) * B.aim, 0)
      const aimAt = Vector3.add(hd, e)
      // (playing the phone's way: it taps the screen, and the tap throws)
      if (touch()) uiTap()
      else if (B.miss && rng() < B.miss) throwAtPoint(p, Vector3.add(hd, Vector3.create((rng() < 0.5 ? -1 : 1) * HEAD_R * 2.5, 0, 0)), 'beside his head (a miss)')
      else if (Vector3.length(e) < HEAD_R) throwAtPoint(p, hd, 'his head', true)
      else throwAtPoint(p, aimAt, 'beside his head')
    }
    return
  }
  const c = coldEmber()
  if (c && grounded) {
    const at = Vector3.create(c.x, DESK.y, c.z - 1.2)
    if (Math.hypot(p.x - c.x, p.z - c.z) < 2.6) grabStub()
    else if (!threatAt(at)) botWalk(p, at, dt, DESK.y + 0.1)
    return
  }
  // ── his breath: behind the mug; his smoke: into the gap; otherwise in front of him ──
  let goal = Vector3.create(DESK.x + 6, DESK.y, FRONT_Z + 3.5)
  const m = mugResting()
  if (m && flatDist(goal, m) < 3.5) goal = Vector3.create(DESK.x - 4, DESK.y, FRONT_Z + 3.5)
  // (his arm: from the front edge, far from his elbow, where the sleeve passes fast enough to be jumped)
  if (step.m === 'sweep') goal = Vector3.create(p.x, DESK.y, FRONT_Z + 1.4)
  else if (step.m === 'breath' && m) goal = Vector3.create(m.x, DESK.y, m.z - 2.1)
  else if (step.m === 'smoke' && wallOn) goal = Vector3.create(DESK.x + gapX, DESK.y, p.z)
  else if (phoneRinging()) goal = Vector3.create(PHONE.x - 3.6, DESK.y, PHONE.z)
  // (never back into a burn, nor where a stub's ring lies)
  const nearStub = (q: Vector3) => stubsFalling().some((m) => Math.hypot(q.x - m.x, q.z - m.z) < 4)
  // (nor under a fist still to land: the mark he locked, or the one following it)
  const underFist = (q: Vector3) => (step.m === 'slam' || step.m === 'stamp') && !landed && flatDist(q, stampAt) < POUND_R + 1.5
  const bad = (q: Vector3) => burningAt(q.x, q.z, 1.2) || threatAt(q) !== null || nearStub(q) || underFist(q) || grooveBurns(q.x, q.z)
  for (let k = 0; k < 4 && (burningAt(goal.x, goal.z, 2.4) || bad(goal)); k++) goal = Vector3.create(goal.x + (k % 2 ? 5 : -5), DESK.y, goal.z + (k > 1 ? 3 : 0))
  // (and not through any of it on the way: it looks along the way it would go, and waits where it is if that is bad)
  const gd = flatDist(p, goal)
  let clear = true
  for (let d = 1.2; d < Math.min(gd, 6); d += 1.2) {
    const q = Vector3.create(p.x + ((goal.x - p.x) / gd) * d, DESK.y, p.z + ((goal.z - p.z) / gd) * d)
    if (bad(q)) clear = false
  }
  if (grounded && clear && !underFist(p)) botWalk(p, goal, dt)
  // (its E on the phone: the same answer as a person's key)
  if (phoneRinging() && Math.hypot(p.x - PHONE.x, p.z - PHONE.z) < 4.4) botPhone = true
  void sp
  void botGoalLog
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
let jumpTrace: string[] = []
let botGround = 0
let botStillT = 0
let botStillY = 0
let botPrevY = 0
let gutter = 0
let jumpSet: '' | 'fight' | 'climb' = ''
const reviveSeen = new Map<string, number>()
