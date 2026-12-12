import assert from "node:assert/strict";
import test from "node:test";
import { linear, scoreByteFloor, scoreBytes, scoreGrowth, scoreLateGrowth, scoreLegacy, scoreRetired } from "./score.mjs";

const xs = Array.from({ length: 30 }, (_, i) => i + 1);

test("직선의 기울기를 정확히 구한다", () => {
  assert.ok(Math.abs(linear(xs, xs.map(x => 3 * x + 7)).slope - 3) < 1e-9);
});
test("매회 누적과 격회 누적은 FAIL", () => {
  assert.equal(scoreGrowth(xs, xs.map(x => 100 + x)).fail, true);
  assert.equal(scoreGrowth(xs, xs.map(x => 100 + Math.ceil(x / 2))).fail, true);
});
test("일정한 개수는 PASS이며 한 번만 남은 객체는 L1이 맡는다", () => {
  assert.equal(scoreGrowth(xs, xs.map(() => 101)).fail, false);
  assert.equal(scoreRetired(1).fail, true);
  assert.equal(scoreRetired(0).fail, false);
});
test("후반 판정은 계단은 통과시키고 매회·격회 누적은 잡는다", () => {
  const step = xs.map(x => x < 5 ? 916 : x === 5 ? 930 : 947);
  assert.equal(scoreGrowth(xs, step).fail, true);
  assert.equal(scoreLateGrowth(xs, step).fail, false);
  assert.equal(scoreLateGrowth(xs, xs.map(x => 100 + x)).fail, true);
  assert.equal(scoreLateGrowth(xs, xs.map(x => 100 + Math.ceil(x / 2))).fail, true);
});
test("증감을 반복하는 잡음은 PASS", () => {
  assert.equal(scoreGrowth(xs, xs.map(x => 100 + (x % 2) * 5)).fail, false);
});
test("2% 규칙은 중간 최고점도 본다", () => {
  assert.equal(scoreLegacy([100, 103, 100]).fail, true);
  assert.equal(scoreLegacy([100, 102, 100]).fail, false);
});
test("바이트 기울기는 신뢰구간 하한으로 판정한다", () => {
  assert.equal(scoreBytes(xs, xs.map(x => 1e6 + 100 * x)).fail, true);
  assert.equal(scoreBytes(xs, xs.map(x => 1e6 + (x % 2) * 1000)).fail, false);
});
test("바이트 하한은 잡음 수준의 기울기를 통과시킨다", () => {
  assert.equal(scoreByteFloor(xs, xs.map(x => 1e6 + x)).fail, false);
  assert.equal(scoreByteFloor(xs, xs.map(x => 1e6 + 50 * x)).fail, true);
});
test("누락된 값은 0으로 취급하지 않는다", () => {
  assert.throws(() => linear(xs, [NaN, ...xs.slice(1)]));
});
