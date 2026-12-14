// Three hand-designed campaign maps. Each is a 14x10 grid of terrain
// characters (see TERRAIN in config.js) plus deployment lists.
//   . meadow   R road   F forest   H hill   S shallows
//   ~ river    # ruined wall   T tower ruin   B bridge

export const MAPS = [
  {
    id: 'ford',
    title: 'Chapter I — The Ember Ford',
    objective: 'Defeat the Ashen raiders holding the ford',
    intro: 'Raiders of the Ashen Covenant have seized the only bridge ' +
      'across the Cinderwater. Drive them from the far bank.',
    rows: [
      '..F....~~..F..',
      '.F..H..~~..#..',
      '....F..~~.F...',
      '..R....BB...H.',
      '.RR..F.BB.F...',
      'RR...F.~~...F.',
      '..H....~~..#..',
      '....F..~~.F...',
      '.F.....~~...H.',
      '..F..H.~~..F..',
    ],
    player: [
      ['cavalry', 'Ser Alden', 1, 4],
      ['knight', 'Bram Ironhold', 2, 5],
      ['spearman', 'Tova Reed', 1, 6],
      ['archer', 'Wren Halloway', 0, 3],
      ['mage', 'Sister Pyra', 0, 6],
      ['cleric', 'Brother Ansel', 1, 7],
    ],
    enemy: [
      ['spearman', 'Ash Spear', 10, 3],
      ['archer', 'Ash Archer', 11, 2],
      ['knight', 'Covenant Brute', 9, 5],
      ['spearman', 'Ash Spear', 10, 6],
      ['mage', 'Cinder Acolyte', 12, 4],
      ['archer', 'Ash Archer', 11, 7],
    ],
  },
  {
    id: 'ruins',
    title: 'Chapter II — Ruins of Vael Mor',
    objective: 'Clear the ruined keep of the Covenant warband',
    intro: 'The old keep of Vael Mor shelters the Covenant warband. ' +
      'Its broken walls favour defenders — use the woods and hills.',
    rows: [
      '.F....#....F..',
      '...F..#..H....',
      '..H...##...F..',
      '....F....#....',
      '.R....T....R..',
      'RRR..F..F..RR.',
      '....#....F....',
      '..F.#..H...#..',
      '....##....F...',
      '.H....#....H..',
    ],
    player: [
      ['cavalry', 'Ser Alden', 1, 5],
      ['knight', 'Bram Ironhold', 2, 4],
      ['spearman', 'Tova Reed', 2, 6],
      ['archer', 'Wren Halloway', 0, 4],
      ['mage', 'Sister Pyra', 0, 6],
      ['cleric', 'Brother Ansel', 1, 7],
    ],
    enemy: [
      ['knight', 'Keep Warden', 10, 4],
      ['spearman', 'Ash Spear', 8, 3],
      ['spearman', 'Ash Spear', 9, 6],
      ['archer', 'Tower Archer', 11, 2],
      ['mage', 'Cinder Acolyte', 11, 5],
      ['archer', 'Ash Archer', 12, 7],
      ['cavalry', 'Ash Rider', 12, 4],
    ],
  },
  {
    id: 'gate',
    title: 'Chapter III — The Ashen Gate',
    objective: 'Break the Covenant host and take the gate',
    intro: 'Beyond the river stands the Ashen Gate itself, held by the ' +
      'Covenant champion. End this, and the vale is free.',
    rows: [
      '..F..~~...#F..',
      '.H...~~..#....',
      '....F~~.#..H..',
      '..R..BB....F..',
      '.RR..BB..T....',
      'RR...~~....#..',
      '..F..~~..F....',
      '....H~~...#F..',
      '.F...~~..#....',
      '..F..~~...F.H.',
    ],
    player: [
      ['cavalry', 'Ser Alden', 1, 4],
      ['knight', 'Bram Ironhold', 2, 5],
      ['spearman', 'Tova Reed', 1, 6],
      ['archer', 'Wren Halloway', 0, 3],
      ['mage', 'Sister Pyra', 0, 6],
      ['cleric', 'Brother Ansel', 1, 7],
    ],
    enemy: [
      ['knight', 'Gate Champion', 10, 4],
      ['cavalry', 'Ash Rider', 9, 3],
      ['spearman', 'Ash Spear', 9, 6],
      ['archer', 'Gate Archer', 11, 2],
      ['mage', 'High Acolyte', 11, 4],
      ['cleric', 'Ash Confessor', 12, 4],
      ['archer', 'Ash Archer', 12, 7],
    ],
  },
];

// Terrain character at a tile, defaulting to meadow off-map.
export function terrainAt(map, x, y) {
  const row = map.rows[y];
  if (!row || x < 0 || x >= row.length) return '.';
  return row[x];
}
