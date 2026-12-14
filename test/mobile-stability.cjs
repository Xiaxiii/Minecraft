const {chromium}=require("playwright");
const path=require("node:path");
const assert=require("node:assert/strict");
(async()=>{
 const b=await chromium.launch({executablePath:process.env.PW_CHROME});
 try{
  for(const [width,height,dual] of [[390,844,false],[360,780,true],[390,763,true]]){
   const p=await b.newPage({viewport:{width,height},screen:{width,height:height===763?844:height},isMobile:true,hasTouch:true});
   const errors=[];
   p.on("pageerror",e=>errors.push(e.message));
   await p.route("**/diy/*",r=>r.fulfill({path:path.join(process.env.DIY_DIR||path.resolve(__dirname,".."),path.basename(r.request().url())),contentType:"text/javascript"}));
   await p.route("**/wings.js",r=>r.fulfill({path:process.env.WINGS_JS||path.resolve(__dirname,"../../wings/index.js"),contentType:"text/javascript"}));
   await p.goto(process.env.HOST_URL||"http://127.0.0.1:8765/test/site/index.html");
   await p.waitForFunction(()=>window.__mcdonalds?.open);
   if(dual){
     await p.evaluate(async()=>{await import("/wings.js")});
     await p.waitForFunction(()=>window.__presetAtelier?.open);
   }
   const result=await p.evaluate(async dual=>{
    const $=s=>document.querySelector(s);
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    const theme=document.createElement("style");
    theme.textContent="body{--theme-test:1}";
    document.head.append(theme);
    let moves=0,resize=0,css=0,lostFrames=0,card=0;
    // 模拟也希望自己的样式在最后的酒馆主题，给干扰次数设置上限。
    const competing=new MutationObserver(()=>{
      if(document.head.lastElementChild!==theme && moves<60){moves++;document.head.append(theme)}
    });
    competing.observe(document.head,{childList:true});
    await import("/diy/index.js");
    if(dual){
     const picker=$("[data-diy-host]");
     picker.value="pa-root";
     picker.dispatchEvent(new Event("change"));
    }
    const style=$("#mcd-diy-style");
    new MutationObserver(r=>css+=r.length).observe(style,{childList:true});
    new MutationObserver(r=>card+=r.length).observe($("[data-diy-favorite]"),{childList:true});
    // 外壳接到 resize 后切换工具条高度，观察是否会反过来重复触发 resize。
    let h=innerHeight;
    Object.defineProperty(visualViewport,"height",{get:()=>h,configurable:true});
    window.addEventListener("resize",e=>{
      if(e.isTrusted||++resize>24)return;
      h=h===innerHeight?innerHeight-44:innerHeight;
      visualViewport.dispatchEvent(new Event("resize"));
    });
    await __mcdDiy.openSandbox();
    const host=dual?"#pa-root":"#mcd-root";
    const root=$(host);
    await frame();await frame();
    const cardStart=card;
    for(let i=0;i<90;i++){
      if(i<20){
        const temp=document.createElement("div");
        document.body.append(temp);
        temp.remove();
      }
      if(i===30||i===50){
        h=i===30?innerHeight-30:innerHeight;
        visualViewport.dispatchEvent(new Event("resize"));
      }
      await frame();
      if(!$("#diy-stage-mount").contains(root)||root.hidden||root.clientHeight<100||$("#diy-sandbox").hidden)lostFrames++;
    }
    const cardWrites=card-cardStart;
    competing.disconnect();
    return {moves,resize,css,lostFrames,cardWrites};
   },dual);
   console.log(width,height,dual,result);
   assert.deepEqual(errors,[]);
   if(!process.env.BASELINE){
     assert.ok(result.moves<=6 && result.css<=5 && result.resize===0);
     assert.equal(result.lostFrames,0);
     assert.equal(result.cardWrites,0);
     await p.tap("#diy-tools-btn");
     await p.tap("#diy-compare");
     await p.tap("#diy-toggle-panel-btn");
     await p.tap("[data-wbtab=type]");
     await p.fill("#diy-custom-css-input","/* 手机暂存 */");
     await p.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
     assert.equal(await p.evaluate(()=>JSON.parse(localStorage[Object.keys(localStorage).find(k=>k.includes("diy:draft:v2"))]).profiles.common.customCss),"/* 手机暂存 */");
     await p.evaluate(()=>__mcdDiy.closeSandbox());
   }
   await p.close();
  }
 }finally{await b.close()}
})();
