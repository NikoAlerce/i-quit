// The player's two volume controls (the HUD's MUSIC and SOUND, src/ui/hud.tsx): a master level for the music
// (src/music.ts) and one for everything else, effects and voices (src/fightFx.ts, src/voice.ts, src/payday.ts).
// Each click or tap steps it 100% -> 50% -> off -> 100%; kept for the session.

export const Volume = { music: 1, sound: 1 }
const STEPS = [1, 0.5, 0]
let clickedAt = -1
/** when the controls were last clicked (ms): src/bossFight.ts does not take that press as a click on the screen */
export const volumeClickAt = () => clickedAt
export function cycleVolume(k: 'music' | 'sound'): void {
  clickedAt = Date.now()
  const i = STEPS.indexOf(Volume[k])
  Volume[k] = STEPS[(i + 1) % STEPS.length]
}
