// 動画を並べて、LUTと「Shot on」の枠を付けて1本に書き出す
import{EncodedPacketSink,Input,Output,BlobSource,BufferTarget,Mp4OutputFormat,CanvasSink,CanvasSource,AudioBufferSink,AudioBufferSource,ALL_FORMATS,canEncodeVideo,canEncodeAudio}from"./mediabunny.min.mjs";
const $=i=>document.getElementById(i),esc=x=>String(x).replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const S={layout:"auto",asp:.5625,frame:"white",mcol:"maker",cus:"#2b50e0",border:.025,zoom:1,tsize:1,text:true,mix:1,log:"none",lut:"",size:"1080",fps:"30"};
const KEY="shoton-video-v1",NAMES="shoton-names";
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))||d}catch{return d}},put=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
{const o=load(KEY,{});for(const k in S)if(typeof o[k]===typeof S[k])S[k]=o[k]}
const RANGES={colR:[["exp","明るさ",-2,2,.05],["temp","色温度",-1,1,.02],["tint","色かぶり",-1,1,.02],["mix","LUTの強さ",0,1,.01]],frmR:[["border","枠の太さ",.005,.08,.001],["zoom","動画の大きさ",.6,1.1,.01],["pos","切れる位置",0,1,.01]],txtR:[["tsize","文字の大きさ",.6,1.8,.02]]};
const DEF={exp:0,temp:0,tint:0,mix:1,border:.025,zoom:1,pos:.5,tsize:1};
const PER=["exp","temp","tint","pos"],SEG={layout:[["auto","おまかせ"],["full","いっぱい"],["card","ぼかし背景"]],asp:[[.5625,"9:16"],[.8,"4:5"],[1,"1:1"],[4/3,"4:3"],[16/9,"16:9"]],frame:[["white","白い枠"],["black","黒い枠"]],mcol:[["maker","メーカーの色"],["match","枠に合わせる"],["pick","自分で選ぶ"]]};
const TX=[["model","機種名"],["lens","レンズ名"],["focal","焦点距離"],["f","F値"],["ss","シャッター"],["iso","ISO"],["memo","ひとこと"]];
const CODE={"24030PN60G":"Xiaomi 14 Ultra","24031PN0DC":"Xiaomi 14 Ultra"}; // 型番しか残らない機種の呼び名
const FREE="film";
const luts={},list=[];let cur,playing=false,timer=0;

const demo={demo:true,still:demoPhoto(),w:1500,h:1000,in:0,out:0,t:{...EMPTY,make:"Xiaomi",model:"Xiaomi 14 Ultra",memo:"4K 30fps"},exp:0,temp:0,tint:0,pos:.5};cur=demo;
const say=(m,ms=4500)=>{$("msg").textContent=m;$("msg").hidden=!m;clearTimeout(timer);if(m&&ms)timer=setTimeout(()=>$("msg").hidden=true,ms)};

