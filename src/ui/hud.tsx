// The fight interface, drawn from `V` (src/ui/drive.ts). Composition: his life across the top; your time and your
// hearts in the top-right column with whatever you can do right now under them (the lamp's green: yours); his moves,
// his words and the big moments in the left third (his fire). The centre column, where his skull and you are, stays
// empty. Fades are carried down as explicit opacities (a container's opacity does not reach textures on every client).
// In a cinematic only the letterbox and his words (as subtitles) stay.
import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { uiTap } from '../touch'
import { Preload } from '../preload'
import { BAR, CLOCK, SIGILS } from './atlas'
import { measure, Rgba, Sprite, TEX, tint, Type, wrap } from './kit'
import { BOSS_NAME, CHANCES, F, MOVES, TITLE, V, WON_TITLE } from './drive'
import { BLOWS, MAX_HEARTS, PER_PHASE, raiseScore } from '../bossFight'
import { BoardPanel } from './boardPanel'
import { cycleVolume, Volume } from '../volume'

const FIRE = tint(1, 0.42, 0.08)
const LAMP = tint(0.55, 1, 0.62)
/** the left third, where his moves, his words and the big moments are told */
const LEFT = 230
/** big titles never reach the centre column */
const TITLE_W = 600
/** letterbox bar height (its lower ~60% is solid black, the rest rolling smoke) */
const LB_H = 150
/** thinner on the phone's short canvas */
const lbH = () => LB_H * V.S * (V.mobile ? 0.72 : 1)
// (on the phone the client's own column on the left (its menu, the joystick under it) can reach further in, and the
// canvas is a third shorter: the left third's words sit higher, clear of the joystick at the bottom left)
const leftX = () => (V.mobile ? Math.max(LEFT * V.S, V.padL + 24 * V.S) : LEFT * V.S)
const leftT = (desk: number, phone: number) => V.H * (V.mobile ? phone : desk)

const smokeCrop = (i: number): [number, number, number, number] => [BAR.smoke[i][0], BAR.smoke[i][1], BAR.smoke[i][2], BAR.smoke[i][3]]
const sigilCrop = (name: string): [number, number, number, number] => {
  const i = SIGILS.names.indexOf(name)
  return [(i % 4) * 160, Math.floor(i / 4) * 160, 160, 160]
}
const mmss = (secs: number) => `${Math.floor(secs / 60)}:${secs % 60 < 10 ? '0' : ''}${secs % 60}`

/** a plain filled line (the fuse, the chance timer) */
function Rule(props: { x: number; y: number; w: number; h: number; color: Rgba; opacity: number; key?: string }) {
  if (props.opacity < 0.004 || props.w < 0.5) return <UiEntity key={props.key} uiTransform={{ positionType: 'absolute', width: 0, height: 0 }} />
  const c = props.color
  return (
    <UiEntity
      key={props.key}
      uiTransform={{ positionType: 'absolute', position: { left: props.x, top: props.y }, width: props.w, height: props.h }}
      uiBackground={{ color: { r: c.r, g: c.g, b: c.b, a: c.a * props.opacity } }}
    />
  )
}

/** a dense breath of smoke behind a line of type: enough that the letters read over the lamp, never a panel */
function backing(items: any[], key: string, x: number, y: number, w: number, cap: number, a: number) {
  items.push(<Sprite key={key} src={TEX.smoke} crop={[0, 0, 512, 192]} x={x - cap * 0.9} y={y - cap * 0.75} w={w + cap * 1.8} h={cap * 2.5} opacity={0.96 * a} />)
}

/** a title in the left third: wraps rather than reaching the centre, forged hot then cooling to its finish */
function bigTitle(items: any[], key: string, text: string, finish: 'fire' | 'lamp', cap: number, x: number, y: number, a: number, hot: number, track = 0.02) {
  const lines = wrap(text, cap, TITLE_W * V.S, track)
  const lh = cap * 1.28
  lines.forEach((l, i) => backing(items, key + 's' + i, x, y + i * lh, measure(l, cap, track), cap, a))
  lines.forEach((l, i) => {
    items.push(<Type key={key + 'a' + i} text={l} finish={finish} cap={cap} x={x} y={y + i * lh} track={track} opacity={a} />)
    items.push(<Type key={key + 'b' + i} text={l} finish="hot" cap={cap} x={x} y={y + i * lh} track={track} opacity={a * hot} />)
  })
  return y + (lines.length - 1) * lh + cap
}

/** a small line under a title, on its own smoke */
function subLine(items: any[], key: string, text: string, finish: 'fire' | 'lamp' | 'hot', cap: number, x: number, y: number, a: number, track = 0.16) {
  backing(items, key + 's', x, y, measure(text, cap, track), cap, a * 0.85)
  items.push(<Type key={key} text={text} finish={finish} cap={cap} x={x} y={y} track={track} opacity={a} />)
}

