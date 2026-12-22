import Phaser from 'phaser';
import { GameScene, ZOOM } from './GameScene';

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 360 * ZOOM,
  height: 640 * ZOOM,
  backgroundColor: '#1f272c',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [GameScene],
});
