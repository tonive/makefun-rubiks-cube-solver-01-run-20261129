import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decode, moveText, verify } from './cube.mjs';
import { createSolver } from './search.mjs';

const input = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const solve = createSolver();
const nodesPerVariant = 3700000;
const fullCreditLength = 14;

for (const id of readdirSync(input).sort()) {
  const cube = readFileSync(join(input, id, 'cube.txt'), 'utf8').trim();
  const path = solve(cube, nodesPerVariant, fullCreditLength);
  if (!verify(decode(cube), path)) throw new Error(`Invalid solution for ${id}`);
  const directory = join(output, id);
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, 'solution.txt'), `${path.map(move => moveText[move]).join(' ')}\n`);
}
