{
const $=i=>document.getElementById(i),esc=x=>String(x).replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const S={layout:"card",asp:.8,frame:"white",mcol:"maker",cus:"#2b50e0",border:.025,zoom:1,pos:.5,tsize:1,text:true,exp:0,temp:0,tint:0,mix:1,log:"none",lut:"",size:"2160"};
const KEY="shoton-v1";try{const o=JSON.parse(localStorage.getItem(KEY)||"{}");for(const k in S)if(typeof o[k]===typeof S[k])S[k]=o[k]}catch{}
const keep=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch{}};
const RANGES={colR:[["exp","明るさ",-2,2,.05],["temp","色温度",-1,1,.02],["tint","色かぶり",-1,1,.02],["mix","LUTの強さ",0,1,.01]],
  frmR:[["border","枠の太さ",.005,.08,.001],["zoom","写真の大きさ",.6,1.1,.01],["pos","切れる位置",0,1,.01]],txtR:[["tsize","文字の大きさ",.6,1.8,.02]]};
const DEF={exp:0,temp:0,tint:0,mix:1,border:.025,zoom:1,pos:.5,tsize:1};
const PER=["exp","temp","tint"]; // 写真ごとに覚える
const SEG={layout:[["card","ぼかし背景"],["only","枠だけ"],["full","いっぱい"]],asp:[[.8,"4:5"],[1,"1:1"],[.5625,"9:16"],[4/3,"4:3"],[16/9,"16:9"]],frame:[["white","白い枠"],["black","黒い枠"]],mcol:[["maker","メーカーの色"],["match","枠に合わせる"],["pick","自分で選ぶ"]]};
const TX=[["model","機種名"],["lens","レンズ名"],["focal","焦点距離"],["f","F値"],["ss","シャッター"],["iso","ISO"],["memo","ひとこと"]];
const luts={},list=[];let cur=null,before=false,timer=0,busy=false;

// 見本の写真（海と夕日の絵）
function demo(){const c=document.createElement("canvas");c.width=1500;c.height=1000;const g=c.getContext("2d");let a=g.createLinearGradient(0,0,0,600);a.addColorStop(0,"#33557f");a.addColorStop(.6,"#d99a7c");a.addColorStop(1,"#ffd9a0");g.fillStyle=a;g.fillRect(0,0,1500,600);
  g.fillStyle="#fff3cf";g.beginPath();g.arc(1010,490,52,0,7);g.fill();
  [["#8a7f97",500,60,.004],["#5b5f7c",545,45,.007]].forEach(([f,y,h,w],i)=>{g.fillStyle=f;g.beginPath();g.moveTo(0,600);for(let x=0;x<=1500;x+=10)g.lineTo(x,y-h*Math.sin(x*w+i*2)-12*Math.sin(x*.023));g.lineTo(1500,600);g.fill()});
  a=g.createLinearGradient(0,600,0,1000);a.addColorStop(0,"#dba586");a.addColorStop(1,"#22405c");g.fillStyle=a;g.fillRect(0,600,1500,400);
  for(let i=0;i<150;i++){const y=604+i*2.5,w=30+i*.9,x=1010+Math.sin(i*12.9)*(18+i*.7);g.fillStyle=`rgba(255,232,185,${.75-i*.0045})`;g.fillRect(x-w/2,y,w*Math.abs(Math.sin(i*3.7)),2)}
  g.fillStyle="#141d29";g.beginPath();g.moveTo(0,1000);g.lineTo(0,760);g.quadraticCurveTo(170,720,300,800);g.quadraticCurveTo(470,820,620,1000);g.fill();
  return{name:"sample",demo:true,bmp:c,w:1500,h:1000,read:{...EMPTY},t:{...EMPTY,model:"Panasonic DC-GH5",make:"Panasonic",lens:"LUMIX G 20/F1.7",focal:"20mm",f:"f/1.7",ss:"1/250s",iso:"ISO 400"},exp:0,temp:0,tint:0}}
cur=demo();

