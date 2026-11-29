// The fight interface's building blocks: atlas crops (sprites) and the cast-letter type.
// Everything on screen is an image cut from a handful of atlases rendered in Blender (tools/ui2_art.py), so the
// interface looks the same on every client, the mobile app included (no custom font is needed).
import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { GLYPHS } from './atlas'

export const TEX = {
  fire: 'assets/ui/type-fire.png',
  lamp: 'assets/ui/type-lamp.png',
  hot: 'assets/ui/type-hot.png',
  bar: 'assets/ui/bar.png',
  clock: 'assets/ui/clock.png',
  hearts: 'assets/ui/hearts.png',
  sigils: 'assets/ui/sigils.png',
  soot: 'assets/ui/hurt-soot.png',
  veins: 'assets/ui/hurt-veins.png',
  burn: 'assets/ui/hurt-burn.png',
  burnSide: 'assets/ui/hurt-burn-side.png',
  smoke: 'assets/ui/smoke-wide.png'
}
const SIZE: Record<string, [number, number]> = {
  [TEX.fire]: [1024, 1024],
  [TEX.lamp]: [1024, 1024],
  [TEX.hot]: [1024, 1024],
  [TEX.bar]: [2048, 1024],
  [TEX.clock]: [2048, 1024],
  [TEX.hearts]: [512, 512],
  [TEX.sigils]: [640, 320],
  [TEX.soot]: [1024, 576],
  [TEX.veins]: [1024, 576],
  [TEX.burn]: [1024, 1024],
  [TEX.burnSide]: [1024, 1024],
  [TEX.smoke]: [512, 192]
}

export type Finish = 'fire' | 'lamp' | 'hot'
export type Rgba = { r: number; g: number; b: number; a: number }
export const WHITE: Rgba = { r: 1, g: 1, b: 1, a: 1 }
export const tint = (r: number, g: number, b: number, a = 1): Rgba => ({ r, g, b, a })

/** the 8 uvs of a crop of an atlas, in pixels from its top-left */
export function uvs(src: string, x: number, y: number, w: number, h: number): number[] {
  const [W, H] = SIZE[src]
  const u0 = x / W
  const u1 = (x + w) / W
  const v0 = 1 - (y + h) / H
  const v1 = 1 - y / H
  return [u0, v0, u0, v1, u1, v1, u1, v0]
}

/** an absolutely placed crop of an atlas */
export function Sprite(props: {
  src: string
  crop: [number, number, number, number]
  x: number
  y: number
  w: number
  h: number
  opacity?: number
  color?: Rgba
  key?: string | number
}) {
  const [cx, cy, cw, ch] = props.crop
  const o = props.opacity ?? 1
  const c = props.color ?? WHITE
  // a fade is the tint's alpha (a container's opacity does not reach textures on the desktop client)
  if (o < 0.004 || props.w < 0.5 || props.h < 0.5) return <UiEntity key={props.key} uiTransform={{ positionType: 'absolute', width: 0, height: 0 }} />
  return (
    <UiEntity
      key={props.key}
      uiTransform={{ positionType: 'absolute', position: { left: props.x, top: props.y }, width: props.w, height: props.h }}
      uiBackground={{
        textureMode: 'stretch',
        texture: { src: props.src, filterMode: 'bi-linear', wrapMode: 'clamp' },
        uvs: uvs(props.src, cx, cy, cw, ch),
        color: { r: c.r, g: c.g, b: c.b, a: c.a * Math.min(1, o) }
      }}
    />
  )
}

// ── type ──────────────────────────────────────────────────────────────────────────────────────────────────────────
// Spacing comes from the font itself (tools/ui2_art.py reads it at build time): each glyph's advance width and pen
// origin in its cell, and the font's own kerning pairs, all in atlas px at the atlas's cap height. All-caps text also
// gets optical tracking: a little more air the smaller it is set.
const INK = GLYPHS.ink as unknown as Record<string, [number, number]>
const ADV = GLYPHS.adv as unknown as Record<string, number>
const OX = GLYPHS.ox as unknown as Record<string, number>
const KERN = GLYPHS.kern as unknown as Record<string, number>
const SPACE = GLYPHS.space as number
/** tracking for all caps, in cap heights: about 0.09 at 16 px, 0.02 at display sizes */
export const optical = (cap: number) => 0.02 + 0.07 * Math.max(0, Math.min(1, (72 - cap) / 56))

