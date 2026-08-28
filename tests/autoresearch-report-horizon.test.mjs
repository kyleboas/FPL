import test from "node:test";
import assert from "node:assert/strict";

import { reportPlanningEndGw } from "../autoresearch-fpl/run.mjs";

test("uses a rolling six-gameweek report horizon by default", () => {
  assert.equal(reportPlanningEndGw(2), 7);
  assert.equal(reportPlanningEndGw(10), 15);
});

test("caps the report horizon at GW38", () => {
  assert.equal(reportPlanningEndGw(36, 6), 38);
  assert.equal(reportPlanningEndGw(38, 6), 38);
});

test("accepts a configured positive horizon", () => {
  assert.equal(reportPlanningEndGw(5, 3), 7);
  assert.equal(reportPlanningEndGw(5, 0), 5);
});
