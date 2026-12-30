import test from "node:test";
import assert from "node:assert/strict";
import {
  dateKey,
  shortDate,
  filtered,
  dueRoles,
  salarySignal,
  range,
  escape,
  learningPlan,
  requestStageChange,
} from "../shortlist/web/logic.mjs";

const base = {
  stage: "Saved",
  mode: "Remote",
  company: "Example",
  title: "Systems Engineer",
  base_min: 6000,
  base_max: 7000,
  variable: 3000,
  currency: "USD",
  match: { score: 0 },
};
const roles = [
  { ...base, id: 1, due: "", match: { score: null } },
  { ...base, id: 2, due: "2027-01-01", match: { score: 87 } },
  { ...base, id: 3, mode: "Hybrid", due: "2026-12-31" },
  { ...base, id: 4, stage: "Closed", due: "2026-12-31" },
];
const profile = { currency: "USD", target: 8000 };
const select = (opts) =>
  filtered(roles, { closed: false, query: "", ...opts }, profile, "2026-12-31").map((r) => r.id);

test("dates stay local over midnight and a year boundary", () => {
  const day = new Date(2026, 11, 31, 23, 59);
  assert.equal(dateKey(day), "2026-12-31");
  assert.equal(shortDate("2027-01-01", day), "Tomorrow");
  assert.equal(shortDate("2026-12-31", day), "Today");
  assert.deepEqual(
    dueRoles(roles, "2026-12-31").map((r) => r.id),
    [3]
  );
});

test("date sort places unscheduled jobs last and skill sort retains zero", () => {
  assert.deepEqual(select({ sort: "due" }), [3, 2, 1]);
  assert.deepEqual(select({ sort: "fit" }), [2, 3, 1]);
});

test("search combines terms across fields", () => {
  assert.deepEqual(select({ query: "engineer example", mode: "Remote" }), [1, 2]);
  assert.deepEqual(select({ due: true }), [3]);
  assert.deepEqual(select({ closed: true }), [4]);
});

test("base listing status is independent of the currency and profile target", () => {
  const jobs = [
    { ...base, id: 1, base_min: null, base_max: null },
    { ...base, id: 2, currency: "EUR", base_min: null, base_max: null, variable: 2500 },
    { ...base, id: 3, base_min: 0, base_max: 0 },
    { ...base, id: 4, currency: "EUR" },
  ];
  for (const settings of [profile, { currency: "USD", target: null }]) {
    const ids = (pay) => filtered(jobs, { closed: false, query: "", pay }, settings).map((r) => r.id);
    assert.deepEqual(ids("Base unknown"), [1, 2]);
    assert.deepEqual(ids("Base listed"), [3, 4]);
  }
});

test("commission and foreign currency never count toward base", () => {
  assert.equal(salarySignal(base, profile), "Below target");
  assert.equal(salarySignal({ ...base, base_max: 8500 }, profile), "Range overlaps target");
  assert.equal(salarySignal({ ...base, currency: "EUR" }, profile), "Different currency");
  assert.equal(range({ ...base, base_min: null }), "Not listed");
  assert.equal(range({ ...base, base_min: 0, base_max: 0 }), "$0");
});

test("skill plan measures gains across scored open roles only", () => {
  const withGaps = {
    ...base,
    match: {
      score: 50,
      evidence: [
        { skill: "Python", weight: 2, matched: true },
        { skill: "SQL", weight: 2, matched: false },
      ],
    },
  };
  const covered = {
    ...base,
    match: { score: 100, evidence: [{ skill: "Python", weight: 1, matched: true }] },
  };
  assert.deepEqual(learningPlan([withGaps, covered, roles[0], { ...withGaps, stage: "Closed" }], profile), [
    { skill: "SQL", count: 1, meetingTarget: 0, gain: 25 },
  ]);
});

test("a stale stage write never leaves the requested stage on a native select", async () => {
  const control = { value: "Interview" };
  const save = async (id, patch) => {
    assert.equal(control.value, "Saved");
    assert.equal(id, 2);
    assert.deepEqual(patch, { stage: "Interview" });
    throw new Error("stale revision");
  };
  await assert.rejects(requestStageChange(roles[1], control.value, save, control), /stale revision/);
  assert.equal(control.value, "Saved");
  assert.equal(roles[1].stage, "Saved");
});

test("only a valid changed stage reaches the save callback", () => {
  const writes = [];
  const persist = (id, patch) => writes.push({ id, patch });
  requestStageChange(roles[1], "Saved", persist);
  requestStageChange(roles[1], "Bad", persist);
  requestStageChange(roles[1], "Interview", persist);
  assert.deepEqual(writes, [{ id: 2, patch: { stage: "Interview" } }]);
});

test("display text escapes markup and attribute delimiters", () => {
  assert.equal(escape('<div title="Bob\'s">&'), "&lt;div title=&quot;Bob&#39;s&quot;&gt;&amp;");
});