// ── his life ──────────────────────────────────────────────────────────────────────────────────────────────────────
function BossPlate() {
  const A = V.hudA * V.barA
  if (A < 0.01) return null
  const S = V.S
  const W = Math.min(1100 * S, V.W - 120)
  const k = W / BAR.w
  const h = BAR.h * k
  const X = (V.W - W) / 2 + V.shakeX
  const Y = 30 * S + V.shakeY
  const span = BAR.x1 - BAR.x0
  const fx = BAR.x0 + span * V.hp
  const gx = BAR.x0 + span * Math.max(V.hp, V.ghost)
  const tubeY = Y + (BAR.h / 2) * k
  const fl = BAR.flame
  const fw = fl[2] * k * 1.3
  const fh = fl[3] * k * 1.3 * (1 + V.front * 0.4)
  const em = BAR.ember
  const ghost = gx > fx + 1
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }}>
      <Sprite src={TEX.bar} crop={smokeCrop(0)} x={X - 90 * S} y={Y - 80 * S} w={W + 180 * S} h={h + 130 * S} opacity={0.6 * A} />
      <Sprite src={TEX.bar} crop={[0, BAR.rows.empty, BAR.w, 224]} x={X} y={Y} w={W} h={h} opacity={A} />
      <Sprite src={TEX.bar} crop={[fx, BAR.rows.ghost, Math.max(1, gx - fx), 224]} x={X + fx * k} y={Y} w={(gx - fx) * k} h={h} opacity={ghost ? A : 0} />
      <Sprite src={TEX.bar} crop={[fx, BAR.rows.full, Math.max(1, gx - fx), 224]} x={X + fx * k} y={Y} w={(gx - fx) * k} h={h} opacity={ghost ? A * V.chunk : 0} />
      <Sprite src={TEX.bar} crop={[0, BAR.rows.full, Math.max(1, fx), 224]} x={X} y={Y} w={fx * k} h={h} opacity={V.hp > 0.001 ? A : 0} />
      <Sprite
        src={TEX.bar}
        crop={[fl[0] + fl[2] * V.flame, fl[1], fl[2], fl[3]]}
        x={X + fx * k - fw / 2}
        y={tubeY - fh * 0.62}
        w={fw}
        h={fh}
        opacity={V.hp > 0.001 && V.hp < 0.999 ? A : 0}
      />
      {V.embers.map((e, i) => (
        <Sprite
          key={'e' + i}
          src={TEX.bar}
          crop={[em[0], em[1], em[2], em[3]]}
          x={X + (BAR.x0 + span * e.x) * k - (e.s * S) / 2}
          y={tubeY + e.y * S - (e.s * S) / 2}
          w={e.s * S}
          h={e.s * S}
          opacity={A * Math.min(1, (e.life / e.max) * 1.5)}
        />
      ))}
      {pips(X, Y + h + 4 * S, W, S, A)}
      {rageGauge(X + W / 2, Y + h + 46 * S, S, A)}
      <Type text={BOSS_NAME} finish="fire" cap={21 * S} x={X + W / 2} y={Y - 2 * S} align="center" track={0.3} opacity={A} />
      <Type text={BOSS_NAME} finish="hot" cap={21 * S} x={X + W / 2} y={Y - 2 * S} align="center" track={0.3} opacity={A * Math.max(V.phaseFlash, V.namePop)} />
    </UiEntity>
  )
}

/** his six blows under the tube, in three pairs (a pair per phase): lit embers are blows still to land */
function pips(X: number, y: number, W: number, S: number, A: number) {
  const em = BAR.ember
  const lamp = BAR.emberLamp
  const k = W / BAR.w
  const items: any[] = []
  const size = 26 * S
  for (let g = 0; g < 3; g++) {
    // each group sits under its third of the tube
    const cx = X + (BAR.x0 + ((BAR.x1 - BAR.x0) * (g + 0.5)) / 3) * k
    for (let j = 0; j < PER_PHASE; j++) {
      const i = g * PER_PHASE + j
      const left = i < BLOWS - F.hits
      const x = cx + (j - (PER_PHASE - 1) / 2) * size * 1.25 - size / 2
      const pop = V.pip[i]
      const s2 = size * (1 + pop * 0.8)
      items.push(<Sprite key={'p' + i} src={TEX.bar} crop={[em[0], em[1], em[2], em[3]]} x={x - (s2 - size) / 2} y={y - (s2 - size) / 2} w={s2} h={s2} opacity={A * (left ? 1 : 0.18 + pop)} />)
      if (pop > 0.01) items.push(<Sprite key={'q' + i} src={TEX.bar} crop={[lamp[0], lamp[1], lamp[2], lamp[3]]} x={x} y={y} w={size} h={size} opacity={A * pop} />)
    }
  }
  return items
}

/** his RAGE, under his life: a fuse of fire that fills as you provoke him; full, he throws his tantrum */
function rageGauge(cx: number, y: number, S: number, A: number) {
  const w = 420 * S
  const x = cx - w / 2
  const k = V.rage
  const full = k > 0.995
  const pulse = full ? 0.6 + 0.4 * Math.sin(V.t * 10) : 1
  const em = BAR.ember
  return [
    <Type key="rl" text="RAGE" finish="fire" cap={13 * S} x={x - 14 * S} y={y - 5 * S} align="right" track={0.3} opacity={A} />,
    <Rule key="r0" x={x} y={y} w={w} h={5 * S} color={tint(0.16, 0.06, 0.03)} opacity={0.95 * A} />,
    <Rule key="r1" x={x} y={y} w={w * k} h={5 * S} color={FIRE} opacity={A * pulse} />,
    <Rule key="r2" x={x} y={y - 1 * S} w={w * k} h={7 * S} color={tint(1, 0.85, 0.5)} opacity={A * V.rageFlare * 0.8} />,
    <Sprite key="r3" src={TEX.bar} crop={[em[0], em[1], em[2], em[3]]} x={x + w * k - 18 * S} y={y - 16 * S} w={36 * S * (1 + V.rageFlare * 0.6)} h={36 * S * (1 + V.rageFlare * 0.6)} opacity={k > 0.01 ? A : 0} />
  ]
}

