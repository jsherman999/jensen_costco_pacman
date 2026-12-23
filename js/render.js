import { W, H, HOUSE, cell } from './maze.js';
import { drawJacket, shade } from './jackets.js';

export const T = 32;
export const VIEW_W = W * T;
export const VIEW_H = H * T;
const SIGN = '"Arial Narrow", "Helvetica Neue", Arial, sans-serif';

export const DEPARTMENTS = [
  { label: 'PAPER', goods: 'paper' },
  { label: 'WATER', goods: 'water' },
  { label: 'TVS', goods: 'box' },
  { label: 'SOAP', goods: 'soap' },
  { label: 'SNACKS', goods: 'snack' },
  { label: 'PRODUCE', goods: 'produce' },
];

export const rect = (c, x, y, w, h, fill) => { c.fillStyle = fill; c.fillRect(x, y, w, h); };
export const round = (c, x, y, w, h, r, fill) => {
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
};
export const blob = (c, x, y, rx, ry, fill, rot = 0) => {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, 7);
  c.fill();
};
const line = (c, pts, color, width) => {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
};

// ---- the store -------------------------------------------------------------

/** Group wall tiles into racks; anything touching the edge of the map is building. */
export function findRacks() {
  const seen = new Set();
  const racks = [];
  let shelved = 0;
  const solid = (x, y) => x >= 0 && y >= 0 && x < W && y < H && cell(x, y) === '#';
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!solid(x, y) || seen.has(`${x},${y}`)) continue;
      const tiles = [];
      const stack = [[x, y]];
      seen.add(`${x},${y}`);
      while (stack.length) {
        const [a, b] = stack.pop();
        tiles.push([a, b]);
        for (const [nx, ny] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]]) {
          if (solid(nx, ny) && !seen.has(`${nx},${ny}`)) {
            seen.add(`${nx},${ny}`);
            stack.push([nx, ny]);
          }
        }
      }
      const edge = tiles.some(([a, b]) => a === 0 || b === 0 || a === W - 1 || b === H - 1);
      const house = tiles.some(([a, b]) => b === HOUSE.y - 1 && Math.abs(a - HOUSE.x) === 1);
      const building = edge || house;
      racks.push({ tiles, building, dept: building ? null : DEPARTMENTS[shelved++ % DEPARTMENTS.length] });
    }
  }
  return racks;
}

export function drawGoods(c, kind, x, y, s) {
  const n = (x * 7 + y * 13) % 5;
  if (kind === 'paper') {
    round(c, x + 1, y + 1, s - 2, s - 2, 2, '#f1f3f4');
    rect(c, x + 1, y + s / 2 - 2, s - 2, 4, n % 2 ? '#6f9fd0' : '#8fb6dc');
  } else if (kind === 'water') {
    round(c, x + 1, y + 1, s - 2, s - 2, 1, '#a9d3e8');
    for (let i = 0; i < 4; i++) blob(c, x + 4.5 + (i % 2) * 7, y + 4.5 + (i >> 1) * 7, 2.3, 2.3, '#3f8fc0');
  } else if (kind === 'box') {
    rect(c, x + 1, y + 1, s - 2, s - 2, n % 2 ? '#c49a68' : '#b98d5a');
    rect(c, x + s / 2 - 1, y + 1, 2, s - 2, '#e0c190');
  } else if (kind === 'soap') {
    round(c, x + 1, y + 1, s - 2, s - 2, 3, n % 2 ? '#e8893a' : '#dd7a2a');
    blob(c, x + s / 2, y + s / 2, 3, 3, '#2f62a8');
  } else if (kind === 'snack') {
    round(c, x + 1, y + 1, s - 2, s - 2, 2, ['#c9463b', '#e0b23c', '#c9463b', '#5d9a55', '#e0b23c'][n]);
    rect(c, x + 4, y + 5, s - 8, 3, 'rgba(255,255,255,.75)');
  } else {
    rect(c, x + 1, y + 1, s - 2, s - 2, '#8a6a42');
    for (let i = 0; i < 4; i++) {
      blob(c, x + 4.7 + (i % 2) * 6.6, y + 4.7 + (i >> 1) * 6.6, 3, 3, n % 2 ? '#7fae3f' : '#e09a35');
    }
  }
}

