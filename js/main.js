import { DIRS } from './maze.js';
import { drawJacket } from './jackets.js';
import { Game, SPIES } from './game.js';
import { Renderer, drawSpy } from './render.js';
import { Renderer3D } from './render3d.js';
import { Sound } from './audio.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(key, fallback) { try { return localStorage.getItem(`leather-run:${key}`) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(`leather-run:${key}`, value); } catch { /* private browsing */ } },
};
const money = (n) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const sound = new Sound();
const flat = new Renderer($('board'));
let deep = null;
let view = '2d';
let paused = false;
let caughtBy = null;
let dirty = true;
let best = Number(store.get('best', 0)) || 0;

const game = new Game({ emit: onEvent });

// ---- events from the rules -------------------------------------------------

function onEvent(name, data) {
  switch (name) {
    case 'ready': if (data.first) sound.play('opening'); break;
    case 'jacket': sound.jacket(); break;
    case 'combo': sound.jacket(); break;
    case 'rammed': case 'bonus': case 'extra': case 'cleared': sound.play(name); break;
    case 'captured':
      caughtBy = data.by;
      sound.play('captured', 0.4);
      break;
    case 'over': showReceipt(); break;
    default: break;
  }
  dirty = true;
}

function refreshPanels() {
  dirty = false;
  const j = game.wearing;
  best = Math.max(best, game.count);
  $('count').textContent = game.count;
  $('best').textContent = best;
  $('level').textContent = game.level;
  $('cards').innerHTML = '<i></i>'.repeat(game.lives);
  $('cards').setAttribute('aria-label', `${game.lives} membership cards left`);
  $('sku').textContent = j.own ? 'His own' : `Item ${j.sku}`;
  $('jacket-name').textContent = j.name;
  $('jacket-fine').textContent = j.fine;
  $('price').textContent = j.own ? 'Paid' : money(j.price);
  const c = $('portrait').getContext('2d');
  c.clearRect(0, 0, 360, 330);
  drawJacket(c, j, 180, 168, 330);

  $('cart-count').textContent = game.cart.length;
  const recent = game.cart.slice(-20).reverse();
  $('cart').replaceChildren(...recent.map((item) => {
    const li = document.createElement('li');
    const cv = Object.assign(document.createElement('canvas'), { width: 80, height: 76 });
    drawJacket(cv.getContext('2d'), item, 40, 39, 74);
    li.title = `${item.name}, ${item.fine}`;
    li.append(cv);
    return li;
  }));
}

function verdict(n) {
  if (n === 0) return 'Left with the jacket he came in.';
  if (n < 50) return 'A light wardrobe refresh.';
  if (n < 150) return 'Ready for one keynote season.';
  if (n < 300) return 'The hangers have run out.';
  if (n < 500) return 'Now needs a closet with a forklift.';
  return 'The store has stopped restocking.';
}

function showReceipt() {
  store.set('best', Math.max(best, game.count));
  const n = game.count;
  $('caught-by').textContent = caughtBy ? `Stopped at the door by ${caughtBy.name}` : '';
  $('receipt-score').innerHTML = `<span>${n} jacket${n === 1 ? '' : 's'}</span>`;
  $('verdict').textContent = verdict(n);
  $('lines').replaceChildren(...game.jackets.map((j) => {
    const li = document.createElement('li');
    li.innerHTML = `<span>${j.sku} ${j.code}</span><span>${money(j.price)}</span>`;
    return li;
  }));
  $('sum').textContent = money(game.jackets.reduce((t, j) => t + j.price, 0));
  $('over').hidden = false;
  $('pause').disabled = true;
  $('again').focus({ preventScroll: true });
}

// ---- controls --------------------------------------------------------------

function start() {
  sound.unlock();
  paused = false;
  caughtBy = null;
  for (const id of ['title', 'paused', 'over']) $(id).hidden = true;
  $('pause').disabled = false;
  $('pause').textContent = 'Pause';
  document.activeElement?.blur();
  game.newGame();
}

const running = () => !['title', 'over'].includes(game.state);

function setPaused(on) {
  if (!running() || on === paused) return;
  paused = on;
  sound.hold(on);
  $('paused').hidden = !on;
  $('pause').textContent = on ? 'Resume' : 'Pause';
  if (on) $('resume').focus({ preventScroll: true });
  else document.activeElement?.blur();
}