// ── your time and your hearts ─────────────────────────────────────────────────────────────────────────────────────
const CK = 0.86
const HEART = 90
const colTop = () => (V.mobile ? 60 : 150) * V.S
function ClockColumn() {
  const A = V.hudA
  if (A < 0.01) return null
  const S = V.S
  const dw = CLOCK.w * CK * S
  const dh = CLOCK.h * CK * S
  const X = V.W - 40 * S - dw + V.shakeX
  const Y = colTop() + V.shakeY
  const secs = Math.max(0, Math.ceil((F.clock * 300) / Math.max(1, F.clockMax)))
  const gone = 300 - secs
  const label = secs <= 0 ? '12:00' : `11:${55 + Math.floor(gone / 60)}:${gone % 60 < 10 ? '0' : ''}${gone % 60}`
  const cell = CLOCK.cells[V.hand]
  const off = CLOCK.offs[V.hand]
  const [cw, chh] = CLOCK.cell
  const hk = CK * S
  // (more than six hearts: two rows, each the size five had in one)
  const nh = Math.max(3, Math.min(MAX_HEARTS, F.maxHearts))
  const per = nh > 6 ? Math.ceil(nh / 2) : nh
  const rows = Math.ceil(nh / per)
  const hs = (HEART * S * 3) / Math.max(5, per)
  // where heart i sits: in a row under the dial; on the phone beside it, to its left (the short canvas keeps the column
  // under it for your chance and what to do, above the round buttons at the bottom right); the second row under (on
  // the phone: over) the first
  const hx = (i: number) => (V.mobile ? X - 10 * S - (per - (i % per)) * hs : X + dw - 14 * S - (per - (i % per)) * hs)
  const hyOf = (i: number) => (V.mobile ? Y + dh - hs - 10 * S - Math.floor(i / per) * hs : Y + dh + 30 * S + Math.floor(i / per) * hs)
  const smoke = V.mobile ? { x: X - 60 * S - per * hs, y: Y - 50 * S, w: dw + 120 * S + per * hs, h: dh + 100 * S } : { x: X - 60 * S, y: Y - 50 * S, w: dw + 120 * S, h: dh + rows * hs + 150 * S }
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }}>
      <Sprite src={TEX.bar} crop={smokeCrop(1)} x={smoke.x} y={smoke.y} w={smoke.w} h={smoke.h} opacity={0.7 * A} />
      <Sprite src={TEX.clock} crop={[0, 0, CLOCK.w, CLOCK.h]} x={X} y={Y} w={dw} h={dh} opacity={A} />
      <Sprite src={TEX.clock} crop={[0, 288, CLOCK.w, CLOCK.h]} x={X} y={Y} w={dw} h={dh} opacity={A * Math.min(1, V.heat * (0.75 + 0.25 * V.pulse))} />
      <Sprite src={TEX.clock} crop={[cell[0], cell[1], cw, chh]} x={X + off[0] * hk} y={Y + off[1] * hk - V.tick * 3 * S} w={cw * hk} h={chh * hk} opacity={A} />
      <Type text={label} finish="fire" cap={25 * S} x={X + dw - 18 * S} y={Y + dh - 40 * S} align="right" track={0} opacity={A} />
      <Type text={label} finish="hot" cap={25 * S} x={X + dw - 18 * S} y={Y + dh - 40 * S} align="right" track={0} opacity={A * V.heat * (0.6 + 0.4 * V.pulse)} />
      <Type text={secs <= 0 ? 'AM' : 'PM'} finish="fire" cap={12 * S} x={X + dw - 18 * S} y={Y + dh - 6 * S} align="right" track={0.3} opacity={A} />
      <Type text={`-0:${F.stolen % 60 < 10 ? '0' : ''}${F.stolen % 60}`} finish="hot" cap={34 * S} x={X - 20 * S} y={Y + dh * 0.35 - V.steal * 20 * S} align="right" track={0} opacity={A * V.steal} />
      {Array.from({ length: nh }, (_, i) => i).map((i) => {
        const f = V.heart[i]
        const lit = i < F.hearts
        const fly = V.heartFly[i]
        const inn = V.heartIn[i]
        if (inn >= 0 && i < F.hearts) {
          // (given back: it comes from the middle of the screen, three times as large, and settles into its place)
          const k = inn * inn * (3 - 2 * inn)
          const size = hs * (3 - 2 * k)
          const x1 = hx(i)
          const y1 = hyOf(i)
          const x = V.W / 2 - size / 2 + (x1 - (V.W / 2 - size / 2)) * k
          const y = V.H * 0.38 - size / 2 + (y1 - (V.H * 0.38 - size / 2)) * k
          return <Sprite key={'h' + i} src={TEX.hearts} crop={[0, 0, 160, 160]} x={x} y={y} w={size} h={size} opacity={A * Math.min(1, inn * 6)} />
        }
        if (fly >= 0) {
          // (the lost heart: out of the row to the middle of the screen, three times as large, then it breaks and falls)
          const k = Math.min(1, fly / 0.25)
          const e = k * k * (3 - 2 * k)
          const size = hs * (1 + 2 * e)
          const x0 = hx(i)
          const y0 = hyOf(i)
          const x = x0 + (V.W / 2 - size / 2 - x0) * e
          // (it hangs there while the cracks spread, then the glass gives and the shards drop with weight)
          const fall = fly > 0.68 ? (fly - 0.68) * (fly - 0.68) * 2600 * S : 0
          const y = y0 + (V.H * 0.38 - size / 2 - y0) * e + fall
          return <Sprite key={'h' + i} src={TEX.hearts} crop={[(f % 3) * 160, Math.floor(f / 3) * 160, 160, 160]} x={x} y={y} w={size} h={size} opacity={A * (fly < 0.93 ? 1 : Math.max(0, (1 - fly) / 0.07))} />
        }
        return (
          <Sprite
            key={'h' + i}
            src={TEX.hearts}
            crop={[(f % 3) * 160, Math.floor(f / 3) * 160, 160, 160]}
            x={hx(i)}
            y={hyOf(i) + V.heartY[i] * S}
            w={hs}
            h={hs}
            opacity={A * (lit ? V.heartGlow : 1) * V.heartA[i]}
          />
        )
      })}
    </UiEntity>
  )
}