function drawRack(c, rack) {
  const has = new Set(rack.tiles.map((t) => t.join()));
  const inset = 3;
  const edges = ([x, y]) => ({
    l: has.has(`${x - 1},${y}`) ? 0 : inset,
    r: has.has(`${x + 1},${y}`) ? 0 : inset,
    t: has.has(`${x},${y - 1}`) ? 0 : inset,
    b: has.has(`${x},${y + 1}`) ? 0 : 1,
  });
  // cast shadow
  for (const t of rack.tiles) {
    const e = edges(t);
    rect(c, t[0] * T + e.l + 3, t[1] * T + e.t + 5, T - e.l - e.r, T - e.t, 'rgba(40,44,52,.16)');
  }
  for (const t of rack.tiles) {
    const e = edges(t);
    const [x, y] = [t[0] * T + e.l, t[1] * T + e.t];
    const [w, h] = [T - e.l - e.r, T - e.t - e.b];
    const face = e.b ? 12 : 0;
    if (rack.building) {
      rect(c, x, y, w, h, '#2f5f92');
      for (let i = t[0] * T; i < t[0] * T + T; i += 8) {
        if (i >= x && i + 2 <= x + w) rect(c, i, y, 2, h, '#295583');
      }
      if (face) {
        rect(c, x, y + h - face, w, face, '#e9ebec');
        rect(c, x, y + h - 5, w, 5, '#c8202f');
      }
    } else {
      rect(c, x, y, w, h, '#54585f');
      for (let gy = 0; gy < 2; gy++) {
        for (let gx = 0; gx < 2; gx++) {
          const [px, py] = [t[0] * T + gx * 16, t[1] * T + gy * 16];
          if (px + 16 > x && py + 12 > y && !(face && gy === 1)) {
            c.save();
            c.beginPath();
            c.rect(x, y, w, h - face);
            c.clip();
            drawGoods(c, rack.dept.goods, px, py, 16);
            c.restore();
          }
        }
      }
      if (face) {
        // pallet rack front: goods in shadow behind an orange beam
        rect(c, x, y + h - face, w, face, '#3a3e45');
        rect(c, x, y + h - face, w, 3, '#e2731d');
        for (let i = 0; i < 2; i++) rect(c, t[0] * T + 4 + i * 14, y + h - face + 4, 10, 6, '#b08a5c');
        rect(c, x, y + h - 2, w, 2, '#e2731d');
      }
    }
    const beam = rack.building ? '#7fa9d2' : '#1f5fa8';
    if (e.l) rect(c, x, y, 2, h, beam);
    if (e.r) rect(c, x + w - 2, y, 2, h, beam);
    if (e.t) rect(c, x, y, w, 2, beam);
  }
}

