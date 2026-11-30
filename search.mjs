import { inverseMove, moves, variants } from './cube.mjs';

const allMoves = moves.map((_, index) => index);
const halfTurns = allMoves.filter(move => move < 3 || (move >= 9 && move < 12) || move % 3 === 1);
const phase1Exit = allMoves.filter(move => !halfTurns.includes(move));
const moveFaces = allMoves.map(move => Math.floor(move / 3));
const popcounts = Uint8Array.from({ length: 4096 }, (_, mask) => {
  let count = 0;
  for (; mask; mask &= mask - 1) count++;
  return count;
});

function rankPermutation(pieces, offset = 0, length = pieces.length) {
  let rank = 0;
  let remaining = (1 << length) - 1;
  for (let index = 0; index < length; index++) {
    const bit = 1 << (pieces[offset + index] - offset);
    rank = rank * (length - index) + popcounts[remaining & (bit - 1)];
    remaining ^= bit;
  }
  return rank;
}

function unrankPermutation(rank, width) {
  const digits = new Uint8Array(width);
  for (let index = width - 1; index >= 0; index--) {
    digits[index] = rank % (width - index);
    rank = Math.floor(rank / (width - index));
  }
  const remaining = Array.from({ length: width }, (_, index) => index);
  return digits.map(digit => remaining.splice(digit, 1)[0]);
}

function rankOrientation(pieces, base) {
  let rank = 0;
  for (let index = 0; index < pieces.length - 1; index++) rank = rank * base + pieces[index];
  return rank;
}

function unrankOrientation(rank, base, width) {
  const pieces = new Uint8Array(width);
  let sum = 0;
  for (let index = width - 2; index >= 0; index--) {
    pieces[index] = rank % base;
    sum += pieces[index];
    rank = Math.floor(rank / base);
  }
  pieces[width - 1] = (base - sum % base) % base;
  return pieces;
}

function masksWithFourBits(width, home) {
  const masks = [home];
  for (let mask = 0; mask < (1 << width); mask++) if (mask !== home && popcounts[mask] === 4) masks.push(mask);
  const index = new Uint16Array(1 << width);
  masks.forEach((mask, rank) => { index[mask] = rank; });
  return { masks, index };
}

const slice = masksWithFourBits(12, 0xf00);
const topCorners = masksWithFourBits(8, 0x0f);

function buildTable(size, columns, unpack, transition) {
  const table = new Uint16Array(size * columns.length);
  for (let rank = 0; rank < size; rank++) {
    const pieces = unpack(rank);
    for (let col = 0; col < columns.length; col++) {
      table[rank * columns.length + col] = transition(pieces, moves[columns[col]]);
    }
  }
  return table;
}

function orientTable(key, base, width) {
  const perm = key === 'co' ? 'cp' : 'ep';
  return buildTable(base ** (width - 1), allMoves, rank => unrankOrientation(rank, base, width),
    (ori, move) => rankOrientation(ori.map((_, index) => (ori[move[perm][index]] + move[key][index]) % base), base));
}

function maskTable({ masks, index }, width, columns, key) {
  return buildTable(masks.length, columns, rank => masks[rank], (mask, move) => {
    let next = 0;
    for (let position = 0; position < width; position++) next |= ((mask >>> move[key][position]) & 1) << position;
    return index[next];
  });
}

function permTable(size, width, offset, columns, key) {
  return buildTable(size, columns, rank => unrankPermutation(rank, width),
    (pieces, move) => rankPermutation(pieces.map((_, position) => pieces[move[key][position + offset] - offset])));
}

