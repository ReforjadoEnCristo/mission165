const { test, expect } = require("@playwright/test");

test("a failed pull blocks the next full snapshot push until a pull succeeds", async function({ page }){
  const puts = [];
  let phase = "ok";
  await page.route("https://api.jsonbin.io/**", async function(route){
    const method = route.request().method();
    if (method === "PUT"){
      puts.push(JSON.parse(route.request().postData() || "{}"));
      await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
      return;
    }
    if (phase === "fail"){
      await route.fulfill({ status: 500, contentType: "text/plain", body: "pull failed" });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        record: { updatedAt: 1, data: { "m165-history": "[]" } },
        metadata: { id: "6ae6c009ac6210605a62d670" }
      })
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
  await page.goto("/index.html");
  await page.waitForFunction(function(){ return window.__m165SelfCheckOk === true && syncPulledOnce === true; });
  expect(puts.length).toBe(0);

  phase = "fail";
  await page.evaluate(function(){
    localStorage.setItem("m165-history", JSON.stringify([{
      id: "local-only",
      date: "2026-12-19",
      dayId: 2,
      exercises: [{ name: "Cable Row", sets: [{ n: 1, weight: 777, reps: 8 }] }]
    }]));
    markDirtyAndScheduleSync();
    state.view = "history";
    renderApp();
  });
  await page.getByRole("button", { name: "Sync Now" }).click();
  await page.waitForFunction(function(){ return syncPulledOnce === false; });
  await page.evaluate(function(){
    pushSnapshot();
    reconnectSync();
  });
  await page.waitForTimeout(2500);
  expect(puts.length).toBe(0);
  expect(JSON.stringify(puts)).not.toContain("777");

  phase = "ok";
  await page.evaluate(function(){
    syncPull(true, function(){ pushSnapshot(); });
  });
  await expect.poll(function(){
    return puts.some(function(body){ return JSON.stringify(body).indexOf("777") >= 0; });
  }).toBe(true);
  const guard = await page.evaluate(function(){ return syncPulledOnce; });
  expect(guard).toBe(true);
});