export function hangSign(c, text, x, y, fill = '#c8202f') {
  c.font = `800 11px ${SIGN}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const w = c.measureText(text).width + 14;
  round(c, x - w / 2 + 1, y - 7, w, 17, 2, 'rgba(0,0,0,.3)');
  round(c, x - w / 2, y - 8.5, w, 17, 2, '#fff');
  round(c, x - w / 2 + 1.5, y - 7, w - 3, 14, 1, fill);
  c.fillStyle = '#fff';
  c.fillText(text, x, y + 0.5);
}

/** Every hanging sign: text, tile position of its centre, and color. */
export function storeSigns(racks) {
  const signs = racks.filter((r) => r.dept).flatMap((r) => {
    const top = Math.min(...r.tiles.map((t) => t[1]));
    const row = r.tiles.filter((t) => t[1] === top).map((t) => t[0]);
    if (row.length < 3) return [];
    return [{ text: r.dept.label, x: (Math.min(...row) + Math.max(...row) + 1) / 2, y: top + 0.38 }];
  });
  return [
    ...signs,
    { text: 'TIRE CENTER', x: 10.5, y: 11.4 },
    { text: 'RECEIVING', x: 2.4, y: 8.44, fill: '#1c4f8a' },
    { text: 'RETURNS', x: W - 2.4, y: 8.44, fill: '#1c4f8a' },
    { text: 'MEMBERS ONLY', x: 10.5, y: 0.4 },
  ];
}

export function drawFloor(c) {
  rect(c, 0, 0, VIEW_W, VIEW_H, '#d9d9d4');
  // polished concrete: pour joints and ceiling lights reflecting
  for (let y = 2; y < H; y += 5) {
    for (let x = 2; x < W; x += 4) {
      const g = c.createRadialGradient(x * T, y * T, 2, x * T, y * T, 58);
      g.addColorStop(0, 'rgba(255,255,255,.7)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      rect(c, x * T - 60, y * T - 60, 120, 120, g);
    }
  }
  for (let x = 3; x < W; x += 5) rect(c, x * T, 0, 1, VIEW_H, 'rgba(90,95,100,.22)');
  for (let y = 4; y < H; y += 5) rect(c, 0, y * T, VIEW_W, 1, 'rgba(90,95,100,.22)');
  // loading dock mats in the tunnel
  for (const x of [0, W - 1]) {
    for (let i = 0; i < 4; i++) rect(c, x * T + i * 8, HOUSE.y * T + 1, 4, T - 2, 'rgba(226,178,40,.5)');
  }

  // tire center floor
  rect(c, 8.5 * T, 9.5 * T, 4 * T, 1.4 * T, '#33363c');

  // roll-up door
  for (let i = 0; i < 4; i++) {
    rect(c, HOUSE.x * T + i * 8, 9 * T + 13, 4, 6, '#f0c330');
    rect(c, HOUSE.x * T + i * 8 + 4, 9 * T + 13, 4, 6, '#1d1f22');
  }
}

function drawStore(c) {
  drawFloor(c);
  const racks = findRacks();
  racks.forEach((rack) => drawRack(c, rack));
  storeSigns(racks).forEach((s) => hangSign(c, s.text, s.x * T, s.y * T, s.fill));
}

// ---- floor items -----------------------------------------------------------

export function drawCombo(c, x, y, t) {
  const lift = Math.sin(t * 5) * 1.5;
  blob(c, x, y + 10, 12, 3, 'rgba(0,0,0,.2)');
  c.save();
  c.translate(x, y + lift);
  // soda
  c.fillStyle = '#fff';
  c.beginPath();
  c.moveTo(3, -8); c.lineTo(13, -8); c.lineTo(11.5, 8); c.lineTo(4.5, 8);
  c.fill();
  rect(c, 3.7, -3, 8.6, 5, '#c8202f');
  round(c, 2, -10, 12, 3, 1, '#e4e7e9');
  line(c, [[8, -10], [10, -16]], '#c8202f', 1.8);
  // hot dog
  c.rotate(-0.35);
  round(c, -14, -2, 18, 9, 4.5, '#d79a4b');
  round(c, -15.5, -1, 21, 5.5, 2.7, '#a23b24');
  line(c, [[-13, 1], [-10, 3], [-7, 0.5], [-4, 3], [-1, 0.5], [2, 2.5]], '#f4c62f', 1.6);
  c.restore();
}

export function drawPallet(c, x, y, t, jackets) {
  blob(c, x, y + 12, 16, 4, 'rgba(0,0,0,.22)');
  rect(c, x - 14, y + 8, 28, 4, '#a87a45');
  jackets.forEach((j, i) => rect(c, x - 11, y + 4 - i * 4, 22, 4, i % 2 ? shade(j.leather.color, 0.18) : j.leather.color));
  c.strokeStyle = 'rgba(255,255,255,.75)';
  c.lineWidth = 1.2;
  c.strokeRect(x - 12.5, y - 17, 25, 25);
  line(c, [[x - 9, y - 14], [x - 4, y + 5]], 'rgba(255,255,255,.5)', 2);
  const s = 1 + Math.sin(t * 6) * 0.05;
  c.save();
  c.translate(x, y - 5);
  c.scale(s, s);
  round(c, -16, -6, 32, 12, 2, '#c8202f');
  c.fillStyle = '#fff';
  c.font = `800 9px ${SIGN}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('6-PACK', 0, 0.5);
  c.restore();
}

// ---- people ----------------------------------------------------------------
// Everyone is drawn standing at the origin with their feet at y = 12.