// ---- LUTを当てる（GPU。使えないときはCPU） ----
class Grade{
  constructor(){this.cv=document.createElement("canvas");this.g=this.cv.getContext("webgl2",{alpha:false,preserveDrawingBuffer:true});this.key=null;const g=this.g;if(!g)return;
    const sh=(t,s)=>{const x=g.createShader(t);g.shaderSource(x,s);g.compileShader(x);return x},p=g.createProgram();
    g.attachShader(p,sh(g.VERTEX_SHADER,"#version 300 es\nout vec2 v;void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;v=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0,1);}"));
    g.attachShader(p,sh(g.FRAGMENT_SHADER,`#version 300 es
precision highp float;precision highp sampler3D;in vec2 v;out vec4 o;uniform sampler2D i;uniform sampler3D l;uniform float n;uniform vec2 px;
float h(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){
  // 空などのなだらかな所は、8bitの段差がLUTで縞になる。近い色の周りの点とならして、段差の間の値を作る
  vec3 c=texture(i,v).rgb,a=c;float w=1.,t=h(gl_FragCoord.xy)*6.2832,e=0.;
  float R=.075/max(px.x,px.y),j=h(gl_FragCoord.yx+5.);
  for(int k=0;k<28;k++){float f=float(k),d=2.+R*(f+j)*(f+j)/784.,g=t+f*2.39996;vec3 q=textureLod(i,v+vec2(cos(g),sin(g))*d*px,0.).rgb-c;vec3 m=abs(q);float z=max(m.r,max(m.g,m.b));e=max(e,k<9?z:0.);float y=1.-smoothstep(1.6/255.,3.2/255.,z);a+=(c+q)*y;w+=y;}
  c=mix(a/w,c,smoothstep(3./255.,7./255.,e));
  vec3 x=texture(l,c*(n-1.)/n+.5/n).rgb;
  o=vec4(x+(h(gl_FragCoord.yx+17.)-.5)*1.4/255.,1);}`));
    g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS)){this.g=null;return}g.useProgram(p);
    g.uniform1i(g.getUniformLocation(p,"i"),0);g.uniform1i(g.getUniformLocation(p,"l"),1);this.n=g.getUniformLocation(p,"n");this.px=g.getUniformLocation(p,"px");
    const tex=(u,t)=>{g.activeTexture(g.TEXTURE0+u);g.bindTexture(t,g.createTexture());for(const k of[g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(t,k,g.LINEAR);for(const k of[g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T,g.TEXTURE_WRAP_R])g.texParameteri(t,k,g.CLAMP_TO_EDGE)};
    tex(1,g.TEXTURE_3D);tex(0,g.TEXTURE_2D);g.pixelStorei(g.UNPACK_ALIGNMENT,1)}
  run(src,T){ // src: canvas, T: 色の表
    if(!T)return src;
    if(!this.g){const x=src.getContext("2d"),d=x.getImageData(0,0,src.width,src.height);applyTable(d.data,T);x.putImageData(d,0,0);return src}
    const g=this.g,c=this.cv;if(c.width!==src.width||c.height!==src.height){c.width=src.width;c.height=src.height;g.viewport(0,0,c.width,c.height)}
    if(this.key!==T){this.key=T;const a=new Float32Array(T.n**3*4);for(let i=0,j=0;i<a.length;i+=4){a[i]=T.d[j++]/255;a[i+1]=T.d[j++]/255;a[i+2]=T.d[j++]/255;a[i+3]=1}g.activeTexture(g.TEXTURE1);g.texImage3D(g.TEXTURE_3D,0,g.RGBA16F,T.n,T.n,T.n,0,g.RGBA,g.FLOAT,a);g.uniform1f(this.n,T.n);g.activeTexture(g.TEXTURE0)}
    g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,src);g.uniform2f(this.px,1/c.width,1/c.height);g.drawArrays(g.TRIANGLES,0,3);return c}
}
const table=(c,lut=S.lut,log=S.log,n=33)=>luts[lut]&&S.mix>0||c.exp||c.temp||c.tint?buildTable(luts[lut],{exp:c.exp,temp:c.temp,tint:c.tint,mix:S.mix,log:c.isLog?"none":log,from:c.isLog?c.logKind||(LOG[log]?log:"milog"):"",p2020:c.p2020},n):null;

// ---- 1コマの組み立て ----
function setup(c,s,short){ // 枠と文字は先に1枚描いておき、毎コマ重ねる
  const x=document.createElement("canvas"),g=x.getContext("2d");s={...s,pos:c.pos};let q=s.layout==="auto"?{...s,layout:"full"}:s,P=plan(c.w,c.h,q,c.t,short,g);
  if(s.layout==="auto"&&Math.min(P.photo.src.w,P.photo.src.h)<.65){q={...s,layout:"card"};P=plan(c.w,c.h,q,c.t,short,g)}
  P.W&=~1;P.H&=~1;x.width=P.W;x.height=P.H;const u=P.u,r={x:Math.round(P.photo.x*u),y:Math.round(P.photo.y*u),w:Math.round(P.photo.w*u),h:Math.round(P.photo.h*u)};
  drawPaper(g,P,q);g.clearRect(r.x,r.y,r.w,r.h);drawText(g,P,q,c.t);
  return{P,s:q,over:x,r,src:P.photo.src||{x:0,y:0,w:1,h:1}}}
function compose(g,F,img){if(F.s.layout==="card")drawBack(g,img,F.P,F.s);g.drawImage(img,F.r.x,F.r.y,F.r.w,F.r.h);g.drawImage(F.over,0,0)}

// ---- プレビュー ----
const gr=new Grade,tmp=document.createElement("canvas");let F=null,Tb=null,dirty=true,pend=0;
const draw=()=>{dirty=true;if(!pend)pend=requestAnimationFrame(()=>{pend=0;paint()})};
function paint(){
  if(dirty){F=setup(cur,S,540);Tb=table(cur);dirty=false;later()}
  const v=$("view");if(v.width!==F.P.W||v.height!==F.P.H){v.width=F.P.W;v.height=F.P.H}
  const src=cur.demo?cur.still:cur.v.readyState>=2?cur.v:cur.still;if(!src)return;
  const sw=src.videoWidth||src.width,sh=src.videoHeight||src.height;tmp.width=F.r.w;tmp.height=F.r.h;const x=tmp.getContext("2d");x.drawImage(src,F.src.x*sw,F.src.y*sh,F.src.w*sw,F.src.h*sh,0,0,F.r.w,F.r.h);
  compose(v.getContext("2d"),F,gr.run(tmp,Tb));$("tag").hidden=!cur.demo}
