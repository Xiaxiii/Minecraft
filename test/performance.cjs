const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const path=require("node:path");
(async()=>{
 const b=await chromium.launch({executablePath:process.env.PW_CHROME});
 try{
 const p=await b.newPage({viewport:{width:1440,height:900}});
 const errors=[];
 p.on("pageerror",e=>errors.push(e.message));
 await p.route("**/diy/*",r=>r.fulfill({path:path.join(process.env.DIY_DIR||path.resolve(__dirname,".."),path.basename(r.request().url())),contentType:"text/javascript"}));
 await p.goto(process.env.HOST_URL||"http://127.0.0.1:8765/test/site/index.html");
 await p.waitForFunction(()=>window.__mcdonalds?.open);
 const result=await p.evaluate(async()=>{
   const sleep=ms=>new Promise(done=>setTimeout(done,ms));
   const frame=()=>new Promise(done=>requestAnimationFrame(done));
   const $=s=>document.querySelector(s);
   const {DEFAULT_DIY_STORE_V2,layoutOf}=await import("/diy/core.mjs");
   const store=structuredClone(DEFAULT_DIY_STORE_V2);
   const config=layoutOf(store);
   config.profiles.common.beauty={image:"data:image/png;base64,"+"A".repeat(16000)};
   for(let n=0;n<20;n++){
     store.historySnapshots.push({id:"s"+n,createdAt:n,label:"历史",summary:"说明",config});
     store.favorites.push({id:"f"+n,name:"收藏",updatedAt:n,config});
   }
   SillyTavern.getContext().extensionSettings.mcdonalds_diy=store;
   await import("/diy/index.js");
   const now=()=>performance.now();
   const start=now();
   await __mcdDiy.openSandbox({tab:"list"});
   await frame();await frame();
   const openMs=Math.round(now()-start);
   await sleep(450);
   const root=$("#mcd-root");
   const row=root.querySelector(".pa-row");
   if(row)for(let i=0;i<200;i++)row.parentNode.append(row.cloneNode(true));
   $("#diy-sandbox [data-imode=play]").click();
   await sleep(350);
   let writes=0,resizes=0,styles=0,scans=0;
   const write=Storage.prototype.setItem;
   Storage.prototype.setItem=function(k,v){if(k.includes("diy:draft"))writes++;return write.call(this,k,v)};
   const query=root.querySelectorAll;
   root.querySelectorAll=function(s){if(s.includes(".pa-top,.pa-tabs,.pa-subnav,.pa-row"))scans++;return query.call(this,s)};
   window.addEventListener("resize",()=>resizes++);
   const watch=new MutationObserver(r=>styles+=r.length);
   watch.observe($("#mcd-diy-style"),{childList:true});
   const scroll=root.querySelector(".pa-scroll")||root;
   for(let i=0;i<10;i++){scroll.scrollTop=i*24;scroll.dispatchEvent(new Event("scroll"));await frame()}
   await sleep(400);
   const scrollScans=scans;
   const slider=$('[data-cfg-range="rowHeight"]');
   slider.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true}));
   const t=now();
   for(let i=0;i<50;i++){
     slider.value=28+i%29;
     slider.dispatchEvent(new Event("input",{bubbles:true}));
   }
   slider.dispatchEvent(new Event("change",{bubbles:true}));
   const inputMs=Math.round(now()-t);
   await frame();await frame();
   const paintMs=Math.round(now()-t);
   await sleep(500);
   const key=Object.keys(localStorage).find(k=>k.includes("diy:draft:v2"));
   const saved=JSON.parse(localStorage[key]);
   return {openMs,rows:root.querySelectorAll(".pa-row").length,scrollScans,inputMs,paintMs,writes,resizes,styles,scans,height:saved.profiles.common.rowHeight,history:saved.historySnapshots.length};
 });
 console.log(result);
 assert.deepEqual(errors,[]);
 assert.equal(result.height,48);assert.equal(result.history,20);
 if(!process.env.BASELINE){
  assert.equal(result.scrollScans,0);
  assert.ok(result.writes<=2 && result.styles<=2 && result.resizes<=1);
 }
 }finally{await b.close()}
})();
