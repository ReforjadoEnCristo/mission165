const { test, expect } = require("@playwright/test");

/* Day-picker tests. All data below is synthetic. The sync service is mocked. */
const BIN = "6ae6c009ac6210605a62d670";

async function boot(page, y, mo, d, h, mi, seed){
  await page.route("https://api.jsonbin.io/**", function(route){
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ record: { updatedAt: 1, data: {} }, metadata: { id: BIN } })
    });
  });
  await page.addInitScript(function(args){
    if (localStorage.getItem("m165-test-seeded")) return;
    localStorage.setItem("m165-test-seeded", "1");
    localStorage.setItem("m165-sync-id", args.bin);
    localStorage.setItem("m165-sync-updatedAt", "9999999999999");
    ["m165-seed-v2","m165-seed-hist-v4","m165-seed-lowera-20261120","m165-seed-profile-v4d","m165-seed-supps-v4c"].forEach(function(k){
      localStorage.setItem(k, "1");
    });
    Object.keys(args.seed || {}).forEach(function(k){ localStorage.setItem(k, args.seed[k]); });
  }, { bin: BIN, seed: seed || {} });
  await page.clock.install({ time: new Date(y, mo - 1, d, h, mi, 0) });
  await page.goto("/index.html");
  await page.waitForFunction(function(){ return window.__m165SelfCheckOk === true; });
}
const snap = function(page){
  return page.evaluate(function(){
    return {
      dayIdx: state.dayIdx, logDate: state.logDate,
      selDate: dayDateISO(state.dayIdx), progress: JSON.stringify(state.progress),
      modal: !!document.getElementById("dateChoice"),
      notice: !!state.rolloverNotice
    };
  });
};

test("all seven weekdays open the right workout", async function({ page }){
  // Dec 18 2026 is a Friday
  const expectIdx = { 18: 0, 19: 1, 20: 2, 21: 3, 22: 0, 23: 0, 24: 0 };
  for (const day of Object.keys(expectIdx)){
    await page.context().clearCookies();
    const p = await page.context().newPage();
    await boot(p, 2026, 12, Number(day), 9, 0);
    const s = await snap(p);
    expect(s.dayIdx, "Dec " + day).toBe(expectIdx[day]);
    if (Number(day) <= 21){
      expect(s.selDate).toBe("2026-12-" + day);
      expect(s.logDate).toBe("2026-12-" + day);
    } else {
      expect(s.selDate).toBe("2026-12-25"); // Tue-Thu preview the upcoming Friday
      expect(s.logDate).toBe("2026-12-" + day);
    }
    await p.close();
  }
});

test("header shows today, workout date and logging date", async function({ page }){
  await boot(page, 2026, 12, 20, 9, 0);
  const txt = await page.locator(".datebar").innerText();
  expect(txt).toContain("Sun, Dec 20");
  expect(txt).toContain("Day 3");
});

test("mismatch asks, shows real dates, and each choice works", async function({ page }){
  await boot(page, 2026, 12, 20, 9, 0);
  await page.locator(".day-tab").nth(1).click();
  const box = page.locator("#dateChoice");
  await expect(box).toBeVisible();
  await expect(box.locator(".dc-sel")).toContainText("Sat, Dec 19");
  await expect(box.locator(".dc-today")).toContainText("Sun, Dec 20");
  await box.locator(".dc-sel").click();
  let s = await snap(page);
  expect([s.dayIdx, s.logDate, s.modal]).toEqual([1, "2026-12-19", false]);
  await page.locator(".day-tab").nth(3).click();
  await page.locator("#dateChoice .dc-today").click();
  s = await snap(page);
  expect([s.dayIdx, s.logDate]).toEqual([3, "2026-12-20"]);
});

test("cancel restores the previous selection", async function({ page }){
  await boot(page, 2026, 12, 20, 9, 0);
  await page.locator(".day-tab").nth(0).click();
  await page.locator("#dateChoice .dc-cancel").click();
  const s = await snap(page);
  expect([s.dayIdx, s.logDate, s.modal]).toEqual([2, "2026-12-20", false]);
});