function legs(c, step, color, shoe, side) {
  const s = Math.sin(step) * (side ? 5 : 2.5);
  if (side) {
    line(c, [[0, 2], [s, 11]], shade(color, -0.25), 4.5);
    line(c, [[0, 2], [-s, 11]], color, 4.5);
    round(c, s - 2, 10, 6, 3, 1.4, shoe);
    round(c, -s - 2, 10, 6, 3, 1.4, shoe);
  } else {
    rect(c, -5, 2, 4.4, 9 + s, color);
    rect(c, 0.6, 2, 4.4, 9 - s, color);
    round(c, -5.8, 10 + s * 0.8, 5.6, 3, 1.4, shoe);
    round(c, 0.4, 10 - s * 0.8, 5.6, 3, 1.4, shoe);
  }
}

const SKIN = '#e3b08a';
const HAIR = '#17130f';

export function drawShopper(c, dir, step, j) {
  const side = dir === 'left' || dir === 'right';
  const coat = j.leather.color;
  const lit = shade(coat, 0.22);
  const zip = j.hardware.color;
  c.save();
  if (dir === 'left') c.scale(-1, 1);
  legs(c, step, '#2c3a52', '#111', side);
  c.translate(0, Math.abs(Math.sin(step)) * -1);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  if (side) {
    round(c, -5.5, -10, 11, 14.5, 3.5, coat);
    rect(c, -5, 1.5, 10, 2, lit);
    line(c, [[3.8, -7], [4.4, 1]], zip, 1.3);
    if (j.detail.key === 'stripe') rect(c, -5.4, -4, 10.8, 1.8, zip);
    line(c, [[-0.5, -6.5], [3.5, -1.5], [10, -2.5]], shade(coat, 0.1), 4.4);
    line(c, [[-0.5, -7.6], [3.7, -3]], lit, 1.1);
    blob(c, 11, -2.6, 2, 2, SKIN);
    blob(c, 1, -16, 6, 6.6, SKIN);
    blob(c, 7, -15, 1.3, 1.3, SKIN);
    c.fillStyle = HAIR;
    c.beginPath();
    c.moveTo(7, -18.5);
    c.quadraticCurveTo(5.5, -25, -1, -24);
    c.quadraticCurveTo(-7.5, -23, -6.8, -15);
    c.quadraticCurveTo(-6, -10.5, -3, -11);
    c.lineTo(-1.6, -17);
    c.closePath();
    c.fill();
    rect(c, 3.8, -16.6, 1.7, 2.4, '#1a1a1a');
    rect(c, -3.5, -11.5, 6.5, 3, lit);
  } else {
    const back = dir === 'up';
    line(c, [[-7, -6.5], [-8.5, 0], [-6, back ? -3 : 4]], shade(coat, 0.1), 4.4);
    line(c, [[7, -6.5], [8.5, 0], [6, back ? -3 : 4]], shade(coat, 0.1), 4.4);
    round(c, -7.5, -10, 15, 14.5, 3.5, coat);
    rect(c, -7, 1.5, 14, 2, lit);
    if (j.detail.key === 'stripe') rect(c, -7.4, -4, 14.8, 1.8, zip);
    if (back) {
      line(c, [[-5.5, -6], [5.5, -6]], lit, 1);
    } else {
      line(c, j.cut.name === 'Moto' ? [[3, -8], [-1, -2], [-1, 4]] : [[0, -9], [0, 4]], zip, 1.4);
      line(c, [[-4.5, -9.5], [-2, -5.5]], lit, 2.4);
      line(c, [[4.5, -9.5], [2, -5.5]], lit, 2.4);
      blob(c, -6, 4.5, 2, 2, SKIN);
      blob(c, 6, 4.5, 2, 2, SKIN);
    }
    blob(c, 0, -16, 6.4, 6.6, SKIN);
    c.fillStyle = HAIR;
    c.beginPath();
    if (back) c.ellipse(0, -17, 7, 7, 0, 0, 7);
    else {
      c.moveTo(-7, -14);
      c.quadraticCurveTo(-8, -24.5, 0, -24.5);
      c.quadraticCurveTo(8, -24.5, 7, -14);
      c.lineTo(5.6, -18);
      c.quadraticCurveTo(1, -17.6, -2, -20.4);
      c.quadraticCurveTo(-4, -18, -5.6, -17.6);
      c.closePath();
    }
    c.fill();
    line(c, [[-2, -23], [3, -22.4]], '#453b33', 1.2);
    if (!back) {
      rect(c, -3.6, -16.4, 1.8, 2.4, '#1a1a1a');
      rect(c, 1.8, -16.4, 1.8, 2.4, '#1a1a1a');
      line(c, [[-1.8, -12], [1.8, -12]], '#8d5236', 1.1);
    }
  }
  c.restore();
}

