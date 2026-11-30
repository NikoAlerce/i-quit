// The loose pictures, fetched in good time and asked for again when a fetch fails.
//
// On the published World the content gateway sometimes fails a picture's fetch (seen: a burst of code 525 errors as
// the scene loaded, then a lobby with no title and white blocks for a minute). We cannot fix the gateway; what the
// scene can do cheaply:
//  - not ask for everything in the first frame: the lobby's own pictures (the cast type, the smoke, the letterbox and
//    the sigils) are asked for by the title as it shows; the fight's (your hearts, the clock, the hurt overlays, the
//    held cigar's heats, the effects' pictures) are asked for here, one every quarter of a second from the second
//    second on, all well before the fight needs them (the lobby and the 22 s opening come first);
//  - watch every one (AssetLoad reports each path's state) and, if one fails or never finishes, ask for it again a
//    few seconds later, up to TRIES times;
//  - when one of the interface's that had failed loads after all, `Preload.epoch` goes up: the interface is drawn again from scratch
//    (src/ui/hud.tsx keys its root by it), so pictures it had already failed to draw are asked for anew.
// Whether the Explorer really fetches again after a failure (rather than keeping the failure) could not be proved here:
// a 525 cannot be made to happen in a local preview.
import { AssetLoad, assetLoadLoadingStateSystem, engine, Entity, LoadingState } from '@dcl/sdk/ecs'

/** the lobby's own (the title shows them in the first frame; here they are only watched, and asked again on a failure) */
const LOBBY = ['assets/ui/type-fire.png', 'assets/ui/type-lamp.png', 'assets/ui/type-hot.png', 'assets/ui/smoke-wide.png', 'assets/ui/bar.png', 'assets/ui/sigils.png']
/** what the fight shows later, asked for one at a time */
const LATER = [
  'assets/ui/hearts.png', 'assets/ui/clock.png', 'assets/ui/hurt-burn.png', 'assets/ui/hurt-burn-side.png', 'assets/ui/hurt-soot.png', 'assets/ui/hurt-veins.png',
  'assets/textures/cigar-held-1.png', 'assets/textures/cigar-held-2.png',
  // (the payday's banknotes, heaps and coins: in the World a heap whose picture had failed to load drew as a blank sheet)
  'assets/textures/bill-pile.png', 'assets/textures/bundle-edge.png', 'assets/textures/bill.png', 'assets/textures/bill-p1.png', 'assets/textures/bill-p2.png', 'assets/textures/coin.png',
  ...['beam', 'closer', 'coal', 'coalcold', 'crack', 'cracklight', 'curtain', 'doorlight', 'firering', 'flamejet', 'flamewhite', 'flow', 'flowcore', 'glow', 'groove', 'impact', 'lane', 'pool', 'scorch', 'shock', 'skullcrack', 'slit', 'smoke', 'smokepuff', 'spark', 'splinter', 'streak', 'warn'].map((n) => `assets/textures/fx-${n}.png`)
]
const FIRST = 2
const EVERY = 0.25
const TRIES = 5
/** a fetch still unfinished after this long is asked for again */
const STALE = 25

type Item = { path: string; at: number; e: Entity | null; since: number; tries: number; failed: boolean; done: boolean }

export const Preload = {
  /** goes up each time a picture that had failed loads after all (the interface redraws itself) */
  epoch: 0
}

export function setupPreload(): void {
  const items: Item[] = []
  LOBBY.forEach((path) => items.push({ path, at: 0.5, e: null, since: 0, tries: 0, failed: false, done: false }))
  LATER.forEach((path, i) => items.push({ path, at: FIRST + i * EVERY, e: null, since: 0, tries: 0, failed: false, done: false }))
  let t = 0
  const ask = (it: Item) => {
    if (it.e) {
      assetLoadLoadingStateSystem.removeAssetLoadLoadingStateEntity(it.e)
      engine.removeEntity(it.e)
    }
    const e = engine.addEntity()
    it.e = e
    it.since = t
    it.tries += 1
    AssetLoad.create(e, { assets: [it.path] })
    assetLoadLoadingStateSystem.registerAssetLoadLoadingStateEntity(e, (s) => {
      if (it.e !== e || it.done) return
      if (s.currentState === LoadingState.FINISHED) {
        it.done = true
        if (it.failed && it.path.startsWith('assets/ui/')) {
          Preload.epoch += 1
          console.log(`[preload] ${it.path} loaded on try ${it.tries}: the interface is drawn again`)
        }
      } else if (s.currentState === LoadingState.FINISHED_WITH_ERROR) {
        it.failed = true
        console.log(`[preload] ${it.path} failed (try ${it.tries})${it.tries < TRIES ? ', asking again soon' : ', giving up'}`)
        if (it.tries < TRIES) it.at = t + 3 * it.tries
        else it.done = true
      } else if (s.currentState === LoadingState.NOT_FOUND) {
        it.done = true
        console.log(`[preload] ${it.path} is not in the scene`)
      }
    })
  }
  engine.addSystem((dt) => {
    t += dt
    for (const it of items) {
      if (it.done) continue
      // its turn (one new request per frame at most, the rest wait for the next)
      if (it.at >= 0 && t >= it.at && (!it.e || it.failed)) {
        it.at = -1
        ask(it)
        return
      }
      if (it.e && it.at < 0 && t - it.since > STALE && it.tries < TRIES) {
        it.failed = true
        console.log(`[preload] ${it.path} still loading after ${STALE} s, asking again`)
        it.at = t
      }
    }
  })
}
