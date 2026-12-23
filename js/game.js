// Game rules. No DOM and no audio in here: everything interesting is emitted as an event.
import {
  MAP, W, H, PLAYER_START, HOUSE, BONUS_TILE, DIRS, DIR_LIST, HOME_DISTANCE,
  opposite, isOpen, inTunnel,
} from './maze.js';
import { makeJacket, CATALOG_SIZE } from './jackets.js';

export const BONUS_PACK = 6;
export const EXTRA_CARD_AT = 200;
const EPS = 1e-6;
// Alternating scatter / chase, in seconds, starting with scatter.
const MODE_TIMES = [6, 20, 6, 20, 4, 24, 4, Infinity];

export const SPIES = [
  { id: 'rouge', name: 'Agent Rouge', habit: 'follows you', coat: '#d3302f', corner: { x: W - 2, y: -1 }, home: null },
  { id: 'rosa', name: 'Agent Rosa', habit: 'cuts you off', coat: '#ef7fae', corner: { x: 1, y: -1 }, home: 10, after: 0 },
  { id: 'teal', name: 'Agent Teal', habit: 'flanks', coat: '#159aa8', corner: { x: W - 1, y: H }, home: 9, after: 18 },
  { id: 'amber', name: 'Agent Amber', habit: 'loses her nerve', coat: '#ea8414', corner: { x: 0, y: H }, home: 11, after: 40 },
];

export class Game {
  constructor({ emit = () => {}, random = Math.random } = {}) {
    this.emit = emit;
    this.random = random;
    this.state = 'title';
    this.newGame();
    this.state = 'title';
  }

  newGame() {
    this.truck = Math.floor(this.random() * CATALOG_SIZE);
    this.jackets = [];
    this.lives = 3;
    this.level = 1;
    this.extraGiven = false;
    this.wearing = { ...makeJacket(this.truck++), own: true };
    this.stockLevel();
    this.placeEveryone();
    this.setState('ready', 4.1);
    this.emit('ready', { first: true });
  }

  get count() { return this.jackets.length; }

  /** Everything he has bought except the one on his back. */
  get cart() { return this.jackets.slice(0, -1); }

  stockLevel() {
    this.pellets = new Map();
    MAP.forEach((row, y) => [...row].forEach((c, x) => {
      if (c === '.') this.pellets.set(`${x},${y}`, { x, y, jacket: makeJacket(this.truck++) });
      if (c === 'o') this.pellets.set(`${x},${y}`, { x, y, combo: true });
    }));
    this.stocked = this.pellets.size;
    this.taken = 0;
    this.bonus = null;
    this.bonusAt = [50, 110];
    this.emit('stock');
  }

  placeEveryone() {
    this.player = { ...PLAYER_START, dir: DIRS.left, want: DIRS.left, moving: false };
    this.spies = SPIES.map((s) => ({
      ...s,
      x: s.home ?? HOUSE.x,
      y: s.home ? HOUSE.y : HOUSE.exitY,
      dir: s.home ? DIRS.up : DIRS.left,
      state: s.home ? 'house' : 'roam',
      scared: false,
      wait: 0,
    }));
    this.modeIndex = 0;
    this.modeTime = MODE_TIMES[0];
    this.fright = 0;
    this.chain = 0;
    this.sinceTaken = 0;
    this.takenThisLife = 0;
    this.popups = [];
  }

  setState(state, time = Infinity) {
    this.state = state;
    this.stateTime = time;
    this.stateAge = 0;
  }

  get scattering() { return this.modeIndex % 2 === 0; }
  get frightLength() { return Math.max(1.8, 6.6 - this.level * 0.6); }
  get playerSpeed() { return Math.min(7.5, 6.5 + this.level * 0.12) * (this.fright > 0 ? 1.08 : 1); }
  get spyBase() { return Math.min(7.6, 5.7 + this.level * 0.25); }

  spySpeed(s) {
    if (s.state === 'caught') return 13;
    if (s.state !== 'roam') return 3;
    if (inTunnel(s.x, s.y)) return this.spyBase * 0.55;
    if (s.scared) return this.spyBase * 0.58;
    // Rouge gets impatient when the racks are nearly empty.
    if (s.id === 'rouge' && this.pellets.size < this.stocked * 0.2) return this.spyBase * 1.07;
    return this.spyBase;
  }

  steer(dir) { this.player.want = dir; }