export function drawCart(c, dir, step, jackets) {
  const side = dir === 'left' || dir === 'right';
  // the heap grows with the square root of the count, so it stays on screen
  const layers = Math.min(9, Math.ceil(Math.sqrt(jackets.length) * 0.8));
  const recent = jackets.slice(-layers);
  const rattle = Math.sin(step * 2) * 0.5;
  c.save();
  if (dir === 'left') c.scale(-1, 1);
  c.translate(0, rattle);
  c.lineCap = 'round';
  const half = side ? 9 : 7.5;
  blob(c, -half + 2, 12, 2.2, 2.2, '#222');
  blob(c, half - 2, 12, 2.2, 2.2, '#222');
  line(c, [[-half + 1, 9], [half - 1, 9]], '#767d84', 1.8);
  recent.forEach((j, i) => {
    const w = half * 2 - 1 + (i % 2) * 2 - Math.max(0, i - 4);
    round(c, -w / 2 + Math.sin(i * 2.4) * 1.2, 3 - i * 3.1, w, 3.8, 1.6, i % 2 ? shade(j.leather.color, 0.2) : j.leather.color);
    rect(c, -1 + Math.sin(i * 5) * 3, 3.6 - i * 3.1, 2, 2.4, j.hardware.color);
  });
  c.strokeStyle = '#8b939a';
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(-half, -3); c.lineTo(half + (side ? 1.5 : 0), -3);
  c.lineTo(half - 1.5, 7); c.lineTo(-half + 1.5, 7); c.closePath();
  c.stroke();
  c.lineWidth = 0.8;
  c.beginPath();
  for (let i = -half + 4; i < half; i += 4) { c.moveTo(i, -3); c.lineTo(i * 0.86, 7); }
  c.moveTo(-half + 0.8, 2); c.lineTo(half - 0.8, 2);
  c.stroke();
  if (side) {
    line(c, [[-half, -3], [-half - 2.5, -4]], '#c8202f', 2.4);
    line(c, [[-half + 1, 7], [-half + 1, 10]], '#767d84', 1.6);
  } else line(c, [[-half, dir === 'up' ? 7.4 : -3.6], [half, dir === 'up' ? 7.4 : -3.6]], '#c8202f', 2.4);
  c.restore();
}

const SPY_LOOK = {
  rouge: { hair: '#181416', style: 'bob', skin: '#f0c9a8' },
  rosa: { hair: '#e8c25a', style: 'ponytail', skin: '#f3cfb2' },
  teal: { hair: '#5b2f1c', style: 'bun', skin: '#a8703f' },
  amber: { hair: '#2b1a12', style: 'scarf', skin: '#d6a077' },
};

function shades(c, side) {
  if (side) {
    round(c, 2.2, -17.8, 5, 3.6, 1.4, '#111');
    line(c, [[2.5, -16.6], [-3, -17]], '#111', 1);
    rect(c, 4.4, -17, 1.6, 1, '#fff');
  } else {
    round(c, -6, -17.8, 5.4, 4, 1.6, '#111');
    round(c, 0.6, -17.8, 5.4, 4, 1.6, '#111');
    rect(c, -1, -17, 2, 1, '#111');
    rect(c, -4.8, -17, 1.8, 1, '#fff');
    rect(c, 1.8, -17, 1.8, 1, '#fff');
  }
}

