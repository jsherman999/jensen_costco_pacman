// The tilted view: real 3D racks in WebGL2 with the 2D characters standing up in the aisles.
// World units are tiles: x runs right, z runs down the map toward the camera, y is up.
import { MAP, W, H, cell } from './maze.js';
import { drawJacket } from './jackets.js';
import {
  T, VIEW_W, VIEW_H, DEPARTMENTS, rect, round, blob, findRacks, storeSigns, drawFloor, drawGoods,
  hangSign, drawShopper, drawCart, drawSpy, drawCombo, drawPallet,
} from './render.js';

const PITCH = 0.9; // radians below the horizon
const DISTANCE = 13.5;
const FOV = 0.78;
const LEAN = 0.3; // how far standing sprites tip back toward the camera's plane
const FOG = [0.09, 0.2, 0.33];

const VERT = `#version 300 es
in vec3 pos; in vec2 uv; in float lit;
uniform mat4 view;
out vec2 vUv; out float vLit; out float vDepth;
void main() { gl_Position = view * vec4(pos, 1.); vUv = uv; vLit = lit; vDepth = gl_Position.w; }`;
const FRAG = `#version 300 es
precision mediump float;
in vec2 vUv; in float vLit; in float vDepth;
uniform sampler2D tex; uniform vec3 fog;
out vec4 color;
void main() {
  vec4 t = texture(tex, vUv);
  if (t.a < .04) discard;
  float f = smoothstep(17., 34., vDepth) * .75;
  color = vec4(mix(t.rgb * vLit, fog * t.a, f), t.a);
}`;

const makeCanvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

/** Collects textured quads: 4 corners, a uv rectangle and a light level each. */
class Quads {
  constructor() { this.data = []; }

  add(p, [u0, v0, u1, v1], lit = 1) {
    const uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    for (const i of [0, 1, 2, 0, 2, 3]) this.data.push(...p[i], ...uv[i], lit);
  }
}

// Sprite sheet cells, 48 view pixels square with the feet line 45 pixels down.
const CELL = 48;
const FEET = 45;
const SHEET_COLS = 4;
const SPRITES = ['man', 'cart', 'rouge', 'rosa', 'teal', 'amber', 'combo', 'pallet', 'shadow', 'jacket'];
const SHEET_ROWS = Math.ceil(SPRITES.length / SHEET_COLS);
const SHEET_SCALE = 3;

const JACKET_COLS = 16;
const JACKET_PX = 64;
const SHELF_PX = 64;

