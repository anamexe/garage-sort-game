import Phaser from 'phaser';
import { Board, CAPACITY, applyMove, canMove, createLevel, difficulty, isComplete, isSolved } from './logic';
import { initAds, showInterstitial, showRewarded } from './ads';
import { load, loadJSON, save, saveJSON } from './storage';
import { sounds } from './sound';

// Picture names in public/assets, in the order levels introduce them.
const DISHES = ['gear', 'piston', 'plug', 'bolt', 'disc', 'filter', 'spring'];

interface SavedGame {
  level: number;
  board: Board;
  movesLeft: number;
  undosLeft: number;
  history: Board[];
}

export const ZOOM = 3;        // draw at 3x so pictures stay sharp on phones
const POT_SCALE = 0.86;

export class GameScene extends Phaser.Scene {
  private level = Math.max(1, load('level', 1));
  private history: Board[] = [];
  private undosLeft = 3;
  private soundOn = load('sound', 1) === 1;
  private moving = false;
  private board: Board = [];
  private movesLeft = 0;
  private selected: number | null = null;
  private adBusy = false;

  constructor() { super('game'); }

  preload() {
    const picture = (name: string, width: number, height: number) =>
      this.load.svg(name, `assets/${name}.svg`, { width: width * ZOOM, height: height * ZOOM });
    picture('background', 360, 640);
    picture('bin', 100, 220);
    DISHES.forEach((name) => picture(name, 66, 48));
  }

  create() {
    this.cameras.main.setZoom(ZOOM).centerOn(180, 320);
    void initAds();
    if (!this.restore()) this.startLevel();
  }

  /** Remembers exactly where the player is, so the game reopens right there. */
  private persist() {
    save('level', this.level);
    const game: SavedGame = {
      level: this.level,
      board: this.board,
      movesLeft: this.movesLeft,
      undosLeft: this.undosLeft,
      history: this.history.slice(-60),
    };
    saveJSON('state', game);
  }

  /** Brings back the saved game. Returns false if there is none, or it looks damaged. */
  private restore(): boolean {
    const saved = loadJSON<SavedGame>('state');
    if (!saved || !Number.isInteger(saved.level) || saved.level < 1) return false;
    const { types, empties } = difficulty(saved.level);
    const valid = (board: unknown): board is Board =>
      Array.isArray(board) &&
      board.length === types + empties &&
      board.every((box) => Array.isArray(box) && box.length <= CAPACITY &&
        box.every((part) => Number.isInteger(part) && part >= 0 && part < types)) &&
      Array.from({ length: types }, (_, kind) =>
        (board as Board).flat().filter((part) => part === kind).length).every((n) => n === CAPACITY);

    if (!valid(saved.board)) return false;
    if (!Number.isInteger(saved.movesLeft) || saved.movesLeft < 0) return false;
    if (!Number.isInteger(saved.undosLeft) || saved.undosLeft < 0 || saved.undosLeft > 3) return false;
    if (!Array.isArray(saved.history) || !saved.history.every(valid)) return false;

    this.level = saved.level;
    this.board = saved.board;
    this.movesLeft = saved.movesLeft;
    this.undosLeft = saved.undosLeft;
    this.history = saved.history;
    this.selected = null;
    this.moving = false;
    this.draw();
    return true;
  }

  private async nextLevel() {
    if (this.adBusy) return;
    this.adBusy = true;
    if (this.level >= 2) await showInterstitial(); // an ad after Next level, from level 2 onwards
    this.level++;
    this.startLevel();
    this.adBusy = false;
  }

  /** Out of Undos: a rewarded ad gives 3 more. This can be done as often as the player likes. */
  private async watchAdForUndos() {
    if (this.adBusy || this.moving) return;
    this.adBusy = true;
    if (await showRewarded()) {
      this.undosLeft += 3;
      this.persist();
      this.draw();
    }
    this.adBusy = false;
  }

  private async watchAdForMoves() {
    if (this.adBusy) return;
    this.adBusy = true;
    if (await showRewarded()) {
      this.movesLeft += 5;
      this.persist();
      this.draw();
    }
    this.adBusy = false;
  }

  private startLevel() {
    const { board, moveLimit } = createLevel(this.level);
    this.board = board;
    this.movesLeft = moveLimit;
    this.selected = null;
    this.history = [];
    this.undosLeft = 3;
    this.moving = false;
    this.persist();
    this.draw();
  }

  private play(name: keyof typeof sounds) {
    if (this.soundOn) sounds[name]();
  }

  private restart() {
    if (this.adBusy || this.moving) return;
    this.play('restart');
    this.startLevel();
  }

  private undo() {
    if (this.adBusy || this.moving) return;
    if (!this.undosLeft || !this.history.length) {
      this.play('wrong'); // nothing to undo
      return;
    }
    this.board = this.history.pop()!;
    this.undosLeft--;
    this.movesLeft++;
    this.selected = null;
    this.play('undo');
    this.persist();
    this.draw();
  }

  private tap(index: number) {
    if (this.adBusy || this.moving || isSolved(this.board) || this.movesLeft === 0) return;
    const from = this.selected;
    if (from === null) {
      if (this.board[index].length && !isComplete(this.board[index])) {
        this.selected = index;
        this.play('pick');
        this.draw();
      }
      return;
    }
    this.selected = null;
    if (!canMove(this.board, from, index)) {
      if (from !== index) this.play('wrong');
      this.draw();
      return;
    }
    this.slide(from, index);
  }