let say=(m,ms=4000)=>{$("msg").textContent=m;$("msg").hidden=!m;clearTimeout(timer);if(m&&ms)timer=setTimeout(()=>$("msg").hidden=true,ms)};
const opt=()=>({exp:cur.exp,temp:cur.temp,tint:cur.tint,mix:S.mix,log:S.log});
const colored=()=>S.lut&&luts[S.lut]&&S.mix>0||cur.exp||cur.temp||cur.tint;
function graded(src,w,h,table){const c=document.createElement("canvas");c.width=w;c.height=h;const g=c.getContext("2d",{willReadFrequently:true});g.imageSmoothingQuality="high";g.drawImage(src,0,0,w,h);
  if(table)for(let y=0;y<h;y+=512){const n=Math.min(512,h-y),d=g.getImageData(0,y,w,n);applyTable(d.data,table);g.putImageData(d,0,y)}return c}
let pend=0;const draw=()=>{if(!pend)pend=requestAnimationFrame(()=>{pend=0;paint()})};
function paint(){
  const k=Math.min(1,1100/Math.max(cur.bmp.width,cur.bmp.height)),w=Math.round(cur.bmp.width*k),h=Math.round(cur.bmp.height*k),T=!before&&colored()?buildTable(luts[S.lut],opt()):null;
  const img=graded(cur.bmp,w,h,T),cv=$("view"),P=plan(w,h,S,cur.t,900,cv.getContext("2d"));render(cv,img,P,S,cur.t);
  $("tag").hidden=!(cur.demo||before);$("tag").textContent=before?"色を変える前":"見本の写真です";if(!before)thumbs();
}

// 操作パネル
for(const id in RANGES)$(id).innerHTML=RANGES[id].map(([k,n,a,b,s])=>`<label class="f" id="w_${k}" for="r_${k}">${n}<span class="r"><input type="range" id="r_${k}" min="${a}" max="${b}" step="${s}"><output id="o_${k}"></output></span></label>`).join("");
for(const id in SEG)$(id).innerHTML=SEG[id].map(([v,n],i)=>`<button type="button" id="${id}_${i}">${n}</button>`).join("");
$("texts").innerHTML=TX.map(([k,n])=>`<label class="f" for="t_${k}">${n}<input type="text" id="t_${k}" autocomplete="off"></label>`).join("")+`<label class="f" for="text">文字を付ける<select id="text"><option value="1">付ける</option><option value="0">付けない</option></select></label>`;
const box=k=>PER.includes(k)?cur:S;
function sync(){
  for(const id in RANGES)for(const[k]of RANGES[id]){const v=box(k)[k];$("r_"+k).value=v;$("o_"+k).textContent=k==="border"?(v*100).toFixed(1):PER.includes(k)?(v>0?"+":"")+(+v).toFixed(2):Math.round(v*100)}
  for(const id in SEG)SEG[id].forEach(([v],i)=>$(id+"_"+i).setAttribute("aria-pressed",id==="asp"?Math.abs(v-S.asp)<.001:v===S[id]));
  for(const[k]of TX)if(document.activeElement!==$("t_"+k))$("t_"+k).value=cur.t[k];
  $("text").value=S.text?"1":"0";$("cus").value=S.cus;$("log").value=S.log;$("size").value=S.size;
  $("aspWrap").hidden=S.layout==="only";$("w_zoom").hidden=S.layout!=="card";$("w_pos").hidden=S.layout!=="full";$("cusWrap").hidden=S.mcol!=="pick";
  const has=!!(S.lut&&luts[S.lut]);$("w_mix").hidden=!has;$("log").closest("label").hidden=!has;$("lutDel").disabled=!has;$("reread").hidden=!!cur.demo;
  marks();
  $("strip").hidden=!list.length;$("strip").innerHTML=list.map((p,i)=>`<button type="button" data-i="${i}" aria-label="${i+1}枚目" aria-current="${p===cur}"><img src="${p.thumb}" alt="">${p.saved?"<i>✓</i>":""}</button>`).join("");
  $("save").textContent=cur.demo?"見本を保存":list.length>1?"保存して次へ":"保存する";
}
const change=()=>{keep();sync();draw()};
for(const id in RANGES)for(const[k]of RANGES[id]){$("r_"+k).oninput=e=>{box(k)[k]=+e.target.value;change()};$("o_"+k).parentNode.parentNode.ondblclick=()=>{box(k)[k]=DEF[k];change()}}
for(const id in SEG)SEG[id].forEach(([v],i)=>$(id+"_"+i).onclick=()=>{S[id]=v;change()});
for(const[k]of TX)$("t_"+k).oninput=e=>{cur.t[k]=e.target.value.trim();draw()};
$("text").onchange=e=>{S.text=e.target.value==="1";change()};$("cus").oninput=e=>{S.cus=e.target.value;change()};
$("log").onchange=e=>{S.log=e.target.value;change()};$("size").onchange=e=>{S.size=e.target.value;keep()};
$("reread").onclick=()=>{cur.t={...cur.read};change();say("撮影情報を読み直しました")};
$("strip").onclick=e=>{const b=e.target.closest("button");if(b)show(list[+b.dataset.i])};
const hold=v=>()=>{if(before!==v){before=v;draw()}};$("view").onpointerdown=hold(true);for(const e of["pointerup","pointercancel","pointerleave"])$("view").addEventListener(e,hold(false));$("view").oncontextmenu=e=>e.preventDefault();