const total=()=>list.reduce((a,c)=>a+c.out-c.in,0),before=c=>list.slice(0,list.indexOf(c)).reduce((a,x)=>a+x.out-x.in,0);
function bar(){const t=total();$("line").firstElementChild.style.width=t&&!cur.demo?Math.max(0,Math.min(100,(before(cur)+cur.v.currentTime-cur.in)/t*100))+"%":"0"}
// スマホは同時に開ける動画の数が少ないので、プレビューは今の1本（再生中は次の1本も）だけ開く
const shut=c=>{if(c.v.hasAttribute("src")){c.v.pause();c.v.onseeked=null;c.v.removeAttribute("src");c.v.load()}};
async function wake(c,t){
  if(!c.v.hasAttribute("src")){c.v.src=c.url;await new Promise(r=>{c.v.onloadeddata=c.v.onerror=r;setTimeout(r,8000)});c.v.currentTime=t??c.in}}
const only=(...k)=>{for(const c of list)if(!k.includes(c))shut(c)};
function pause(){playing=false;$("play").className="";for(const c of list)c.v.pause()}
async function play(c,from){
  playing=true;$("play").className="on";for(const x of list)if(x!==c)x.v.pause();
  if(cur!==c){cur=c;sync()}const nx=list[list.indexOf(c)+1];only(c,nx);await wake(c,from);if(!playing||cur!==c)return;if(nx)wake(nx);c.v.muted=!c.snd;if(from!=null||c.v.currentTime<c.in||c.v.currentTime>=c.out-.05)c.v.currentTime=from??c.in;dirty=true;
  try{await c.v.play()}catch(e){if(e.name!=="AbortError"){pause();say("この動画は再生できませんでした")}}}
function tick(){
  if(!playing)return;paint();bar();
  if(cur.v.currentTime>=cur.out-.02||cur.v.ended){const n=list[list.indexOf(cur)+1];if(n)play(n,n.in);else{pause();const a=list[0];cur=a;only(a);seek(a.in);sync();draw()}}
  requestAnimationFrame(tick)}
$("play").onclick=()=>{if(cur.demo)return $("fMov").click();if(playing)pause();else{play(cur);requestAnimationFrame(tick)}};

// ---- 動画を開く ----
async function readInfo(f){ // 動画に残っている機種名などを探す
  const t={...EMPTY};let o=0;
  for(let i=0;i<40&&o+8<=f.size;i++){const h=new DataView(await f.slice(o,o+16).arrayBuffer()),type=String.fromCharCode(h.getUint8(4),h.getUint8(5),h.getUint8(6),h.getUint8(7));let n=h.getUint32(0);if(n===1)n=Number(h.getBigUint64(8));if(n===0)n=f.size-o;if(n<8)break;
    if(type==="moov"&&n<9e7){
      const b=await f.slice(o,o+n).arrayBuffer(),u=new Uint8Array(b),dv=new DataView(b),dec=new TextDecoder,keys=[],vals={};
      const boxes=(a,z,fn)=>{while(a+8<=z){const m=dv.getUint32(a);if(m<8||a+m>z)break;fn(dec.decode(u.subarray(a+4,a+8)),a+8,a+m,dv.getUint32(a+4));a+=m}};
      const meta=(a,z)=>{if(dv.getUint32(a)===0)a+=4;boxes(a,z,(k,s,e)=>{if(k==="keys"){let p=s+8;for(let i=dv.getUint32(s+4);i>0&&p+8<=e;i--){const m=dv.getUint32(p);keys.push(dec.decode(u.subarray(p+8,p+m)));p+=m}}});
        boxes(a,z,(k,s,e)=>{if(k==="ilst")boxes(s,e,(_,s2,e2,id)=>boxes(s2,e2,(d,s3,e3)=>{if(d==="data"&&keys[id-1])vals[keys[id-1]]=dec.decode(u.subarray(s3+8,e3)).replace(/\0+$/,"")}))})};
      boxes(8,b.byteLength,(k,s,e)=>{if(k==="meta")meta(s,e);if(k==="udta")boxes(s,e,(q,a,z)=>{if(q==="meta")meta(a,z);if(q==="©mak"||q==="©mod")vals[q]=dec.decode(u.subarray(a+4,z))})});
      const pick=r=>{const k=Object.keys(vals).find(x=>r.test(x));return k?vals[k].trim():""};
      const rl=vals["com.xiaomi.record_log"];if(rl)t.log=rl==="1"?"milog":"";let make=pick(/manufacturer|\.make$/i),model=pick(/marketname|marketing/i)||pick(/\.model$|\.model\b/i);
      if(!model){ // カメラの動画（Exif・XML）
        for(let i=0;i<u.length-12;i++)if(u[i]===69&&u[i+1]===120&&u[i+2]===105&&u[i+3]===102&&u[i+4]===0&&(u[i+6]===73||u[i+6]===77)){try{const c=captions(readTiff(dv,i+6));if(c.model)return c}catch{}}
        const x=new TextDecoder("latin1").decode(u.length>4e6?u.subarray(u.length-4e6):u);make=(x.match(/<Manufacturer>([^<]{1,40})/)||x.match(/manufacturer="([^"]{1,40})/)||[])[1]||make;model=(x.match(/<ModelName>([^<]{1,40})/)||x.match(/modelName="([^"]{1,40})/)||[])[1]||""}
      const name=load(NAMES,{})[model]||CODE[model];t.code=model;
      if(name)t.model=name;else if(model){const m=make.split(/\s+/)[0];t.model=m&&!model.toLowerCase().includes(m.toLowerCase())?m[0].toUpperCase()+m.slice(1)+" "+model:model}
      t.make=(make+" "+t.model).trim();break}
    o+=n}
  if(!t.model){t.model=load(NAMES,{})[""]||"";t.make=t.model;t.code=""}
  return t}
