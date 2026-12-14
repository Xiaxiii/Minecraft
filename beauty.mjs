// 美化字段统一定义，供控件、导入、编译和差异清单共用。
export const zones={top:"顶栏",subnav:"子页签",tabs:"主导航",toolbar:"工具栏",group:"分组",row:"条目",card:"卡片",button:"按钮"};
export const pages={organize:"预设条目",books:"世界书",rx:"正则",suture:"缝合",cot:"思维链",vars:"变量",reply:"回复",conn:"主 API",aux:"副 API",schemes:"方案",clean:"清理",health:"体检",look:"设置"};
export const palette={tint:"面板底色",text:"正文",dim:"辅助文字",thread:"强调色","on-accent":"强调块文字",card:"卡片底色","card-2":"次层卡片",line:"分割线"};
export const zoneFields={color:["文字色","color"],background:["背景色","color"],"font-size":["字号",10,40],"border-radius":["圆角",0,40],padding:["内边距",0,40],margin:["外边距",0,40],hidden:["隐藏","check"]};
export const groups={card:"卡片",stitch:"缝线",flat:"柔底",minimal:"极简"};
export const pageFields={rowHeight:["行高",28,56],listColumns:["列数",1,2],pagePaddingX:["页面边距",4,36],contentMaxWidth:["内容限宽",0,1280],groupStyle:["分组样式",groups]};
export const navModes={both:"图文",icon:"纯图标",text:"纯文字"};
export const themeFields={
 ...Object.fromEntries(Object.entries(palette).map(([k,l])=>[k,[l,"color"]])),
 opacity:["面板不透明度 %",0,100],image:["背景图或渐变","image"],overlay:["黑色遮罩 %",0,100],
 blur:["面板模糊",0,36],tabBlur:["导航模糊",0,36],fast:["高性能 · 关闭模糊","check"]
};
export function schema(nav){
 const d={...themeFields,navMode:["导航形态",navModes]};
 for(const n of nav)d["nav."+n.id]=["导航 · "+n.label,"name"];
 for(const [names,fields] of [[zones,zoneFields],[pages,pageFields]])
  for(const [id,title] of Object.entries(names))
   for(const [k,[name,...spec]] of Object.entries(fields))d[id+"."+k]=[title+" · "+name,...spec];
 return d;
}
export function background(value){
 if(typeof value!=="string" || value.length>131072)return "";
 if(/^data:image\/(?:png|jpeg|gif|webp|avif);base64,[a-z\d+/]+=*$/i.test(value))return 'url("'+value+'")';
 if(/^https?:\/\//i.test(value)&&!/[\s"'(){};<>\\\x00-\x1f]/.test(value)){
  try{return 'url("'+new URL(value).href+'")'}catch{return ""}
 }
 // 仅允许角度、方向、纯色停靠点和百分比，不接受嵌套函数。
 if(/^(?:linear|radial|conic)-gradient\((?:(?:-?\d+(?:\.\d+)?deg|to (?:left|right|top|bottom)|circle) *, *)?(?:#[\da-f]{3,8}|transparent|[a-z]+)(?: +\d+%)?(?: *, *(?:#[\da-f]{3,8}|transparent|[a-z]+)(?: +\d+%)?)+\)$/i.test(value))return value;
 return "";
}
export function beautyData(input,fields,strict=false){
 const out={};
 if(strict && (!input || typeof input!=="object" || Array.isArray(input)))throw Error("美化配置结构错误");
 for(const [k,v] of Object.entries(input||{})){
  const [label,type,max]=Object.hasOwn(fields,k)?fields[k]:[];
  const ok=type==="color"?typeof v==="string" && /^#[a-f\d]{6}$/i.test(v)
   :type==="image"?!!background(v)
   :type==="check"?typeof v==="boolean"
   :type==="name"?typeof v==="string" && /^[^\x00-\x1f\x7f"'\\{};<>]{1,24}$/u.test(v) && !!v.trim()
   :typeof type==="number"?Number.isInteger(v)&&v>=type&&v<=max
   :type && typeof v==="string" && Object.hasOwn(type,v);
  if(ok)out[k]=v;
  else if(strict) throw Error((label||"未知美化字段")+" 内容无效");
 }
 return out;
}
export function beautyCss(b,R,nav){
 const rules=[];
 function add(s,props){
  const list=Object.entries(props).filter(([,v])=>v!=null).map(([p,v])=>p+":"+v+"!important;");
  if(list.length)rules.push(R+s+"{"+list.join("")+"}");
 }
 const vars={};
 for(const k in palette)if(b[k])vars["--pa-"+k]=b[k];
 if(b.opacity!=null)vars["--pa-tint"]=(b.tint||"#1c1a1e")+Math.round(2.55*b.opacity+1e-8).toString(16).padStart(2,"0");
 add("",vars);
 const shade="rgba(0,0,0,"+(b.overlay??0)/100+")";
 if(b.image || b.opacity!=null || b.tint){
  add(" .pa-shell",{isolation:"isolate",background:"transparent"});
  add(" .pa-shell::before",{background:b.image?"linear-gradient("+shade+","+shade+"),"+background(b.image)+" center / cover no-repeat var(--pa-tint)":"var(--pa-tint)"});
 }
 for(const [sel,val] of [[".pa-shell",b.blur],[".pa-tabs",b.tabBlur]]){
  if(val==null&&!b.fast)continue;
  const blur=b.fast?"none":"blur("+val+"px)";
  add(" "+sel,{"-webkit-backdrop-filter":blur,"backdrop-filter":blur});
 }
 for(const z in zones){
  const sel=" "+(z==="card"?":is(.pa-card,.pa-sitecard,.pa-sgroup)":z==="button"?"button":".pa-"+z);
  const props={};
  for(const k in zoneFields){
   const val=b[z+"."+k];
   if(val==null)continue;
   if(k==="hidden"){if(val)props.display="none"}
   else props[k]=typeof val==="number"?val+"px":val;
  }
  add(sel,props);
  if(props.color||props["font-size"])add(sel+" :is(span,b,small,button,.pa-name,.pa-title)",{color:props.color,"font-size":props["font-size"]});
 }
 for(const {id} of nav){
  const sel=' .pa-tabs button[data-nav="'+id+'"]';
  const label=b["nav."+id];
  if(b.navMode)add(sel+" svg",{display:b.navMode==="text"?"none":"block"});
  if(label||b.navMode)add(sel+" span",{display:label||b.navMode==="icon"?"none":"inline"});
  if(label && b.navMode!=="icon")add(sel+"::after",{content:'"'+label+'"',"overflow-wrap":"anywhere"});
 }
 return rules.join("\n");
}
export function luminance(hex){
 const rgb=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
 return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
}
export function contrast(a,b){
 const x=luminance(a),y=luminance(b);
 return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
}
export function checkContrast(colors){
 const issues=[],fix={};
 for(const [key,min] of [["text",4.5],["dim",3]]){
  const score=c=>Math.min(...["tint","card"].map(k=>contrast(c,colors[k])));
  for(const bg of ["tint","card"]){
   const ratio=contrast(colors[key],colors[bg]);
   if(ratio<min)issues.push(palette[key]+" / "+palette[bg]+" "+ratio.toFixed(2)+":1（建议 ≥ "+min+"）");
  }
  if(score(colors[key])<min){
   const best=score("#000000")>=score("#ffffff")?"#000000":"#ffffff";
   if(score(best)<min)return {issues:[...issues,"背景明暗差距过大，建议统一为浅底深字"],fix:{tint:"#ffffff",card:"#f5f5f5",text:"#161616",dim:"#555555"}};
   fix[key]=best;
  }
 }
 return {issues,fix};
}
