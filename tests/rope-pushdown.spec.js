const { test, expect } = require("@playwright/test");
const { pinDate, PIN } = require("./helpers/pin-date");

const ROPE = "Rope Triceps Pushdown";
const UPPER = [
  "Band-Assisted Chin-Up / Pull-Up",
  "Cable Row",
  "Dumbbell Incline Press",
  "Cable Fly (high to low)",
  "Dumbbell Lateral Raise",
  "Face Pull",
  "Drag Curl",
  ROPE
];
const SIG = UPPER.join("|");

function ropeRow(n){
  return { n: n, weight: 150, reps: 12, confirmed: true, note: "", source: "manual", planned: false };
}

function seedPayload(){
  const sets = [1, 2, 3].map(ropeRow);
  const history = [{
    id: "2026-11-28-2",
    date: "2026-11-28",
    dayId: 2,
    dayTitle: "Upper A — Back, Shoulders & Arms",
    doneCount: 1,
    total: 8,
    exercises: [{
      name: ROPE,
      weight: "150x12, 150x12, 150x12",
      bonus: "",
      topSet: null,
      sets: sets.map(function(s){
        return { n: s.n, weight: s.weight, reps: s.reps, note: "", confirmed: true, source: "manual" };
      })
    }]
  }];
  const grid = {};
  grid[ROPE] = sets;
  return {
    history: JSON.stringify(history),
    grid: JSON.stringify(grid),
    sig: SIG,
    progress: JSON.stringify({ "7": true }),
    weights: JSON.stringify({ "7": "150" })
  };
}