// コマの時刻を調べる。ふつうの間隔と、元の動画の中で映像が止まっている所
async function scan(vt,first){const t=[];try{for await(const p of new EncodedPacketSink(vt).packets(undefined,undefined,{metadataOnly:true})){t.push(p.timestamp-first);if(t.length>40000)break}}catch{}
  if(t.length<10)return{med:0,stops:[]};t.sort((a,b)=>a-b);const d=t.slice(1).map((x,i)=>x-t[i]),med=[...d].sort((a,b)=>a-b)[d.length>>1],stops=[];d.forEach((x,i)=>{if(x>Math.max(.12,med*4))stops.push([t[i],x])});return{med,stops}}
async function open(f){
  const input=new Input({source:new BlobSource(f),formats:ALL_FORMATS});let vt;
  try{vt=await input.getPrimaryVideoTrack()}catch{throw new Error(`「${f.name}」は動画として開けませんでした。`)}
  if(!vt||!await vt.canDecode())throw new Error(`「${f.name}」は、このブラウザでは開けない形式です。カメラの4:2:2 10bitの動画は、Resolveで枠を付けてください。`);
  const at=await input.getPrimaryAudioTrack(),st=await vt.computePacketStats(120),w=await vt.getDisplayWidth(),h=await vt.getDisplayHeight(),first=await vt.getFirstTimestamp(),dur=await vt.computeDuration()-first,{med,stops}=await scan(vt,first),fr=med?1/med:st.averagePacketRate,fps=[24,25,30,48,50,60,120,240].filter(x=>Math.abs(x-fr)<x*.05).sort((a,b)=>Math.abs(a-fr)-Math.abs(b-fr))[0]||Math.round(fr);
  const v=document.createElement("video");v.playsInline=true;v.muted=true;v.preload="auto";const url=URL.createObjectURL(f);
  const k=Math.min(1,960/Math.max(w,h)),still=(await new CanvasSink(vt,{width:Math.round(w*k),height:Math.round(h*k),fit:"fill"}).getCanvas(first+Math.min(.3,dur/2)))?.canvas;
  const cs=await vt.getColorSpace(),p2020=cs.primaries==="bt2020"&&!["pq","hlg"].includes(cs.transfer),codec=await vt.getCodecParameterString()||"",hdr=await vt.hasHighDynamicRange().catch(()=>false),t=await readInfo(f).catch(()=>({...EMPTY})),m=Math.min(w,h);if(!t.memo)t.memo=(m>=2100?"4K":m>=1400?"2.7K":m>=1000?"FHD":m+"p")+" "+fps+"fps";
  const q=document.createElement("canvas"),z=132/Math.min(w,h);q.width=w*z;q.height=h*z;if(still)q.getContext("2d").drawImage(still,0,0,q.width,q.height);
  return{stops,sfr:fr,url,file:f,name:f.name,input,vt,at:at&&await at.canDecode()?at:null,first,dur,w,h,fps,v,still,thumb:q.toDataURL("image/jpeg",.7),in:0,out:dur,snd:true,t,exp:0,temp:0,tint:0,pos:.5,hdr,codec,p2020,logKind:t.log||"",isLog:t.log!=null?!!t.log:!hdr&&/^(hvc1|hev1)\.2\.|^avc1\.6E|^av01\..*\.10/i.test(codec)}}
$("fMov").onchange=async e=>{const fs=[...e.target.files];e.target.value="";if(!fs.length)return;pause();$("save").disabled=true;let bad="",add=null;const halt=[];
  for(let i=0;i<fs.length;i++){say(`読み込み中… ${i+1} / ${fs.length}`,0);try{const c=await open(fs[i]);list.push(c);add||=c;if(c.stops.length)halt.push(`${list.length}本目の${c.stops.slice(0,3).map(x=>x[0].toFixed(1)+"秒").join("・")}あたり`)}catch(x){bad=x.message}}
  $("save").disabled=false;say(bad||(halt.length?`元の動画の中で、映像が一瞬止まっている所があります（${halt.join("、")}）。気になるときは「はじめ」「おわり」で外してください。`:""),12000);if(add){cur=add;only(cur);seek(cur.in);sync();draw()}};

