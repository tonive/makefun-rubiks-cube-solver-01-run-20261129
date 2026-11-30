# Rubik’s Cube Solver

[![make.fun](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/tonive/makefun-rubiks-cube-solver-01-run-20261129/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/tonive/makefun-rubiks-cube-solver-01-run-20261129/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)

An original, dependency-free Node.js solver for the Make.fun 3×3×3 cube competition. It reads facelets in `URFDLB` order and emits solutions in half-turn notation.

## Run

Use Node.js 22.18 or newer to run `node main.ts`. The solver reads `/input/<id>/cube.txt` and writes `/output/<id>/solution.txt`. For local runs, `MAKEFUN_INPUT_DIR` and `MAKEFUN_OUTPUT_DIR` set the mount paths.

The solver generates cubie move tables from sticker geometry. It searches for a move prefix that orients the pieces and places the four middle-slice edges, then solves the remaining permutations. Breadth-first distance tables for pairs of coordinates give lower bounds and prune both searches. Three axis orientations and their inverse states provide six ways to find shorter solutions. Fixed search-node budgets make the output independent of elapsed time. The solver replays each answer before writing it.