// ── under your hearts: your chance, and the lamp's advice ─────────────────────────────────────────────────────────
function YourSide() {
  const S = V.S
  const A = V.screen === 'title' || V.screen === 'won' || F.cinematic ? 0 : 1
  const xr = V.W - 56 * S + V.shakeX
  let y = colTop() + (V.mobile ? CLOCK.h * CK + 30 : CLOCK.h * CK + 30 + HEART + 40) * S + V.shakeY
  const items: any[] = []
  if (V.chanceA > 0.01 && V.chance && A) {
    const a = V.chanceA
    const ch = CHANCES[V.chance] ?? CHANCES.spring
    const word = V.chance === 'exposed' && F.pinned ? 'HELD DOWN: JUMP!' : ch.word
    const cap = 30 * S
    const w = measure(word, cap, 0)
    const barW = Math.max(w, 260 * S)
    const bx = xr - barW - 80 * S
    items.push(
      <Sprite key="c0" src={TEX.smoke} crop={[0, 0, 512, 192]} x={bx - 50 * S} y={y - 34 * S} w={barW + 170 * S} h={150 * S} opacity={0.9 * a} />,
      <Sprite key="c1" src={TEX.sigils} crop={sigilCrop(ch.sigil)} x={bx} y={y - 10 * S} w={62 * S} h={62 * S} opacity={a} />,
      <Type key="c2" text={word} finish="lamp" cap={cap} x={xr} y={y + 2 * S} align="right" track={0} opacity={a} />,
      <Rule key="c3" x={xr - barW} y={y + 46 * S} w={barW} h={3 * S} color={tint(0.05, 0.12, 0.07)} opacity={0.9 * a} />,
      <Rule key="c4" x={xr - barW * V.chanceLeft} y={y + 46 * S} w={barW * V.chanceLeft} h={3 * S} color={LAMP} opacity={a} />
    )
    y += 90 * S
  }
  // the key to press now: big, in the lamp's light
  if (V.promptA > 0.01 && V.prompt && A) {
    const a = V.promptA * (0.8 + 0.2 * Math.sin(V.t * 6))
    const cap = 34 * S
    const w = measure(V.prompt, cap, 0.04)
    backing(items, 'kp', xr - w, y, w, cap, a)
    items.push(<Type key="kp1" text={V.prompt} finish="lamp" cap={cap} x={xr} y={y} align="right" track={0.04} opacity={a} />)
    y += 70 * S
  }
  if (V.hintA > 0.01 && V.hint.length && A) {
    const a = V.hintA
    const cap = 19 * S
    const lines = wrap(V.hint[0], cap, 520 * S, 0.02)
    lines.forEach((l, i) => {
      const w = measure(l, cap, 0.02)
      backing(items, 'hs' + i, xr - w, y + i * 34 * S, w, cap, a * 0.9)
      items.push(<Type key={'h' + i} text={l} finish="lamp" cap={cap} x={xr} y={y + i * 34 * S} align="right" track={0.02} opacity={a} />)
    })
  }
  return <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }}>{items}</UiEntity>
}

