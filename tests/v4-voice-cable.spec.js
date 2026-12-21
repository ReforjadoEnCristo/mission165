const { test, expect } = require("@playwright/test");
const { pinDate, PIN } = require("./helpers/pin-date");

async function boot(page){
  await page.route("https://api.jsonbin.io/**", function(route){
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ record: { updatedAt: 1, data: {} }, metadata: { id: "6ae6c009ac6210605a62d670" } })
    });
  });
  await page.addInitScript(function(){
    ["m165-seed-v2","m165-seed-hist-v4","m165-seed-lowera-20261120","m165-seed-profile-v4d","m165-seed-supps-v4c"].forEach(function(k){
      localStorage.setItem(k, "1");
    });
    localStorage.setItem("m165-sync-id", "6ae6c009ac6210605a62d670");
    localStorage.setItem("m165-sync-updatedAt", "9999999999999");
    localStorage.setItem("m165-cycle-start", "2026-12-18");
  });
  await pinDate(page, ...PIN.sat);
  await page.goto("/index.html");
  await page.waitForFunction(function(){ return window.__m165SelfCheckOk === true; });
}

test("voice shortcuts do not relabel history and Dec 4 leg-press rows stay out of recommendations", async function({ page }){
  await boot(page);
  const result = await page.evaluate(function(){
    var history = [
      { id: "old-squat", date: "2026-11-01", dayId: 1, dayTitle: "Old", exercises: [
        { name: "Barbell Back Squat", weight: "300x5", topSet: { weight: 300, reps: 5 }, sets: [{ n: 1, weight: 300, reps: 5 }] }
      ]},
      { id: "2026-12-04-1", date: "2026-12-04", dayId: 1, dayTitle: "Lower A", exercises: [
        { name: "Deep Leg Press", weight: "793x10, 993x8", sets: [{ n: 1, weight: 793, reps: 10 }, { n: 2, weight: 993, reps: 8 }] },
        { name: "Leg Press Calf Raise", weight: "180x12", sets: [{ n: 1, weight: 180, reps: 12 }] }
      ]},
      { id: "2026-12-05-1", date: "2026-12-05", dayId: 1, dayTitle: "Lower A", exercises: [
        { name: "Deep Leg Press", weight: "200x10", sets: [{ n: 1, weight: 200, reps: 10 }] }
      ]},
      { id: "row-old", date: "2026-11-02", dayId: 4, dayTitle: "Old row", exercises: [
        { name: "Single-Arm Cable Row", weight: "70x10", sets: [{ n: 1, weight: 70, reps: 10 }] }
      ]}
    ];
    var before = JSON.stringify(history);
    localStorage.setItem("m165-history", before);
    loadHistory();
    var spoken = normalizePendingPayload({ entries: [{ date: "2026-12-19", dayId: 1, exercises: [{ name: "leg press", sets: [{ n: 1, weight: 180, reps: 10 }] }] }] });
    applyPendingListToGrids(spoken);
    var grid = loadSetGrid("2026-12-19", 1);
    return {
      storedSpoken: spoken[0].exercises[0].name,
      gridNames: Object.keys(grid),
      historyName: state.history.filter(function(h){ return h.id === "old-squat"; })[0].exercises[0].name,
      historyRaw: localStorage.getItem("m165-history") === before,
      leg: recommendedLoad("Deep Leg Press"),
      calf: recommendedLoad("Leg Press Calf Raise"),
      heel: recommendedLoad("Heel-Raised Smith Squat"),
      cable: recommendedLoad("Cable Row"),
      single: recommendedLoad("Single-Arm Cable Row")
    };
  });
  expect(result.storedSpoken).toBe("Deep Leg Press");
  expect(result.gridNames).toContain("Deep Leg Press");
  expect(result.historyName).toBe("Barbell Back Squat");
  expect(result.historyRaw).toBe(true);
  expect(result.leg).toEqual({ weight: 200, date: "2026-12-05", set: 1, sourceName: "Deep Leg Press" });
  expect(result.calf.weight).toBe(180);
  expect(result.heel).toBe(null);
  expect(result.cable).toBe(null);
  expect(result.single.weight).toBe(70);

  const mixed = await page.evaluate(function(){
    var day = {
      id: "2026-12-04-mix",
      date: "2026-12-04",
      dayId: 1,
      exercises: [{
        name: "Deep Leg Press",
        weight: "793x8, 993x8, 450x10",
        topSet: { weight: 993, reps: 8 },
        sets: [
          { n: 3, weight: 793, reps: 8 },
          { n: 4, weight: 993, reps: 8 },
          { n: 1, weight: 450, reps: 10 }
        ]
      }]
    };
    var older = {
      id: "2026-11-20-lp",
      date: "2026-11-20",
      dayId: 1,
      exercises: [{ name: "Leg Press", sets: [{ n: 1, weight: 450, reps: 10 }], topSet: { weight: 450, reps: 10 } }]
    };
    var before = JSON.stringify(day);
    state.history = [day, older];
    var load = recommendedLoad("Deep Leg Press");
    var last = lastWeightFor("Deep Leg Press");
    var tops = last2TopSetsFor("Deep Leg Press");
    var prog = getProgressionSuggestion({ reps: "10", primary: ["quads"] }, tops);
    var aliasOnly = recommendedLoad("Deep Leg Press", [{
      date: "2026-12-04",
      exercises: [{ name: "leg press", weight: "993", topSet: { weight: 793, reps: 6 }, sets: [{ n: 4, weight: 793, reps: 6 }, { n: 2, weight: 993, reps: 8 }] }]
    }, older]);
    return {
      untouched: JSON.stringify(day) === before,
      load: load,
      last: last,
      tops: tops,
      prog: prog,
      aliasOnly: aliasOnly
    };
  });
  expect(mixed.untouched).toBe(true);
  expect(mixed.load).toMatchObject({ weight: 450, set: 1, date: "2026-12-04" });
  expect(mixed.last).toMatchObject({ weight: "450", date: "2026-12-04" });
  expect(mixed.tops.map(function(t){ return t.weight; })).toEqual([450, 450]);
  expect(mixed.prog.status).toBe("increase");
  expect(mixed.prog.currentWeight).toBe(450);
  expect(mixed.prog.reason).not.toContain("793");
  expect(mixed.prog.reason).not.toContain("993");
  expect(mixed.aliasOnly).toMatchObject({ weight: 450, date: "2026-11-20" });
});