  update(dt) {
    this.stateAge += dt;
    this.stateTime -= dt;
    this.popups = this.popups.filter((p) => (p.life -= dt) > 0);
    if (this.state === 'play') return this.play(dt);
    if (this.stateTime > 0) return undefined;

    if (this.state === 'ready') {
      this.setState('play');
      this.emit('play');
    } else if (this.state === 'rammed') {
      this.setState('play');
    } else if (this.state === 'dying') {
      this.lives -= 1;
      if (this.lives <= 0) {
        this.setState('over');
        this.emit('over');
      } else {
        this.placeEveryone();
        this.setState('ready', 1.8);
        this.emit('ready', { first: false });
      }
    } else if (this.state === 'cleared') {
      this.level += 1;
      this.stockLevel();
      this.placeEveryone();
      this.setState('ready', 2);
      this.emit('ready', { first: false });
    }
    return undefined;
  }

  play(dt) {
    if (this.fright > 0) {
      this.fright -= dt;
      if (this.fright <= 0) {
        this.fright = 0;
        this.spies.forEach((s) => { s.scared = false; });
      }
    } else {
      this.modeTime -= dt;
      if (this.modeTime <= 0) {
        this.modeIndex += 1;
        this.modeTime = MODE_TIMES[this.modeIndex];
        this.spies.forEach((s) => { if (s.state === 'roam') s.dir = opposite(s.dir); });
      }
    }

    this.movePlayer(dt);
    this.collect();
    if (this.state !== 'play') return;
    this.sinceTaken += dt;
    this.spies.forEach((s) => this.moveSpy(s, dt));
    this.checkBumps();

    if (this.bonus && (this.bonus.life -= dt) <= 0) this.bonus = null;
  }

  /** Slide along the grid, asking `choose` for a direction at every tile centre. */
  travel(e, dist, choose) {
    let guard = 0;
    while (dist > EPS && guard++ < 20) {
      const cx = Math.round(e.x);
      const cy = Math.round(e.y);
      let next = 1;
      if (Math.abs(e.x - cx) < EPS && Math.abs(e.y - cy) < EPS) {
        e.x = cx;
        e.y = cy;
        const dir = choose(cx, cy);
        if (!dir) return false;
        e.dir = dir;
        if (cx === -1 && dir === DIRS.left) e.x = W;
        else if (cx === W && dir === DIRS.right) e.x = -1;
      } else {
        const off = (e.x - cx) * e.dir.x + (e.y - cy) * e.dir.y;
        next = off < 0 ? -off : 1 - off;
      }
      const m = Math.min(next, dist);
      e.x += e.dir.x * m;
      e.y += e.dir.y * m;
      dist -= m;
    }
    return true;
  }

  movePlayer(dt) {
    const p = this.player;
    if (p.want === opposite(p.dir)) {
      const [cx, cy] = [Math.round(p.x), Math.round(p.y)];
      const centred = Math.abs(p.x - cx) < EPS && Math.abs(p.y - cy) < EPS;
      if (!centred) p.dir = p.want;
    }
    p.moving = this.travel(p, this.playerSpeed * dt, (x, y) => {
      if (isOpen(x + p.want.x, y + p.want.y)) return p.want;
      if (isOpen(x + p.dir.x, y + p.dir.y)) return p.dir;
      return null;
    });
  }

  collect() {
    const p = this.player;
    // The cart reaches things slightly before he does.
    const key = `${Math.round(p.x + p.dir.x * 0.25)},${Math.round(p.y + p.dir.y * 0.25)}`;
    const item = this.pellets.get(key);
    if (item) {
      this.pellets.delete(key);
      this.taken += 1;
      this.takenThisLife += 1;
      this.sinceTaken = 0;
      if (item.combo) this.eatCombo();
      else this.buy([item.jacket], 'jacket');
      if (this.bonusAt.length && this.taken >= this.bonusAt[0]) {
        this.bonusAt.shift();
        this.bonus = { ...BONUS_TILE, life: 10 };
        this.emit('bonusReady');
      }
      if (this.pellets.size === 0) {
        this.setState('cleared', 2.4);
        this.emit('cleared');
      }
    }
    if (this.bonus && Math.hypot(p.x - this.bonus.x, p.y - this.bonus.y) < 0.6) {
      this.popups.push({ ...BONUS_TILE, text: `+${BONUS_PACK}`, life: 1.2 });
      this.bonus = null;
      this.buy(this.unload(BONUS_PACK), 'bonus');
    }
  }