// ── his move: a forged medallion, its name, a fuse burning down to the blow, and what to do ───────────────────────
function Cue() {
  const a = V.cueA
  const m = MOVES[V.cue]
  if (!m || a < 0.01) return null
  const S = V.S
  const L = leftX() + V.cueBurst * 12 * S + V.shakeX
  const T = leftT(0.36, 0.27) + V.shakeY
  const fuseW = 360 * S
  const burn = fuseW * Math.min(1, V.cueWarn)
  const em = BAR.ember
  const act = V.hintA > 0.3 ? 0 : 1
  const items: any[] = []
  items.push(<Sprite key="sm" src={TEX.smoke} crop={[0, 0, 512, 192]} x={L - 70 * S} y={T - 40 * S} w={640 * S} h={210 * S} opacity={0.92 * a} />)
  items.push(<Sprite key="ic" src={TEX.sigils} crop={sigilCrop(m.sigil)} x={L} y={T} w={104 * S} h={104 * S} opacity={a} />)
  items.push(<Type key="w1" text={m.word} finish="fire" cap={50 * S} x={L + 126 * S} y={T + 12 * S} opacity={a} />)
  items.push(<Type key="w2" text={m.word} finish="hot" cap={50 * S} x={L + 126 * S} y={T + 12 * S} opacity={a * V.cueHot} />)
  items.push(<Rule key="f1" x={L + 126 * S} y={T + 82 * S} w={fuseW} h={2 * S} color={tint(0.16, 0.07, 0.03)} opacity={0.9 * a} />)
  items.push(<Rule key="f2" x={L + 126 * S} y={T + 82 * S} w={burn} h={2 * S} color={FIRE} opacity={a} />)
  items.push(<Sprite key="f3" src={TEX.bar} crop={[em[0], em[1], em[2], em[3]]} x={L + 126 * S + burn - 16 * S} y={T + 67 * S} w={32 * S} h={32 * S} opacity={a} />)
  items.push(<Type key="ac" text={m.act} finish="lamp" cap={18 * S} x={L + 128 * S} y={T + 100 * S} track={0.04} opacity={a * act} />)
  return <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }}>{items}</UiEntity>
}

// ── his words: in the left third while you fight, as a subtitle between the bars in a cinematic ───────────────────
function Words() {
  const l = V.line
  const a = V.lineA
  if (!l || a < 0.01) return null
  const S = V.S
  const hot = Math.max(0, 1 - l.t / 0.9)
  const items: any[] = []
  if (l.mode === 'sub') {
    const cap = 28 * S
    // (on the phone: narrower, between the joystick and the round buttons, and never past the screen's bottom)
    const lines = wrap(l.text, cap, V.W - (V.mobile ? 760 : 300) * S, 0.06)
    const base0 = V.H - lbH() * V.lb + lbH() * 0.48
    const base = V.mobile ? Math.min(base0, V.H - 12 * S - cap - (lines.length - 1) * 44 * S) : base0
    const you = l.who === 'you'
    lines.forEach((s, i) => {
      items.push(<Type key={'a' + i} text={s} finish={you ? 'lamp' : 'fire'} cap={cap} x={V.W / 2} y={base + i * 44 * S} align="center" track={0.06} opacity={a} />)
      if (!you) items.push(<Type key={'b' + i} text={s} finish="hot" cap={cap} x={V.W / 2} y={base + i * 44 * S} align="center" track={0.06} opacity={a * hot} />)
    })
  } else {
    if (F.cinematic) return null
    const cap = 38 * S
    const lines = wrap(l.text, cap, 520 * S, 0)
    const L = leftX()
    const T = leftT(0.36, 0.27) + (V.cueA > 0.2 ? 170 * S : 0)
    lines.forEach((s, i) => backing(items, 's' + i, L, T + i * 56 * S, measure(s, cap, 0), cap, a))
    lines.forEach((s, i) => {
      items.push(<Type key={'a' + i} text={s} finish="fire" cap={cap} x={L} y={T + i * 56 * S} track={0} opacity={a} />)
      items.push(<Type key={'b' + i} text={s} finish="hot" cap={cap} x={L} y={T + i * 56 * S} track={0} opacity={a * hot} />)
    })
  }
  return <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }}>{items}</UiEntity>
}

// ── the opening's stakes: what the night is about, in his fire and the lamp's light ──
function Stakes() {
  const k = F.stakes
  if (k <= 0) return null
  const S = V.S
  const a = Math.min(1, k / 0.4) * Math.min(1, (F.stakesMax - k) / 0.3)
  // (high on the screen, over the shot's top: his face is in the middle of it)
  const y = V.H * 0.13
  const items: any[] = []
  items.push(<Type key="k0" text="NOBODY GETS A RAISE." finish="fire" cap={52 * S} x={V.W / 2} y={y} align="center" track={0.06} opacity={a} />)
  items.push(<Type key="k1" text="PAYROLL CLOSES AT MIDNIGHT. MAKE HIM SIGN." finish="lamp" cap={26 * S} x={V.W / 2} y={y + 86 * S} align="center" track={0.1} opacity={a} />)
  return <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }}>{items}</UiEntity>
}

// ── full-screen layers ────────────────────────────────────────────────────────────────────────────────────────────
function Overlays() {
  const ht = BAR.heat
  const full = { x: 0, y: 0, w: V.W, h: V.H }
  // his fire rising from the bottom of the screen: when a move is coming, when you are burnt, as midnight comes
  const heatH = V.H * 0.42
  const k = F.cinematic ? 0 : 1
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }}>
      <Sprite src={TEX.bar} crop={[ht[0], ht[1], ht[2], ht[3]]} x={0} y={V.H - heatH} w={V.W} h={heatH} opacity={k * Math.min(1, V.warnGlow + V.hurt * 0.7)} />
      <Sprite src={TEX.bar} crop={[ht[0], ht[1], ht[2], ht[3]]} x={0} y={V.H - heatH * 1.2} w={V.W} h={heatH * 1.2} color={tint(1, 0.35, 0.3)} opacity={k * V.midnightGlow} />
      <Sprite src={TEX.soot} crop={[0, 0, 1024, 576]} {...full} opacity={Math.min(1, V.soot)} />
      {/* the impact frame: a hit taken sets the screen's edge on fire, flames eating in from the side the blow came
          from with a hot rim and embers (assets/ui/hurt-burn*.png, tools/make_vfx.py, four frames flickering), lower
          along the bottom; they lick in fast and fall back */}
      {burnEdges(k)}
      <Sprite src={TEX.veins} crop={[0, 0, 1024, 576]} {...full} opacity={k * Math.min(1, V.veins)} />
    </UiEntity>
  )
}

