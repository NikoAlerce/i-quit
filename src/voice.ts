// The Boss speaks: `say(id)` puts his line on screen as a subtitle (in the HUD's style, through `Fight.banner`) and
// plays assets/sounds/voice-<id>.ogg on a channel of its own (a blow's sound never cuts him off).
//
// VOICE is the one table to edit when recordings arrive: `file` says whether voice-<id>.ogg exists (true: play it),
// `secs` its length (measured from the file), `cue` the fight-*.ogg sound played instead while there is no file. A
// line never starts over another one still playing (it is skipped, subtitle and all, unless `force`); the fight never
// waits for a line. A file listed but missing from the scene is not played (the scene's contents are checked).
//
// 'named' shows the player's name in the subtitle; its recording only says "You are fired."
import { AudioSource, engine, Entity, executeTask, Transform } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { getSceneInformation } from '~system/Runtime'
import { DESK } from './office'
import { sfx, Sfx } from './fightFx'

export const VOICE = {
  // (the story is the Firm's: nobody leaves it. 'intro' ("...before midnight") no longer fits and is never played)
  nobody: { line: 'Nobody quits.', file: true, secs: 2.4 },
  firm: { line: 'Nobody leaves the Firm.', file: true, secs: 4.1 },
  // the player's own voice (plain, played the same way): said under the player's captions
  'you-raise': { line: 'Boss... I want a raise.', file: true, secs: 4.5, who: 'you' },
  'you-quit': { line: 'Then... I QUIT!', file: true, secs: 3.1, who: 'you' },
  'you-out': { line: "I'm out.", file: true, secs: 2.6, who: 'you' },
  quit: { line: 'You... QUIT?!', file: true, secs: 2.7 },
  laugh: { line: 'Mwahahaha!', file: true, secs: 7.0 },
  denied: { line: 'DENIED.', file: true, secs: 2.15 },
  backtowork: { line: 'Back to work.', file: true, secs: 2.15 },
  pay: { line: 'That comes out of your pay.', file: true, secs: 3.9 },
  deadline: { line: 'DEADLINE!', file: true, secs: 3.1 },
  paperwork: { line: 'Paperwork!', file: true, secs: 2.5 },
  fired: { line: "YOU'RE FIRED!", file: true, secs: 4.3 },
  smokebreak: { line: 'Smoke break.', file: true, secs: 3.3 },
  insolent: { line: 'Insolent intern!', file: true, secs: 3.2 },
  skull: { line: 'My skull!', file: true, secs: 3.7 },
  regret: { line: 'You will regret that.', file: true, secs: 3.5 },
  named: { line: '{name}, you are FIRED.', file: true, secs: 4.3 },
  midnight: { line: 'Welcome to the family... forever.', file: true, secs: 6.1 },
  death: { line: 'It was... just business...', file: true, secs: 5.6 },
  // not recorded yet and never called (they wait for their recordings): overtime, company, cleanout, wheeze, roar
  // not recorded yet: the subtitle, and the nearest fight cue
  overtime: { line: 'Overtime starts NOW.', file: false, secs: 2.5, cue: 'roar' },
  company: { line: 'I AM the Firm!', file: false, secs: 2.5, cue: 'roar' },
  cleanout: { line: 'Clean out your desk.', file: false, secs: 2.5, cue: 'laugh' },
  wheeze: { line: '', file: false, secs: 2, cue: 'smoke' },
  roar: { line: '', file: false, secs: 2, cue: 'roar' }
} as Record<string, { line: string; file: boolean; secs: number; cue?: Sfx; who?: 'him' | 'you' }>
export type VoiceId =
  | 'nobody' | 'firm' | 'you-raise' | 'you-quit' | 'you-out' | 'quit' | 'laugh' | 'denied' | 'backtowork' | 'pay' | 'deadline' | 'paperwork' | 'fired' | 'smokebreak' | 'insolent'
  | 'skull' | 'regret' | 'named' | 'overtime' | 'company' | 'cleanout' | 'midnight' | 'death' | 'wheeze' | 'roar'

/** where the subtitle goes (bossFight.ts hands over its banner) */
let show: (text: string, secs: number, who: 'him' | 'you') => void = () => {}
const files = new Set<string>()
let listed = false
let speaker: Entity | null = null
let busy = 0 // seconds until the line playing now ends
let clock = 0

export function setupVoice(banner: (text: string, secs: number, who: 'him' | 'you') => void): void {
  show = banner
  engine.addSystem((dt) => {
    clock += dt
    busy = Math.max(0, busy - dt)
  })
  executeTask(async () => {
    try {
      const info = await getSceneInformation({})
      for (const c of info.content) if (c.file.startsWith('assets/sounds/voice-')) files.add(c.file)
    } catch (e) {
      console.log('[voice] scene contents not readable: only lines listed in VOICE are played')
    }
    listed = true
  })
}

/** Is he still saying something? */
export const speaking = () => busy > 0

/** He says line `id` (`name` fills {name}). Skipped while another line plays, unless `force`. */
export function say(id: VoiceId, name = '', force = false): void {
  const v = VOICE[id]
  if (!v) return
  if (busy > 0 && !force) return
  busy = v.secs + 0.3
  const text = v.line.replace('{name}', name || 'YOU')
  if (text) show(text.toUpperCase(), Math.max(1.8, v.secs), v.who ?? 'him')
  console.log(`[voice] ${id}`)
  const file = `assets/sounds/voice-${id}.ogg`
  const has = v.file && (!listed || files.size === 0 || files.has(file))
  if (!has) {
    if (v.cue) sfx(v.cue, undefined, 0.9, 0.9)
    return
  }
  try {
    if (!speaker) {
      speaker = engine.addEntity()
      Transform.create(speaker, { position: Vector3.create(DESK.x, DESK.y + 12, DESK.z + 12) })
    }
    AudioSource.createOrReplace(speaker, { audioClipUrl: file, playing: true, loop: false, volume: 1, global: true })
  } catch (e) {
    console.log('[voice] could not play ' + id)
  }
}
