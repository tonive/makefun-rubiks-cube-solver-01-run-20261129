export const faces = 'URFDLB';
export const moveText = [...faces].flatMap(face => [face, `${face}2`, `${face}'`]);
const normals = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
const right = [1, 5, 1, 1, 2, 4];
const up = [5, 0, 0, 2, 0, 0];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const normalFace = normal => normals.findIndex(vector => dot(vector, normal) === 1);

function stickerIndex(face, position) {
  const row = 1 - dot(normals[up[face]], position);
  const col = 1 + dot(normals[right[face]], position);
  return face * 9 + row * 3 + col;
}

function cubieStickers(names) {
  return names.split(' ').map(name => {
    const colors = [...name].map(color => faces.indexOf(color));
    const position = [0, 0, 0];
    for (const color of colors) for (let axis = 0; axis < 3; axis++) position[axis] += normals[color][axis];
    return colors.map(color => stickerIndex(color, position));
  });
}

const cornerStickers = cubieStickers('URF UFL ULB UBR DFR DLF DBL DRB');
const edgeStickers = cubieStickers('UR UF UL UB DR DF DL DB FR FL BL BR');

function readCubies(text, stickers) {
  const width = stickers[0].length;
  const colors = stickers.map(indices => indices.map(index => faces[Math.floor(index / 9)]));
  const perm = new Uint8Array(stickers.length);
  const ori = new Uint8Array(stickers.length);
  for (let position = 0; position < stickers.length; position++) {
    let found = false;
    for (let piece = 0; piece < colors.length && !found; piece++) {
      for (let twist = 0; twist < width; twist++) {
        if (colors[piece].every((color, index) => text[stickers[position][(index + twist) % width]] === color)) {
          perm[position] = piece;
          ori[position] = twist;
          found = true;
          break;
        }
      }
    }
    if (!found) throw new Error('Invalid cube facelets');
  }
  return [perm, ori];
}

export function decode(text) {
  const [cp, co] = readCubies(text.trim(), cornerStickers);
  const [ep, eo] = readCubies(text.trim(), edgeStickers);
  return { cp, co, ep, eo };
}

function encode({ cp, co, ep, eo }) {
  const text = new Array(54);
  for (let face = 0; face < 6; face++) text[face * 9 + 4] = faces[face];
  for (const [stickers, perm, ori] of [[cornerStickers, cp, co], [edgeStickers, ep, eo]]) {
    const width = stickers[0].length;
    for (let position = 0; position < stickers.length; position++) {
      for (let index = 0; index < width; index++) {
        text[stickers[position][(index + ori[position]) % width]] = faces[Math.floor(stickers[perm[position]][index] / 9)];
      }
    }
  }
  return text.join('');
}

function stickerTransform(transform) {
  const map = [];
  for (let face = 0; face < 6; face++) {
    const normal = normals[face];
    for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
      const position = normal.map((value, axis) =>
        value + (col - 1) * normals[right[face]][axis] + (1 - row) * normals[up[face]][axis]);
      const [nextPosition, nextNormal] = transform(position, normal);
      map.push(stickerIndex(normalFace(nextNormal), nextPosition));
    }
  }
  return map;
}

function turnQuarter(vector, axis) {
  const along = dot(vector, axis);
  const side = cross(axis, vector);
  return axis.map((value, index) => value * along - side[index]);
}

export const solved = [...faces].map(face => face.repeat(9)).join('');
export const moves = normals.flatMap(axis => {
  const map = stickerTransform((position, normal) => dot(position, axis) === 1
    ? [turnQuarter(position, axis), turnQuarter(normal, axis)] : [position, normal]);
  let text = solved;
  return [0, 1, 2].map(() => {
    const next = new Array(54);
    for (let index = 0; index < 54; index++) next[map[index]] = text[index];
    text = next.join('');
    return decode(text);
  });
});

function invertCubies(cube) {
  const result = decode(solved);
  for (const [perm, ori, width] of [['cp', 'co', 3], ['ep', 'eo', 2]]) {
    for (let position = 0; position < cube[perm].length; position++) {
      const piece = cube[perm][position];
      result[perm][piece] = position;
      result[ori][piece] = (width - cube[ori][position]) % width;
    }
  }
  return result;
}

const directions = [0, 1, 2].map(axis => {
  const rotate = vector => [vector[axis], vector[(axis + 1) % 3], vector[(axis + 2) % 3]];
  const colors = normals.map(normal => normalFace(rotate(normal)));
  return {
    stickers: stickerTransform((position, normal) => [rotate(position), rotate(normal)]),
    colors,
    translate: moveText.map((_, move) => colors.indexOf((move / 3) | 0) * 3 + move % 3),
  };
});

export function variants(text) {
  return directions.flatMap(({ stickers, colors, translate }) => {
    const result = new Array(54);
    for (let index = 0; index < 54; index++) result[stickers[index]] = faces[colors[faces.indexOf(text[index])]];
    const cube = decode(result.join(''));
    return [{ cube, translate, inverse: false }, { cube: invertCubies(cube), translate, inverse: true }];
  });
}

export function inverseMove(move) {
  return move + 2 - 2 * (move % 3);
}

export function verify(cube, path) {
  let state = cube;
  for (const move of path) {
    const { cp, co, ep, eo } = moves[move];
    state = {
      cp: cp.map(position => state.cp[position]),
      co: co.map((twist, position) => (twist + state.co[cp[position]]) % 3),
      ep: ep.map(position => state.ep[position]),
      eo: eo.map((flip, position) => flip ^ state.eo[ep[position]]),
    };
  }
  return encode(state) === solved;
}