export function drawSpy(c, s, dir, step, blink = false) {
  const look = SPY_LOOK[s.id];
  const side = dir === 'left' || dir === 'right';
  const back = dir === 'up';
  c.save();
  if (dir === 'left') c.scale(-1, 1);
  c.lineCap = 'round';

  if (s.state === 'caught' || s.state === 'enter') {
    // cover blown: only the sunglasses make it back
    c.translate(0, 10);
    c.scale(1.35, 1.35);
    shades(c, side);
    if (side) for (const y of [-18, -16, -14]) line(c, [[-6, y], [-10, y]], 'rgba(20,20,20,.4)', 1);
    c.restore();
    return;
  }

  const scared = s.scared;
  const coat = scared ? (blink ? '#f4f6f8' : '#2743c4') : s.coat;
  const dark = scared && blink ? '#c8202f' : shade(coat, -0.35);
  const skin = scared ? '#dbe4ee' : look.skin;
  const hair = scared ? (blink ? '#8d99a8' : '#182a80') : look.hair;
  legs(c, step, '#24262b', '#141414', side);
  c.translate(0, Math.abs(Math.sin(step)) * -1);

  const w = side ? 5 : 6.5;
  if (look.style === 'ponytail') {
    if (side) line(c, [[-5, -18], [-9.5, -13 + Math.sin(step) * 1.5], [-9, -8]], hair, 4);
    else if (!back) line(c, [[5.5, -19], [9, -14], [8.5, -9]], hair, 3.4);
  }
  // trench coat
  c.fillStyle = coat;
  c.beginPath();
  c.moveTo(-w + 1, -10); c.lineTo(w - 1, -10);
  c.lineTo(w, -2); c.lineTo(w + 2.2, 8); c.lineTo(-w - 2.2, 8); c.lineTo(-w, -2);
  c.closePath();
  c.fill();
  rect(c, -w, -2.6, w * 2, 2.2, dark);
  if (side) {
    line(c, [[0, -7], [4, -4 + Math.sin(step) * 2], [9.5, -6]], shade(coat, -0.12), 3.8);
    blob(c, 10.5, -6.2, 1.8, 1.8, skin);
  } else {
    line(c, [[-w, -8], [-w - 2.6, -2 + Math.sin(step) * 2]], shade(coat, -0.12), 3.6);
    line(c, [[w, -8], [w + 2.6, -2 - Math.sin(step) * 2]], shade(coat, -0.12), 3.6);
    if (!back) {
      line(c, [[0, -9], [0, 7.5]], dark, 1);
      line(c, [[-4, -9.6], [-0.8, -5.5]], dark, 1.8);
      line(c, [[4, -9.6], [0.8, -5.5]], dark, 1.8);
    }
  }
  // head
  if (look.style === 'bob') round(c, -7.4, -23, side ? 12 : 14.8, 14, 6, hair);
  if (look.style === 'scarf') round(c, -7.4, -23.5, side ? 12.6 : 14.8, 15, 6.5, scared ? hair : shade(s.coat, -0.2));
  if (look.style === 'bun') blob(c, side ? -4 : 0, -25, 3.8, 3.4, hair);
  blob(c, side ? 0.8 : 0, -16, 5.8, 6.2, skin);
  if (back) {
    blob(c, 0, -16.6, 6.8, 6.8, look.style === 'scarf' && !scared ? shade(s.coat, -0.2) : hair);
    if (look.style === 'ponytail') line(c, [[0, -18], [0.8, -8]], hair, 4);
  } else {
    c.fillStyle = look.style === 'scarf' && !scared ? shade(s.coat, -0.2) : hair;
    c.beginPath();
    c.moveTo(-6.6, -16);
    c.quadraticCurveTo(-7, -23.6, 0, -23.6);
    c.quadraticCurveTo(7, -23.6, 6.6, side ? -19 : -16);
    c.quadraticCurveTo(3, -20.4, side ? -2 : 0, -20);
    c.quadraticCurveTo(-4, -20, side ? -4 : -6.6, side ? -13 : -16);
    c.closePath();
    c.fill();
    if (scared) {
      const ink = blink ? '#c8202f' : '#182a80';
      blob(c, side ? 2 : -2.4, -16, 1.3, 1.6, ink);
      blob(c, side ? 5 : 2.4, -16, 1.3, 1.6, ink);
      line(c, [[-3, -11.6], [-1.5, -12.6], [0, -11.6], [1.5, -12.6], [3, -11.6]].map(([x, y]) => [x + (side ? 1.5 : 0), y]), ink, 1);
    } else {
      shades(c, side);
      line(c, side ? [[3.2, -11.8], [5.2, -12]] : [[-1.4, -11.8], [1.4, -11.8]], '#b3273a', 1.6);
    }
  }
  c.restore();
}