test("Tue-Thu preview asks before the first log and does not check anything on cancel", async function({ page }){
  await boot(page, 2026, 12, 22, 9, 0);
  await page.locator(".card .chk").first().click();
  await expect(page.locator("#dateChoice")).toBeVisible();
  await page.locator("#dateChoice .dc-cancel").click();
  let s = await snap(page);
  expect(s.progress).toBe("{}");
  await page.locator(".card .chk").first().click();
  await page.locator("#dateChoice .dc-today").click();
  await page.locator(".card .chk").first().click();
  s = await snap(page);
  expect(s.modal).toBe(false);
  expect(s.progress).not.toBe("{}");
  expect(s.logDate).toBe("2026-12-22");
});

test("idle app follows midnight to the next day", async function({ page }){
  await boot(page, 2026, 12, 20, 23, 59);
  await page.clock.runFor(60000);
  const s = await snap(page);
  expect([s.dayIdx, s.logDate]).toEqual([3, "2026-12-21"]);
});

test("midnight never switches an unfinished workout; user chooses", async function({ page }){
  await boot(page, 2026, 12, 20, 23, 59);
  await page.locator(".card .chk").first().click();
  const before = await snap(page);
  await page.clock.runFor(60000);
  let s = await snap(page);
  expect([s.dayIdx, s.logDate, s.notice]).toEqual([2, "2026-12-20", true]);
  expect(s.progress).toBe(before.progress);
  await page.locator(".rollover .keep").click();
  s = await snap(page);
  expect([s.dayIdx, s.logDate, s.notice]).toEqual([2, "2026-12-20", false]);
});

test("midnight switch button moves to the new day and keeps the old entry", async function({ page }){
  await boot(page, 2026, 12, 20, 23, 59);
  await page.locator(".card .chk").first().click();
  await page.clock.runFor(60000);
  await page.locator(".rollover .go").click();
  const s = await snap(page);
  expect([s.dayIdx, s.logDate]).toEqual([3, "2026-12-21"]);
  const hist = await page.evaluate(function(){ return JSON.parse(localStorage.getItem("m165-history") || "[]"); });
  expect(hist.filter(function(h){ return h.date === "2026-12-20" && h.dayId === 3; }).length).toBe(1);
});

test("background and reopen on a new day switches an idle app", async function({ page }){
  await boot(page, 2026, 12, 19, 22, 0);
  await page.clock.setSystemTime(new Date(2026, 11, 20, 8, 0, 0));
  await page.evaluate(function(){ document.dispatchEvent(new Event("visibilitychange")); });
  const s = await snap(page);
  expect([s.dayIdx, s.logDate]).toEqual([2, "2026-12-20"]);
});

test("a deliberately chosen past date is never changed silently", async function({ page }){
  await boot(page, 2026, 12, 20, 23, 59);
  await page.locator(".logfor-btn.yest").click();
  await page.locator(".card .chk").first().click();
  await page.locator("#dateChoice .dc-today").click(); // confirm the logging date (Sat Dec 19)
  await page.clock.runFor(60000);
  const s = await snap(page);
  expect([s.dayIdx, s.logDate, s.notice]).toEqual([2, "2026-12-19", true]);
});

test("history, blank per-set fields and voice drafts are untouched by day changes", async function({ page }){
  const hist = JSON.stringify([
    { id: "2026-12-18-1", date: "2026-12-18", dayId: 1, dayTitle: "Sample Lower", doneCount: 1, total: 7,
      exercises: [{ name: "Sample Exercise", weight: "100", bonus: "", topSet: null }], durationMin: 30 }
  ]);
  const grid = JSON.stringify({ "Sample Exercise": [{ n: 1, weight: "", reps: "", source: "voice" }, { n: 2, weight: 100, reps: 8, source: "voice" }], _notes: {} });
  const seed = { "m165-history": hist, "m165-setgrid-draft-2026-12-19-2": grid };
  await boot(page, 2026, 12, 20, 9, 0, seed);
  await page.locator(".day-tab").nth(1).click();
  await page.locator("#dateChoice .dc-sel").click();
  await page.locator(".day-tab").nth(3).click();
  await expect(page.locator("#dateChoice")).toBeVisible();
  await page.locator("#dateChoice .dc-today").click();
  await page.clock.setSystemTime(new Date(2026, 11, 21, 9, 0, 0));
  await page.evaluate(function(){ window.dispatchEvent(new Event("focus")); });
  const after = await page.evaluate(function(){
    return {
      hist: localStorage.getItem("m165-history"),
      grid: localStorage.getItem("m165-setgrid-draft-2026-12-19-2"),
      progress: JSON.stringify(state.progress)
    };
  });
  expect(after.hist).toBe(hist);
  expect(after.grid).toBe(grid);
  expect(after.progress).toBe("{}"); // recorded data never auto-checks an exercise
});