test("Upper A rope pushdown is 2x10-12 and a saved 3-set session still shows 3 rows", async function({ page }){
  const errors = [];
  page.on("pageerror", function(err){ errors.push(String(err)); });
  page.on("console", function(msg){ if (msg.type()==="error") errors.push(msg.text()); });
  await page.route("https://api.jsonbin.io/**", function(route){
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ record: { updatedAt: 1, data: {} }, metadata: { id: "6ae6c009ac6210605a62d670" } })
    });
  });

  const seed = seedPayload();
  await page.addInitScript(function(payload){
    localStorage.setItem("m165-history", payload.history);
    localStorage.setItem("m165-setgrid-draft-2026-11-28-2", payload.grid);
    localStorage.setItem("m165-sig-day-2", payload.sig);
    localStorage.setItem("m165-progress-day-2", payload.progress);
    localStorage.setItem("m165-weights-day-2", payload.weights);
    localStorage.setItem("m165-seed-v2", "1");
    localStorage.setItem("m165-seed-hist-v4", "1");
    localStorage.setItem("m165-seed-lowera-20261120", "1");
    localStorage.setItem("m165-seed-profile-v4d", "1");
    localStorage.setItem("m165-seed-supps-v4c", "1");
    localStorage.setItem("m165-sync-id", "6ae6c009ac6210605a62d670");
    localStorage.setItem("m165-sync-updatedAt", "9999999999999");
    window.__ropeSeed = payload;
  }, seed);

  await pinDate(page, ...PIN.sat);
  await page.goto("/index.html");
  await page.waitForFunction(function(){ return window.__m165SelfCheckOk === true || window.__m165SelfCheckOk === false; });
  const check = await page.evaluate(function(){
    return {
      ok: window.__m165SelfCheckOk,
      bad: (window.__m165SelfCheck || []).filter(function(r){ return !r.ok; }).map(function(r){ return r.name; }),
      heads: window.__m165HeadOk
    };
  });
  expect(check).toEqual({ ok: true, bad: [], heads: true });

  await page.evaluate(function(){
    store.set(CYCLE_KEY, localISO(getAnchorFriday()));
    state.view = "workout";
    state.dayIdx = 1;
    state.logDate = "2026-11-28";
    state.open = { 7: true };
    loadDay(1);
    renderApp();
  });

  const card = page.locator(".card").filter({ has: page.locator(".ex-name", { hasText: ROPE }) });
  await expect(card.locator(".ex-name")).toContainText(ROPE);
  await expect(card.locator(".stat", { hasText: "Sets" }).locator(".v")).toHaveText("2");
  await expect(card.locator(".stat", { hasText: "Reps" }).locator(".v")).toHaveText("10-12");
  await expect(card.locator(".stat", { hasText: "Rest" }).locator(".v")).toHaveText("60s");
  await expect(card.locator(".stat", { hasText: "Tempo" }).locator(".v")).toHaveText("2-0-2-0");
  await expect(card.locator('tbody tr[data-n]')).toHaveCount(3);
  for (const n of [1, 2, 3]){
    const row = card.locator('tr[data-n="' + n + '"]');
    await expect(row.locator(".sg-w")).toHaveValue("150");
    await expect(row.locator(".sg-r")).toHaveValue("12");
  }

  const upper = await page.evaluate(function(){
    return Array.from(document.querySelectorAll(".card")).map(function(node){
      var stats = {};
      node.querySelectorAll(".stat").forEach(function(s){
        var k = s.querySelector(".k");
        var v = s.querySelector(".v");
        if (k && v) stats[k.textContent.trim()] = v.textContent.trim();
      });
      return {
        name: node.querySelector(".ex-name").textContent.trim(),
        sets: stats.Sets,
        reps: stats.Reps,
        rows: node.querySelectorAll("tbody tr[data-n]").length
      };
    });
  });
  expect(upper).toEqual([
    { name: "Band-Assisted Chin-Up / Pull-Up", sets: "4", reps: "8-10", rows: 4 },
    { name: "Cable Row", sets: "3", reps: "10", rows: 3 },
    { name: "Dumbbell Incline Press", sets: "3", reps: "8-10", rows: 3 },
    { name: "Cable Fly (high to low)", sets: "2", reps: "12-15", rows: 2 },
    { name: "Dumbbell Lateral Raise", sets: "3", reps: "15", rows: 3 },
    { name: "Face Pull", sets: "2", reps: "15", rows: 2 },
    { name: "Drag Curl", sets: "2", reps: "10-12", rows: 2 },
    { name: ROPE, sets: "2", reps: "10-12", rows: 3 }
  ]);

  await page.evaluate(function(){
    state.logDate = "2026-01-03";
    state.open = { 7: true };
    renderApp();
  });
  const blank = page.locator(".card").filter({ has: page.locator(".ex-name", { hasText: ROPE }) });
  await expect(blank.locator(".stat", { hasText: "Sets" }).locator(".v")).toHaveText("2");
  await expect(blank.locator('tbody tr[data-n]')).toHaveCount(2);
  for (const n of [1, 2]){
    const row = blank.locator('tr[data-n="' + n + '"]');
    await expect(row.locator(".sg-w")).toHaveValue("");
    await expect(row.locator(".sg-r")).toHaveValue("");
  }

  await page.evaluate(function(){
    state.logDate = "2026-11-28";
    state.open = { 7: true };
    renderApp();
  });
  const again = page.locator(".card").filter({ has: page.locator(".ex-name", { hasText: ROPE }) });
  await expect(again.locator('tbody tr[data-n]')).toHaveCount(3);
  await expect(again.locator('tr[data-n="1"] .sg-w')).toHaveValue("150");
  await expect(again.locator('tr[data-n="3"] .sg-r')).toHaveValue("12");

  const stored = await page.evaluate(function(){
    return {
      history: localStorage.getItem("m165-history"),
      grid: localStorage.getItem("m165-setgrid-draft-2026-11-28-2"),
      sig: localStorage.getItem("m165-sig-day-2"),
      progress: localStorage.getItem("m165-progress-day-2"),
      weights: localStorage.getItem("m165-weights-day-2"),
      seed: window.__ropeSeed
    };
  });
  expect(stored.history).toBe(stored.seed.history);
  expect(stored.grid).toBe(stored.seed.grid);
  expect(stored.sig).toBe(stored.seed.sig);
  expect(stored.progress).toBe(stored.seed.progress);
  expect(stored.weights).toBe(stored.seed.weights);

  const session = JSON.parse(stored.history).filter(function(h){ return h.id === "2026-11-28-2"; })[0];
  expect(session.exercises).toHaveLength(1);
  expect(session.exercises[0].name).toBe(ROPE);
  expect(session.exercises[0].sets.map(function(s){ return s.weight + "x" + s.reps; })).toEqual(["150x12", "150x12", "150x12"]);

  const noisy = errors.filter(function(e){
    return e.indexOf("Failed to register a ServiceWorker") < 0 && e.indexOf("favicon") < 0;
  });
  expect(noisy).toEqual([]);
});