test("an old squat draft is kept and is not copied onto a different lift", async function({ page }){
  await page.addInitScript(function(){
    localStorage.setItem("m165-sig-day-1", "Banded Barbell Hip Thrust|Barbell Back Squat|Deep Leg Press");
    localStorage.setItem("m165-weights-day-1", JSON.stringify({ "1": "315" }));
    localStorage.setItem("m165-topset-day-1", JSON.stringify({ "1": { weight: "315", reps: "5" } }));
  });
  await boot(page);
  const draft = await page.evaluate(function(){
    loadDay(0);
    var kept = JSON.parse(localStorage.getItem("m165-preserved-drafts") || "{}");
    var slot = kept["1|Barbell Back Squat"];
    return {
      slot: slot,
      split: state.weights[2] || "",
      press: state.weights[1] || ""
    };
  });
  expect(draft.slot.weights).toBe("315");
  expect(draft.slot.topSets.weight).toBe("315");
  expect(draft.press).not.toBe("315");
  expect(draft.split).not.toBe("315");
});

test("a cable machine can be saved on one set without breaking an older row", async function({ page }){
  await boot(page);
  await page.evaluate(function(){
    state.view = "workout";
    state.dayIdx = 1;
    state.logDate = "2026-12-19";
    state.open = { 1: true };
    loadDay(1);
    renderApp();
  });
  const card = page.locator(".card").filter({ has: page.locator(".ex-name", { hasText: /^Cable Row$/ }) });
  await card.locator("tr[data-n='1'] .sg-w").fill("100");
  await card.locator("tr[data-n='1'] .sg-r").fill("10");
  await card.locator(".sg-m[data-n='1']").selectOption("lf-2");
  await card.locator("tr[data-n='1'] .sg-c").check();
  const saved = await page.evaluate(function(){
    var grid = loadSetGrid("2026-12-19", 2);
    var legacy = mergeSetRows(
      [{ n: 1, weight: 80, reps: 10, confirmed: true, loggedAt: 1000 }],
      [{ n: 1, weight: 80, reps: 10, loggedAt: 1200 }]
    );
    return { row: grid["Cable Row"][0], legacy: legacy.rows.length, legacyMachine: legacy.rows[0].machine || "" };
  });
  expect(saved.row.weight).toBe(100);
  expect(saved.row.reps).toBe(10);
  expect(saved.row.machine).toBe("lf-2");
  expect(saved.legacy).toBe(1);
  expect(saved.legacyMachine).toBe("");
});