function burnEdges(k: number) {
  if (V.flare < 0.01) return null
  const p = 1 - V.flare // 0 when the blow lands .. 1 when it is over
  const reach = Math.sin(Math.min(1, p * 2.2 + 0.25) * Math.PI * 0.5) * (1 - Math.max(0, p - 0.55) / 0.45 * 0.7)
  const f = Math.floor(V.t * 14) % 4
  const a = k * Math.min(1, V.flare * 2.5)
  const items: any[] = []
  const bh = V.H * (0.16 + 0.22 * reach)
  items.push(<Sprite key="bb" src={TEX.burn} crop={[0, f * 256, 1024, 256]} x={0} y={V.H - bh} w={V.W} h={bh} opacity={a * (V.flareSide === 'bottom' ? 1 : 0.6)} />)
  if (V.flareSide !== 'bottom') {
    const sw = V.W * (0.12 + 0.2 * reach)
    const left = V.flareSide === 'left'
    items.push(<Sprite key="bs" src={TEX.burnSide} crop={left ? [f * 256, 0, 256, 1024] : [f * 256 + 256, 0, -256, 1024]} x={left ? 0 : V.W - sw} y={0} w={sw} h={V.H} opacity={a} />)
  }
  return <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }}>{items}</UiEntity>
}

function Letterbox() {
  if (V.lb < 0.01) return null
  const lb = BAR.letterbox
  const h = lbH()
  const off = h * (1 - V.lb)
  const tw = lb[2] * 1.25 * V.S
  const tiles = Math.ceil(V.W / tw) + 2
  const s1 = (V.t * 14) % tw
  const s2 = (V.t * 22) % tw
  const bars: any[] = []
  for (let i = 0; i < tiles; i++) {
    bars.push(<Sprite key={'t' + i} src={TEX.bar} crop={[lb[0], lb[1], lb[2], lb[3]]} x={i * tw - s1} y={-off} w={tw + 1} h={h} />)
    bars.push(<Sprite key={'b' + i} src={TEX.bar} crop={[lb[0], lb[1] + lb[3], lb[2], -lb[3]]} x={(i - 1) * tw + s2} y={V.H - h + off} w={tw + 1} h={h} />)
  }
  return <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }}>{bars}</UiEntity>
}

