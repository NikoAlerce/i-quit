// TOP EARNERS: the global leaderboard (src/board.ts) in the game's own cast letters, on a breath of smoke over a dark
// plate between two brass rails, like the win plaque. Self-contained: an absolutely placed box with its own size, so
// it drops into the lobby (`<BoardPanel />`, left third, under the prompt) or beside the win plaque
// (`<BoardPanel compact />`). Draws nothing until the list has come in, nor while BOARD_URL is empty.
import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { Board, BOARD_URL } from '../board'
import { BAR } from './atlas'
import { clean, measure, Sprite, TEX, tint, Type } from './kit'
import { V } from './drive'

const DIM = tint(0.82, 0.78, 0.72)
const comma = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')

export function BoardPanel(props: { compact?: boolean; x?: number; y?: number; opacity?: number }) {
  if (!BOARD_URL || !Board.loaded || !Board.top.length) return null
  const a = props.opacity ?? 1
  if (a < 0.01) return null
  const compact = !!props.compact
  const S = V.S * (V.mobile ? 0.86 : 1) * (compact ? 0.82 : 1)
  const rows = Board.top.slice(0, 5)
  const mineShown = Board.rank >= 1 && Board.rank <= rows.length
  const extra = !mineShown && Board.rank > 0 && Board.mine > 0
  const hcap = 22 * S
  const cap = 16 * S
  const lh = 30 * S
  const pad = 20 * S
  const w = 360 * S
  const h = pad + hcap + 22 * S + (rows.length + (extra ? 1 : 0)) * lh + pad - 8 * S
  // where it sits by default: the lobby's left third, under the prompt; or right of the win plaque, level with it
  const plaqueW = Math.min(620 * V.S * (V.mobile ? 0.86 : 1), V.W * 0.46)
  const plaqueH = 196 * V.S * (V.mobile ? 0.86 : 1)
  const left = props.x ?? (compact ? (V.W + plaqueW) / 2 + 28 * S : V.mobile ? Math.max(230 * V.S, V.padL + 24 * V.S) : 230 * V.S)
  const top = props.y ?? (compact ? V.H - plaqueH - (V.mobile ? 70 : 46) * V.S * (V.mobile ? 0.86 : 1) : V.H * (V.mobile ? 0.6 : 0.62))

  const items: any[] = []
  const railH = (BAR.h * w) / BAR.w
  items.push(<UiEntity key="bg" uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: w, height: h }} uiBackground={{ color: { r: 0.03, g: 0.018, b: 0.012, a: 0.55 * a } }} />)
  items.push(<Sprite key="sm" src={TEX.smoke} crop={[0, 0, 512, 192]} x={-pad} y={-pad * 0.5} w={w + pad * 2} h={h + pad} opacity={0.5 * a} />)
  items.push(<Sprite key="r1" src={TEX.bar} crop={[0, BAR.rows.empty, BAR.w, BAR.h]} x={0} y={-railH * 0.55} w={w} h={railH} opacity={a} />)
  items.push(<Sprite key="r2" src={TEX.bar} crop={[0, BAR.rows.empty, BAR.w, BAR.h]} x={0} y={h - railH * 0.45} w={w} h={railH} opacity={a} />)
  items.push(<Type key="hd" text="TOP EARNERS" finish="fire" cap={hcap} x={w / 2} y={pad} align="center" track={0.12} opacity={a} />)

  const line = (key: string, n: string, name: string, score: number, y: number, mine: boolean) => {
    const finish = mine ? 'lamp' : 'fire'
    const color = mine ? undefined : DIM
    const o = a * (mine ? 1 : 0.88)
    const rankW = 34 * S
    const nx = pad + rankW
    const sx = w - pad
    const nm = clean(name).trim().slice(0, 14).trim() || 'GUEST'
    const sc = comma(score)
    items.push(<Type key={key + 'n'} text={n} finish={finish} cap={cap} x={pad + rankW - 12 * S} y={y} align="right" opacity={o} color={color} />)
    items.push(<Type key={key + 'm'} text={nm} finish={finish} cap={cap} x={nx} y={y} opacity={o} color={color} />)
    items.push(<Type key={key + 's'} text={sc} finish={finish} cap={cap} x={sx} y={y} align="right" opacity={o} color={color} />)
    // the leader dots between the name and the score
    const from = nx + measure(nm, cap) + 10 * S
    const to = sx - measure(sc, cap) - 10 * S
    const one = measure('.', cap, 0.25)
    const step = Math.max(1, measure('..', cap, 0.25) - one)
    const count = to - from > one ? Math.floor((to - from - one) / step) + 1 : 0
    if (count > 0) items.push(<Type key={key + 'd'} text={'.'.repeat(count)} finish={finish} cap={cap} x={to} y={y} align="right" track={0.25} opacity={o * 0.6} color={color} />)
  }

  let y = pad + hcap + 22 * S
  rows.forEach((r, i) => {
    line('l' + i, String(i + 1), r.name, r.score, y, mineShown && Board.rank === i + 1)
    y += lh
  })
  if (extra) line('me', String(Board.rank), 'YOUR BEST', Board.mine, y, true)

  return (
    <UiEntity key="boardPanel" uiTransform={{ positionType: 'absolute', position: { left, top }, width: w, height: h }}>
      {items}
    </UiEntity>
  )
}