test("saving the same day twice does not duplicate the history entry", async function({ page }){
  await boot(page, 2026, 12, 20, 9, 0);
  await page.locator(".card .chk").first().click();
  await page.evaluate(function(){ saveHistoryEntry(); saveHistoryEntry(); });
  const n = await page.evaluate(function(){
    return JSON.parse(localStorage.getItem("m165-history") || "[]").filter(function(h){ return h.id === "2026-12-20-3"; }).length;
  });
  expect(n).toBe(1);
});

test("Yesterday and the custom date control also ask before logging", async function({ page }){
  await boot(page, 2026, 12, 20, 9, 0);
  await page.locator(".logfor-btn.yest").click();
  await page.locator(".card .chk").first().click();
  await expect(page.locator("#dateChoice")).toBeVisible();
  await expect(page.locator("#dateChoice .dc-today")).toContainText("Sat, Dec 19");
  await page.locator("#dateChoice .dc-cancel").click();
  expect((await snap(page)).progress).toBe("{}");
  await page.locator(".logfor-date").fill("2026-12-15");
  await page.locator(".card .chk").first().click();
  await expect(page.locator("#dateChoice")).toBeVisible();
  await page.locator("#dateChoice .dc-today").click();
  await page.locator(".card .chk").first().click();
  const s = await snap(page);
  expect(s.logDate).toBe("2026-12-15");
  expect(s.progress).not.toBe("{}");
});

test("an unfinished Monday keeps its calendar date after midnight; switching to the Tuesday preview still asks", async function({ page }){
  await boot(page, 2026, 12, 21, 23, 59);
  await page.locator(".card .chk").first().click();
  await page.clock.runFor(60000);
  let s = await snap(page);
  expect([s.dayIdx, s.selDate, s.logDate]).toEqual([3, "2026-12-21", "2026-12-21"]);
  await expect(page.locator(".datebar")).toContainText("Dec 21");
  await page.locator(".rollover .go").click();
  s = await snap(page);
  expect([s.dayIdx, s.selDate, s.logDate]).toEqual([0, "2026-12-25", "2026-12-22"]);
  await page.locator(".card .chk").first().click();
  await expect(page.locator("#dateChoice")).toBeVisible();
  await page.locator("#dateChoice .dc-cancel").click();
  expect((await snap(page)).progress).toBe("{}");
});

test("Tuesday previews Friday without advancing the training week", async function({ page }){
  await boot(page, 2027, 2, 1, 9, 0);
  const mon = await page.evaluate(function(){ return [cycleWeekNum(), localISO(getAnchorFriday())]; });
  const p2 = await page.context().newPage();
  await boot(p2, 2027, 2, 2, 9, 0);
  const tue = await p2.evaluate(function(){ return [cycleWeekNum(), localISO(getAnchorFriday()), state.dayIdx, dayDateISO(0)]; });
  expect(tue[0]).toBe(mon[0]);
  expect(tue[1]).toBe(mon[1]);
  expect(tue[2]).toBe(0);
  expect(tue[3]).toBe("2027-02-05");
});

test("phone layout: all three dates are visible above the tab bar with the backup banner showing", async function({ page }){
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page, 2026, 12, 20, 9, 0);
  await expect(page.locator("#exportBanner")).toBeVisible();
  const bar = await page.locator(".datebar").boundingBox();
  const tab = await page.locator(".tab-bar").boundingBox();
  expect(bar.y + bar.height).toBeLessThanOrEqual(tab.y);
  await expect(page.locator(".datebar")).toContainText("Today");
  await expect(page.locator(".datebar")).toContainText("Workout");
  await expect(page.locator(".datebar")).toContainText("Logging");
});