// ── the big moments ───────────────────────────────────────────────────────────────────────────────────────────────
function Screens() {
  const A = V.screenA * (V.screenVisible ? 1 : 0)
  if (A < 0.01 || !V.screen) return null
  const S = V.S
  const t = V.screenT
  const items: any[] = []
  const L = leftX()
  const T = leftT(0.32, 0.24)
  if (V.screen === 'title') {
    const hot = Math.max(0, 1 - t / 1.6)
    let y = bigTitle(items, 't', TITLE, 'fire', 92 * S, L, T, A, hot, 0.04)
    y += 36 * S
    subLine(items, 's1', '11:55 PM. PAYROLL CLOSES AT MIDNIGHT.', 'fire', 19 * S, L + 4 * S, y, A * Math.min(1, t / 1.2))
    // (on the phone: a tap anywhere, and no mouse drawn by it)
    const prompt = V.touch ? 'TAP TO ASK FOR A RAISE' : 'CLICK TO ASK FOR A RAISE'
    const lines = wrap(prompt, 21 * S, 520 * S, 0.02)
    const py = y + 62 * S
    const px = V.touch ? L + 4 * S : L + 60 * S
    const pa = A * Math.min(1, Math.max(0, (t - 1.2) / 0.6)) * (0.78 + 0.22 * Math.sin(V.t * 3))
    lines.forEach((l, i) => backing(items, 'ps' + i, px, py + i * 36 * S, measure(l, 21 * S, 0.02), 21 * S, pa))
    if (!V.touch) items.push(<Sprite key="mi" src={TEX.sigils} crop={sigilCrop('mouse')} x={L - 10 * S} y={py - 16 * S} w={60 * S} h={60 * S} opacity={pa} />)
    lines.forEach((l, i) => items.push(<Type key={'p' + i} text={l} finish="lamp" cap={21 * S} x={px} y={py + i * 36 * S} track={0.02} opacity={pa} />))
    // the leaderboard (src/ui/boardPanel.tsx; nothing until it has come in)
    items.push(<BoardPanel compact x={px} y={py + lines.length * 36 * S + 40 * S} opacity={pa} />)
  } else if (V.screen === 'phase') {
    const a = A * Math.min(1, t / 0.25) * Math.min(1, Math.max(0, (3.2 - t) / 0.5)) * (1 - V.cueA)
    const hot = Math.max(0, 1 - t / 1.4)
    bigTitle(items, 'n', V.phaseNum === 3 ? 'III' : 'II', 'fire', 120 * S, L, T, a, hot, 0)
  } else if (V.screen === 'won') {
    // the result: a small brass plaque along the bottom (30 Nov, the owner: the big card hid the celebration), no
    // backdrop over the scene; it slides up and fades in. Its SCORE is one number to compare runs:
    //   SCORE = 1000 + 10 per second left on the fight's clock - 50 per hit taken - 200 per night lost before this win,
    //   never under 100
    const a = A * Math.min(1, t / 0.8)
    const lamp = Math.min(1, Math.max(0, (t - 0.2) / 1.2))
    const S = V.S * (V.mobile ? 0.86 : 1)
    const cw = Math.min(620 * S, V.W * 0.46)
    const ch = 196 * S
    const cx = (V.W - cw) / 2
    // (above the phone's MUSIC/SOUND, clear of the joystick and the round buttons at the sides)
    const cy = V.H - ch - (V.mobile ? 70 : 46) * S + (1 - Math.min(1, t / 0.8)) * 40 * S
    const railH = (BAR.h * cw) / BAR.w
    items.push(<Rule key="wk1" x={cx} y={cy} w={cw} h={ch} color={tint(0.03, 0.018, 0.012)} opacity={0.55 * a} />)
    items.push(<Sprite key="wk2" src={TEX.bar} crop={[0, BAR.rows.empty, BAR.w, BAR.h]} x={cx} y={cy - railH * 0.55} w={cw} h={railH} opacity={a} />)
    items.push(<Sprite key="wk3" src={TEX.bar} crop={[0, BAR.rows.empty, BAR.w, BAR.h]} x={cx} y={cy + ch - railH * 0.45} w={cw} h={railH} opacity={a} />)
    const mid = V.W / 2
    let y = cy + 22 * S
    const tcap = 44 * S
    items.push(<Type key="wt0" text={WON_TITLE} finish="hot" cap={tcap} x={mid} y={y} align="center" track={0.03} opacity={a * (1 - lamp)} />)
    items.push(<Type key="wt1" text={WON_TITLE} finish="lamp" cap={tcap} x={mid} y={y} align="center" track={0.03} opacity={a * lamp} />)
    y += tcap + 18 * S
    if (F.clockedOut) {
      const secs = Math.round(F.elapsed)
      const score = raiseScore()
      const scoreText = 'SCORE ' + String(score).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
      const b = a * Math.min(1, Math.max(0, (t - 0.5) / 0.6))
      items.push(<Type key="ws" text={scoreText} finish="fire" cap={30 * S} x={mid} y={y} align="center" track={0.08} opacity={b} />)
      y += 40 * S
      const c4 = a * Math.min(1, Math.max(0, (t - 0.9) / 0.6))
      const rank = secs < 180 ? 'EMPLOYEE OF THE MONTH' : secs < 210 ? 'CORNER OFFICE' : 'COST OF LIVING ADJUSTMENT'
      items.push(<Type key="wl" text={`TIME ${mmss(secs)}   HITS ${F.hurts}   ${rank}`} finish="lamp" cap={15 * S} x={mid} y={y} align="center" track={0.12} opacity={c4 * 0.9} />)
      y += 30 * S
    }
    const p = a * Math.min(1, Math.max(0, (t - 1.4) / 0.6)) * (0.75 + 0.25 * Math.sin(V.t * 2.6))
    items.push(<Type key="w5" text={V.touch ? 'TAP TO ASK AGAIN' : 'CLICK TO ASK AGAIN'} finish="lamp" cap={14 * S} x={mid} y={y} align="center" track={0.14} opacity={p} />)
    // the leaderboard beside the plaque, compact
    items.push(<BoardPanel compact opacity={a} />)
  } else if (V.screen === 'fired') {
    const a = A * Math.min(1, t / 0.25)
    const hot = Math.max(0, 1 - t / 1.3)
    const fuse = Math.min(1, t / 3.2)
    const fw = 420 * S
    const em = BAR.ember
    let y = bigTitle(items, 'f', V.firedTitle, 'fire', 88 * S, L, T, a, hot, 0)
    y += 36 * S
    subLine(items, 'f3', V.firedWhy, 'fire', 20 * S, L + 4 * S, y, a * Math.min(1, t / 0.9))
    subLine(items, 'f4', `RAISE DENIED  -  NIGHT ${F.runs + 1}`, 'hot', 17 * S, L + 4 * S, y + 56 * S, 0.9 * a, 0.24)
    items.push(<Rule key="f5" x={L + 4 * S} y={y + 90 * S} w={fw} h={2 * S} color={tint(0.2, 0.08, 0.03)} opacity={0.9 * a} />)
    items.push(<Rule key="f6" x={L + 4 * S} y={y + 90 * S} w={fw * fuse} h={2 * S} color={FIRE} opacity={a} />)
    items.push(<Sprite key="f7" src={TEX.bar} crop={[em[0], em[1], em[2], em[3]]} x={L + 4 * S + fw * fuse - 16 * S} y={y + 75 * S} w={32 * S} h={32 * S} opacity={a} />)
  }
  return <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }}>{items}</UiEntity>
}

