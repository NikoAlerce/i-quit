// The fight interface's clock and memory: every frame it reads `Fight` (src/bossFight.ts) and turns it into what the
// screen shows - eased values, a damage ghost that lingers, flipbook frames, embers, shakes, fades and which screen is
// up. The .tsx files only draw `V`.
import { engine, Entity, GltfContainer, Transform, UiCanvasInformation } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import { BLOWS, Fight, MAX_HEARTS } from '../bossFight'
import { refreshBoard } from '../board'
import { Device } from '../device'
import { clean } from './kit'

/** the name on the title card: change it here and only here */
export const TITLE = 'I WANT A RAISE!'
/** the result card's title: he signed */
export const WON_TITLE = 'RAISE APPROVED!'
/** the Boss's name over his life */
export const BOSS_NAME = 'THE BOSS'

type Ember = { x: number; y: number; vx: number; vy: number; life: number; max: number; s: number }
type Line = { text: string; t: number; len: number; mode: 'voice' | 'sub'; who: 'him' | 'you' }

// the cue for each of his moves: what it is called on screen, its sigil, and what to do about it
export const MOVES: Record<string, { word: string; sigil: string; act: string }> = {
  roll: { word: 'PAPERWORK', sigil: 'sweep', act: 'JUMP WHAT ROLLS' },
  slam: { word: 'SLAM', sigil: 'slam', act: 'JUMP THE SHOCKWAVE' },
  stamp: { word: 'STAMP', sigil: 'slam', act: 'GET OUT FROM UNDER' },
  flick: { word: 'EMBERS', sigil: 'eyes', act: 'OUT OF THE RINGS' },
  sweep: { word: 'SWEEP', sigil: 'sweep', act: 'JUMP IT OR CROSS OVER' },
  eyes: { word: 'EYES', sigil: 'eyes', act: 'KEEP MOVING' },
  breath: { word: 'FIRE', sigil: 'breath', act: 'JUMP THE FLAME!' },
  smoke: { word: 'SMOKE', sigil: 'smoke', act: 'GET TO THE CLEAR SIDE!' },
  tantrum: { word: 'TANTRUM', sigil: 'slam', act: 'JUMP THE POUNDING' }
}
/** what each chance asks of you, its sigil */
export const CHANCES: Record<string, { word: string; sigil: string }> = {
  spring: { word: 'ONTO HIS FIST', sigil: 'target' },
  exposed: { word: 'ONTO HIS HAND', sigil: 'skull' },
  ember: { word: 'THROW IT BACK', sigil: 'target' },
  fists: { word: 'ONTO HIS FIST', sigil: 'target' },
  skull: { word: 'STOMP HIS SKULL', sigil: 'skull' }
}
// one-word sound effects the 3D effects already say better: no text for these
const MUTE = new Set(['POW!', 'CRACK!', 'SWOOSH!', 'SLAM!'])

/** what the interface reads (one indirection, so a staged copy can be swapped in to capture states) */
export let F: typeof Fight = Fight