// ---- 操作パネル ----
for(const id in RANGES)$(id).innerHTML=RANGES[id].map(([k,n,a,b,s])=>`<label class="f" id="w_${k}" for="r_${k}">${n}<span class="r"><input type="range" id="r_${k}" min="${a}" max="${b}" step="${s}"><output id="o_${k}"></output><button type="button" class="rs" id="z_${k}" aria-label="${n}を元に戻す">↺</button></span></label>`).join("");
for(const id in SEG)$(id).innerHTML=SEG[id].map(([v,n],i)=>`<button type="button" id="${id}_${i}">${n}</button>`).join("");
$("texts").innerHTML=TX.map(([k,n])=>`<label class="f" for="t_${k}">${n}<input type="text" id="t_${k}" autocomplete="off"></label>`).join("")+`<label class="f" for="text">文字を付ける<select id="text"><option value="1">付ける</option><option value="0">付けない</option></select></label>`;
const box=k=>PER.includes(k)?cur:S,clock=s=>`${Math.floor(s/60)}:${(s%60).toFixed(1).padStart(4,"0")}`;
function sync(){
  for(const id in RANGES)for(const[k]of RANGES[id]){const v=box(k)[k];$("r_"+k).value=v;$("z_"+k).disabled=Math.abs(v-DEF[k])<1e-6;$("o_"+k).textContent=k==="border"?(v*100).toFixed(1):PER.includes(k)&&k!=="pos"?(v>0?"+":"")+(+v).toFixed(2):Math.round(v*100)}
  for(const id in SEG)SEG[id].forEach(([v],i)=>$(id+"_"+i).setAttribute("aria-pressed",id==="asp"?Math.abs(v-S.asp)<.001:v===S[id]));
  for(const[k]of TX)if(document.activeElement!==$("t_"+k))$("t_"+k).value=cur.t[k]||"";
  for(const k of["log","size","fps","cus"])$(k).value=S[k];$("text").value=S.text?"1":"0";
  $("w_zoom").hidden=S.layout==="full";$("w_pos").hidden=S.layout==="card";$("cusWrap").hidden=S.mcol!=="pick";const has=!!luts[S.lut];$("w_mix").hidden=!has;$("log").closest("label").hidden=!has;$("lutDel").hidden=!has||S.lut===FREE;$("same").hidden=list.length<2;$("shotW").hidden=!has||!!cur.demo;$("shot").value=cur.isLog?"1":"0";
  $("edit").hidden=!!cur.demo;$("strip").hidden=!list.length;$("save").disabled=!list.length;
  if(!cur.demo){for(const[i,k,o]of[["in","in","oin"],["outp","out","oout"]]){$(i).max=cur.dur;$(i).value=cur[k];$(o).textContent=clock(cur[k])}$("zin").disabled=cur.in<=0;$("zout").disabled=cur.out>=cur.dur-1e-3;$("snd").value=cur.snd?"1":"0";$("snd").disabled=!cur.at;const i=list.indexOf(cur);$("mvL").disabled=!i;$("mvR").disabled=i===list.length-1;
    $("info").textContent=`${i+1}本目 ${(cur.out-cur.in).toFixed(1)}秒　全部で ${clock(total())}`+(cur.t.model?"":"　機種名が残っていないので「文字・保存」で入力してください。")+(cur.hdr?"　HDRの動画なので、書き出すと明るさが変わって見えることがあります。":"")}
  else $("info").textContent="「動画を追加」から、スマホで撮った動画を選んでください。何本でもまとめて選べます。";
  $("strip").innerHTML=list.map((c,i)=>`<button type="button" data-i="${i}" aria-label="${i+1}本目" aria-current="${c===cur}"><img src="${c.thumb}" alt=""><em>${i+1}</em></button>`).join("");marks();bar()}