/** text in cast letters: only the atlas's characters exist (A-Z 0-9 ' . , ! ? : - & / ( ) +), the rest is dropped */
export function clean(s: string): string {
  return s
    .toUpperCase()
    .replace(/[‘’`]/g, "'")
    .replace(/[–—]/g, '-')
    .split('')
    .filter((ch) => ch === ' ' || INK[ch])
    .join('')
}

type Placed = { ch: string; x: number; w: number }
/** pen layout of a line: where each glyph's drawn part goes (from the first ink), and the ink width of the line */
export function layout(s: string, cap: number, track = 0): { glyphs: Placed[]; width: number } {
  const k = cap / GLYPHS.cap
  const tr = (track + optical(cap)) * cap
  let pen = 0
  let prev = ''
  let minX = Infinity
  let maxX = -Infinity
  const glyphs: Placed[] = []
  for (const ch of s) {
    if (ch === ' ') {
      pen += SPACE * k + tr
      prev = ''
      continue
    }
    const ink = INK[ch]
    if (!ink) continue
    if (prev) pen += (KERN[prev + ch] ?? 0) * k
    const x = pen + (ink[0] - OX[ch]) * k
    const w = (ink[1] - ink[0]) * k
    glyphs.push({ ch, x, w })
    minX = Math.min(minX, x)
    maxX = Math.max(maxX, x + w)
    pen += ADV[ch] * k + tr
    prev = ch
  }
  if (!glyphs.length) return { glyphs, width: 0 }
  for (const g of glyphs) g.x -= minX
  return { glyphs, width: maxX - minX }
}

export function measure(s: string, cap: number, track = 0): number {
  return layout(clean(s), cap, track).width
}

/** breaks a line into lines no wider than maxW */
export function wrap(s: string, cap: number, maxW: number, track = 0): string[] {
  const words = clean(s).split(' ').filter((w) => w.length)
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    const next = cur ? cur + ' ' + w : w
    if (cur && measure(next, cap, track) > maxW) {
      lines.push(cur)
      cur = w
    } else cur = next
  }
  if (cur) lines.push(cur)
  return lines
}

/** the box a line of type occupies: width measured, height one cell (cap + room above and below) */
export const lineHeight = (cap: number) => (GLYPHS.ch * cap) / GLYPHS.cap
/** how far above the caps the cell starts */
export const capOffset = (cap: number) => ((GLYPHS.base - GLYPHS.cap) * cap) / GLYPHS.cap

/**
 * A line of cast letters, absolutely placed so that its CAPS top sits at y. align picks what x is: the left edge,
 * the centre or the right edge of the ink. `track` is added to the optical tracking (in cap heights).
 */
export function Type(props: {
  text: string
  finish: Finish
  cap: number
  x: number
  y: number
  align?: 'left' | 'center' | 'right'
  track?: number
  opacity?: number
  color?: Rgba
  key?: string | number
}) {
  const s = clean(props.text)
  const cap = props.cap
  const o = props.opacity ?? 1
  if (o <= 0.004 || !s) return <UiEntity key={props.key} uiTransform={{ positionType: 'absolute', width: 0, height: 0 }} />
  const { glyphs: placed, width: w } = layout(s, cap, props.track ?? 0)
  const h = lineHeight(cap)
  const align = props.align ?? 'left'
  const left = align === 'left' ? props.x : align === 'center' ? props.x - w / 2 : props.x - w
  const top = props.y - capOffset(cap)
  const src = TEX[props.finish]
  const c0 = props.color ?? WHITE
  const c = { r: c0.r, g: c0.g, b: c0.b, a: c0.a * Math.min(1, o) }
  const glyphs = placed.map((g, i) => {
    const ink = INK[g.ch]
    const idx = GLYPHS.chars.indexOf(g.ch)
    const col = idx % GLYPHS.cols
    const row = Math.floor(idx / GLYPHS.cols)
    return (
      <UiEntity
        key={i}
        uiTransform={{ positionType: 'absolute', position: { left: g.x, top: 0 }, width: g.w, height: h }}
        uiBackground={{
          textureMode: 'stretch',
          texture: { src, filterMode: 'bi-linear', wrapMode: 'clamp' },
          uvs: uvs(src, col * GLYPHS.cw + ink[0], row * GLYPHS.ch, ink[1] - ink[0], GLYPHS.ch),
          color: c
        }}
      />
    )
  })
  return (
    <UiEntity key={props.key} uiTransform={{ positionType: 'absolute', position: { left, top }, width: w, height: h }}>
      {glyphs}
    </UiEntity>
  )
}