export class Renderer3D {
  constructor(canvas, flat) {
    this.canvas = canvas;
    this.flat = flat;
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    this.cam = null;
    this.yaw = 0;
    this.setup();
    // Phones drop GPU state when the tab sleeps; rebuild it when the context returns.
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.setup(); this.lost = false; });
  }

  setup() {
    const { gl } = this;
    const program = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(program, s);
    }
    ['pos', 'uv', 'lit'].forEach((name, i) => gl.bindAttribLocation(program, i, name));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'shader');
    gl.useProgram(program);
    this.uView = gl.getUniformLocation(program, 'view');
    gl.uniform3fv(gl.getUniformLocation(program, 'fog'), FOG);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

    this.stockKey = null;
    this.buildStore();
    this.sheet = makeCanvas(CELL * SHEET_COLS * SHEET_SCALE, CELL * SHEET_ROWS * SHEET_SCALE);
    // Drawn on the CPU because it is re-uploaded every frame; reading back a GPU canvas stalls.
    this.sheet.getContext('2d', { willReadFrequently: true });
    this.sheetTex = this.texture(this.sheet);
    this.jackets = makeCanvas(JACKET_COLS * JACKET_PX, JACKET_COLS * JACKET_PX);
    this.jacketTex = this.texture(this.jackets);
    this.live = gl.createBuffer();
  }

  texture(source, tex = null) {
    const { gl } = this;
    const t = tex ?? gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    if (!tex) {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    }
    return t;
  }

  /** Floor, racks and signs never change, so they go to the GPU once. */
  buildStore() {
    const { gl } = this;
    const racks = findRacks();
    const floor = makeCanvas(VIEW_W * 2, VIEW_H * 2);
    const f = floor.getContext('2d');
    f.scale(2, 2);
    drawFloor(f);
    for (const { tiles } of racks) {
      for (const [x, y] of tiles) rect(f, x * T - 3, y * T - 1, T + 6, T + 8, 'rgba(30,36,46,.2)');
    }

    // Shelf sheet: one column per department plus one for the building. Row 0 top, row 1 face.
    const cols = DEPARTMENTS.length + 1;
    const shelf = makeCanvas(cols * SHELF_PX, 2 * SHELF_PX);
    const s = shelf.getContext('2d');
    s.scale(SHELF_PX / 32, SHELF_PX / 32);
    DEPARTMENTS.forEach((d, i) => {
      s.save();
      s.translate(i * 32, 0);
      rect(s, 0, 0, 32, 64, '#4a4e55');
      for (let g = 0; g < 4; g++) drawGoods(s, d.goods, (g % 2) * 16, (g >> 1) * 16, 16);
      rect(s, 0, 32, 32, 32, '#2d3138');
      for (let g = 0; g < 4; g++) drawGoods(s, d.goods, (g % 2) * 16, 31 + (g >> 1) * 16, 15);
      for (const y of [44, 60]) {
        rect(s, 0, y, 32, 3.4, '#e2731d');
        rect(s, 0, y + 3.4, 32, 1, 'rgba(0,0,0,.4)');
      }
      rect(s, 0, 32, 2, 32, '#1f5fa8');
      rect(s, 30, 32, 2, 32, '#1f5fa8');
      s.restore();
    });
    s.translate((cols - 1) * 32, 0);
    rect(s, 0, 0, 32, 32, '#2f5f92');
    for (let x = 0; x < 32; x += 8) rect(s, x, 0, 2, 32, '#295583');
    rect(s, 0, 32, 32, 32, '#e6e9ea');
    for (let x = 0; x < 32; x += 4) rect(s, x, 32, 1, 32, '#d3d8da');
    rect(s, 0, 46, 32, 7, '#c8202f');
    rect(s, 0, 60, 32, 4, '#59636c');

    const signs = storeSigns(racks);
    const board = makeCanvas(256, signs.length * 40);
    const b = board.getContext('2d');
    b.scale(2, 2);
    signs.forEach((g, i) => hangSign(b, g.text, 64, i * 20 + 10, g.fill));

    const ground = new Quads();
    ground.add([[0, 0, 0], [W, 0, 0], [W, 0, H], [0, 0, H]], [0, 0, 1, 1]);

    const shelves = new Quads();
    for (const rack of racks) {
      const col = rack.building ? cols - 1 : DEPARTMENTS.indexOf(rack.dept);
      const has = new Set(rack.tiles.map((t) => t.join()));
      const pad = 0.4 / SHELF_PX;
      const uv = (row) => [col / cols + pad, row / 2 + pad, (col + 1) / cols - pad, (row + 1) / 2 - pad];
      for (const [x, y] of rack.tiles) {
        const south = y === H - 1;
        const h = south ? 0.3 : rack.building ? 0.6 : 0.74;
        const gap = (dx, dy) => (has.has(`${x + dx},${y + dy}`) ? 0 : 0.1);
        const [x0, x1] = [x + gap(-1, 0), x + 1 - gap(1, 0)];
        const [z0, z1] = [y + gap(0, -1), y + 1 - gap(0, 1)];
        shelves.add([[x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1]], uv(0), 1.04);
        if (gap(0, 1)) shelves.add([[x0, h, z1], [x1, h, z1], [x1, 0, z1], [x0, 0, z1]], uv(1), 0.92);
        if (gap(0, -1)) shelves.add([[x1, h, z0], [x0, h, z0], [x0, 0, z0], [x1, 0, z0]], uv(1), 0.6);
        if (gap(-1, 0)) shelves.add([[x0, h, z0], [x0, h, z1], [x0, 0, z1], [x0, 0, z0]], uv(1), 0.74);
        if (gap(1, 0)) shelves.add([[x1, h, z1], [x1, h, z0], [x1, 0, z0], [x1, 0, z1]], uv(1), 0.74);
      }
    }

    const hanging = new Quads();
    signs.forEach((g, i) => {
      this.stand(hanging, g.x, g.y + 0.1, 3.6, 0.5625, [0, i / signs.length, 1, (i + 1) / signs.length], 1.02);
    });

    const pack = (quads, tex) => {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(quads.data), gl.STATIC_DRAW);
      return { buffer, tex, count: quads.data.length / 6 };
    };
    this.solid = [pack(ground, this.texture(floor)), pack(shelves, this.texture(shelf))];
    this.signs = pack(hanging, this.texture(board));
  }

  /** An upright card, bottom edge centred on (x, z), tipped back a little to face the camera. */
  stand(quads, x, z, w, h, uv, lift = 0, lit = 1) {
    const [up, back] = [h * Math.cos(LEAN), h * Math.sin(LEAN)];
    quads.add([
      [x - w / 2, lift + up, z - back], [x + w / 2, lift + up, z - back],
      [x + w / 2, lift, z], [x - w / 2, lift, z],
    ], uv, lit);
  }

  draw({ buffer, tex, count }) {
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    [[0, 3, 0], [1, 2, 12], [2, 1, 20]].forEach(([loc, size, offset]) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 24, offset);
    });
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.drawArrays(gl.TRIANGLES, 0, count);
  }

  drawLive(quads, tex) {
    if (!quads.data.length) return;
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.live);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(quads.data), gl.DYNAMIC_DRAW);
    this.draw({ buffer: this.live, tex, count: quads.data.length / 6 });
  }

  aim(game, dt) {
    const p = game.player;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const goal = {
      x: clamp(p.x + 0.5 + p.dir.x * 1.6, 5, W - 5),
      z: clamp(p.y + 0.5 + p.dir.y * 1.6, 7, H - 4.5),
    };
    // Snap when he teleports (new life, new store), glide otherwise.
    if (!this.cam) this.cam = { ...goal };
    const k = 1 - Math.exp(-dt * 4.5);
    this.cam.x += (goal.x - this.cam.x) * k;
    this.cam.z += (goal.z - this.cam.z) * k;
    this.yaw += (p.dir.x * 0.055 - this.yaw) * (1 - Math.exp(-dt * 3));

    const f = 1 / Math.tan(FOV / 2);
    const aspect = VIEW_W / VIEW_H;
    const [near, far] = [1, 60];
    const [cy, sy, cp, sp] = [Math.cos(this.yaw), Math.sin(this.yaw), Math.cos(PITCH), Math.sin(PITCH)];
    // camera basis: right, up, and forward
    const r = [cy, 0, sy];
    const fw = [sy * cp, -sp, -cy * cp];
    const u = [sy * sp, cp, -cy * sp];
    const eye = [this.cam.x - fw[0] * DISTANCE, -fw[1] * DISTANCE, this.cam.z - fw[2] * DISTANCE];
    const dot = (a) => -(a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2]);
    const [a, b] = [(far + near) / (far - near), (-2 * far * near) / (far - near)];
    const rows = [
      [...r, dot(r)].map((v) => (v * f) / aspect),
      [...u, dot(u)].map((v) => v * f),
      [...fw, dot(fw)].map((v, i) => v * a + (i === 3 ? b : 0)),
      [...fw, dot(fw)],
    ];
    this.view = rows;
    this.gl.uniformMatrix4fv(this.uView, false, [0, 1, 2, 3].flatMap((c) => rows.map((row) => row[c])));
  }

  /** World position to view pixels, for captions drawn on the flat canvas above. */
  project(x, y, z) {
    const [cx, cy, , cw] = this.view.map((r) => r[0] * x + r[1] * y + r[2] * z + r[3]);
    return [((cx / cw) * 0.5 + 0.5) * VIEW_W, (0.5 - (cy / cw) * 0.5) * VIEW_H];
  }

  paintSheet(game, time) {
    const c = this.sheet.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.sheet.width, this.sheet.height);
    const { flat } = this;
    const p = game.player;
    const cellAt = (name, draw) => {
      const i = SPRITES.indexOf(name);
      c.setTransform(SHEET_SCALE, 0, 0, SHEET_SCALE, 0, 0);
      c.translate((i % SHEET_COLS) * CELL + CELL / 2, Math.floor(i / SHEET_COLS) * CELL + FEET - 12);
      draw(c);
    };
    const captured = game.state === 'dying' || game.state === 'over';
    const age = game.state === 'over' ? 9 : game.stateAge;
    const shrink = captured ? Math.max(0, Math.min(1, 1 - (age - 0.6) / 0.85)) : 1;
    const facing = captured && age > 0.45 ? ['down', 'left', 'up', 'right'][Math.floor(age * 9) % 4] : p.dir.name;

    if (shrink > 0) {
      cellAt('man', () => {
        c.translate(0, 12 * (1 - shrink));
        c.scale(1, shrink);
        drawShopper(c, facing, flat.step, game.wearing);
      });
    }
    if (shrink < 0.6) cellAt('jacket', () => drawJacket(c, game.wearing, 0, 0, 28));
    cellAt('cart', () => {
      if (captured) c.rotate(Math.min(1, age * 2) * 0.5);
      drawCart(c, p.dir.name, flat.step, game.cart);
    });
    const walking = game.state === 'play';
    const blink = game.fright < 1.8 && Math.floor(game.fright * 6) % 2 === 1;
    for (const s of game.spies) {
      cellAt(s.id, () => drawSpy(c, s, s.dir.name, walking && s.state !== 'house' ? time * 13 : 0, blink));
    }
    cellAt('combo', () => drawCombo(c, 0, 0, time));
    if (game.bonus) {
      this.bonusLook ??= game.jackets.slice(-6);
      cellAt('pallet', () => drawPallet(c, 0, 0, time, this.bonusLook));
    } else this.bonusLook = null;
    cellAt('shadow', () => blob(c, 0, -9, 20, 20, 'rgba(10,14,20,.2)'));
    this.texture(this.sheet, this.sheetTex);
    return { captured, shrink };
  }

  paintJackets(game) {
    const key = game.pellets;
    if (key === this.stockKey) return;
    this.stockKey = key;
    this.slots = new Map();
    const c = this.jackets.getContext('2d');
    c.clearRect(0, 0, this.jackets.width, this.jackets.height);
    let i = 0;
    for (const [id, item] of game.pellets) {
      if (item.combo) continue;
      const [col, row] = [i % JACKET_COLS, Math.floor(i / JACKET_COLS)];
      drawJacket(c, item.jacket, (col + 0.5) * JACKET_PX, (row + 0.5) * JACKET_PX, JACKET_PX * 0.94);
      const n = JACKET_COLS;
      this.slots.set(id, [col / n, row / n, (col + 1) / n, (row + 1) / n]);
      i += 1;
    }
    this.texture(this.jackets, this.jacketTex);
  }

  resize(cssWidth) {
    const px = Math.max(1, Math.round(cssWidth * Math.min(2, window.devicePixelRatio || 1)));
    if (px === this.canvas.width) return;
    this.canvas.width = px;
    this.canvas.height = Math.round((px * VIEW_H) / VIEW_W);
  }

  frame(game, dt, time) {
    if (this.lost) return;
    const { gl, flat } = this;
    flat.animate(game, dt);
    if (game.state === 'ready' && game.stateAge < 0.05) this.cam = null;
    this.aim(game, dt);
    this.paintJackets(game);
    const { captured, shrink } = this.paintSheet(game, time);

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(...FOG, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.solid.forEach((m) => this.draw(m));

    const uvOf = (name) => {
      const i = SPRITES.indexOf(name);
      const [col, row] = [i % SHEET_COLS, Math.floor(i / SHEET_COLS)];
      return [col / SHEET_COLS, row / SHEET_ROWS, (col + 1) / SHEET_COLS, (row + 1) / SHEET_ROWS];
    };
    const shadows = new Quads();
    const shadow = (x, z, r) => shadows.add(
      [[x - r, 0.015, z - r * 0.7], [x + r, 0.015, z - r * 0.7], [x + r, 0.015, z + r * 0.7], [x - r, 0.015, z + r * 0.7]],
      uvOf('shadow'),
    );

    const goods = new Quads();
    const cards = [];
    const card = (name, x, z, size = 1.62, lift = 0, r = 0.5) => {
      cards.push({ name, x, z, size, lift });
      if (r) shadow(x, z - 0.05, r);
    };

    const rows = [...game.pellets].sort((a, b) => a[1].y - b[1].y);
    for (const [id, item] of rows) {
      const [x, z] = [item.x + 0.5, item.y + 0.62];
      if (item.combo) card('combo', x, z + 0.1, 1.6, 0.05, 0.5);
      else {
        // jackets sway as if they were still on the hanger
        const w = 0.74 * (0.82 + 0.18 * Math.cos(time * 2.4 + item.x * 0.9 + item.y * 0.6));
        this.stand(goods, x, z, w, 0.78, this.slots.get(id), 0.1);
        shadow(x, z - 0.05, 0.36);
      }
    }

    const p = game.player;
    const [px, pz] = [p.x + 0.5, p.y + 0.78];
    const { lead } = flat;
    if (captured) {
      card('cart', px + (p.dir.x || 0.6) * 0.6, pz + p.dir.y * 0.4);
      if (shrink > 0) card('man', px, pz);
      if (shrink < 0.6) card('jacket', px, pz, 1.5);
    } else {
      card('man', px - lead.x * 0.38, pz - lead.y * 0.36);
      card('cart', px + lead.x * 0.36, pz + lead.y * 0.34);
    }
    if (!((captured && game.stateAge > 0.6) || game.state === 'cleared' || game.state === 'over')) {
      for (const s of game.spies) card(s.id, s.x + 0.5, s.y + 0.78, 1.62, 0, s.state === 'caught' ? 0 : 0.5);
    }
    if (game.bonus && (game.bonus.life > 2.5 || Math.floor(time * 6) % 2)) {
      card('pallet', game.bonus.x + 0.5, game.bonus.y + 0.8, 1.7);
    }

    const people = new Quads();
    cards.sort((a, b) => a.z - b.z).forEach((k) => {
      // cards hang slightly below the floor line because the cell has a margin under the feet
      this.stand(people, k.x, k.z, k.size, k.size * 1.06, uvOf(k.name), k.lift - 0.06);
    });
    gl.depthMask(false);
    this.drawLive(shadows, this.sheetTex);
    gl.depthMask(true);
    this.drawLive(goods, this.jacketTex);
    this.drawLive(people, this.sheetTex);
    this.draw(this.signs);

    // captions and store map go on the flat canvas stacked on top
    const c = flat.ctx;
    c.setTransform(flat.scale, 0, 0, flat.scale, 0, 0);
    c.clearRect(0, 0, VIEW_W, VIEW_H);
    if (game.state === 'cleared' && Math.floor(game.stateAge * 5) % 2) rect(c, 0, 0, VIEW_W, VIEW_H, 'rgba(255,255,255,.35)');
    flat.captions(game, (x, y) => this.project(x + 0.5, 1.4, y + 0.5), VIEW_H * 0.22);
    this.storeMap(c, game);
  }

  /** The camera only sees part of the store, so show where everyone is. */
  storeMap(c, game) {
    const s = 6;
    const [ox, oy] = [VIEW_W - W * s - 12, VIEW_H - H * s - 12];
    c.save();
    c.globalAlpha = 0.9;
    round(c, ox - 5, oy - 5, W * s + 10, H * s + 10, 4, '#fff');
    MAP.forEach((row, y) => [...row].forEach((ch, x) => {
      if (cell(x, y) === '#') rect(c, ox + x * s, oy + y * s, s, s, '#3f6d9f');
    }));
    for (const item of game.pellets.values()) {
      const r = item.combo ? 2 : 0.8;
      blob(c, ox + (item.x + 0.5) * s, oy + (item.y + 0.5) * s, r, r, item.combo ? '#e2731d' : '#8a8f96');
    }
    if (game.bonus) rect(c, ox + game.bonus.x * s, oy + game.bonus.y * s, s, s, '#c8202f');
    c.globalAlpha = 1;
    const dot = (e, r, fill) => {
      const [x, y] = [ox + (e.x + 0.5) * s, oy + (e.y + 0.5) * s];
      blob(c, x, y, r + 1.3, r + 1.3, '#fff');
      blob(c, x, y, r, r, fill);
    };
    game.spies.filter((g) => g.state !== 'caught').forEach((g) => dot(g, 3.2, g.scared ? '#2743c4' : g.coat));
    dot(game.player, 3.8, '#111');
    c.restore();
  }
}