const change=()=>{put(KEY,S);sync();draw()};
for(const id in RANGES)for(const[k]of RANGES[id]){$("r_"+k).oninput=e=>{box(k)[k]=+e.target.value;change()};$("z_"+k).onclick=()=>{box(k)[k]=DEF[k];change()}}
for(const id in SEG)SEG[id].forEach(([v],i)=>$(id+"_"+i).onclick=()=>{S[id]=v;change()});
for(const[k]of TX)$("t_"+k).oninput=e=>{cur.t[k]=e.target.value.trim();if(k==="model"&&!cur.demo){const n=load(NAMES,{});n[cur.t.code||""]=cur.t.model;put(NAMES,n);cur.t.make=cur.t.model}draw()};
$("same").onclick=()=>{for(const c of list)if(c!==cur)c.t={...cur.t,code:c.t.code,memo:c.t.memo};say("全部の動画に入れました")};
$("text").onchange=e=>{S.text=e.target.value==="1";change()};$("cus").oninput=e=>{S.cus=e.target.value;change()};for(const k of["log","size","fps"])$(k).onchange=e=>{S[k]=e.target.value;change()};
const seek=async t=>{pause();const c=cur;only(c);c.want=t;await wake(c,t);if(cur!==c||c.want!==t)return;c.v.onseeked=()=>{draw();bar()};c.v.currentTime=t;draw()};
$("in").oninput=e=>{cur.in=Math.min(+e.target.value,cur.out-.3);seek(cur.in);sync()};$("outp").oninput=e=>{cur.out=Math.max(+e.target.value,cur.in+.3);seek(Math.max(cur.in,cur.out-.05));sync()};
$("zin").onclick=()=>{cur.in=0;seek(0);sync()};$("zout").onclick=()=>{cur.out=cur.dur;seek(cur.dur-.05);sync()};
$("shot").onchange=e=>{cur.isLog=e.target.value==="1";change()};
$("snd").onchange=e=>{cur.snd=e.target.value==="1";cur.v.muted=!cur.snd};
const move=d=>()=>{const i=list.indexOf(cur);list.splice(i,1);list.splice(i+d,0,cur);sync()};$("mvL").onclick=move(-1);$("mvR").onclick=move(1);
$("del").onclick=()=>{pause();const i=list.indexOf(cur);list.splice(i,1);shut(cur);URL.revokeObjectURL(cur.url);cur=list[Math.min(i,list.length-1)]||demo;if(!cur.demo)seek(cur.in);sync();draw()};
$("strip").onclick=e=>{const b=e.target.closest("button");if(!b)return;pause();cur=list[+b.dataset.i];seek(cur.in);sync();draw()};
[0,1,2,3].forEach(i=>$("b"+i).onclick=()=>{[0,1,2,3].forEach(j=>{$("p"+j).hidden=j!==i;$("b"+j).setAttribute("aria-selected",j===i)});later()});
const PRE=[["縦",{layout:"full",asp:.5625,frame:"white"}],["縦 黒",{layout:"full",asp:.5625,frame:"black"}],["縦 ぼかし",{layout:"card",asp:.5625,frame:"white"}],["4:5",{layout:"full",asp:.8,frame:"white"}],["4:3",{layout:"full",asp:4/3,frame:"white"}],["横",{layout:"full",asp:16/9,frame:"white"}],["横 黒",{layout:"full",asp:16/9,frame:"black"}]];
$("pre").innerHTML=PRE.map(([n],i)=>`<button type="button" class="card" id="pre_${i}"><span><canvas></canvas></span><b>${n}</b></button>`).join("");PRE.forEach(([,o],i)=>$("pre_"+i).onclick=()=>{Object.assign(S,o);change()});
function marks(){PRE.forEach(([,o],i)=>$("pre_"+i).setAttribute("aria-current",Object.keys(o).every(k=>typeof o[k]==="number"?Math.abs(o[k]-S[k])<.001:o[k]===S[k])));
  const names=["",...Object.keys(luts)],key=names.join("|"),R=$("lutRow");if(R.dataset.k!==key){R.dataset.k=key;R.innerHTML=names.map((n,i)=>`<button type="button" class="card lt" data-i="${i}"><span><canvas></canvas></span><b>${esc(n||"そのまま")}</b></button>`).join("")+`<button type="button" class="card" data-add="1"><span class="plus">+</span><b>LUTを追加</b></button>`}
  [...R.children].forEach((b,i)=>b.dataset.i&&b.setAttribute("aria-current",names[i]===(luts[S.lut]?S.lut:"")))}
let lt=0;function later(){clearTimeout(lt);lt=setTimeout(()=>{ // 見本の並び
  if(playing||!cur.still)return;const k=240/Math.max(cur.w,cur.h),w=Math.round(cur.w*k),h=Math.round(cur.h*k),small=T=>{const c=document.createElement("canvas");c.width=w;c.height=h;const x=c.getContext("2d");x.drawImage(cur.still,0,0,w,h);if(T){const d=x.getImageData(0,0,w,h);applyTable(d.data,T);x.putImageData(d,0,0)}return c};
  if(!$("p1").hidden){const im=small(table(cur));PRE.forEach(([,o],i)=>{const f=setup(cur,{...S,...o},150),cv=$("pre_"+i).querySelector("canvas"),t=document.createElement("canvas");cv.width=f.P.W;cv.height=f.P.H;t.width=f.r.w;t.height=f.r.h;t.getContext("2d").drawImage(im,f.src.x*w,f.src.y*h,f.src.w*w,f.src.h*h,0,0,f.r.w,f.r.h);compose(cv.getContext("2d"),f,t)})}
  if(!$("p2").hidden)["",...Object.keys(luts)].forEach((n,i)=>{const cv=$("lutRow").children[i]?.querySelector("canvas");if(!cv)return;const im=small(table(cur,n,n===S.lut?S.log:kind(n))),m=Math.min(w,h);cv.width=cv.height=m;cv.getContext("2d").drawImage(im,(w-m)/2,(h-m)/2,m,m,0,0,m,m)})},150)}

