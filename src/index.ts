import { setupOffice } from './office'
import { setupBossFight } from './bossFight'
import { setupFightUi } from './fightUi'
import { setupMusic } from './music'
import './payday'

// The Boss's office (the giant desk, the lamp, the Boss behind it), the fight against him (one fight shared by
// everyone in the scene, src/fightNet.ts), its interface and its music.
export function main() {
  setupOffice()
  setupBossFight()
  setupFightUi()
  setupMusic()
}
