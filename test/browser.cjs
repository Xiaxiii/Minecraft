const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const cases = { android:[360,780], ios:[390,844], tt:[390,763], pad:[820,1180], land:[1180,820], pc:[1440,900], mini:[320,700], failure:[1280,800] };
const out = process.env.SHOTS;
if (out) fs.mkdirSync(out,{recursive:true});
async function run(browser, name, [width,height]) {
  const mobile = width < 1200;
  const p = await browser.newPage({viewport:{width,height},screen:{width,height:name==='tt'?844:height},isMobile:mobile,hasTouch:mobile});
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on('pageerror',e=>errors.push(e.message));
  const click = sel=>p.locator(sel).first().click();
  const visible = sel=>p.locator(sel).first().isVisible();
  const wait = (ms=350)=>p.waitForTimeout(ms);
  const key = s=>p.keyboard.press(s);
  const shot = async suffix=>{if(out) await p.screenshot({path:path.join(out,name+suffix+'.png')})};
  const draft = ()=>p.evaluate(async()=> (await import('/diy/sandbox.js')).getDraftConfig());
  const tools = ()=>click('#diy-tools-btn');
  const change = async()=>{
    if(width<720) await click('#diy-toggle-panel-btn');
    await click('[data-wbtab=modules]');
    await click('[data-mod-bundle=no-conn]');
    assert.ok((await draft()).hiddenModules.includes('conn'));
  };
  await p.route('**/diy/*',r=>r.fulfill({path:path.join(__dirname,'..',path.basename(r.request().url())),contentType:'text/javascript'}));
  async function start() {
    await p.goto(process.env.HOST_URL || 'http://127.0.0.1:8765/test/site/index.html');
    await p.waitForFunction(()=>window.__mcdonalds?.open);
    await p.evaluate(async name=>{
      const c = SillyTavern.getContext();
      if (name==='tt') {
        // 模拟宿主独立于 localStorage 的用户配置读写，刷新时恢复快照。
        Object.assign(c.extensionSettings, JSON.parse(sessionStorage.getItem('server')||'{}'));
        c.saveSettingsDebounced=()=>{setTimeout(()=>sessionStorage.setItem('server',JSON.stringify(c.extensionSettings)),50)};
      }
      await import('/diy/index.js');
    },name);
    assert.equal(await p.evaluate(()=>__mcdDiy.isSandboxLoaded()),false);
  }
  try {
    await start();
    if(['tt','ios'].includes(name)) await p.addStyleTag({content:'#diy-safe-probe{padding-top:47px!important;padding-bottom:34px!important}'});
    if(name==='failure') await p.evaluate(()=>{
      SillyTavern.getContext().saveSettingsDebounced=()=>false;
      Storage.prototype.setItem=()=>{throw new DOMException('full','QuotaExceededError')};
    });
    await p.evaluate(()=>__mcdDiy.openSandbox());
    await wait(500);
    await shot('');
    assert.ok(await visible('#diy-stage-mount #mcd-root'));
    const boxes = await p.evaluate(()=>[...document.querySelectorAll('.diy-topbar button,.diy-topbar select,#diy-safe-label')].filter(x=>x.offsetWidth).map(x=>x.getBoundingClientRect().toJSON()));
    for(const [i,a] of boxes.entries()) {
      assert.ok(a.left>=-0.1 && a.right<=width+0.1,JSON.stringify(a));
      if(width<380) assert.ok(a.width>=36 && a.height>=36);
      for(const b of boxes.slice(i+1)) assert.ok(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top,'顶栏重叠');
    }
    if(name==='android'){
      await change();
      await click('#diy-undo-btn');assert.deepEqual((await draft()).hiddenModules,[]);
      await click('#diy-redo-btn');assert.ok((await draft()).hiddenModules.length);
      await click('[data-imode=play]');await click('[data-imode=inspect]');
      await tools();await shot('-tools');
      await click('#diy-profiles-btn');await click('#diy-snapshot');
      assert.equal(await p.locator('#diy-history option').count(),1);
      await shot('-history');await click('#diy-profiles-close');await tools();
      await p.selectOption('#diy-viewport-seg','phone');
      await p.selectOption('#diy-page-select','books');
      await wait();assert.equal(await p.getAttribute('#mcd-root','data-pa-page-key'),'books');
      await click('#diy-share-btn');
      const area = p.locator('#diy-share-textarea');
      const exported = await area.inputValue();
      assert.match(exported,/^MCD-DIY-V1:/);
      await p.context().grantPermissions(['clipboard-read','clipboard-write']);
      await click('#diy-share-copy');
      assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),exported);
      await area.fill('{"prompts":[]}');await click('#diy-share-apply');
      assert.match(await p.innerText('#diy-share-feedback'),/酒馆预设/);
      await area.fill('MCD-DIY-V1:{"rowHeight":42}');await click('#diy-share-apply');
      assert.match(await p.innerText('#diy-share-feedback'),/恢复默认/);
      assert.ok((await draft()).hiddenModules.length);
      await click('#diy-share-apply');assert.equal((await draft()).rowHeight,42);
      await click('#diy-undo-btn');assert.ok((await draft()).hiddenModules.length);
      await tools();await click('#diy-sync-btn');await wait();
      assert.ok(await visible('#diy-sandbox'));
      assert.ok(await p.evaluate(()=>__mcdDiy.getSyncedConfig().hiddenModules.includes('conn')));
      await tools();await click('#diy-reset-draft-btn');assert.deepEqual((await draft()).hiddenModules,[]);
      for(const h of ['full','half','preview']) await click('[data-height='+h+']');
      await click('#diy-toggle-panel-btn');await click('[data-wbtab=modules]');
      await p.evaluate(()=>{for(const id of ['suture','check','conn','schemes','clean','health','look','preset'])document.querySelector('[data-toggle-module='+id+']').click()});
      assert.equal((await draft()).hiddenModules.length,7);
      for(const k of ['organize','books','rx'])await click('[data-toggle-subtab='+k+']');
      assert.equal((await draft()).hiddenSubtabs.length,2);
    }
    if(['tt','ios'].includes(name)){
      const insets=await p.evaluate(()=>['sat','sab'].map(k=>document.querySelector('#diy-sandbox').style.getPropertyValue('--ds-'+k)));
      assert.deepEqual(insets,name==='tt'?['0px','0px']:['47px','34px']);
      await click('#diy-toggle-panel-btn');await click('[data-wbtab=type]');
      await p.focus('#diy-custom-css-input');
      await p.evaluate(()=>{
        Object.defineProperty(visualViewport,'height',{value:innerHeight-340});
        visualViewport.dispatchEvent(new Event('resize'));
      });
      await wait(850);
      const checkEditor=async sel=>{
        const box=await p.locator(sel).boundingBox();
        assert.ok(box.y>=0&&box.y+box.height<=height-339,JSON.stringify(box));
        assert.ok(await p.$eval(sel,x=>parseFloat(getComputedStyle(x).fontSize)>=16));
      };
      assert.equal(await p.$eval('.diy-stage-pane',e=>e.offsetHeight),0);
      await shot('-typing');await checkEditor('#diy-custom-css-input');
      await click('#diy-expand-css');await wait();await checkEditor('#diy-full-css');await shot('-editor');
      await click('[data-snippet]');await click('#diy-css-done');
      assert.match((await draft()).customCss,/pa-row/);
      if(name==='tt'){
        await click('#diy-sync-open-btn');await wait();
        assert.ok(await p.evaluate(()=>JSON.parse(sessionStorage.server).mcdonalds_diy.profiles.common.customCss));
        await p.evaluate(()=>localStorage.clear());await start();
        assert.ok(await p.evaluate(()=>localStorage.getItem('mcdonalds:diy:synced:v2:default-user')&&__mcdDiy.getSyncedConfig().customCss));
      }
    }
    if(name==='pad'||name==='land'){
      await click('[data-imode=play]');
      const group=p.locator('.pa-list .pa-ghead .pa-gname').first();
      const before=await p.locator('.pa-list .pa-row:visible').count();
      await group.click();await wait();
      assert.notEqual(await p.locator('.pa-list .pa-row:visible').count(),before);
      if(name==='land'){
        await click('[data-preset-id=workstation]');await wait();
        const tabs=await p.locator('.pa-tabs').boundingBox();
        assert.ok(tabs.height>tabs.width);
        assert.ok(await p.evaluate(()=>[...document.querySelectorAll('.pa-gbody')].some(x=>x.offsetHeight&&getComputedStyle(x).gridTemplateColumns.split(' ').length===2)));
        await shot('-columns');
      }
      await click('.pa-subnav [data-tab=books]');
      assert.equal(await p.getAttribute('#mcd-root','data-pa-page-key'),'books');
      const old=await p.locator('#diy-stage-canvas').boundingBox();
      await click('#diy-toggle-panel-btn');await wait();
      assert.ok((await p.locator('#diy-stage-canvas').boundingBox()).width>old.width);
    }
    if(name==='failure'){
      await change();await click('#diy-sync-open-btn');await wait();
      assert.ok(await visible('#diy-sandbox'));
      assert.ok(await visible('#diy-save-error'));
      assert.match(await p.innerText('#diy-share-feedback'),/空间已满/);
      assert.equal(await p.evaluate(async()=>(await import('/diy/sandbox.js')).isDraftSynced()),false);
      assert.deepEqual(await p.evaluate(()=>__mcdDiy.getSyncedConfig().hiddenModules),[]);
      const [download]=await Promise.all([p.waitForEvent('download'),click('#diy-download')]);
      assert.ok(JSON.parse(fs.readFileSync(await download.path())).config.profiles.common.hiddenModules.includes('conn'));
      await shot('-backup');
    }
    if(name==='pc'){
      // 在独立触屏窗口加载同版本本体，比较默认方案的关键断点。
      const reference = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
      try {
        await reference.goto(process.env.HOST_URL || 'http://127.0.0.1:8765/test/site/index.html');
        await reference.waitForFunction(()=>window.__mcdonalds?.open);
        await reference.addStyleTag({content:'#mcd-safe-probe{padding-top:47px!important;padding-bottom:34px!important}'});
        await reference.evaluate(()=>__mcdonalds.open('organize'));
        await p.selectOption('#diy-viewport-seg','phone');
        await wait(600);
        const layout=page=>page.evaluate(()=>['.pa-top','.pa-tabs','.pa-shell','.pa-subnav','.pa-toolbar','.pa-list','.pa-ghead','.pa-tools-more','.pa-nav-phone','.pa-brand','.pa-main'].map(sel=>{
          const el=document.querySelector('#mcd-root '+sel);
          return [sel,el.offsetWidth,el.offsetHeight,getComputedStyle(el).display];
        }));
        assert.deepEqual(await layout(p),await layout(reference));
        await shot('-reference');
      } finally { await reference.close() }
      await p.selectOption('#diy-viewport-seg','desktop');
      await change();
      for(const mod of ['Control','Meta']){
        await key(mod+'+z');assert.deepEqual((await draft()).hiddenModules,[]);
        await key(mod+'+Shift+z');assert.ok((await draft()).hiddenModules.length);
      }
      await key('Control+z');await key('Control+y');await key('Control+s');await wait();
      assert.ok(await p.evaluate(()=>__mcdDiy.getSyncedConfig().hiddenModules.length));
      await p.selectOption('#diy-viewport-seg','phone');await wait();
      const dims=await p.$eval('#mcd-root',x=>[x.clientWidth,x.clientHeight,...['vh','sat','sab'].map(k=>getComputedStyle(x).getPropertyValue('--pa-'+k).trim())]);
      assert.deepEqual(dims,[390,844,'844px','47px','34px']);
      await shot('-phone');
      assert.ok(await p.$eval('.pa-tabs',x=>x.offsetHeight<x.offsetWidth));
      await click('#diy-safe');await wait();
      assert.equal(await p.$eval('#mcd-root',x=>getComputedStyle(x).getPropertyValue('--pa-sat').trim()),'0px');
      await p.selectOption('#diy-viewport-seg','desktop');await click('[data-imode=play]');
      await click('[data-page=organize] .pa-toolbar > [data-tool=search]');await wait();
      await click('#diy-share-btn');await key('Escape');
      assert.ok(!await visible('#diy-share-modal')&&await visible('.pa-findrow'));
      await key('Escape');await wait();assert.ok(!await visible('.pa-findrow'));
      await click('[data-imode=inspect]');await click('.pa-list .pa-ghead .pa-gname');await wait();
      assert.ok(await visible('#diy-inspect-float'));await key('Escape');
      assert.ok(!await visible('#diy-inspect-float'));
      await p.evaluate(()=>document.querySelector('#mcd-root').hidden=true);await wait();
      assert.ok(await visible('#diy-stage-mount #mcd-root'));
      await key('Escape');assert.ok(!await visible('#diy-sandbox'));
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',name);
  } finally {if(errors.length)console.log(errors);await p.close()}
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.PW_CHROME});
  try{
    for(const [name,dims] of Object.entries(cases)){
      if(process.argv.length>2&&!process.argv.includes(name))continue;
      try{await run(b,name,dims)}catch(e){console.error('FAIL',name,e);process.exitCode=1}
    }
  }finally{await b.close()}
})()