// ---- LUT（写真のほうと同じ保存場所） ----
const db=new Promise(r=>{try{const q=indexedDB.open("shoton-luts",1);q.onupgradeneeded=()=>q.result.createObjectStore("l");q.onsuccess=()=>r(q.result);q.onerror=()=>r(null)}catch{r(null)}});
const store=async(m,...a)=>{const d=await db;if(!d)return null;return new Promise(r=>{try{const q=d.transaction("l",m.startsWith("get")?"readonly":"readwrite").objectStore("l")[m](...a);q.onsuccess=()=>r(q.result??true);q.onerror=()=>r(null)}catch{r(null)}})};
const kind=n=>/mi[-_ ]?log|xiaomi|シャオミ/i.test(n)?"milog":/v[-_ ]?log/i.test(n)?"vlog":/s-?_?log/i.test(n)?"slog3":"none";
$("lutRow").onclick=e=>{const b=e.target.closest("button");if(!b)return;if(b.dataset.add)return $("fLut").click();S.lut=["",...Object.keys(luts)][+b.dataset.i]||"";S.log=S.lut?kind(S.lut):S.log;change()};
$("fLut").onchange=async e=>{for(const f of e.target.files)try{const n=f.name.replace(/\.cube$/i,"");luts[n]=parseCube(await f.text());S.lut=n;S.log=kind(n);await store("put",luts[n],n);say("LUTを追加しました")}catch(x){say(x.message,7000)}e.target.value="";change()};
$("lutDel").onclick=()=>{const n=S.lut;delete luts[n];store("delete",n);S.lut="";change();say("LUTを外しました（写真のほうからも消えます）")};
const addFree=async()=>{try{const r=await fetch("film.cube?v=14");if(r.ok)luts[FREE]=parseCube(await r.text())}catch{}}; // 最初から入っている色
(async()=>{await addFree();const k=await store("getAllKeys");for(const n of Array.isArray(k)?k:[]){const x=await store("get",n);if(x&&x.d)luts[n]=x}sync();draw()})();

// ---- 書き出し ----
const BTX=$("btx").textContent;$("errX").onclick=()=>$("err").hidden=true;
let stop=false;$("stop").onclick=()=>stop=true;
async function audioMix(clips,len){ // 全部の音を1本にまとめる。つなぎ目はごく短くなめらかに
  if(!clips.some(c=>c.at&&c.snd))return null;const ctx=new OfflineAudioContext(2,Math.ceil(len*48000),48000);let at=0;
  for(const c of clips){const d=c.n/c.rate;if(c.at&&c.snd){const g=ctx.createGain();g.connect(ctx.destination);const f=Math.min(.03,d/4);g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(1,at+f);g.gain.setValueAtTime(1,at+d-f);g.gain.linearRampToValueAtTime(0,at+d);
      const a=c.first+c.in;for await(const{buffer,timestamp}of new AudioBufferSink(c.at).buffers(a,a+d)){if(stop)throw new Error("stop");const s=ctx.createBufferSource(),off=timestamp-a;s.buffer=buffer;s.connect(g);if(off>=0){if(off<d)s.start(at+off,0,d-off)}else if(-off<buffer.duration)s.start(at,-off,d)}}at+=d}
  return ctx.startRendering()}
let stage="";
async function make(o){ // o: 大きさ・部品の選び方。失敗したら別の組み合わせで呼び直す
  const fps=+S.fps,clips=list.map(c=>({...c,rate:fps,n:Math.max(1,Math.round((c.out-c.in)*fps))})),N=clips.reduce((a,c)=>a+c.n,0),short=o.short,hardwareAcceleration=o.hw,F0=setup(clips[0],S,short),W=F0.P.W,H=F0.P.H,bitrate=Math.round(W*H*fps*.2);
  let codec=null;for(const c of["avc","hevc","vp9"])if(await canEncodeVideo(c,{width:W,height:H,bitrate,hardwareAcceleration})){codec=c;break}
  if(!codec)throw new Error("このスマホのブラウザでは、この大きさで書き出せませんでした。「文字・保存」で「軽め（720）」にしてみてください。");
  const cv=document.createElement("canvas");cv.width=W;cv.height=H;const g=cv.getContext("2d",{alpha:false}),G=new Grade,out=new Output({format:new Mp4OutputFormat({fastStart:"in-memory"}),target:new BufferTarget});
  const vs=new CanvasSource(cv,{codec,bitrate,keyFrameInterval:1,hardwareAcceleration});out.addVideoTrack(vs,{frameRate:fps});
  stage="音";const mix=o.sound<2?await audioMix(clips,N/fps):null;let as=null,ac=null;
  const okA=()=>canEncodeAudio("aac",{numberOfChannels:2,sampleRate:48000,bitrate:192000});
  if(mix){if(o.sound||!await okA())try{(await import("./aac-encoder.min.mjs")).registerAacEncoder()}catch(x){console.warn(x)} // AACを作れないブラウザ用の部品
    ac=await okA()?"aac":await canEncodeAudio("opus",{numberOfChannels:2,sampleRate:48000,bitrate:160000})?"opus":null;if(ac){as=new AudioBufferSource({codec:ac,bitrate:ac==="aac"?192000:160000});out.addAudioTrack(as)}}
  stage="準備";await out.start();let done=0,sent=0;
  const audio=async to=>{stage="音";while(as&&sent<mix.length&&sent<to*48000){const n=Math.min(48000,mix.length-sent),b=new AudioBuffer({numberOfChannels:2,length:n,sampleRate:48000});for(const ch of[0,1])b.copyToChannel(mix.getChannelData(ch).subarray(sent,sent+n),ch);await as.add(b);sent+=n}stage="映像"};
  try{for(const c of clips){const f=setup(c,S,short),T=table(c,S.lut,S.log,65),s=f.src,crop={left:Math.round(s.x*c.w),top:Math.round(s.y*c.h),width:Math.round(s.w*c.w),height:Math.round(s.h*c.h)};
      const sink=new CanvasSink(c.vt,{width:f.r.w,height:f.r.h,fit:"fill",crop,poolSize:3}),ts=Array.from({length:c.n},(_,i)=>Math.min(c.first+c.in+i/fps+Math.min(.5/c.sfr,.5/fps),c.first+c.dur-1e-3));let last=null,i=0;stage="映像の読み込み";
      for await(const w of sink.canvasesAtTimestamps(ts)){if(stop)throw new Error("stop");const im=w?.canvas||last;if(im){compose(g,f,G.run(im,T));last=im}stage="映像の書き出し";await vs.add(done/fps,1/fps);stage="映像の読み込み";done++;i++;
        if(done%5===0){await audio(done/fps+1);const p=Math.floor(done/N*100);$("pct").textContent=p+"%";$("bar").style.width=p+"%";await new Promise(r=>setTimeout(r))}}}
    await audio(1e9);stage="仕上げ";await out.finalize()}catch(x){await out.cancel().catch(()=>{});throw x}
  return{blob:new Blob([out.target.buffer],{type:"video/mp4"}),W,H,ac,codec,short}}