// ---- frame -----------------------------------------------------------------

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.store = document.createElement('canvas');
    this.stock = document.createElement('canvas');
    this.stockKey = null;
    this.step = 0;
    this.lead = { x: -1, y: 0 };
  }

  resize(cssWidth) {
    const px = Math.max(1, Math.round(cssWidth * Math.min(3, window.devicePixelRatio || 1)));
    if (px === this.canvas.width) return;
    this.scale = px / VIEW_W;
    for (const cv of [this.canvas, this.store, this.stock]) {
      cv.width = px;
      cv.height = Math.round(VIEW_H * this.scale);
      cv.getContext('2d').setTransform(this.scale, 0, 0, this.scale, 0, 0);
    }
    drawStore(this.store.getContext('2d'));
    this.stockKey = null;
  }

  blit(source) { this.ctx.drawImage(source, 0, 0, VIEW_W, VIEW_H); }

  drawStock(game) {
    const key = `${game.level}:${game.truck - game.pellets.size}:${game.pellets.size}`;
    if (key !== this.stockKey) {
      this.stockKey = key;
      const c = this.stock.getContext('2d');
      c.clearRect(0, 0, VIEW_W, VIEW_H);
      for (const p of game.pellets.values()) {
        if (p.combo) continue;
        const [x, y] = [(p.x + 0.5) * T, (p.y + 0.5) * T];
        blob(c, x, y + 10, 8, 2, 'rgba(0,0,0,.14)');
        drawJacket(c, p.jacket, x, y, 19);
      }
    }
    this.blit(this.stock);
  }

  person(x, y, draw, scale = 1) {
    const c = this.ctx;
    c.save();
    c.translate((x + 0.5) * T, (y + 0.5) * T);
    c.scale(scale, scale);
    draw(c);
    c.restore();
  }

  /** Footsteps and cart swing. Shared with the 3D view. */
  animate(game, dt) {
    const p = game.player;
    if (game.state === 'play' && p.moving) this.step += dt * 17;
    // swing the cart round corners instead of snapping it
    const ease = Math.min(1, dt * 22);
    this.lead.x += (p.dir.x - this.lead.x) * ease;
    this.lead.y += (p.dir.y - this.lead.y) * ease;
  }

  frame(game, dt, time) {
    const c = this.ctx;
    const p = game.player;
    c.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    this.blit(this.store);
    if (game.state === 'cleared' && Math.floor(game.stateAge * 5) % 2) {
      rect(c, 0, 0, VIEW_W, VIEW_H, 'rgba(255,255,255,.35)');
    }
    this.drawStock(game);
    for (const item of game.pellets.values()) {
      if (item.combo) drawCombo(c, (item.x + 0.5) * T, (item.y + 0.5) * T, time);
    }
    if (game.bonus && (game.bonus.life > 2.5 || Math.floor(time * 6) % 2)) {
      this.bonusLook ??= game.jackets.slice(-6);
      drawPallet(c, (game.bonus.x + 0.5) * T, (game.bonus.y + 0.5) * T, time, this.bonusLook);
    } else if (!game.bonus) this.bonusLook = null;

    this.animate(game, dt);
    const walking = game.state === 'play';
    const sprites = [];
    const hideSpies = (game.state === 'dying' && game.stateAge > 0.6) || game.state === 'cleared' || game.state === 'over';
    if (!hideSpies) {
      for (const s of game.spies) {
        const blink = game.fright < 1.8 && Math.floor(game.fright * 6) % 2 === 1;
        sprites.push({
          y: s.y,
          draw: () => this.person(s.x, s.y, (k) => {
            if (s.state !== 'caught') blob(k, 0, 12.5, 9, 2.6, 'rgba(0,0,0,.22)');
            drawSpy(k, s, s.dir.name, walking && s.state !== 'house' ? time * 13 : 0, blink);
          }, 1.04),
        });
      }
    }
    if (game.state === 'dying' || game.state === 'over') this.drawCapture(game);
    else {
      const man = { x: p.x - this.lead.x * 0.36, y: p.y - this.lead.y * 0.34 };
      const cart = { x: p.x + this.lead.x * 0.32, y: p.y + this.lead.y * 0.2 };
      sprites.push({
        y: man.y,
        draw: () => this.person(man.x, man.y, (k) => {
          blob(k, 0, 12.5, 9, 2.6, 'rgba(0,0,0,.22)');
          drawShopper(k, p.dir.name, this.step, game.wearing);
        }, 1.06),
      });
      sprites.push({
        y: cart.y + (p.dir.y ? 0 : 0.01),
        draw: () => this.person(cart.x, cart.y, (k) => {
          blob(k, 0, 13, 10, 2.4, 'rgba(0,0,0,.18)');
          drawCart(k, p.dir.name, this.step, game.cart);
        }, 1.04),
      });
    }
    sprites.sort((a, b) => a.y - b.y).forEach((s) => s.draw());

    this.captions(game, (x, y) => [(x + 0.5) * T, (y + 0.2) * T], 12.5 * T);
  }

  /** Score pops and the ready banner. `place` maps a tile to view coordinates. */
  captions(game, place, bannerY) {
    const c = this.ctx;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const pop of game.popups) {
      c.globalAlpha = Math.min(1, pop.life * 2);
      c.font = `900 22px ${SIGN}`;
      c.lineWidth = 5;
      c.strokeStyle = '#fff';
      const [x, floor] = place(pop.x, pop.y);
      const y = floor - (1.2 - pop.life) * 22;
      c.strokeText(pop.text, x, y);
      c.fillStyle = '#c8202f';
      c.fillText(pop.text, x, y);
      c.globalAlpha = 1;
    }
    if (game.state === 'ready') this.banner(game.stateAge < 2 && game.stateTime > 2 ? 'DOORS OPEN SOON' : 'GO SHOPPING!', bannerY);
  }

  banner(text, y) {
    const c = this.ctx;
    c.font = `900 21px ${SIGN}`;
    const w = c.measureText(text).width + 30;
    const x = 10.5 * T;
    round(c, x - w / 2, y - 17, w, 34, 3, '#fff');
    round(c, x - w / 2 + 2.5, y - 14.5, w - 5, 29, 2, '#1c4f8a');
    c.fillStyle = '#fff';
    c.fillText(text, x, y + 1);
  }

  /** He spins on the spot, sinks out of his jacket, and leaves it on the floor. */
  drawCapture(game) {
    const p = game.player;
    const age = game.state === 'over' ? 9 : game.stateAge;
    const turn = ['down', 'left', 'up', 'right'][Math.floor(age * 9) % 4];
    const shrink = Math.max(0, Math.min(1, 1 - (age - 0.6) / 0.85));
    this.person(p.x + this.lead.x * (0.32 + Math.min(age, 0.8) * 0.5), p.y + this.lead.y * 0.2, (k) => {
      k.rotate(Math.min(1, age * 2) * (p.dir.x < 0 ? -1.4 : 1.4));
      drawCart(k, 'right', 0, game.cart);
    });
    if (shrink < 0.6) this.person(p.x, p.y, (k) => drawJacket(k, game.wearing, 0, 5, 26));
    if (shrink > 0) {
      this.person(p.x, p.y, (k) => {
        k.translate(0, 12 * (1 - shrink));
        k.scale(1, shrink);
        drawShopper(k, age < 0.45 ? 'down' : turn, 0, game.wearing);
      }, 1.06);
    } else if (age < 1.9) {
      const r = (age - 1.45) * 60;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const at = (d) => [(p.x + 0.5) * T + Math.cos(a) * d, (p.y + 0.5) * T + Math.sin(a) * d];
        line(this.ctx, [at(8 + r), at(14 + r)], '#c8202f', 2.4);
      }
    }
  }
}
