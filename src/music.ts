// The fight's music: Mussorgsky's "Night on Bald Mountain" (a public-domain orchestral recording; see CREDITS.md), cut
// into three stretches by tools/make_music.sh. Which one plays follows the fight: the quiet close of the piece while he
// types and after he falls, its opening for the first phase, its fiercest stretch once he has raged. One fades into
// the next; nothing here changes the fight.
import { AudioSource, engine, Entity, Transform } from '@dcl/sdk/ecs'
import { DESK } from './office'
import { Fight } from './bossFight'
import { Volume } from './volume'

type Track = 'calm' | 'fight' | 'rage'
const LEVEL: Record<Track, number> = { calm: 0.5, fight: 0.62, rage: 0.7 }
const FADE = 1.6 // seconds from one stretch to the next

const players = {} as Record<Track, Entity>
const volume: Record<Track, number> = { calm: 0, fight: 0, rage: 0 }
let playing: Track | '' = ''
/** a short duck of the music (a pound landing, a stomp, being hurt): to 45% for 0.35 s, eased back */
let duckLeft = 0
let duckK = 1
let masterSeen = 1
export function duckMusic(secs = 0.35): void {
  duckLeft = Math.max(duckLeft, secs)
}

function wanted(): Track | '' {
  const s = Fight.state as string
  if (s === 'dying' || Fight.crawl > 0) return '' // silence in the last blow's crawl and under his last words
  if (s === 'wait' || s === 'won') return 'calm'
  return Fight.phase >= 2 ? 'rage' : 'fight'
}

export function setupMusic(): void {
  for (const k of ['calm', 'fight', 'rage'] as Track[]) {
    const e = engine.addEntity()
    Transform.create(e, { position: DESK })
    AudioSource.create(e, { audioClipUrl: `assets/sounds/music-${k}.ogg`, playing: false, loop: true, volume: 0, global: true })
    players[k] = e
  }
  engine.addSystem((dt) => {
    const wasDucked = duckLeft > 0
    duckLeft = Math.max(0, duckLeft - dt)
    // (and the player's MUSIC level, src/volume.ts)
    duckK = (duckLeft > 0 ? 0.45 + 0.55 * Math.max(0, 1 - duckLeft / 0.35) ** 2 : 1) * Volume.music
    const masterMoved = Volume.music !== masterSeen
    masterSeen = Volume.music
    if (duckLeft > 0 || wasDucked || masterMoved) for (const k of ['calm', 'fight', 'rage'] as Track[]) {
      if (players[k] && volume[k] > 0) AudioSource.getMutable(players[k]).volume = volume[k] * duckK
    }
    const want = wanted()
    if (want !== playing) {
      // a stretch starts from its beginning each time it comes in
      if (want) AudioSource.playSound(players[want], `assets/sounds/music-${want}.ogg`, true)
      playing = want
    }
    for (const k of ['calm', 'fight', 'rage'] as Track[]) {
      const target = k === playing ? LEVEL[k] : 0
      const v = volume[k]
      if (v === target) continue
      const step = (LEVEL[k] / FADE) * dt
      const next = v < target ? Math.min(target, v + step) : Math.max(target, v - step)
      volume[k] = next
      const a = AudioSource.getMutable(players[k])
      a.volume = next * duckK
      a.loop = true
      a.global = true
      if (next === 0 && k !== playing) a.playing = false
    }
  })
}