$("save").onclick=async()=>{
  if(!list.length)return;pause();stop=false;$("busy").hidden=false;$("pct").textContent="0%";$("bar").style.width="0";let lock=null;try{lock=await navigator.wakeLock?.request("screen")}catch{}
  for(const c of list)shut(c);const t0=performance.now(),errs=[];
  try{await document.fonts.load('700 40px Inter');const big=+S.size,plans=[{short:big,hw:"no-preference"},{short:big,hw:"prefer-software"},...(big>720?[{short:720,hw:"no-preference"}]:[]),{short:720,hw:"prefer-software"}];let r=null,sound=0;
    for(let i=0;i<plans.length&&!r;i++){try{$("btx").textContent=i||sound?"うまくいかなかったので、別の方法でやり直しています。このままお待ちください。":BTX;r=await make({...plans[i],sound})}
      catch(x){if(x.message==="stop")throw x;console.warn(stage,x);errs.push(`${plans[i].short}/${stage}: ${x.name||""} ${x.message}`.slice(0,140));if(stage==="音"&&sound<2){sound++;i--}else if(i===plans.length-1)throw x}}
    const d=new Date,z=n=>String(n).padStart(2,"0"),name=`shoton_${d.getFullYear()}${z(d.getMonth()+1)}${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}.mp4`,f=new File([r.blob],name,{type:"video/mp4"}),u=URL.createObjectURL(r.blob);
    $("outV").src=u;$("outDl").href=u;$("outDl").download=name;$("outSh").hidden=!navigator.canShare?.({files:[f]});$("outSh").onclick=()=>navigator.share({files:[f]}).catch(x=>{if(x.name!=="AbortError")say("共有できませんでした。保存してから送ってください。")});
    $("out").querySelector("p").textContent=`できました（${r.W}×${r.H}・${(r.blob.size/1e6).toFixed(0)}MB・${Math.round((performance.now()-t0)/1000)}秒で書き出し）。「スマホに保存」を押してください。`+(r.short<+S.size?"フルHDでは書き出せなかったので、軽め（720）にしました。":"")+(sound===2?"この動画の音は読み込めなかったので、音なしです。":"")+(r.ac==="opus"?"音の形式がAACではないため、アプリによっては音が出ないことがあります。":"");$("out").hidden=false}
  catch(x){if(x.message==="stop")say("書き出しをやめました");else{console.error(x);$("errT").textContent=errs.concat(list.map((c,i)=>`${i+1}: ${c.w}x${c.h} ${c.fps}fps ${c.codec}${c.hdr?" HDR":""} ${c.dur.toFixed(1)}s`),navigator.userAgent).join("\n");$("err").hidden=false}}
  finally{$("busy").hidden=true;lock?.release().catch(()=>{});if(!cur.demo)seek(cur.in)}};
$("outX").onclick=()=>{$("out").hidden=true;$("outV").pause();const u=$("outV").src;$("outV").removeAttribute("src");setTimeout(()=>URL.revokeObjectURL(u),60000)};
navigator.serviceWorker?.register("sw.js").catch(()=>{});
document.fonts.load('700 40px Inter').then(()=>document.fonts.load('500 40px "Noto Sans JP"',"枠")).then(draw,draw);
