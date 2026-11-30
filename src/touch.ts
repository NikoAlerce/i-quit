// Taps on the screen itself, for the phone.
//
// On a phone there is no mouse: a tap on the 3D view may or may not reach the scene as a pointer click, and the
// pointer button of the touch controls always does. So where the night waits for "a click anywhere" (the lobby, the
// opening, the throw of the cold stub) the interface also lays a see-through layer over the screen that counts taps
// (src/ui/hud.tsx, only on a phone, and never over the joystick or the round buttons while you can walk). The fight
// asks `tapped()`: was the screen tapped since the last frame?
import { engine } from '@dcl/sdk/ecs'

let taps = 0
let seen = 0
let now = false

/** the interface's layer was tapped */
export function uiTap(): void {
  taps += 1
}

/** a tap on the screen this frame */
export const tapped = (): boolean => now

export function setupTouch(): void {
  engine.addSystem(() => {
    now = taps !== seen
    seen = taps
  })
}