// LUTはこの端末のブラウザの中だけに保存
const db=new Promise(r=>{try{const q=indexedDB.open("shoton-luts",1);q.onupgradeneeded=()=>q.result.createObjectStore("l");q.onsuccess=()=>r(q.result);q.onerror=()=>r(null)}catch{r(null)}});
const store=async(m,...a)=>{const d=await db;if(!d)return null;return new Promise(r=>{try{const q=d.transaction("l",m==="get"||m==="getAllKeys"?"readonly":"readwrite").objectStore("l")[m](...a);q.onsuccess=()=>r(q.result);q.onerror=()=>r(null)}catch{r(null)}})};
const kind=n=>/v-?_?log/i.test(n)?"vlog":/s-?_?log/i.test(n)?"slog3":"none";function guess(n){if(n)S.log=kind(n)}
$("fLut").onchange=async e=>{for(const f of e.target.files){try{const x=parseCube(await f.text()),n=f.name.replace(/\.cube$/i,"");luts[n]=x;S.lut=n;guess(n);const ok=await store("put",x,n);say(ok?"LUTを追加しました。次からも使えます":"LUTを追加しました（次に開いたときは選び直してください）")}catch(x){say(x.message,7000)}}e.target.value="";change()};
$("lutDel").onclick=()=>{const n=S.lut;if(!n)return;delete luts[n];store("delete",n);S.lut="";change();say("LUTを外しました")};
(async()=>{for(const n of await store("getAllKeys")||[]){const x=await store("get",n);if(x)luts[n]=x}sync();draw()})();

// 写真
async function open(f){
  const buf=await f.arrayBuffer(),dv=new DataView(buf);let r={start:0,end:buf.byteLength,rot:0,info:{...EMPTY}};
  try{r=readPhoto(buf)}catch(x){if([0x4949,0x4d4d].includes(dv.getUint16(0)))throw x}
  const blob=new Blob([new Uint8Array(buf,r.start,r.end-r.start)],{type:r.raw||dv.getUint16(0)===0xffd8?"image/jpeg":f.type}),M=4096;let b;
  try{b=await createImageBitmap(blob)}catch{throw new Error(/hei[cf]/i.test(f.name+f.type)?"HEICはこのブラウザでは開けません。JPEGにしてから選んでください。":"「"+f.name+"」は開けませんでした。")}
  const turn=r.rot>=5,k=Math.min(1,M/Math.max(b.width,b.height)),w=Math.round(b.width*k),h=Math.round(b.height*k),c=document.createElement("canvas");c.width=turn?h:w;c.height=turn?w:h;
  const g=c.getContext("2d");g.imageSmoothingQuality="high";g.translate(c.width/2,c.height/2);g.rotate(({3:180,6:90,8:270}[r.rot]||0)*Math.PI/180);g.drawImage(b,-w/2,-h/2,w,h);b.close?.();
  const t=document.createElement("canvas"),q=116/Math.min(c.width,c.height);t.width=c.width*q;t.height=c.height*q;t.getContext("2d").drawImage(c,0,0,t.width,t.height);
  return{name:f.name,file:f,bmp:c,w:c.width,h:c.height,raw:r.raw,read:r.info,t:{...r.info},thumb:t.toDataURL("image/jpeg",.7),exp:0,temp:0,tint:0};
}
async function show(p){ // 大きな画像は表示中の1枚だけ持つ
  if(p===cur||busy)return;busy=true;
  try{if(!p.bmp){say("開いています…",0);p.bmp=(await open(p.file)).bmp;say("")}const old=cur;cur=p;if(!old.demo&&old!==p){old.bmp.width=0;old.bmp=null}note();change()}catch(x){say(x.message,7000)}busy=false}