  /** Flies the top item to the new box, then updates the board. */
  private slide(from: number, to: number) {
    this.moving = true;
    const dish = this.board[from][this.board[from].length - 1];
    const start = this.slot(from, this.board[from].length - 1);
    const end = this.slot(to, this.board[to].length);
    this.draw(from); // draw without the moving item
    const item = this.food(start.x, start.y, dish).setDepth(1);
    this.tweens.add({ targets: item, x: end.x, duration: 220, ease: 'Sine.easeInOut' });
    this.tweens.add({
      targets: item, y: Math.min(start.y, end.y) - 60, duration: 110, ease: 'Sine.easeOut',
      onComplete: () => this.tweens.add({
        targets: item, y: end.y, duration: 110, ease: 'Sine.easeIn',
        onComplete: () => this.finishMove(from, to),
      }),
    });
  }

  private finishMove(from: number, to: number) {
    this.history = [...this.history, this.board].slice(-60); // enough for a whole level
    this.board = applyMove(this.board, [from, to]);
    this.movesLeft--;
    this.moving = false;
    if (isSolved(this.board)) {
      this.play('win');
    } else {
      this.play(isComplete(this.board[to]) ? 'packed' : 'drop');
    }
    this.persist(); // saved at once, even if the app is closed now
    this.draw();
  }

  private boxPosition(index: number) {
    const columns = 4;
    const inRow = Math.min(columns, this.board.length - Math.floor(index / columns) * columns);
    return {
      x: 180 + ((index % columns) - (inRow - 1) / 2) * 86,
      y: 312 + Math.floor(index / columns) * 184,
    };
  }

  private slot(box: number, height: number) {
    const { x, y } = this.boxPosition(box);
    return { x, y: y + (72 - height * 45) * POT_SCALE };
  }

  private food(x: number, y: number, dish: number) {
    return this.add.image(x, y, DISHES[dish]).setScale(POT_SCALE / ZOOM);
  }

  // Redraws everything. `hideTopOf` leaves out the item that is being animated.
  private draw(hideTopOf: number | null = null) {
    this.tweens.killAll();
    this.children.removeAll(true);
    this.add.image(180, 320, 'background').setScale(1 / ZOOM);

    this.button(`Level ${this.level}`, () => {}, 40, 70, 0x1f272c, '#ffc400', 96, 14, 0xffc400);
    this.button(`Moves left: ${this.movesLeft}`, () => {}, 40, 283, 0x1f272c, '#ffc400', 134, 14, 0xffc400);
    this.label(180, 92, 'MISTRY GARAGE', 23, '#161616');
    this.button(this.soundOn ? 'Sound on' : 'Sound off', () => {
      this.soundOn = !this.soundOn;
      save('sound', this.soundOn ? 1 : 0);
      if (!this.moving) this.draw();
    }, 164, 180, 0x1f272c, '#cfd8de', 100, 12, 0x6d7b86);

    this.board.forEach((box, i) => {
      const { x, y } = this.boxPosition(i);
      const done = isComplete(box);
      if (done || this.selected === i) {
        this.add.ellipse(x, y, 88, 188, done ? 0x62f08a : 0xffc400, 0.3);
      }
      this.add.image(x, y, 'bin').setScale(POT_SCALE / ZOOM);
      this.add.zone(x, y, 84, 178).setInteractive().on('pointerdown', () => this.tap(i));

      const shown = hideTopOf === i ? box.slice(0, -1) : box;
      shown.forEach((dish, height) => {
        const lift = this.selected === i && height === box.length - 1 ? 16 : 0;
        this.food(x, this.slot(i, height).y - lift, dish);
      });
      if (done) this.label(x, y - 96, 'Done!', 13, '#b9ffc9');
    });

    if (isSolved(this.board)) {
      this.button('Job done! Next level', () => void this.nextLevel(), 614, 180, 0xffc400, '#161616', 260);
    } else if (this.movesLeft === 0) {
      this.button('Watch ad: +5 moves', () => void this.watchAdForMoves(), 614, 108, 0xffc400, '#161616', 190, 14);
      this.button('Retry', () => this.restart(), 614, 280, 0xff7a1a, '#161616');
    } else {
      if (this.undosLeft > 0) {
        this.button(`Undo (${this.undosLeft})`, () => this.undo(), 614, 105, 0xffc400, '#161616');
      } else {
        this.button('Watch ad: +3 Undo', () => void this.watchAdForUndos(), 614, 100, 0xffc400, '#161616', 150, 13);
      }
      this.button('Restart', () => this.restart(), 614, 255, 0xff7a1a, '#161616');
    }
  }

  private panel(x: number, y: number, width: number, height: number, fill: number, edge: number, radius: number) {
    const art = this.add.graphics();
    art.fillStyle(0x000000, 0.3).fillRoundedRect(x - width / 2, y - height / 2 + 3, width, height, radius);
    art.fillStyle(fill).fillRoundedRect(x - width / 2, y - height / 2, width, height, radius);
    art.lineStyle(2.5, edge).strokeRoundedRect(x - width / 2, y - height / 2, width, height, radius);
  }

  private label(x: number, y: number, text: string, size: number, color = '#ffc400') {
    return this.add.text(x, y, text, { fontFamily: 'sans-serif', fontSize: `${size}px`, fontStyle: 'bold', color })
      .setResolution(ZOOM)
      .setOrigin(0.5);
  }

  private button(text: string, onTap: () => void, y: number, x: number, fill: number,
                 color = '#161616', width = 125, size = 16, edge = 0x2b3238) {
    this.panel(x, y, width, 36, fill, edge, 18);
    this.label(x, y, text, size, color);
    this.add.zone(x, y, width, 40).setInteractive().on('pointerdown', onTap);
  }
}