// A breadth-first search from the solved pair gives exact distances for that projection.
function distances(first, second, turns) {
  const secondSize = second.length / turns;
  const result = new Uint8Array(first.length / turns * secondSize);
  const descending = turns > 16 ? new Uint32Array(result.length) : new Uint16Array(result.length);
  result.fill(255);
  result[0] = 0;
  const queue = new Uint32Array(result.length);
  let tail = 1;
  for (let head = 0; head < tail; head++) {
    const rank = queue[head];
    const a = Math.floor(rank / secondSize) * turns;
    const b = (rank % secondSize) * turns;
    const nextDepth = result[rank] + 1;
    let down = 0;
    for (let col = 0; col < turns; col++) {
      const next = first[a + col] * secondSize + second[b + col];
      if (result[next] === 255) {
        result[next] = nextDepth;
        queue[tail++] = next;
      }
      if (result[next] === nextDepth - 2) down |= 1 << col;
    }
    descending[rank] = down;
  }
  return [result, descending];
}

function legalTurns(turns) {
  return Array.from({ length: 7 }, (_, previous) => turns.reduce((mask, move, col) => {
    const face = moveFaces[move];
    return face === previous || face + 3 === previous ? mask : mask | (1 << col);
  }, 0));
}

export function createSolver() {
  const co = orientTable('co', 3, 8);
  const eo = orientTable('eo', 2, 12);
  const middle = maskTable(slice, 12, allMoves, 'ep');
  const cornerPerm = permTable(40320, 8, 0, allMoves, 'cp');
  const p2CornerPerm = buildTable(40320, halfTurns, rank => rank,
    (rank, move) => cornerPerm[rank * 18 + moves.indexOf(move)]);
  const edgePerm = permTable(40320, 8, 0, halfTurns, 'ep');
  const slicePerm = permTable(24, 4, 8, halfTurns, 'ep');
  const cornerMask = maskTable(topCorners, 8, halfTurns, 'cp');
  const [p1Corner, p1CornerDown] = distances(co, middle, 18);
  const [p1Edge, p1EdgeDown] = distances(eo, middle, 18);
  const [p1Orient, p1OrientDown] = distances(co, eo, 18);
  const [p2Corner, p2CornerDown] = distances(p2CornerPerm, slicePerm, 10);
  const [p2Edge, p2EdgeDown] = distances(edgePerm, slicePerm, 10);
  const [p2TopCorners, p2TopCornersDown] = distances(edgePerm, cornerMask, 10);
  const p1Turns = legalTurns(allMoves);
  const p1LastTurns = phase1Exit.reduce((mask, move) => mask | (1 << move), 0);
  const p2Turns = legalTurns(halfTurns);

  const cornerMasks = Uint8Array.from({ length: 40320 }, (_, rank) => {
    let mask = 0;
    unrankPermutation(rank, 8).forEach((piece, index) => { if (piece < 4) mask |= 1 << index; });
    return topCorners.index[mask];
  });

  function phase1Bound(corner, edge, mid) {
    return Math.max(p1Corner[corner * 495 + mid], p1Edge[edge * 495 + mid], p1Orient[corner * 2048 + edge]);
  }

  function phase2Bound(corner, edge, mid) {
    return Math.max(p2Corner[corner * 24 + mid], p2Edge[edge * 24 + mid], p2TopCorners[edge * 70 + cornerMasks[corner]]);
  }

  return function solve(text, nodesPerVariant, target) {
    const roots = variants(text).map(({ cube, translate, inverse }) => {
      let mask = 0;
      cube.ep.forEach((piece, index) => { if (piece >= 8) mask |= 1 << index; });
      const corner = rankOrientation(cube.co, 3);
      const edge = rankOrientation(cube.eo, 2);
      const mid = slice.index[mask];
      return { cube, translate, inverse, corner, edge, mid, lower: phase1Bound(corner, edge, mid), used: 0 };
    });
    const path = new Uint8Array(40);
    const edgesA = new Uint8Array(12);
    const edgesB = new Uint8Array(12);
    let best;
    let bestLength = 40;
    let root;
    let nodes;

    function searchPhase2(corner, edge, mid, left, depth, previous) {
      if (--nodes < 0) return false;
      const a = corner * 24 + mid;
      const b = edge * 24 + mid;
      const c = edge * 70 + cornerMasks[corner];
      const aDistance = p2Corner[a];
      const bDistance = p2Edge[b];
      const cDistance = p2TopCorners[c];
      if (aDistance > left || bDistance > left || cDistance > left) return false;
      if (left === 0) return true;
      let allowed = p2Turns[previous];
      if (aDistance === left) allowed &= p2CornerDown[a];
      if (bDistance === left) allowed &= p2EdgeDown[b];
      if (cDistance === left) allowed &= p2TopCornersDown[c];
      for (; allowed; allowed &= allowed - 1) {
        const col = 31 - Math.clz32(allowed & -allowed);
        const move = halfTurns[col];
        path[depth] = move;
        if (searchPhase2(p2CornerPerm[corner * 10 + col], edgePerm[edge * 10 + col],
          slicePerm[mid * 10 + col], left - 1, depth + 1, moveFaces[move])) return true;
        if (nodes <= 0) break;
      }
      return false;
    }

    function finishPhase1(corner, depth, previous) {
      let current = edgesA;
      let next = edgesB;
      current.set(root.cube.ep);
      for (let index = 0; index < depth; index++) {
        const perm = moves[path[index]].ep;
        for (let position = 0; position < 12; position++) next[position] = current[perm[position]];
        const swap = current;
        current = next;
        next = swap;
      }
      const edge = rankPermutation(current, 0, 8);
      const mid = rankPermutation(current, 8, 4);
      for (let left = phase2Bound(corner, edge, mid); depth + left < bestLength && left <= 18; left++) {
        if (searchPhase2(corner, edge, mid, left, depth, previous)) {
          bestLength = depth + left;
          best = Array.from(path.subarray(0, bestLength));
          if (root.inverse) best.reverse().forEach((move, index) => { best[index] = inverseMove(move); });
          best = best.map(move => root.translate[move]);
          return;
        }
        if (nodes <= 0) return;
      }
    }

    function searchPhase1(corner, edge, mid, perm, left, depth, previous) {
      if (--nodes < 0 || bestLength <= target) return;
      const a = corner * 495 + mid;
      const b = edge * 495 + mid;
      const c = corner * 2048 + edge;
      const aDistance = p1Corner[a];
      const bDistance = p1Edge[b];
      const cDistance = p1Orient[c];
      if (aDistance > left || bDistance > left || cDistance > left) return;
      if (left === 0) {
        finishPhase1(perm, depth, previous);
        return;
      }
      let allowed = p1Turns[previous];
      if (left === 1) allowed &= p1LastTurns;
      if (aDistance === left) allowed &= p1CornerDown[a];
      if (bDistance === left) allowed &= p1EdgeDown[b];
      if (cDistance === left) allowed &= p1OrientDown[c];
      for (; allowed; allowed &= allowed - 1) {
        const move = 31 - Math.clz32(allowed & -allowed);
        path[depth] = move;
        searchPhase1(co[corner * 18 + move], eo[edge * 18 + move], middle[mid * 18 + move],
          cornerPerm[perm * 18 + move], left - 1, depth + 1, moveFaces[move]);
        if (nodes <= 0 || bestLength <= target) break;
      }
    }

    // Interleave the axes and inverse states by prefix depth. Reserve work for deeper prefixes.
    const initialDepth = Math.min(...roots.map(state => state.lower));
    for (let depth = initialDepth; depth <= 15 && depth < bestLength && bestLength > target; depth++) {
      for (const state of roots) {
        if (depth < state.lower || depth >= bestLength || bestLength <= target || state.used >= nodesPerVariant) continue;
        root = state;
        const relativeDepth = depth - state.lower;
        const budget = Math.min(nodesPerVariant - state.used, Math.max(30000, nodesPerVariant >>> Math.max(1, 5 - relativeDepth)));
        nodes = budget;
        searchPhase1(state.corner, state.edge, state.mid, rankPermutation(state.cube.cp), depth, 0, 6);
        state.used += budget - nodes;
      }
    }
    if (!best) throw new Error('Search budget exhausted before finding a solution');
    return best;
  };
}
