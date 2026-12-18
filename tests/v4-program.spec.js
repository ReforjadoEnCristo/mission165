const { test, expect } = require("@playwright/test");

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
  });
  await page.goto("/index.html");
  await page.waitForFunction(function(){ return window.__m165SelfCheckOk === true; });
}

test("eight Fridays, week 8 deload rounding, and a cycle start that is not overwritten", async function({ page }){
  await page.addInitScript(function(){
    localStorage.setItem("m165-cycle-start", "2027-06-05");
  });
  await boot(page);
  const kept = await page.evaluate(function(){
    ensureCycleStart();
    return localStorage.getItem("m165-cycle-start");
  });
  expect(kept).toBe("2027-06-05");

  await page.evaluate(function(){ localStorage.removeItem("m165-cycle-start"); ensureCycleStart(); });
  const seeded = await page.evaluate(function(){
    ensureCycleStart();
    return localStorage.getItem("m165-cycle-start");
  });
  expect(seeded).toBe("2026-12-18");

  const weeks = await page.evaluate(function(){
    var dates = ["2026-12-18","2026-12-25","2027-01-01","2027-01-08","2027-01-15","2027-01-22","2027-01-29","2027-02-05"];
    return dates.map(function(iso){
      return { iso: iso, week: cycleWeekForDate(iso, "2026-12-18"), deload: cycleWeekForDate(iso, "2026-12-18") === 8 };
    });
  });
  expect(weeks.map(function(w){ return w.week; })).toEqual([1,2,3,4,5,6,7,8]);
  expect(weeks[7].deload).toBe(true);

  const rounding = await page.evaluate(function(){
    return {
      sets: [4,3,2,1].map(deloadSets),
      weights: [200, 185, 100].map(deloadWeight),
      friday: daySetTotals(DAYS[0], true),
      saturday: daySetTotals(DAYS[1], true)
    };
  });
  expect(rounding.sets).toEqual([2, 2, 1, 1]);
  expect(rounding.weights).toEqual([120, 110, 60]);
  expect(rounding.friday.required).toBeLessThan(17);
  expect(rounding.saturday.required).toBeLessThan(22);
});

test("every v4 card has a 3D photo and optional sets stay out of the required total", async function({ page }){
  await boot(page);
  const report = await page.evaluate(function(){
    var cards = [];
    DAYS.forEach(function(d){
      d.exercises.forEach(function(ex){
        var media = exerciseMedia(ex.name);
        var shot = exShotHTML(ex.name);
        cards.push({
          day: d.id,
          name: ex.name,
          optional: !!ex.optional,
          img: (media && media.img) || null,
          jpg: shot.indexOf(".jpg") >= 0,
          svg: shot.indexOf("<svg") >= 0 || shot.indexOf("move-fig") >= 0,
          placeholder: shot.indexOf("data-placeholder") >= 0,
          wrong: shot.indexOf("ex_reverse_pushdown.jpg") >= 0 || (ex.name === "Seated Hip Adduction" && shot.indexOf("ex_abduction.jpg") >= 0)
        });
      });
    });
    return {
      cards: cards,
      totals: DAYS.map(function(d){ return { id: d.id, sets: daySetTotals(d, false), time: estimateSession(d, false) }; }),
      volume: cutVolume({}),
      optionalVolume: cutVolume({ optionalOnly: true, includeOptional: true }),
      backExt: exerciseMedia("45-Degree Back Extension").img
    };
  });
  expect(report.backExt).toBe("ex_backext_glut_mid.jpg");
  report.cards.forEach(function(card){
    expect(card.svg, card.name).toBe(false);
    if (card.name === "Single-Arm Cable Pushdown" || card.name === "Seated Hip Adduction"){
      expect(card.jpg, card.name).toBe(false);
      expect(card.placeholder, card.name).toBe(true);
      expect(card.wrong, card.name).toBe(false);
    } else {
      expect(card.jpg, card.name).toBe(true);
      expect(card.img, card.name).toMatch(/\.jpg$/);
    }
  });
  expect(report.cards.filter(function(c){ return c.name === "Incline Dumbbell Curl"; })[0].img).toBe("ex_curl_outer.jpg");
  expect(report.cards.filter(function(c){ return c.name === "Band-Assisted Chin-Up (Underhand)"; })[0].img).toBe("ex_pullup.jpg");
  expect(report.cards.filter(function(c){ return c.name === "Single-Arm Cable Pushdown"; })[0].img).toBe(null);
  expect(report.cards.filter(function(c){ return c.name === "Seated Hip Adduction"; })[0].img).toBe(null);
  expect(report.volume.direct.triceps).toBe(6);
  expect(report.totals.map(function(t){ return t.sets.required; })).toEqual([17, 21, 21, 19]);
  expect(report.totals.map(function(t){ return t.sets.optional; })).toEqual([0, 0, 2, 2]);
  report.totals.forEach(function(t){
    expect(t.time.requiredMin).toBeLessThan(60);
  });
  expect(report.volume.direct.glute_med).toBeGreaterThan(0);
  await page.evaluate(function(){
    state.view = "workout";
    state.dayIdx = 2;
    state.open = {};
    loadDay(2);
    renderApp();
  });
  const adduction = page.locator(".card").filter({ has: page.locator(".ex-name", { hasText: "Seated Hip Adduction" }) });
  await expect(adduction.locator(".opt-tag")).toHaveText("Optional");
  await expect(page.locator(".day-sum")).toContainText("21");
  await expect(page.locator(".day-sum")).toContainText("optional");
});
