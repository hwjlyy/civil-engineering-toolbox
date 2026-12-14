"use strict";

/**
 * CPM tests — run with:  node --test tests/cpm.test.js
 *
 * Hand-checked example:
 *
 *        ┌─ B (2天) ─┐
 *   A(3) ┤           ├─ D (2天) ─ E (1天)
 *        └─ C (4天) ─┘
 *
 *   Forward : A 0–3, B 3–5, C 3–7, D 7–9, E 9–10  → 总工期 10 天
 *   Backward: E LS 9, D LS 7, C LS 3, B LS 5, A LS 0
 *   Float   : B has 2 days of float, everything else is critical.
 *   Critical path: A → C → D → E
 */

const test = require("node:test");
const assert = require("node:assert/strict");
const { computeCPM } = require("../cpm.js");

const example = [
  { id: "A", name: "土方开挖", duration: 3, predecessors: [] },
  { id: "B", name: "垫层施工", duration: 2, predecessors: ["A"] },
  { id: "C", name: "基础施工", duration: 4, predecessors: ["A"] },
  { id: "D", name: "主体结构", duration: 2, predecessors: ["B", "C"] },
  { id: "E", name: "竣工验收", duration: 1, predecessors: ["D"] },
];

function byId(result) {
  return Object.fromEntries(result.tasks.map((t) => [t.id, t]));
}

test("known example: total duration and critical path", () => {
  const result = computeCPM(example);
  assert.equal(result.totalDuration, 10);
  assert.deepEqual(result.criticalPath, ["A", "C", "D", "E"]);
  assert.deepEqual(result.criticalTaskIds.sort(), ["A", "C", "D", "E"]);
});

test("known example: ES/EF/LS/LF/float for every task", () => {
  const t = byId(computeCPM(example));
  // [es, ef, ls, lf, totalFloat]
  const expected = {
    A: [0, 3, 0, 3, 0],
    B: [3, 5, 5, 7, 2],
    C: [3, 7, 3, 7, 0],
    D: [7, 9, 7, 9, 0],
    E: [9, 10, 9, 10, 0],
  };
  for (const [id, [es, ef, ls, lf, totalFloat]] of Object.entries(expected)) {
    assert.equal(t[id].es, es, `${id} ES`);
    assert.equal(t[id].ef, ef, `${id} EF`);
    assert.equal(t[id].ls, ls, `${id} LS`);
    assert.equal(t[id].lf, lf, `${id} LF`);
    assert.equal(t[id].totalFloat, totalFloat, `${id} float`);
    assert.equal(t[id].critical, totalFloat === 0, `${id} critical`);
  }
});

test("simple chain: everything is critical", () => {
  const result = computeCPM([
    { id: "1", duration: 5, predecessors: [] },
    { id: "2", duration: 5, predecessors: ["1"] },
    { id: "3", duration: 5, predecessors: ["2"] },
  ]);
  assert.equal(result.totalDuration, 15);
  assert.deepEqual(result.criticalPath, ["1", "2", "3"]);
});

test("zero-duration milestone is allowed", () => {
  const result = computeCPM([
    { id: "A", duration: 4, predecessors: [] },
    { id: "M", name: "里程碑", duration: 0, predecessors: ["A"] },
    { id: "B", duration: 2, predecessors: ["M"] },
  ]);
  assert.equal(result.totalDuration, 6);
  assert.deepEqual(result.criticalPath, ["A", "M", "B"]);
});

test("cycle is rejected with a clear error", () => {
  assert.throws(
    () =>
      computeCPM([
        { id: "A", duration: 1, predecessors: ["C"] },
        { id: "B", duration: 1, predecessors: ["A"] },
        { id: "C", duration: 1, predecessors: ["B"] },
      ]),
    /循环/
  );
});

test("unknown predecessor is rejected", () => {
  assert.throws(
    () => computeCPM([{ id: "A", duration: 1, predecessors: ["Z"] }]),
    /不存在/
  );
});

test("duplicate ids, self-reference and bad durations are rejected", () => {
  assert.throws(
    () =>
      computeCPM([
        { id: "A", duration: 1, predecessors: [] },
        { id: "A", duration: 2, predecessors: [] },
      ]),
    /重复/
  );
  assert.throws(
    () => computeCPM([{ id: "A", duration: 1, predecessors: ["A"] }]),
    /自己/
  );
  assert.throws(
    () => computeCPM([{ id: "A", duration: -1, predecessors: [] }]),
    /持续时间/
  );
  assert.throws(() => computeCPM([]), /至少/);
});