export const V = {
  t: 0,
  mobile: false,
  /** played by touch (the phone, or a computer told to play like one): taps, not clicks */
  touch: false,
  /** how far the client's own column on the left (its menu, and the joystick on a phone) reaches into our canvas */
  padL: 0,
  /** layout scale (1 on desktop; smaller on the mobile canvas, which is only 720 tall) */
  S: 1,
  /** the canvas in virtual px */
  W: 1920,
  H: 1080,
  shakeX: 0,
  shakeY: 0,
  // his life
  hp: 1,
  ghost: 1,
  ghostHold: 0,
  chunk: 0, // white-hot flash on the piece just lost
  front: 0, // 0..1 flare of the fire's front
  flame: 0,
  embers: [] as Ember[],
  plateA: 0,
  namePop: 0,
  screenVisible: true,
  /** his life steps back (dims) while his skull rises behind it */
  barA: 1,
  skullY: -1,
  phaseFlash: 0,
  // the clock
  heat: 0,
  hand: 0,
  tick: 0,
  pulse: 0,
  // your hearts: flipbook frame per heart, -1 = not shown
  heart: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] as number[],
  heartT: [9, 9, 9, 9, 9, 9, 9, 9, 9, 9] as number[],
  heartGlow: 1,
  /** each heart's jump (virtual px, up is negative) and opacity: the lost one falls off the row */
  heartY: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] as number[],
  heartA: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1] as number[],
  /** the lost heart's flight to the middle of the screen (0..1 of its 0.6 s), -1 = none */
  heartFly: [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1] as number[],
  /** a heart given back: its flight from the middle of the screen into its place in the row (0..1 of 0.7 s), -1 = none */
  heartIn: [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1] as number[],
  /** the impact frame: how hot the screen's edge is, and which edge */
  flare: 0,
  flareSide: 'bottom',
  // overlays
  hurt: 0,
  veins: 0,
  soot: 0,
  hitGlow: 0,
  warnGlow: 0,
  midnightGlow: 0,
  // his move
  cue: '',
  cueA: 0,
  cueHot: 0,
  cueWarn: 0,
  cueBurst: 0,
  // your chance
  chance: '' as string,
  chanceA: 0,
  chanceLeft: 0,
  // lines
  line: null as Line | null,
  lineA: 0,
  hint: [] as string[],
  hintA: 0,
  // letterbox and screens
  lb: 0,
  screen: '' as '' | 'title' | 'phase' | 'won' | 'fired',
  screenT: 0,
  screenA: 0,
  phaseNum: 1,
  firedWhy: '',
  firedTitle: 'BACK TO WORK.',
  hudA: 0,
  // the six blows: a pip per blow, each flares when it breaks
  pip: [0, 0, 0, 0, 0, 0] as number[],
  // a key prompt (E ...) and his theft of the clock
  prompt: '',
  promptA: 0,
  steal: 0,
  // his rage gauge (eased), and its flare when you provoke him
  rage: 0,
  rageFlare: 0
}

let prevHp = 1
let prevHearts = 3
let prevPhase = 1
let prevBanner = ''
let prevMove = ''
let prevHand = 0
let prevResult = ''
let prevHint = ''
let prevHits = 0
/** the states in which one of his moves is coming or landing (the only time an attack cue may show) */
const ATTACKING = new Set(['windup', 'strike'])
/** the fight is over or a cinematic is showing: no cues, no prompts */
const quiet = () => F.cinematic || F.state === 'dying' || F.state === 'won' || F.state === 'fired' || F.result !== ''
const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const ease = (cur: number, to: number, rate: number, dt: number) => cur + (to - cur) * Math.min(1, dt * rate)
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))

function burstEmbers(n: number, x: number) {
  for (let i = 0; i < n; i++) {
    const max = rnd(0.5, 1.2)
    V.embers.push({ x: x + rnd(-0.004, 0.004), y: rnd(-6, 6), vx: rnd(-60, 110), vy: rnd(-170, -40), life: max, max, s: rnd(6, 13) })
  }
  if (V.embers.length > 120) V.embers.splice(0, V.embers.length - 120)
}

// where his skull is on screen, roughly (the scene cannot read his bones: his pivot plus the head's height, or where a
// lean puts it), so his life bar can step out of the way of his face
let bossE: Entity | null = null
const SKULL_UP = Vector3.create(0, 15.8, 0)
const SKULL_LEAN = Vector3.create(-0.4, 8.0, -10.7)
const FOV = (60 * Math.PI) / 180
function skullOnScreen(): { x: number; y: number; r: number } | null {
  if (!bossE) {
    for (const [e, g] of engine.getEntitiesWith(GltfContainer, Transform)) if (g.src.endsWith('boss.glb')) bossE = e
    if (!bossE) return null
  }
  const tr = Transform.getOrNull(bossE)
  const piv = tr?.parent !== undefined ? Transform.getOrNull(tr.parent) : null
  const cam = Transform.getOrNull(engine.CameraEntity)
  if (!piv || !cam) return null
  const local = F.state === 'lean' || F.move === 'lean' ? SKULL_LEAN : SKULL_UP
  const skull = Vector3.add(piv.position, Vector3.rotate(local, piv.rotation))
  const c = Vector3.rotate(Vector3.subtract(skull, cam.position), Quaternion.create(-cam.rotation.x, -cam.rotation.y, -cam.rotation.z, cam.rotation.w))
  if (c.z < 1) return null
  const t = Math.tan(FOV / 2) * c.z
  const aspect = V.W / V.H
  return { x: 0.5 + (c.x / (t * aspect)) * 0.5, y: 0.5 - (c.y / t) * 0.5, r: (2.4 / t) * 0.5 }
}

