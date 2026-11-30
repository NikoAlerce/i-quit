// The fight's screen. Everything on it was rendered in Blender as real material (tools/ui2_art.py): his life is fire
// in a glass tube on blackened brass, your time is a sliver of a giant dial running from XI to XII, your hearts are
// the desk lamp's green glass with its light inside, and every word is cast in brass, or still forging-hot.
// src/ui/drive.ts reads `Fight` every frame and keeps the eased values; src/ui/hud.tsx draws them.
import ReactEcs, { ReactEcsRenderer } from '@dcl/sdk/react-ecs'
import { setupDrive } from './ui/drive'
import { Hud } from './ui/hud'
import { setupPreload } from './preload'

export function setupFightUi() {
  setupDrive()
  setupPreload()
  ReactEcsRenderer.setUiRenderer(() => <Hud />, { virtualWidth: 1920, virtualHeight: 1080 })
}