  unload(n) { return Array.from({ length: n }, () => makeJacket(this.truck++)); }

  buy(list, event) {
    this.jackets.push(...list);
    this.wearing = this.jackets.at(-1);
    this.emit(event, { jacket: this.wearing });
    if (!this.extraGiven && this.count >= EXTRA_CARD_AT) {
      this.extraGiven = true;
      this.lives += 1;
      this.emit('extra');
    }
  }

  eatCombo() {
    this.fright = this.frightLength;
    this.chain = 0;
    this.spies.forEach((s) => {
      if (s.state === 'caught' || s.state === 'enter') return;
      s.scared = true;
      if (s.state === 'roam') s.dir = opposite(s.dir);
    });
    this.emit('combo');
  }

  target(s) {
    if (this.scattering) return s.corner;
    const p = this.player;
    const [px, py] = [Math.round(p.x), Math.round(p.y)];
    if (s.id === 'rosa') return { x: px + p.dir.x * 4, y: py + p.dir.y * 4 };
    if (s.id === 'teal') {
      const r = this.spies[0];
      return { x: 2 * (px + p.dir.x * 2) - Math.round(r.x), y: 2 * (py + p.dir.y * 2) - Math.round(r.y) };
    }
    if (s.id === 'amber' && Math.hypot(s.x - px, s.y - py) < 6) return s.corner;
    return { x: px, y: py };
  }

  chooseTurn(s, x, y) {
    let options = DIR_LIST.filter((d) => isOpen(x + d.x, y + d.y));
    if (s.state === 'caught') {
      const far = (d) => {
        const nx = x + d.x;
        return HOME_DISTANCE.get(`${nx},${y + d.y}`) ?? Infinity;
      };
      return options.sort((a, b) => far(a) - far(b))[0];
    }
    const back = opposite(s.dir);
    if (options.length > 1) options = options.filter((d) => d !== back);
    if (s.scared) return options[Math.floor(this.random() * options.length)];
    const t = this.target(s);
    const gap = (d) => (x + d.x - t.x) ** 2 + (y + d.y - t.y) ** 2;
    return options.reduce((best, d) => (gap(d) < gap(best) ? d : best));
  }

  moveSpy(s, dt) {
    const step = this.spySpeed(s) * dt;
    const toward = (axis, goal) => {
      const d = goal - s[axis];
      s[axis] += Math.sign(d) * Math.min(Math.abs(d), step);
      return Math.abs(goal - s[axis]) < EPS;
    };

    if (s.state === 'house') {
      s.wait += dt;
      s.y = HOUSE.y + Math.sin(s.wait * 6) * 0.12;
      const due = this.takenThisLife >= s.after || this.sinceTaken > 4 || s.wait > 9 + s.after / 5;
      if (due && s.wait > 0.8) s.state = 'leave';
    } else if (s.state === 'leave') {
      if (toward('x', HOUSE.x)) {
        s.dir = DIRS.up;
        if (toward('y', HOUSE.exitY)) {
          s.state = 'roam';
          s.dir = this.random() < 0.5 ? DIRS.left : DIRS.right;
        }
      } else s.dir = s.x < HOUSE.x ? DIRS.right : DIRS.left;
    } else if (s.state === 'enter') {
      s.dir = DIRS.down;
      if (toward('y', HOUSE.y)) s.state = 'leave';
    } else {
      this.travel(s, step, (x, y) => {
        if (s.state === 'caught' && x === HOUSE.x && y === HOUSE.exitY) {
          s.state = 'enter';
          return null;
        }
        return this.chooseTurn(s, x, y);
      });
    }
  }

  checkBumps() {
    const p = this.player;
    for (const s of this.spies) {
      if (s.state !== 'roam' || Math.hypot(s.x - p.x, s.y - p.y) > 0.65) continue;
      if (s.scared) {
        s.scared = false;
        s.state = 'caught';
        this.chain += 1;
        const haul = this.chain * 2;
        this.popups.push({ x: s.x, y: s.y, text: `+${haul}`, life: 1.2 });
        this.setState('rammed', 0.5);
        this.buy(this.unload(haul), 'rammed');
      } else {
        this.setState('dying', 2.5);
        this.emit('captured', { by: s });
      }
      return;
    }
  }
}