function note(){const n=!cur.t.model;$("info").textContent=`${list.indexOf(cur)+1} / ${list.length}枚　${cur.w}×${cur.h}`+(n?"　撮影情報が残っていないので、「文字・保存」で入力してください。":cur.raw&&Math.max(cur.w,cur.h)<2500?"　RAWに入っている確認用の画像を使うので、大きく保存するとぼやけます。JPEGがあればそちらがきれいです。":"")}
async function take(e){
  const fs=[...e.target.files];e.target.value="";if(!fs.length||busy)return;busy=true;let first=null;$("save").disabled=true;
  for(let i=0;i<fs.length;i++){say(`読み込み中… ${i+1} / ${fs.length}`,0);await new Promise(r=>setTimeout(r,20));
    try{const p=await open(fs[i]);list.push(p);if(!first){first=p;const old=cur;cur=p;if(!old.demo&&old.bmp){old.bmp.width=0;old.bmp=null}}else{p.bmp.width=0;p.bmp=null}}catch(x){say(x.message,7000);await new Promise(r=>setTimeout(r,2500))}}
  busy=false;$("save").disabled=false;if(first){say("");note();change()}}
$("fPhoto").onchange=take;$("fRaw").onchange=take;

// 見本の並び（今の写真で小さく描く）
const PRE=[["カード",{layout:"card",asp:.8,frame:"white"}],["カード黒",{layout:"card",asp:.8,frame:"black"}],["白フチ",{layout:"only",frame:"white"}],["黒フチ",{layout:"only",frame:"black"}],["いっぱい",{layout:"full",asp:.8,frame:"white"}],["ストーリー",{layout:"card",asp:.5625,frame:"white"}],["正方形",{layout:"full",asp:1,frame:"white"}]];
$("pre").innerHTML=PRE.map(([n],i)=>`<button type="button" class="card" id="pre_${i}"><span><canvas></canvas></span><b>${n}</b></button>`).join("");
PRE.forEach(([,o],i)=>$("pre_"+i).onclick=()=>{Object.assign(S,o);change()});
function marks(){
  PRE.forEach(([,o],i)=>$("pre_"+i).setAttribute("aria-current",Object.keys(o).every(k=>o.layout==="only"&&k==="asp"||(typeof o[k]==="number"?Math.abs(o[k]-S[k])<.001:o[k]===S[k]))));
  const names=["",...Object.keys(luts)],key=names.join("|");
  if($("lutRow").dataset.k!==key){$("lutRow").dataset.k=key;$("lutRow").innerHTML=names.map((n,i)=>`<button type="button" class="card lt" data-i="${i}"><span><canvas></canvas></span><b>${esc(n||"そのまま")}</b></button>`).join("")+`<button type="button" class="card" data-add="1"><span class="plus">+</span><b>LUTを追加</b></button>`}
  [...$("lutRow").children].forEach((b,i)=>b.dataset.i&&b.setAttribute("aria-current",names[i]===(luts[S.lut]?S.lut:"")));
}
$("lutRow").onclick=e=>{const b=e.target.closest("button");if(!b)return;if(b.dataset.add)return $("fLut").click();S.lut=["",...Object.keys(luts)][+b.dataset.i]||"";guess(S.lut);change()};
let late=0;
function thumbs(){clearTimeout(late);late=setTimeout(()=>{
  if(!cur.bmp)return;const b=cur.bmp,k=240/Math.max(b.width,b.height),w=Math.max(1,Math.round(b.width*k)),h=Math.max(1,Math.round(b.height*k)),raw=graded(b,w,h,null),dress=(n,log)=>graded(raw,w,h,buildTable(luts[n],{...opt(),log},17));
  if(!$("p0").hidden){const g=dress(S.lut,S.log);PRE.forEach(([,o],i)=>{const cv=$("pre_"+i).querySelector("canvas"),s={...S,...o};render(cv,g,plan(w,h,s,cur.t,170,cv.getContext("2d")),s,cur.t)})}
  if(!$("p1").hidden)["",...Object.keys(luts)].forEach((n,i)=>{const cv=$("lutRow").children[i]?.querySelector("canvas");if(!cv)return;const g=dress(n,n===S.lut?S.log:kind(n)),m=Math.min(w,h);cv.width=cv.height=172;const x=cv.getContext("2d");x.imageSmoothingQuality="high";x.drawImage(g,(w-m)/2,(h-m)/2,m,m,0,0,172,172)});
},120)}
[0,1,2].forEach(i=>$("b"+i).onclick=()=>{[0,1,2].forEach(j=>{$("p"+j).hidden=j!==i;$("b"+j).setAttribute("aria-selected",j===i)});thumbs()});

