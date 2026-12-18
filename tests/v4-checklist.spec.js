const { test, expect } = require("@playwright/test");

test("a fictional overnight checklist row counts once and older pep logs stay put", async function({ page }){
  const oldKey = "m165-pep-2026-11-03";
  const oldValue = JSON.stringify({ "day-sample": "08:00" });
  await page.route("https://api.jsonbin.io/**", function(route){
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ record: { updatedAt: 1, data: {} }, metadata: { id: "6ae6c009ac6210605a62d670" } })
    });
  });
  await page.addInitScript(function(args){
    localStorage.setItem(args.oldKey, args.oldValue);
    localStorage.setItem("m165-pep-config", JSON.stringify({
      version: 1,
      items: [{
        id: "fic",
        name: "Fictional Recovery Check",
        dose: "40 units",
        doseConfirmed: false,
        days: [1],
        slot: "night",
        shiftLabel: "Monday night after patrol",
        overnight: true,
        reminders: false,
        time: ""
      }]
    }));
    localStorage.setItem("m165-sync-id", "6ae6c009ac6210605a62d670");
    localStorage.setItem("m165-sync-updatedAt", "9999999999999");
    ["m165-seed-v2","m165-seed-hist-v4","m165-seed-lowera-20261120","m165-seed-profile-v4d","m165-seed-supps-v4c"].forEach(function(k){
      localStorage.setItem(k, "1");
    });
  }, { oldKey: oldKey, oldValue: oldValue });
  await page.goto("/index.html");
  await page.waitForFunction(function(){ return window.__m165SelfCheckOk === true; });

  const result = await page.evaluate(function(){
    var before = pepConfig();
    ensurePepConfig();
    var afterDefaults = pepConfig();
    var item = afterDefaults.items[0];
    var now = new Date(2027, 0, 5, 1, 16, 0);
    var recorded = pepRecordCheck("2027-01-05", { key: "night-fic", item: item }, now);
    recorded = pepRecordCheck("2027-01-05", { key: "night-fic", item: item }, now);
    recorded = pepRecordCheck("2027-01-05", { key: "night-fic", item: item }, now);
    var keys = [];
    for (var i = 0; i < localStorage.length; i++){
      var k = localStorage.key(i);
      if (k && /^m165-pep-\d{4}-\d{2}-\d{2}$/.test(k)) keys.push(k);
    }
    keys.sort();
    var monday = JSON.parse(localStorage.getItem("m165-pep-2027-01-04") || "null");
    var tuesday = localStorage.getItem("m165-pep-2027-01-05");
    return {
      name: before.items[0].name,
      stillThere: afterDefaults.items.length === 1 && afterDefaults.items[0].doseConfirmed === false,
      dose: pepDoseDisplay(item),
      time: pepTimeLabel(item),
      keys: keys,
      monday: monday,
      tuesday: tuesday,
      old: localStorage.getItem("m165-pep-2026-11-03"),
      reminders: item.reminders,
      stamp: recorded.stamp
    };
  });

  expect(result.name).toBe("Fictional Recovery Check");
  expect(result.stillThere).toBe(true);
  expect(result.dose).toBe("dose not confirmed");
  expect(result.time).toBe("");
  expect(result.reminders).toBe(false);
  expect(result.stamp.shiftDate).toBe("2027-01-04");
  expect(result.stamp.local.indexOf("2027-01-05")).toBe(0);
  expect(result.stamp.reminders).toBe(false);
  expect(result.tuesday).toBe(null);
  expect(result.monday["night-fic"].shiftLabel).toBe("Monday night after patrol");
  expect(Object.keys(result.monday)).toEqual(["night-fic"]);
  expect(result.old).toBe(oldValue);
  expect(result.keys.filter(function(k){ return k === "m165-pep-2027-01-04" || k === "m165-pep-2026-11-03"; }).length).toBe(2);
});