let lostAt = -10
export function setupDrive() {
  engine.addSystem((dt: number) => {
    dt = Math.min(dt, 0.1)
    V.t += dt
    F = Fight
    V.mobile = isMobile()
    V.touch = V.mobile || Device.mobile
    const canvas = UiCanvasInformation.getOrNull(engine.RootEntity)
    if (canvas && canvas.width > 0 && canvas.height > 0) {
      // the renderer keeps 1920x1080 (1600x720 on the phone app) whole and grows the looser axis, and lays the
      // interface inside the device's safe area (the notch, the rounded corners and the system bars left out; nothing
      // on a computer): our canvas is that area, in virtual px
      const vw = V.mobile ? 1600 : 1920
      const vh = V.mobile ? 720 : 1080
      const k = Math.min(canvas.width / vw, canvas.height / vh)
      const ins = canvas.screenInsetArea
      const il = ins?.left ?? 0
      const ir = ins?.right ?? 0
      const it = ins?.top ?? 0
      const ib = ins?.bottom ?? 0
      const w = canvas.width - il - ir
      const h = canvas.height - it - ib
      V.W = (w > canvas.width * 0.5 ? w : canvas.width) / k
      V.H = (h > canvas.height * 0.5 ? h : canvas.height) / k
      const ia = canvas.interactableArea
      V.padL = ia && ia.left > il ? (ia.left - il) / k : 0
    }
    V.S = V.mobile ? 0.78 : 1
    const st = F.state
    const fighting = st !== 'wait'

    // ── his life: the fire falls fast, a ghost of it lingers, cools and follows ──
    const hp = clamp(F.hp / Math.max(1, F.maxHp))
    if (hp < prevHp - 1e-4) {
      V.ghost = Math.max(V.ghost, prevHp)
      V.ghostHold = 0.55
      V.chunk = 1
      V.front = 1
      burstEmbers(Math.round(20 + 160 * (prevHp - hp)), hp)
    } else if (hp > prevHp + 1e-4) {
      V.ghost = hp
    }
    prevHp = hp
    for (let i = 0; i < BLOWS; i++) V.pip[i] = Math.max(0, V.pip[i] - dt * 1.5)
    if (F.hits > prevHits && F.hits <= BLOWS) for (let i = prevHits; i < F.hits; i++) V.pip[BLOWS - 1 - i] = 1
    V.hp = hp < V.hp ? ease(V.hp, hp, 16, dt) : ease(V.hp, hp, 2.2, dt)
    V.ghostHold = Math.max(0, V.ghostHold - dt)
    if (V.ghostHold <= 0) V.ghost = Math.max(V.hp, ease(V.ghost, V.hp, 2.6, dt))
    V.chunk = Math.max(0, V.chunk - dt * 4)
    V.front = Math.max(0, V.front - dt * 2.5)
    V.flame = Math.floor(V.t * 18) % 16
    for (const e of V.embers) {
      e.life -= dt
      e.vy -= 40 * dt
      e.vx *= 1 - dt * 1.5
      e.x += (e.vx * dt) / 1100
      e.y += e.vy * dt
    }
    V.embers = V.embers.filter((e) => e.life > 0)
    V.plateA = ease(V.plateA, fighting && F.result !== 'won' ? 1 : 0, 3, dt)
    const sk = skullOnScreen()
    V.skullY = sk ? sk.y : -1
    const barBottom = (30 + 120) / V.H
    const behind = !!sk && sk.y - sk.r < barBottom && sk.y + sk.r > 0 && Math.abs(sk.x - 0.5) < 560 / V.W + sk.r
    V.barA = ease(V.barA, behind ? 0.22 : 1, 5, dt)
    if (F.phase > prevPhase) {
      V.phaseFlash = 1
      burstEmbers(18, F.phase === 2 ? 2 / 3 : 1 / 3)
      V.screen = 'phase'
      V.screenT = 0
      V.phaseNum = F.phase
    }
    prevPhase = F.phase
    V.phaseFlash = Math.max(0, V.phaseFlash - dt * 0.8)

    // ── the clock ──
    // (the fight's clock shown as the last five minutes before midnight)
    const secs = Math.max(0, (F.clock * 300) / Math.max(1, F.clockMax))
    const hand = Math.min(30, Math.floor((300 - Math.ceil(secs)) / 10))
    if (hand !== prevHand) V.tick = 1
    prevHand = hand
    V.hand = Math.max(0, hand)
    V.tick = Math.max(0, V.tick - dt * 6)
    V.heat = fighting ? clamp((75 - secs) / 60) : 0
    V.pulse = secs < 30 && fighting ? 0.5 + 0.5 * Math.cos(V.t * Math.PI * 2) : 0

    // ── your hearts ──
    const n = F.hearts
    if (n < prevHearts) {
      for (let i = n; i < prevHearts && i < MAX_HEARTS; i++) V.heartT[i] = 0
      lostAt = V.t
    }
    if (n > prevHearts) for (let i = prevHearts; i < n && i < MAX_HEARTS; i++) {
      V.heartT[i] = -0.4 // relight
      // (a heart given back in the middle of a fight flies into the row; a new run's hearts just light)
      if (prevHearts > 0) V.heartIn[i] = 0
    }
    prevHearts = n
    for (let i = 0; i < MAX_HEARTS; i++) {
      if (V.heartIn[i] >= 0) V.heartIn[i] = V.heartIn[i] + dt / 0.7 >= 1 ? -1 : V.heartIn[i] + dt / 0.7
      V.heartT[i] += dt
      const tt = V.heartT[i]
      if (i < n) {
        V.heart[i] = tt < 0 ? 2 : tt < 0.12 ? 1 : 0
        // the hearts left bounce when one is lost
        const b = V.t - lostAt
        V.heartY[i] = b < 0.6 ? -16 * Math.abs(Math.sin(b * 14)) * (1 - b / 0.6) : 0
        V.heartA[i] = 1
      } else {
        // the lost one: it jumps out of the row, cracks and breaks (frames 1-7) as it falls away and fades; then its
        // place shows the dark cracked heart (8)
        // the lost one flies to the middle of the screen, large, cracks in two and its halves fall away (0.6 s); its
        // place in the row then shows the dark cracked heart (8)
        // (slower than it was: the cracks are seen spreading before the glass gives, then the shards fall)
        V.heartFly[i] = tt >= 0 && tt < 1.1 ? tt / 1.1 : -1
        V.heart[i] = tt < 1.1 ? (tt < 0.22 ? 1 : tt < 0.75 ? 2 + Math.min(2, Math.floor(((tt - 0.22) / 0.53) * 3)) : 5 + Math.min(2, Math.floor(((tt - 0.75) / 0.35) * 3))) : 8
        V.heartY[i] = 0
        V.heartA[i] = tt < 1.1 ? 0 : Math.min(0.75, (tt - 1.1) / 0.3)
      }
    }
    // the impact frame and the mercy's quiet pulse
    V.flare = clamp(F.hurtFlare / 0.8)
    V.flareSide = F.hurtSide
    V.heartGlow = F.mercy > 0 && n > 0 ? 0.55 + 0.45 * Math.abs(Math.sin(V.t * 9)) : n === 1 ? 0.55 + 0.45 * Math.max(0, Math.sin(V.t * 7.5)) ** 6 : 0.85 + 0.15 * Math.sin(V.t * 2.3)

    // ── overlays ──
    // (a hit is told by the player and the hearts, never by a picture over the screen: no veins, no soot, no red)
    V.hurt = 0
    V.veins = 0
    V.soot = 0
    V.hitGlow = clamp(F.hitFlash / 0.3) * 0.5
    V.warnGlow = ease(V.warnGlow, F.move && F.move !== 'lean' && F.warn > 0 ? 0.12 + 0.3 * F.warn : 0, 6, dt)
    V.midnightGlow = secs < 30 && fighting && !F.result ? 0.12 + 0.22 * V.pulse : 0
    const shake = Math.max(F.shake, V.hurt * 0.6)
    V.shakeX = shake > 0.01 ? rnd(-1, 1) * 16 * shake : 0
    V.shakeY = shake > 0.01 ? rnd(-1, 1) * 10 * shake : 0

    // ── his move ──
    const mv = F.move && MOVES[F.move] && F.warn > 0 && ATTACKING.has(F.state) && !quiet() ? F.move : ''
    if (mv && mv !== prevMove) {
      V.cue = mv
      V.cueHot = 1
    }
    if (!mv && prevMove) V.cueBurst = 1
    prevMove = mv
    V.cueA = quiet() ? 0 : ease(V.cueA, mv ? 1 : 0, mv ? 14 : 5, dt)
    V.cueHot = Math.max(0.25, V.cueHot - dt * 1.6)
    V.cueBurst = Math.max(0, V.cueBurst - dt * 3)
    if (mv) V.cueWarn = F.warn

    // ── a key to press now, and the clock he steals from ──
    if (F.prompt) V.prompt = F.prompt
    V.promptA = quiet() ? 0 : ease(V.promptA, F.prompt ? 1 : 0, F.prompt ? 12 : 6, dt)
    V.steal = clamp(F.clockSteal / 2.2)
    V.rage = ease(V.rage, clamp(F.rage), 5, dt)
    V.rageFlare = clamp(F.provoked / 1.2)

    // ── your chance: his fists stuck in the desk, the cold ember, his skull within reach ──
    const ch = F.vulnerable
    if (ch) V.chance = ch
    V.chanceA = quiet() ? 0 : ease(V.chanceA, ch ? 1 : 0, ch ? 12 : 6, dt)
    V.chanceLeft = F.windowMax > 0 ? clamp(F.windowLeft / F.windowMax) : 0

    // ── his lines ──
    if (F.banner !== prevBanner && F.bannerLeft > 0) {
      const text = clean(F.banner)
      // the result screens say it themselves; the one-word sounds are the 3D effects' job
      if (!MUTE.has(text) && F.result !== 'fired') {
        V.line = { text, t: 0, len: F.bannerLeft, mode: 'voice', who: F.bannerWho }
      }
    }
    prevBanner = F.banner
    if (V.line) {
      V.line.t += dt
      V.line.mode = V.lb > 0.5 ? 'sub' : 'voice'
      const left = V.line.len - V.line.t
      V.lineA = clamp(Math.min(V.line.t / 0.12, left / 0.35))
      if (left <= 0) V.line = null
    } else V.lineA = 0

    // ── your hints (lamp light) ──
    // a hint that only repeats the chance on screen (HIT HIS FISTS! (CLICK) under HIT HIS FISTS) stays quiet
    const raw = F.hintLeft > 0 ? clean(F.hint) : ''
    const echo = !!F.vulnerable && /HIS FISTS ARE STUCK|HE'S WINDED/.test(raw)
    const hint = echo ? '' : raw
    if (hint && hint !== prevHint) V.hint = [hint]
    prevHint = hint
    V.hintA = F.cinematic ? 0 : ease(V.hintA, hint ? 1 : 0, hint ? 10 : 4, dt)
    // a blow you land: the fire's front flares and his name flashes hot
    if (F.hits > prevHits) {
      V.front = 1
      V.namePop = 1
    }
    prevHits = F.hits
    V.namePop = Math.max(0, V.namePop - dt * 3)

    // ── screens ──
    if (F.result !== prevResult) {
      if (F.result === 'won') {
        V.screen = 'won'
        V.screenT = 0
        refreshBoard()
      } else if (F.result === 'fired') {
        V.screen = 'fired'
        V.screenT = 0
        // (his last shout ("..., you are FIRED.") does not stay under the card that says back to work)
        V.line = null
        V.firedWhy = F.clock <= 0 ? 'BACK TO WORK.' : 'NO HEARTS LEFT. NO RAISE.'
        V.firedTitle = F.clock <= 0 ? 'PAYROLL IS CLOSED.' : 'BACK TO WORK.'
      }
    }
    prevResult = F.result
    if (st === 'wait' && V.screen !== 'title' && V.screen !== 'won') {
      V.screen = 'title'
      V.screenT = 0
      refreshBoard()
    }
    if (V.screen === 'title' && st !== 'wait') V.screen = ''
    if (V.screen === 'won' && st === 'wait') V.screen = 'title'
    if (V.screen === 'fired' && F.result !== 'fired') V.screen = ''
    if (V.screen === 'won' && F.result !== 'won' && F.state !== 'wait') V.screen = ''
    if (V.screen === 'phase' && V.screenT > 3.2) V.screen = ''
    V.screenT += dt
    V.screenA = ease(V.screenA, V.screen ? 1 : 0, 5, dt)
    const wantLb = F.cinematic || V.screen === 'phase' || V.screen === 'won' || V.screen === 'fired' || V.screen === 'title'
    V.lb = ease(V.lb, wantLb ? 1 : 0, 4, dt)
    // in a cinematic only the letterbox and his words stay
    V.hudA = F.cinematic ? 0 : ease(V.hudA, fighting && !F.result ? 1 : 0, 4, dt)
    V.screenVisible = !F.cinematic
  })
}