// 保存
const app=!!navigator.serviceWorker&&!window.claude&&location.protocol==="https:"||location.hostname==="localhost"; // ホーム画面に置く版
if(app){navigator.serviceWorker?.register("sw.js").then(async()=>{ // 他のアプリの「共有」から届いた写真を開く
  if(!location.search.includes("shared"))return;history.replaceState(null,"","./");const c=await caches.open("shoton-share"),fs=[];
  for(const q of await c.keys()){const x=await c.match(q),n=decodeURIComponent(x.headers.get("x-name")||"photo.jpg");fs.push(new File([await x.blob()],n,{type:x.headers.get("content-type")}));await c.delete(q)}
  if(fs.length)take({target:{files:fs,value:""}})}).catch(()=>{})}
let dl=null;window.claude?.use?.("downloads").then(d=>dl=d).catch(()=>{});
function result(b,name){ // 仕上がりを見せて、保存の方法を選んでもらう
  const f=new File([b],name,{type:"image/jpeg"}),u=URL.createObjectURL(b),can=!!navigator.canShare?.({files:[f]});
  $("outImg").src=u;$("outDl").href=u;$("outDl").download=name;$("outDl").hidden=!app;$("outSh").hidden=!can;
  if(!app)$("outTx").textContent="画像を長押しして、保存してください。";
  $("outSh").onclick=()=>navigator.share({files:[f]}).catch(x=>{if(x.name!=="AbortError")say("共有できませんでした。画像を長押しして保存してください。",7000)});
  $("out").hidden=false;say("")}
$("outX").onclick=()=>{$("out").hidden=true;const u=$("outImg").src;setTimeout(()=>URL.revokeObjectURL(u),60000);if(app&&!cur.demo){const n=list.find(p=>!p.saved);if(n)show(n)}};
if(app&&/Android/.test(navigator.userAgent)&&/; wv\)|FBAN|FBAV|Instagram|Line\//.test(navigator.userAgent)){$("wv").hidden=false;$("wvGo").href="intent://"+location.host+location.pathname+"#Intent;scheme=https;package=com.android.chrome;end"}
$("save").onclick=async()=>{
  if(busy)return;busy=true;$("save").disabled=true;say("書き出し中…",0);await new Promise(r=>setTimeout(r,30));
  try{await document.fonts.load('700 40px Inter');const cv=document.createElement("canvas"),P=plan(cur.w,cur.h,S,cur.t,+S.size,cv.getContext("2d")),sr=P.photo.src||{w:1,h:1},k=Math.min(1,P.photo.w*P.u/sr.w/cur.w),T=colored()?buildTable(luts[S.lut],opt(),65):null;
    const img=graded(cur.bmp,Math.round(cur.w*k),Math.round(cur.h*k),T);render(cv,img,P,S,cur.t);
    const b=await new Promise(r=>cv.toBlob(r,"image/jpeg",.95));if(!b)throw new Error("画像が大きすぎて書き出せませんでした。保存サイズを小さくしてください。");
    const name=(cur.name.replace(/\.[^.]+$/,"").replace(/[^\w.-]+/g,"_")||"photo")+"_shoton.jpg";
    let ok=false;if(dl){try{await dl.save({filename:name,data:b});ok=true}catch(x){if(/declin|cancel|denied|reject/i.test((x?.code||"")+(x?.message||""))){say("保存をやめました");return}}}
    if(ok)say("保存しました（"+cv.width+"×"+cv.height+"）");else result(b,name);
    if(!cur.demo){cur.saved=true;const n=list.slice(list.indexOf(cur)+1).find(p=>!p.saved)||list.find(p=>!p.saved);sync();$("outX").textContent=n&&!ok?"次の写真へ":"閉じる";if(ok&&n){busy=false;await show(n)}}
  }catch(x){say(x.message||"書き出せませんでした",7000)}finally{busy=false;$("save").disabled=false}};
sync();draw();document.fonts.load('700 40px Inter').then(()=>document.fonts.load('500 40px "Noto Sans JP"',"枠")).then(draw,draw);
}
