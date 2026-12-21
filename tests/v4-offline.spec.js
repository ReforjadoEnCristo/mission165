const { test, expect } = require("@playwright/test");
const { pinDate, PIN } = require("./helpers/pin-date");

test("offline reload logs a set and reconnect does not duplicate it", async function({ page }){
  test.setTimeout(60000);
  const bin = { updatedAt: 1, data: {}, puts: [] };
  const errors = [];
  page.on("pageerror", function(err){ errors.push(String(err)); });
  await page.route("https://api.jsonbin.io/**", async function(route){
    const url = route.request().url();
    const method = route.request().method();
    if (method === "PUT" && url.indexOf("/latest") < 0){
      const body = JSON.parse(route.request().postData() || "{}");
      bin.updatedAt = body.updatedAt || Date.now();
      bin.data = body.data || {};
      bin.puts.push(JSON.parse(JSON.stringify(bin.data)));
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ record: { updatedAt: bin.updatedAt, data: bin.data } }) });
      return;
    }
    if (method === "GET"){
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ record: { updatedAt: bin.updatedAt, data: bin.data }, metadata: { id: "6ae6c009ac6210605a62d670" } }) });
      return;
    }
    await route.fulfill({ status: 599, body: "blocked " + method });
  });
  await page.addInitScript(function(){
    ["m165-seed-v2","m165-seed-hist-v4","m165-seed-lowera-20261120","m165-seed-profile-v4d","m165-seed-supps-v4c"].forEach(function(k){
      localStorage.setItem(k, "1");
    });
    localStorage.setItem("m165-cycle-start", "2026-12-18");
  });

  await pinDate(page, ...PIN.sat);
  await page.goto("/index.html");
  await page.waitForFunction(function(){ return window.__m165SelfCheckOk === true; });
  await page.evaluate(async function(){
    var ready = navigator.serviceWorker && navigator.serviceWorker.ready;
    if (ready) await ready;
  });
  await page.reload();
  await page.waitForFunction(function(){ return window.__m165SelfCheckOk === true && navigator.serviceWorker.controller; });

  await page.context().setOffline(true);
  await page.reload();
  await page.waitForFunction(function(){ return window.DAYS && DAYS[1] && DAYS[1].exercises.some(function(e){ return e.name === "Cable Row"; }); });

  await page.evaluate(function(){
    state.view = "workout";
    state.dayIdx = 1;
    state.logDate = "2026-12-19";
    state.open = { 1: true };
    loadDay(1);
    renderApp();
  });
  const card = page.locator(".card").filter({ has: page.locator(".ex-name", { hasText: /^Cable Row$/ }) });
  await expect(card.locator(".ex-shot")).toHaveAttribute("src", /ex_cable_row\.jpg/);
  await card.locator("tr[data-n='1'] .sg-w").fill("110");
  await card.locator("tr[data-n='1'] .sg-r").fill("10");
  await card.locator(".sg-m[data-n='1']").selectOption("lf-1");
  await card.locator("tr[data-n='1'] .sg-c").check();
  await card.locator(".save-btn").click();

  const offlineSaved = await page.evaluate(function(){
    var hist = JSON.parse(localStorage.getItem("m165-history") || "[]");
    var session = hist.filter(function(h){ return h.id === "2026-12-19-2"; })[0];
    var ex = session && session.exercises.filter(function(e){ return e.name === "Cable Row"; })[0];
    return { sets: ex ? ex.sets.length : 0, weight: ex && ex.sets[0] ? ex.sets[0].weight : null, machine: ex && ex.sets[0] ? ex.sets[0].machine : "" };
  });
  expect(offlineSaved).toEqual({ sets: 1, weight: 110, machine: "lf-1" });

  await page.context().setOffline(false);
  await page.evaluate(function(){ reconnectSync(); });
  await expect.poll(function(){
    return bin.puts.some(function(data){
      var raw = JSON.stringify(data);
      return raw.indexOf("2026-12-19-2") >= 0 && raw.indexOf("110") >= 0;
    });
  }, { timeout: 8000 }).toBe(true);

  await page.evaluate(function(){ syncPull(true); });
  await page.waitForTimeout(500);
  const after = await page.evaluate(function(){
    var hist = JSON.parse(localStorage.getItem("m165-history") || "[]");
    var sessions = hist.filter(function(h){ return h.id === "2026-12-19-2"; });
    var ex = sessions[0].exercises.filter(function(e){ return e.name === "Cable Row"; })[0];
    return { sessions: sessions.length, sets: ex.sets.length, weight: ex.sets[0].weight, machine: ex.sets[0].machine };
  });
  expect(after).toEqual({ sessions: 1, sets: 1, weight: 110, machine: "lf-1" });
  expect(errors.filter(function(e){ return e.indexOf("favicon") < 0; })).toEqual([]);
});

test("activation deletes only older Mission 165 caches", async function({ page }){
  await page.route("https://api.jsonbin.io/**", function(route){
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ record: { updatedAt: 1, data: {} }, metadata: { id: "6ae6c009ac6210605a62d670" } })
    });
  });
  await page.goto("/index.html");
  await page.evaluate(async function(){
    var regs = await navigator.serviceWorker.getRegistrations();
    for (var i = 0; i < regs.length; i++) await regs[i].unregister();
    var oldCache = await caches.open("m165-old-shell");
    await oldCache.put("/old-m165.txt", new Response("old"));
    var sentinel = await caches.open("unrelated-sentinel");
    await sentinel.put("/sentinel-not-m165.txt", new Response("keep-me"));
  });
  await page.reload();
  await page.waitForFunction(function(){ return navigator.serviceWorker.controller; });
  const result = await page.evaluate(async function(){
    var names = await caches.keys();
    var sentinel = await caches.open("unrelated-sentinel");
    var hit = await sentinel.match("/sentinel-not-m165.txt");
    return {
      text: hit ? await hit.text() : "",
      names: names,
      oldGone: names.indexOf("m165-old-shell") < 0
    };
  });
  expect(result.text).toBe("keep-me");
  expect(result.oldGone).toBe(true);
  expect(result.names).toContain("unrelated-sentinel");
});
