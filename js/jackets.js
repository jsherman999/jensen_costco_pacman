// Every jacket is a different combination of leather, cut, hardware and detail.
// Most are black. That is the joke, and also the wardrobe.
export const LEATHERS = [
  { name: 'Black', code: 'BLK', color: '#1d1d20' },
  { name: 'Blacker Black', code: 'BLKR', color: '#0c0c0e' },
  { name: 'Espresso', code: 'ESPR', color: '#3d2519' },
  { name: 'Midnight', code: 'MDNT', color: '#1b2440' },
  { name: 'Nearly Black', code: 'NBLK', color: '#2b2a2c' },
  { name: 'Oxblood', code: 'OXBL', color: '#5e1a22' },
  { name: 'Charcoal', code: 'CHAR', color: '#3f4349' },
  { name: 'Cognac', code: 'COGN', color: '#8a4a22' },
  { name: 'Warm Black', code: 'WBLK', color: '#29201d' },
  { name: 'Bottle Green', code: 'BTGN', color: '#1e3b2e' },
  { name: 'Cool Black', code: 'CBLK', color: '#1b2126' },
  { name: 'Plum', code: 'PLUM', color: '#432340' },
];
export const CUTS = [
  { name: 'Moto', code: 'MOTO' },
  { name: 'Bomber', code: 'BMBR' },
  { name: 'Racer', code: 'RACR' },
  { name: 'Trucker', code: 'TRKR' },
  { name: 'Aviator', code: 'AVTR' },
];
export const HARDWARE = [
  { name: 'silver zips', color: '#d8dde2' },
  { name: 'brass zips', color: '#d9a93a' },
  { name: 'gunmetal zips', color: '#7d868f' },
  { name: 'copper zips', color: '#d07a48' },
];
export const DETAILS = [
  { name: 'plain', key: 'plain' },
  { name: 'chest stripe', key: 'stripe' },
  { name: 'shoulder studs', key: 'studs' },
  { name: 'quilted sleeves', key: 'quilt' },
  { name: 'elbow patches', key: 'elbows' },
  { name: 'extra pocket', key: 'pocket' },
];

export const CATALOG_SIZE = LEATHERS.length * CUTS.length * HARDWARE.length * DETAILS.length;

/** The nth jacket off the truck. Stepping by a prime means no repeats for CATALOG_SIZE jackets. */
export function makeJacket(n) {
  const sku = (n * 997) % CATALOG_SIZE;
  let k = sku;
  const take = (list) => {
    const item = list[k % list.length];
    k = Math.floor(k / list.length);
    return item;
  };
  const leather = take(LEATHERS);
  const cut = take(CUTS);
  const hardware = take(HARDWARE);
  const detail = take(DETAILS);
  return {
    sku: 1420000 + sku * 7,
    leather,
    cut,
    hardware,
    detail,
    price: 149.97 + ((sku * 13) % 16) * 10,
    name: `${leather.name} ${cut.name}`,
    fine: detail.key === 'plain' ? hardware.name : `${hardware.name}, ${detail.name}`,
    code: `${leather.code} ${cut.code} LTHR`,
  };
}

const shade = (hex, amt) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(amt > 0 ? v + (255 - v) * amt : v * (1 + amt))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
};
export { shade };

const poly = (ctx, pts) => {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
};