async function gridKeys(page){
  return page.evaluate(function(){
    return Object.keys(localStorage).filter(function(k){ return k.indexOf("m165-setgrid-draft-") === 0; }).sort();
  });
}
async function openCard(page, dayIdx, name){
  await page.evaluate(function(a){
    state.open = {};
    DAYS[a.dayIdx].exercises.forEach(function(ex, i){ if (ex.name === a.name) state.open[i] = true; });
    renderApp();
  }, { dayIdx: dayIdx, name: name });
}

test("Sunday + Yesterday: Add/Remove set, typing and Save write nothing until confirmed", async function({ page }){
  await boot(page, 2026, 12, 20, 9, 0);
  await page.locator(".logfor-btn.yest").click();
  await openCard(page, 2, (await page.evaluate(function(){ return DAYS[2].exercises[0].name; })));
  const before = await gridKeys(page);
  const hist = await page.evaluate(function(){ return localStorage.getItem("m165-history"); });
  await page.locator(".card.open .sg-plus").click();
  await expect(page.locator("#dateChoice")).toBeVisible();
  expect(await gridKeys(page)).toEqual(before);
  await page.locator("#dateChoice .dc-cancel").click();
  expect(await gridKeys(page)).toEqual(before);
  const weight = page.locator(".card.open .sg-w").first();
  await weight.evaluate(function(el){ el.scrollIntoView({ block: "center" }); });
  await weight.click();
  await expect(page.locator("#dateChoice")).toBeVisible();
  await page.keyboard.type("123");
  expect(await gridKeys(page)).toEqual(before);
  await page.locator("#dateChoice .dc-cancel").click();
  expect(await gridKeys(page)).toEqual(before);
  expect(await weight.inputValue()).not.toBe("123");
  await page.locator(".card.open .save-btn").click();
  await page.locator("#dateChoice .dc-cancel").click();
  expect(await gridKeys(page)).toEqual(before);
  expect(await page.evaluate(function(){ return localStorage.getItem("m165-history"); })).toBe(hist);
  // after confirming, + works and writes the confirmed Saturday date
  await page.locator(".card.open .sg-plus").click();
  await page.locator("#dateChoice .dc-today").click();
  await openCard(page, 2, (await page.evaluate(function(){ return DAYS[2].exercises[0].name; })));
  await page.locator(".card.open .sg-plus").click();
  expect((await gridKeys(page)).some(function(k){ return k.indexOf("2026-12-19-3") >= 0; })).toBe(true);
});

test("Saturday + Yesterday: choosing a cable machine writes nothing until confirmed", async function({ page }){
  await boot(page, 2026, 12, 19, 9, 0);
  await page.locator(".logfor-btn.yest").click();
  await openCard(page, 1, "Cable Row");
  const before = await gridKeys(page);
  const sel = page.locator(".card.open .sg-m").first();
  await sel.focus({ timeout: 2000 }).catch(function(){});
  await sel.evaluate(function(el){ el.value = el.options[1].value; el.dispatchEvent(new Event("change", { bubbles: true })); });
  await expect(page.locator("#dateChoice")).toBeVisible();
  expect(await gridKeys(page)).toEqual(before);
  await page.locator("#dateChoice .dc-cancel").click();
  expect(await gridKeys(page)).toEqual(before);
});

test("an open date question is closed when midnight changes the workout date", async function({ page }){
  await boot(page, 2026, 12, 21, 23, 59);
  await page.evaluate(function(){ showDateChoice(0); });
  await expect(page.locator("#dateChoice")).toBeVisible();
  await expect(page.locator("#dateChoice .dc-sel")).toContainText("Dec 18");
  await page.clock.runFor(120000);
  await expect(page.locator("#dateChoice")).toHaveCount(0);
  // No active workout, so the idle app follows midnight to Tuesday's Friday preview.
  const s = await snap(page);
  expect([s.dayIdx, s.logDate, s.selDate]).toEqual([0, "2026-12-22", "2026-12-25"]);
  expect(await page.evaluate(function(){ return state.logChoice; })).toBe(null);
});
