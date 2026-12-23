// The store floor plan. Only the left half is written out; the right half is a mirror,
// which guarantees the symmetry the chase logic feels best with.
//   #  rack or wall      .  jacket        o  hot dog combo
//   -  tire center door  _  tire center   (space)  bare floor
const HALF = [
  '###########',
  '#.........#',
  '#.###.###.#',
  '#o###.###.#',
  '#..........',
  '#.###.#.###',
  '#.....#...#',
  '#####.### #',
  '#####.#    ',
  '#####.# ##-',
  '     .  #__',
  '#####.# ###',
  '#####.#    ',
  '#####.# ###',
  '#.........#',
  '#.###.###.#',
  '#o..#......',
  '###.#.#.###',
  '#.....#...#',
  '#.#######.#',
  '#..........',
  '###########',
];

export const MAP = HALF.map((row) => row + [...row.slice(0, -1)].reverse().join(''));
export const W = MAP[0].length;
export const H = MAP.length;
export const TUNNEL_ROW = 10;

export const PLAYER_START = { x: 10, y: 16 };
export const HOUSE = { x: 10, y: 10, exitY: 8 };
export const BONUS_TILE = { x: 10, y: 12 };

export const DIRS = {
  up: { x: 0, y: -1, name: 'up' },
  left: { x: -1, y: 0, name: 'left' },
  down: { x: 0, y: 1, name: 'down' },
  right: { x: 1, y: 0, name: 'right' },
};
// Tie-break order when a spy has two equally good turns.
export const DIR_LIST = [DIRS.up, DIRS.left, DIRS.down, DIRS.right];

export const opposite = (d) => DIR_LIST[(DIR_LIST.indexOf(d) + 2) % 4];

export const cell = (x, y) => (MAP[y] && MAP[y][x]) || '#';

/** Can someone walk the sales floor here? One tile past each tunnel mouth counts as open. */
export function isOpen(x, y) {
  if (y === TUNNEL_ROW && (x === -1 || x === W)) return true;
  const c = cell(x, y);
  return c === '.' || c === 'o' || c === ' ';
}

export const inTunnel = (x, y) => Math.round(y) === TUNNEL_ROW && (x < 4.5 || x > W - 5.5);

/** Steps from every floor tile to the tire center door, for spies running home. */
export const HOME_DISTANCE = (() => {
  const dist = new Map([[`${HOUSE.x},${HOUSE.exitY}`, 0]]);
  const queue = [[HOUSE.x, HOUSE.exitY]];
  while (queue.length) {
    const [x, y] = queue.shift();
    for (const d of DIR_LIST) {
      let nx = x + d.x;
      const ny = y + d.y;
      if (ny === TUNNEL_ROW && nx === -2) nx = W - 1;
      if (ny === TUNNEL_ROW && nx === W + 1) nx = 0;
      const key = `${nx},${ny}`;
      if (!isOpen(nx, ny) || dist.has(key)) continue;
      dist.set(key, dist.get(`${x},${y}`) + 1);
      queue.push([nx, ny]);
    }
  }
  return dist;
})();