/** Draw a jacket laid flat, centred on (cx, cy), about `size` wide. Detail drops out when tiny. */
export function drawJacket(ctx, j, cx, cy, size) {
  const base = j.leather.color;
  const light = shade(base, 0.2);
  const dark = shade(base, -0.45);
  const big = size > 40;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(size / 100, size / 100);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  for (const s of [-1, 1]) {
    ctx.save();
    ctx.scale(s, 1);
    // sleeve
    poly(ctx, [[20, -40], [35, -33], [50, 28], [34, 34], [22, -4]]);
    ctx.fillStyle = shade(base, 0.08);
    ctx.fill();
    ctx.strokeStyle = big ? dark : shade(base, 0.34);
    ctx.lineWidth = big ? 1.6 : 4;
    ctx.stroke();
    if (big && j.detail.key === 'quilt') {
      ctx.strokeStyle = light;
      ctx.lineWidth = 1.3;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(24 + i * 2.6, -18 + i * 10);
        ctx.lineTo(39 + i * 2.2, -23 + i * 10);
        ctx.stroke();
      }
    }
    if (j.detail.key === 'elbows') {
      ctx.fillStyle = shade(base, 0.38);
      ctx.beginPath();
      ctx.ellipse(37, 1, 5, 9, -0.2, 0, 7);
      ctx.fill();
    }
    // cuff
    ctx.strokeStyle = j.cut.name === 'Bomber' ? light : dark;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(35.5, 31);
    ctx.lineTo(48, 26);
    ctx.stroke();
    ctx.restore();
  }

  // body
  const hem = j.cut.name === 'Moto' || j.cut.name === 'Racer' ? 36 : 42;
  poly(ctx, [[-22, -40], [22, -40], [27, -10], [25, hem], [-25, hem], [-27, -10]]);
  ctx.fillStyle = base;
  ctx.fill();
  ctx.strokeStyle = big ? dark : shade(base, 0.34);
  ctx.lineWidth = big ? 1.6 : 4;
  ctx.stroke();

  if (big) {
    // a long soft highlight is what makes it read as leather
    ctx.save();
    ctx.clip();
    const g = ctx.createLinearGradient(-26, 0, 26, 0);
    g.addColorStop(0.05, 'rgba(255,255,255,0)');
    g.addColorStop(0.24, 'rgba(255,255,255,.2)');
    g.addColorStop(0.36, 'rgba(255,255,255,0)');
    g.addColorStop(0.7, 'rgba(255,255,255,0)');
    g.addColorStop(0.82, 'rgba(255,255,255,.12)');
    g.addColorStop(0.95, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-30, -40, 60, 90);
    ctx.restore();
  }

  if (j.detail.key === 'stripe') {
    ctx.fillStyle = j.hardware.color;
    ctx.fillRect(-26, -15, 52, 4);
    if (big) ctx.fillRect(-26, -8, 52, 2);
  }
  if (j.cut.name === 'Bomber') {
    ctx.fillStyle = shade(base, 0.24);
    ctx.fillRect(-25, 35, 50, 8);
    if (big) {
      ctx.strokeStyle = base;
      ctx.lineWidth = 1;
      for (let x = -23; x < 25; x += 4) {
        ctx.beginPath();
        ctx.moveTo(x, 35);
        ctx.lineTo(x, 43);
        ctx.stroke();
      }
    }
  }

  // zip
  ctx.strokeStyle = j.hardware.color;
  ctx.lineWidth = big ? 2.6 : 7;
  ctx.beginPath();
  if (j.cut.name === 'Moto') {
    ctx.moveTo(13, -28);
    ctx.lineTo(-3, 4);
    ctx.lineTo(-3, hem);
  } else {
    ctx.moveTo(0, -30);
    ctx.lineTo(0, hem);
  }
  ctx.stroke();

  // collar
  if (j.cut.name === 'Racer') {
    ctx.fillStyle = light;
    ctx.fillRect(-13, -47, 26, 10);
  } else if (j.cut.name === 'Aviator') {
    ctx.fillStyle = '#cdb48c';
    poly(ctx, [[-17, -46], [17, -46], [22, -30], [4, -22], [0, -34], [-4, -22], [-22, -30]]);
    ctx.fill();
  } else {
    ctx.fillStyle = light;
    poly(ctx, [[-14, -45], [0, -36], [14, -45], [21, -28], [6, -16], [0, -30], [-6, -16], [-21, -28]]);
    ctx.fill();
    if (big) {
      ctx.strokeStyle = dark;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  if (big) {
    ctx.strokeStyle = j.hardware.color;
    ctx.lineWidth = 2;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 10, 20);
      ctx.lineTo(s * 18, 11);
      ctx.stroke();
    }
    if (j.cut.name === 'Trucker') {
      ctx.strokeStyle = light;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-20, -8, 14, 11);
      ctx.strokeRect(6, -8, 14, 11);
    }
    if (j.cut.name === 'Moto') {
      ctx.fillStyle = dark;
      ctx.fillRect(-26, 29, 52, 6);
      ctx.strokeStyle = j.hardware.color;
      ctx.lineWidth = 1.8;
      ctx.strokeRect(1, 28, 9, 8);
    }
    if (j.detail.key === 'pocket') {
      ctx.strokeStyle = j.hardware.color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-19, -4);
      ctx.lineTo(-9, -4);
      ctx.stroke();
    }
  }
  if (j.detail.key === 'studs') {
    ctx.fillStyle = j.hardware.color;
    for (const s of [-1, 1]) {
      for (let i = 0; i < (big ? 4 : 1); i++) {
        ctx.beginPath();
        ctx.arc(s * (big ? 20 + i * 4 : 25), big ? -35 + i * 1.6 : -30, big ? 1.5 : 5, 0, 7);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}
