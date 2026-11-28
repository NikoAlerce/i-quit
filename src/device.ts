// Which device is this: a computer or a phone.
//
// The same scene runs on the desktop client and on the mobile app, and the phone has its own, much smaller limits (a
// flat 1.0 M triangles, 2,400 drawn pieces, 8 particle emitters, 8 lights for the whole scene, whatever its size) and
// its own controls (a joystick and round buttons at the bottom right instead of a mouse and keys). Everything that has
// to behave differently asks here (budget.ts: emitters and lights).
//
// The client answers a moment after the scene starts. Until it does the scene is LEAN, as on a phone: a phone must never
// be handed more than it may hold, not even for a second, and a computer only waits that moment for the far scenery.
import { engine } from '@dcl/sdk/ecs'
import { getPlatform } from '@dcl/sdk/platform'

export const Device = {
  /** the mobile app (or a computer told to behave like one, from the test panel) */
  mobile: false,
  /** the client has said what it is */
  known: false,
  /** test only: behave like a phone on this computer */
  force: false
}

/** Inside the phone's budgets: on a phone, and until the client has said what it is. */
export const lean = (): boolean => Device.mobile || !Device.known

const listeners: (() => void)[] = []
/** Called when it becomes known (or changes, with the test switch) whether this is a phone. */
export function onDevice(fn: () => void): void {
  listeners.push(fn)
}

/** Test switch: behave like a phone / like a computer. */
export function forceMobile(on: boolean): void {
  Device.force = on
}

export function setupDevice(): void {
  let waited = 0
  engine.addSystem((dt) => {
    const p = getPlatform()
    waited += dt
    // a client that never answers is an old desktop one (the mobile app has always answered)
    const known = p !== null || Device.force || waited > 6
    const mobile = Device.force || p === 'mobile'
    if (known === Device.known && mobile === Device.mobile) return
    Device.known = known
    Device.mobile = mobile
    for (const fn of listeners) fn()
  })
}