/** the throw's reticle: the forged-brass target sigil where the player aims, glowing hot when it is on his skull */
function Reticle() {
  if (!F.aimOn || V.screenA > 0.5) return null
  const S = V.S
  const size = (F.aimHot ? 92 : 78) * S
  const x = F.aimX * V.W - size / 2
  const y = F.aimY * V.H - size / 2
  const pulse = 0.85 + 0.15 * Math.sin(V.t * 10)
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }}>
      <Sprite key="rt0" src={TEX.sigils} crop={sigilCrop('target')} x={x} y={y} w={size} h={size} opacity={0.95} />
      {F.aimHot ? <Sprite key="rt1" src={TEX.sigils} crop={sigilCrop('target')} x={x - 6 * S} y={y - 6 * S} w={size + 12 * S} h={size + 12 * S} opacity={0.55 * pulse} color={FIRE} /> : null}
    </UiEntity>
  )
}

/** the words pinned over safe spots on the desk (HIDE HERE, RUN HERE, src/bossFight.ts Fight.tags): the lamp's
 *  lettering on its smoke, a brass arrow under it pointing down at the spot, bobbing */
function SafeTags() {
  if (!F.tags.length || F.cinematic) return null
  const S = V.S
  const cap = 22 * S
  const items: any[] = []
  F.tags.forEach((t, i) => {
    const bob = Math.sin(V.t * 4 + i * 1.7) * 5 * S
    const x = t.x * V.W
    const y = t.y * V.H + bob
    const tw = measure(t.text, cap, 0.1)
    backing(items, 'tb' + i, x - tw / 2, y - 70 * S, tw, cap, 0.85)
    items.push(<Type key={'tt' + i} text={t.text} finish="lamp" cap={cap} x={x} y={y - 70 * S} align="center" track={0.1} opacity={0.95} />)
    items.push(<Sprite key={'ta' + i} src={TEX.sigils} crop={sigilCrop('slam')} x={x - 22 * S} y={y - 40 * S} w={44 * S} h={44 * S} opacity={0.95} />)
  })
  return <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }}>{items}</UiEntity>
}

/** the player's volume: MUSIC and SOUND, each a click (a tap) through 100% / 50% / off (src/volume.ts); in the lobby
 *  and the fight, bottom right on a computer, bottom middle on the phone (between the joystick and the round buttons) */
function VolumeControl() {
  if (F.cinematic && F.state !== 'wait') return null
  const S = V.S
  const cap = 16 * S
  const w = 150 * S
  const h = 30 * S
  const pick: [('music' | 'sound'), string][] = [['music', 'MUSIC'], ['sound', 'SOUND']]
  const items: any[] = []
  pick.forEach(([k, name], i) => {
    const level = Volume[k]
    // (the lettering has no %: full, half, off)
    const text = `${name}  ${level >= 1 ? 'FULL' : level > 0 ? 'HALF' : 'OFF'}`
    const tw = measure(text, cap, 0.12)
    // (right-aligned to the screen's edge on a computer, clear of the letterbox's bar)
    const x = V.mobile ? V.W / 2 - w - 8 * S + i * (w + 16 * S) : V.W - 36 * S - tw
    const y = V.mobile ? V.H - h - 12 * S : V.H - 2 * h - 90 * S + i * (h + 8 * S)
    backing(items, 'vb' + i, x, y, tw, cap, 0.8)
    items.push(<Type key={'vt' + i} text={text} finish={level > 0 ? 'lamp' : 'fire'} cap={cap} x={x} y={y} track={0.12} opacity={level > 0 ? 0.95 : 0.6} />)
    items.push(<UiEntity key={'vh' + i} uiTransform={{ positionType: 'absolute', position: { left: x - 10 * S, top: y - 8 * S }, width: Math.max(w, tw + 20 * S), height: h }} onMouseDown={() => cycleVolume(k)} />)
  })
  return <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }}>{items}</UiEntity>
}

/** the phone's tap layer (src/touch.ts), see-through and on top of everything: over the whole screen in the lobby and the opening, where nothing else is
 *  touched; over the top half only while you carry the stub, clear of the joystick and the round buttons below */
// (only a mouse-down listener: bound to the pointer action as well (uiInputBinding), the layer fired that action by
// itself on the desktop client, with no press, and started the night the moment the lobby showed)
function TapLayer() {
  if (!V.touch) return null
  const st = F.state
  // (and on the result card: a tap asks again)
  const whole = st === 'wait' || st === 'intro' || st === 'won'
  const carry = F.prompt === 'TAP TO THROW'
  if (!whole && !carry) return null
  return (
    <UiEntity
      uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: whole ? '100%' : '55%' }}
      onMouseDown={() => uiTap()}
    />
  )
}

export function Hud() {
  // (keyed by the preloader's epoch: when a picture of ours that had failed to load comes in after all, the whole
  // interface is made again, so what it had failed to draw is asked for anew; src/preload.ts)
  return (
    <UiEntity key={'hud' + Preload.epoch} uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }}>
      <Overlays />
      <Letterbox />
      <BossPlate />
      <ClockColumn />
      <YourSide />
      <Cue />
      <Words />
      <Stakes />
      <Screens />
      <Reticle />
      {F.fade > 0.01 ? <Rule key="fade" x={0} y={0} w={V.W} h={V.H} color={tint(0, 0, 0)} opacity={F.fade} /> : null}
      <SafeTags />
      <TapLayer />
      <VolumeControl />
    </UiEntity>
  )
}