function setView(next) {
  if (next === '3d' && !deep) {
    try {
      deep = new Renderer3D($('scene'), flat);
    } catch (err) {
      console.warn('3D view unavailable:', err);
      const button = document.querySelector('[data-view="3d"]');
      button.disabled = true;
      button.title = '3D needs WebGL2, which this browser does not offer';
      next = '2d';
    }
  }
  view = next;
  $('scene').hidden = view !== '3d';
  if (deep) deep.cam = null;
  document.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === view));
  store.set('view', view);
  fit();
}

function setMuted(muted) {
  sound.setMuted(muted);
  $('sound').textContent = muted ? 'Sound off' : 'Sound on';
  $('sound').setAttribute('aria-pressed', !muted);
  store.set('muted', muted ? '1' : '');
}

const KEYS = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
};
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const dir = KEYS[e.code];
  if (dir && running()) {
    e.preventDefault();
    if (!paused) game.steer(DIRS[dir]);
  } else if (e.code === 'KeyP' || e.code === 'Escape') setPaused(!paused);
  else if (e.code === 'KeyM') setMuted(!sound.muted);
  else if (e.code === 'KeyV') setView(view === '3d' ? '2d' : '3d');
  else if ((e.code === 'Enter' || e.code === 'Space') && e.target === document.body) {
    e.preventDefault();
    if (!running()) start();
    else if (paused) setPaused(false);
  }
});

// Swipe: steer as soon as the finger has clearly moved, then keep reading from there.
let touch = null;
$('stage').addEventListener('pointerdown', (e) => { touch = { x: e.clientX, y: e.clientY }; });
window.addEventListener('pointermove', (e) => {
  if (!touch || !running()) return;
  const [dx, dy] = [e.clientX - touch.x, e.clientY - touch.y];
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
  const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  game.steer(DIRS[dir]);
  touch = { x: e.clientX, y: e.clientY };
});
for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => { touch = null; });
document.querySelectorAll('[data-dir]').forEach((b) => b.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  game.steer(DIRS[b.dataset.dir]);
}));

$('start').addEventListener('click', start);
$('again').addEventListener('click', start);
$('resume').addEventListener('click', () => setPaused(false));
$('pause').addEventListener('click', () => setPaused(!paused));
$('sound').addEventListener('click', () => { setMuted(!sound.muted); $('sound').blur(); });
document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => { setView(b.dataset.view); b.blur(); }));
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

// ---- loop ------------------------------------------------------------------

function fit() {
  const width = $('stage').clientWidth;
  flat.resize(width);
  deep?.resize(width);
}

function background() {
  if (paused || game.state !== 'play') return null;
  if (game.spies.some((s) => s.state === 'caught')) return 'home';
  return game.fright > 0 ? 'scared' : 'siren';
}

const TICK = 1 / 60;
let last = performance.now();
let owed = 0;
let clock = 0;

function frame(now) {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  if (!paused) {
    clock += dt;
    if (game.state !== 'title') {
      owed += dt;
      while (owed >= TICK) {
        game.update(TICK);
        owed -= TICK;
      }
    }
  }
  sound.setLoop(background(), game.taken / game.stocked);
  if (dirty) refreshPanels();
  (view === '3d' ? deep : flat).frame(game, paused ? 0 : dt, clock);
}
function loop(now) {
  frame(now);
  requestAnimationFrame(loop);
}

$('spies').replaceChildren(...SPIES.map((s) => {
  const li = document.createElement('li');
  const cv = Object.assign(document.createElement('canvas'), { width: 138, height: 138 });
  const c = cv.getContext('2d');
  c.scale(3, 3);
  c.translate(23, 31);
  drawSpy(c, { ...s, state: 'roam' }, 'down', 0);
  const text = document.createElement('div');
  text.innerHTML = `<b>${s.name}</b><span>${s.habit}</span>`;
  li.append(cv, text);
  return li;
}));
if (matchMedia('(pointer: coarse)').matches) $('hint').textContent = 'Swipe the store or use the arrows below to steer.';

setMuted(store.get('muted', '') === '1');
setView(store.get('view', '2d') === '3d' ? '3d' : '2d');
new ResizeObserver(fit).observe($('stage'));
requestAnimationFrame(loop);

// Handy from the console, and used for play-testing.
window.leatherRun = { game, sound, frame, setView };
