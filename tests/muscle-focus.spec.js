const {test,expect}=require('@playwright/test');
test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
test('Seven muscle views keep the same exercise, set cues and saved records',async({page})=>{
 await page.route('https://**/*',r=>r.fulfill({json:{record:{updatedAt:1,data:{}}}}));
 await page.clock.install({time:new Date(2026,11,19,10)});
 await page.goto('/index.html');
 await page.waitForFunction(()=>window.__m165SelfCheckOk===true);
 await page.evaluate(()=>{state.open={2:true,7:true}; renderApp()});
 expect(await page.locator('.mf').count()).toBe(2);
 const records=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>/^m165-(history|setgrid|progress|weights|pep)/.test(k)).sort().map(k=>[k,localStorage[k]]));
 const before=await records();
 for(const [name,keys,files,n] of [['Dumbbell Incline Press',['upper','mid','lower'],['incline_upper','incline_mid','incline_lower'],3],['Rope Triceps Pushdown',['all','lateral','long','medial'],['rope_pushdown','tri_lateral','tri_long','tri_medial'],2]]){
 const card=page.locator('.card.open').filter({has:page.locator('.ex-name',{hasText:name})});
 const box=card.locator('.mf');
 await expect(box.locator('[aria-pressed=true]')).toHaveAttribute('data-head',keys[0]);
 await expect(card.locator('.sg-w')).toHaveCount(n);
 for(const [i,k] of keys.entries()){
 const btn=box.locator('[data-head="'+k+'"]');
 await btn.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
 await btn.tap({timeout:4000});
 await expect(box.locator('[aria-pressed=true]')).toHaveAttribute('data-head',k);
 const img=box.locator('img');
 await expect(img).toHaveAttribute('src','ex_'+files[i]+'.jpg');
 await img.evaluate(im=>im.decode());
 expect(await img.getAttribute('alt')).toContain(await box.locator('b').textContent());
 expect(await btn.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
 expect(await box.evaluate(el=>el.getBoundingClientRect().right<=innerWidth)).toBe(true);
 }
 await page.evaluate(()=>renderApp());
 await expect(box.locator('[aria-pressed=true]')).toHaveAttribute('data-head',keys.at(-1));
 await expect(card.locator('.sg-w')).toHaveCount(n);
 await expect(card.locator('.rot-tag')).toHaveCount(n);
 for(const cue of await card.locator('.rot-tag').all())expect(await cue.getAttribute('data-head')).toBe(keys[0]);
 }
 expect(await records()).toEqual(before);
});

test('Week 8 light week: captions stay true and set counts drop without breaking the selectors',async({page})=>{
 await page.route('https://**/*',r=>r.fulfill({json:{record:{updatedAt:1,data:{}}}}));
 await page.clock.install({time:new Date(2027,1,5,10)});
 await page.goto('/index.html');
 await page.waitForFunction(()=>window.__m165SelfCheckOk===true);
 expect(await page.evaluate(()=>isDeloadWeek())).toBe(true);
 await page.evaluate(()=>{state.open={2:true,7:true}; renderApp()});
 for(const [name,n,head] of [['Dumbbell Incline Press',2,'lower'],['Rope Triceps Pushdown',1,'medial']]){
  const card=page.locator('.card.open').filter({has:page.locator('.ex-name',{hasText:name})});
  const box=card.locator('.mf');
  await expect(card.locator('.sg-w')).toHaveCount(n);
  await expect(box).not.toContainText(/three sets|both sets|all three sets|two sets/i);
  await box.locator('[data-head="'+head+'"]').tap({timeout:4000});
  await expect(box.locator('[aria-pressed=true]')).toHaveAttribute('data-head',head);
 }
});
