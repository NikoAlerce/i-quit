// The fight interface, drawn from `V` (src/ui/drive.ts). Composition: his life across the top; your time and your
// hearts in the top-right column with whatever you can do right now under them (the lamp's green: yours); his moves,
// his words and the big moments in the left third (his fire). The centre column, where his skull and you are, stays
// empty. Fades are carried down as explicit opacities (a container's opacity does not reach textures on every client).
// In a cinematic only the letterbox and his words (as subtitles) stay.
import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { BAR, CLOCK, SIGILS } from './atlas'
import { measure, Rgba, Sprite, TEX, tint, Type, wrap } from './kit'
import { BOSS_NAME, CHANCES, F, MOVES, TITLE, V } from './drive'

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

/** his nine blows under the tube, in three groups of three (a group per phase): lit embers are blows still to land */
function pips(X: number, y: number, W: number, S: number, A: number) {
  const em = BAR.ember
  const lamp = BAR.emberLamp
  const k = W / BAR.w
  const items: any[] = []
  const size = 26 * S
  for (let g = 0; g < 3; g++) {
    // each group sits under its third of the tube
    const cx = X + (BAR.x0 + ((BAR.x1 - BAR.x0) * (g + 0.5)) / 3) * k
    for (let j = 0; j < 3; j++) {
      const i = g * 3 + j
      const left = i < 9 - F.hits
      const x = cx + (j - 1) * size * 1.25 - size / 2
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
  const hs = HEART * S
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }}>
      <Sprite src={TEX.bar} crop={smokeCrop(1)} x={X - 60 * S} y={Y - 50 * S} w={dw + 120 * S} h={dh + hs + 150 * S} opacity={0.7 * A} />
      <Sprite src={TEX.clock} crop={[0, 0, CLOCK.w, CLOCK.h]} x={X} y={Y} w={dw} h={dh} opacity={A} />
      <Sprite src={TEX.clock} crop={[0, 288, CLOCK.w, CLOCK.h]} x={X} y={Y} w={dw} h={dh} opacity={A * Math.min(1, V.heat * (0.75 + 0.25 * V.pulse))} />
      <Sprite src={TEX.clock} crop={[cell[0], cell[1], cw, chh]} x={X + off[0] * hk} y={Y + off[1] * hk - V.tick * 3 * S} w={cw * hk} h={chh * hk} opacity={A} />
      <Type text={label} finish="fire" cap={25 * S} x={X + dw - 18 * S} y={Y + dh - 40 * S} align="right" track={0} opacity={A} />
      <Type text={label} finish="hot" cap={25 * S} x={X + dw - 18 * S} y={Y + dh - 40 * S} align="right" track={0} opacity={A * V.heat * (0.6 + 0.4 * V.pulse)} />
      <Type text={secs <= 0 ? 'AM' : 'PM'} finish="fire" cap={12 * S} x={X + dw - 18 * S} y={Y + dh - 6 * S} align="right" track={0.3} opacity={A} />
      <Type text={`-0:${F.stolen % 60 < 10 ? '0' : ''}${F.stolen % 60}`} finish="hot" cap={34 * S} x={X - 20 * S} y={Y + dh * 0.35 - V.steal * 20 * S} align="right" track={0} opacity={A * V.steal} />
      {[0, 1, 2].map((i) => {
        const f = V.heart[i]
        const lit = i < F.hearts
        const fly = V.heartFly[i]
        if (fly >= 0) {
          // (the lost heart: out of the row to the middle of the screen, three times as large, then it breaks and falls)
          const k = Math.min(1, fly / 0.25)
          const e = k * k * (3 - 2 * k)
          const size = hs * (1 + 2 * e)
          const x0 = X + dw - 14 * S - (3 - i) * hs
          const y0 = Y + dh + 30 * S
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
            x={X + dw - 14 * S - (3 - i) * hs}
            y={Y + dh + 30 * S + V.heartY[i] * S}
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
  let y = colTop() + (CLOCK.h * CK + 30 + HEART + 40) * S + V.shakeY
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
  const L = LEFT * S + V.cueBurst * 12 * S + V.shakeX
  const T = V.H * 0.36 + V.shakeY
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
    const lines = wrap(l.text, cap, V.W - 300 * S, 0.06)
    const base = V.H - lbH() * V.lb + lbH() * 0.48
    lines.forEach((s, i) => {
      items.push(<Type key={'a' + i} text={s} finish="fire" cap={cap} x={V.W / 2} y={base + i * 44 * S} align="center" track={0.06} opacity={a} />)
      items.push(<Type key={'b' + i} text={s} finish="hot" cap={cap} x={V.W / 2} y={base + i * 44 * S} align="center" track={0.06} opacity={a * hot} />)
    })
  } else {
    if (F.cinematic) return null
    const cap = 38 * S
    const lines = wrap(l.text, cap, 520 * S, 0)
    const L = LEFT * S
    const T = V.H * 0.36 + (V.cueA > 0.2 ? 170 * S : 0)
    lines.forEach((s, i) => backing(items, 's' + i, L, T + i * 56 * S, measure(s, cap, 0), cap, a))
    lines.forEach((s, i) => {
      items.push(<Type key={'a' + i} text={s} finish="fire" cap={cap} x={L} y={T + i * 56 * S} track={0} opacity={a} />)
      items.push(<Type key={'b' + i} text={s} finish="hot" cap={cap} x={L} y={T + i * 56 * S} track={0} opacity={a * hot} />)
    })
  }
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
  const L = LEFT * S
  const T = V.H * 0.32
  if (V.screen === 'title') {
    const hot = Math.max(0, 1 - t / 1.6)
    let y = bigTitle(items, 't', TITLE, 'fire', 92 * S, L, T, A, hot, 0.04)
    y += 36 * S
    subLine(items, 's1', '11:55 PM. FIVE MINUTES TO MIDNIGHT.', 'fire', 19 * S, L + 4 * S, y, A * Math.min(1, t / 1.2))
    const prompt = F.hint && F.hintLeft > 0 ? F.hint : 'CLICK HIM: I QUIT!'
    const lines = wrap(prompt, 21 * S, 520 * S, 0.02)
    const py = y + 62 * S
    const pa = A * Math.min(1, Math.max(0, (t - 1.2) / 0.6)) * (0.78 + 0.22 * Math.sin(V.t * 3))
    lines.forEach((l, i) => backing(items, 'ps' + i, L + 60 * S, py + i * 36 * S, measure(l, 21 * S, 0.02), 21 * S, pa))
    items.push(<Sprite key="mi" src={TEX.sigils} crop={sigilCrop('mouse')} x={L - 10 * S} y={py - 16 * S} w={60 * S} h={60 * S} opacity={pa} />)
    lines.forEach((l, i) => items.push(<Type key={'p' + i} text={l} finish="lamp" cap={21 * S} x={L + 60 * S} y={py + i * 36 * S} track={0.02} opacity={pa} />))
  } else if (V.screen === 'phase') {
    const a = A * Math.min(1, t / 0.25) * Math.min(1, Math.max(0, (3.2 - t) / 0.5)) * (1 - V.cueA)
    const hot = Math.max(0, 1 - t / 1.4)
    bigTitle(items, 'n', V.phaseNum === 3 ? 'III' : 'II', 'fire', 120 * S, L, T, a, hot, 0)
  } else if (V.screen === 'won') {
    const a = A * Math.min(1, t / 0.6)
    const lamp = Math.min(1, Math.max(0, (t - 0.2) / 1.2))
    // forged hot, then it cools into the lamp's light
    const cap = 92 * S
    const lines = wrap(TITLE, cap, TITLE_W * S, 0.02)
    lines.forEach((l, i) => backing(items, 'ws' + i, L, T + i * 118 * S, measure(l, cap, 0.02), cap, a))
    lines.forEach((l, i) => {
      items.push(<Type key={'wa' + i} text={l} finish="hot" cap={cap} x={L} y={T + i * 118 * S} track={0.02} opacity={a * (1 - lamp)} />)
      items.push(<Type key={'wb' + i} text={l} finish="lamp" cap={cap} x={L} y={T + i * 118 * S} track={0.02} opacity={a * lamp} />)
    })
    const y = T + (lines.length - 1) * 118 * S + cap + 36 * S
    if (F.clockedOut) {
      subLine(items, 'w3', 'CLOCKED OUT ' + F.clockedOut, 'fire', 21 * S, L + 4 * S, y, a * lamp)
      const secs = Math.round(F.elapsed)
      const best = F.best > 0 && F.wins > 1 ? `  -  BEST ${mmss(F.best)}` : ''
      const fired = Math.max(0, F.runs - 1 - (F.wins - 1))
      subLine(items, 'w4', `IN ${mmss(secs)}  -  HURT ${F.hurts} TIMES  -  FIRED ${fired} TIMES${best}`, 'fire', 15 * S, L + 4 * S, y + 40 * S, a * lamp * 0.85, 0.24)
    }
    if (F.state === 'won' && F.hintLeft > 0) {
      const p = a * (0.7 + 0.3 * Math.sin(V.t * 2.6))
      items.push(<Type key="w5" text={F.hint} finish="lamp" cap={22 * S} x={V.W / 2} y={V.H - 70 * S} align="center" track={0.06} opacity={p} />)
    }
  } else if (V.screen === 'fired') {
    const a = A * Math.min(1, t / 0.25)
    const hot = Math.max(0, 1 - t / 1.3)
    const fuse = Math.min(1, t / 3.2)
    const fw = 420 * S
    const em = BAR.ember
    let y = bigTitle(items, 'f', "YOU'RE FIRED.", 'fire', 88 * S, L, T, a, hot, 0)
    y += 36 * S
    subLine(items, 'f3', V.firedWhy, 'fire', 20 * S, L + 4 * S, y, a * Math.min(1, t / 0.9))
    subLine(items, 'f4', `BACK TO WORK  -  NIGHT ${F.runs + 1}`, 'hot', 17 * S, L + 4 * S, y + 56 * S, 0.9 * a, 0.24)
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

export function Hud() {
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }}>
      <Overlays />
      <Letterbox />
      <BossPlate />
      <ClockColumn />
      <YourSide />
      <Cue />
      <Words />
      <Screens />
      <Reticle />
    </UiEntity>
  )
}
