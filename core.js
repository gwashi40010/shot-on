// 撮影情報の読み取り・LUT・枠の描画（画面には触らない部分）
const BRAND=[["sony","#2b50e0"],["canon","#c00000"],["nikon","#ffd400"],["fuji","#006241"],["panasonic","#0072bc"],["lumix","#0072bc"],["pentax","#da291c"],["olympus","#00529c"],["leica","#e20613"],["sigma","#000000"],["apple","#808080"],["iphone","#808080"],["xiaomi","#ff6900"]];
const brandColor=n=>(BRAND.find(b=>n.toLowerCase().includes(b[0]))||[0,""])[1];

// ---- Exif（JPEG / DNG / RW2） ----
const SZ={1:1,2:1,3:2,4:4,5:8,6:1,7:1,8:2,9:4,10:8,13:4};
function readTiff(dv,base){
  const le=dv.getUint16(base)===0x4949,u16=o=>dv.getUint16(o,le),u32=o=>dv.getUint32(o,le),N=dv.byteLength,ifds=[],seen=new Set;
  const val=(t,c,q)=>{
    if(q+SZ[t]*c>N)return null;
    if(t===2){let s="";for(let i=0;i<c;i++){const b=dv.getUint8(q+i);if(!b)break;s+=String.fromCharCode(b)}return s.trim()}
    const a=[];for(let i=0;i<Math.min(c,64);i++){const p=q+i*SZ[t];a.push(t===3?u16(p):t===4||t===13?u32(p):t===5?u32(p)/(u32(p+4)||NaN):t===10?dv.getInt32(p,le)/(dv.getInt32(p+4,le)||NaN):dv.getUint8(p))}
    return a};
  const walk=(o,name)=>{
    if(!o||seen.has(o)||o+2>N||seen.size>30)return;seen.add(o);
    const n=u16(o),d={_:name};if(n>500||o+2+12*n>N)return;
    for(let i=0;i<n;i++){const p=o+2+12*i,t=u16(p+2),c=u32(p+4);if(!SZ[t])continue;const s=SZ[t]*c,q=s<=4?p+8:base+u32(p+8);d[u16(p)]={v:val(t,c,q),q,s}}
    ifds.push(d);
    if(name!=="maker"){for(const x of d[0x14a]?.v||[])walk(base+x,"sub");if(d[0x8769]?.v)walk(base+d[0x8769].v[0],"exif");
      const m=d[0x927c];if(m&&m.q+12<N&&String.fromCharCode(...[0,1,2,3,4].map(i=>dv.getUint8(m.q+i)))==="Panas")walk(m.q+12,"maker")}
    const e=o+2+12*n;if(name==="main"&&e+4<=N){const x=u32(e);if(x)walk(base+x,"main")}
  };
  walk(base+u32(base+4),"main");return ifds;
}
function jpegExif(dv,o){ // JPEGの中のExifの位置と画像の大きさ
  const r={tiff:0,w:0,h:0},N=dv.byteLength;let p=o+2;
  while(p+9<N&&dv.getUint8(p)===0xff){const m=dv.getUint8(p+1),l=dv.getUint16(p+2);
    if(m===0xe1&&!r.tiff&&dv.getUint32(p+4)===0x45786966)r.tiff=p+10;
    if(m>=0xc0&&m<=0xcf&&![0xc4,0xc8,0xcc].includes(m)){r.h=dv.getUint16(p+5);r.w=dv.getUint16(p+7);break}
    if(m===0xda)break;p+=2+l}
  return r;
}
const get=(ifds,tag,where)=>{for(const d of ifds)if((!where||where.includes(d._))&&d[tag]?.v!=null&&d[tag].v!=="")return d[tag].v};
function readPhoto(buf){ // {blob範囲, 回転, 情報}
  const dv=new DataView(buf),m=dv.byteLength>8?dv.getUint16(0):0;let ifds=[],start=0,end=buf.byteLength,rot=0,raw=false;
  if(m===0xffd8){const j=jpegExif(dv,0);if(j.tiff)ifds=readTiff(dv,j.tiff)}
  else if(m===0x4949||m===0x4d4d){
    raw=true;ifds=readTiff(dv,0);const c=[];
    for(const d of ifds){
      if(d[0x2e])c.push([d[0x2e].q,d[0x2e].s]);
      if(d[0x201]?.v&&d[0x202]?.v)c.push([d[0x201].v[0],d[0x202].v[0]]);
      if([6,7].includes(d[0x103]?.v?.[0])&&d[0x106]?.v?.[0]===6&&d[0x111]?.v?.length===1&&d[0x117]?.v)c.push([d[0x111].v[0],d[0x117].v[0]]);
    }
    const ok=c.filter(([o,l])=>o+l<=buf.byteLength&&l>4&&dv.getUint16(o)===0xffd8).map(([o,l])=>({o,l,j:jpegExif(dv,o)})).filter(x=>x.j.w).sort((a,b)=>b.j.w-a.j.w);
    if(!ok.length)throw new Error("このRAWには表示できる画像が入っていません。JPEGに書き出してから選んでください。");
    start=ok[0].o;end=start+ok[0].l;
    const inner=ok[0].j.tiff?readTiff(dv,ok[0].j.tiff):[],own=get(inner,0x112,["main"]),out=get(ifds,0x112,["main"]);
    if(!own&&out)rot=out[0];
    ifds=[...ifds,...inner];
  }
  return{start,end,rot,raw,info:captions(ifds)};
}
const EMPTY={model:"",lens:"",focal:"",f:"",ss:"",iso:"",memo:"",make:""};
function captions(I){
  const n=(t,w)=>{const v=get(I,t,w);return v&&isFinite(v[0])&&v[0]>0?v[0]:0},s=t=>{const v=get(I,t);return typeof v==="string"?v:""};
  const make=s(0x10f),model=s(0x110).replace(/\/.*$/,"").trim(),b=make.split(/\s+/)[0]||"";
  const o={...EMPTY,make:(make+" "+model).trim()};
  o.model=model&&b&&!model.toLowerCase().includes(b.toLowerCase())?b+" "+model:model;
  let L=s(0xa434);if(!L){const v=get(I,0x51,["maker"]);if(typeof v==="string")L=v}
  if(/^(n\/?a|no-?lens|none|unknown|[-\s0.]*)$/i.test(L)||/camera/i.test(L))L="";
  o.lens=L;
  const pick=t=>{for(const d of I){const v=d[t]?.v;if(v&&isFinite(v[0])&&v[0]>0)return v[0]}return 0};
  const fl=pick(0x920a),f=pick(0x829d),t=pick(0x829a),iso=pick(0x8827)||n(0x17,["main"]);
  if(fl)o.focal=(fl<20&&fl%1?Math.round(fl*10)/10:Math.round(fl))+"mm";
  const f35=pick(0xa405);if(f35&&/xiaomi|apple|google|samsung|huawei|oppo|vivo|nothing/i.test(make))o.focal=f35+"mm";
  if(f)o.f="f/"+f.toFixed(1);
  if(t)o.ss=t<0.3?"1/"+Math.round(1/t)+"s":Math.round(t*10)/10+"s";
  if(iso&&iso<65535)o.iso="ISO "+iso;
  return o;
}

// ---- LUT ----
function parseCube(text){
  let n=0,min=[0,0,0],max=[1,1,1];const v=[];
  for(const line of text.split(/\r?\n/)){const l=line.trim();if(!l||l[0]==="#")continue;const p=l.split(/\s+/);
    if(p[0]==="LUT_3D_SIZE")n=+p[1];else if(p[0]==="LUT_1D_SIZE")throw new Error("1DのLUTには対応していません。3Dの.cubeを選んでください。");
    else if(p[0]==="DOMAIN_MIN")min=p.slice(1,4).map(Number);else if(p[0]==="DOMAIN_MAX")max=p.slice(1,4).map(Number);
    else if(p[0]==="LUT_3D_INPUT_RANGE"){min=[+p[1],+p[1],+p[1]];max=[+p[2],+p[2],+p[2]]}
    else if(/^[-+.\d]/.test(p[0])&&p.length>=3)v.push(+p[0],+p[1],+p[2])}
  if(n<2||n>129||v.length!==n*n*n*3||v.some(x=>!isFinite(x)))throw new Error("LUTとして読めませんでした。.cubeのファイルか確認してください。");
  return{n,min,max,d:Float32Array.from(v)};
}
function sample(L,r,g,b,out){
  const n=L.n,m=n-1,d=L.d,c=(x,i)=>{x=(x-L.min[i])/(L.max[i]-L.min[i]);return(x<0?0:x>1?1:x)*m};
  r=c(r,0);g=c(g,1);b=c(b,2);const ri=Math.min(r|0,m-1),gi=Math.min(g|0,m-1),bi=Math.min(b|0,m-1),fr=r-ri,fg=g-gi,fb=b-bi,o=(ri+gi*n+bi*n*n)*3,X=3,Y=3*n,Z=3*n*n;
  for(let i=0;i<3;i++){const q=o+i,a=d[q]+(d[q+X]-d[q])*fr,e=d[q+Y]+(d[q+X+Y]-d[q+Y])*fr,h=d[q+Z]+(d[q+X+Z]-d[q+Z])*fr,k=d[q+Y+Z]+(d[q+X+Y+Z]-d[q+Y+Z])*fr,u=a+(e-a)*fg,w=h+(k-h)*fg;out[i]=u+(w-u)*fb}
}
const lin=x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4,enc=x=>x<=0?0:x<=.0031308?x*12.92:1.055*x**(1/2.4)-.055;
// f: 光の量→Logの値、g: Logの値→光の量、m: sRGBの原色→そのLogの原色
const LOG={
  // Xiaomi Log（BT.2020）。R0,Rt,c,β,γ,δ は Xiaomi Log Profile White Paper の値
  milog:{m:[.627404,.329283,.043313,.069097,.919540,.011362,.016391,.088013,.895595],g:v=>v>=.21899?2**((v-.6729185)/.09271529)-.01384578:Math.sqrt(Math.max(v,0)/18.10531998)-.09023729,f:x=>x>=.01974185?.09271529*Math.log2(x+.01384578)+.6729185:x>-.09023729?18.10531998*(x+.09023729)**2:0},
  vlog:{m:[.585196,.322578,.092226,.078641,.819545,.101814,.022747,.108567,.868686],g:v=>v<.181?(v-.125)/5.6:10**((v-.598206)/.241514)-.00873,f:x=>x<.01?5.6*x+.125:.241514*Math.log10(x+.00873)+.598206},
  slog3:{m:[.566107,.342530,.091363,.070350,.809490,.120160,.019960,.111830,.868210],g:v=>v>=171.2102946929/1023?10**((v*1023-420)/261.5)*.19-.01:(v*1023-95)*.01125/76.2102946929,f:x=>x>=.01125?(420+Math.log10((x+.01)/.19)*261.5)/1023:(x*76.2102946929/.01125+95)/1023}
};
// 普通の写真や動画は、もうコントラストと彩度が付いて明るい所も頭打ちになっている。
// Log用のLUTを重ねると濃くなりすぎるので、撮影時の光に近い、なだらかな状態に戻してからLogにする
const widen=y=>y<=0?y:.18*(5*y/(1-.83*Math.min(y,1)))**.72;
const TO2020=LOG.milog.m,mul=(m,a,b,c,i)=>m[i]*a+m[i+1]*b+m[i+2]*c;
// 明るさ・色温度・Log変換・LUTを1つの表にまとめる
// o.from: Logで撮った素材ならそのLogの名前。o.p2020: ブラウザがBT.2020からsRGBに変えてしまった素材（元の値に戻してから使う）
function buildTable(lut,o,n=33){
  const T=new Float32Array(n*n*n*3),gain=2**o.exp,k=[gain*2**(o.temp*.35),gain*2**(-o.tint*.25),gain*2**(-o.temp*.35)],moved=o.exp||o.temp||o.tint,q=[0,0,0],G=LOG[o.log],A=LOG[o.from],v=new Array(n);let p=0;
  for(let i=0;i<n;i++)v[i]=lin(i/(n-1));
  for(let b=0;b<n;b++)for(let g=0;g<n;g++)for(let r=0;r<n;r++){
    let e,x;
    if(A){ // Logの素材：元のLogの値 → 光の量で明るさを調整 → Logの値 → LUT
      e=[r/(n-1),g/(n-1),b/(n-1)];
      if(o.p2020)e=[0,3,6].map(i=>enc(mul(TO2020,v[r],v[g],v[b],i)));
      if(moved)e=e.map((c,i)=>Math.min(1,A.f(A.g(c)*k[i])));
      x=e;if(lut){sample(lut,e[0],e[1],e[2],q);x=e.map((c,i)=>c+(q[i]-c)*o.mix)}
    }else{
      const l=[v[r]*k[0],v[g]*k[1],v[b]*k[2]];e=l.map(enc);x=e;
      if(lut){if(G){const w=[widen(v[r])*k[0],widen(v[g])*k[1],widen(v[b])*k[2]];sample(lut,G.f(mul(G.m,...w,0)),G.f(mul(G.m,...w,3)),G.f(mul(G.m,...w,6)),q)}else sample(lut,e[0],e[1],e[2],q);
        x=e.map((c,i)=>c+(q[i]-c)*o.mix)}}
    for(let i=0;i<3;i++)T[p++]=Math.max(0,Math.min(1,x[i]))*255}
  return{n,d:T};
}
function applyTable(px,T){
  const n=T.n,m=n-1,d=T.d,I=new Uint8Array(256),F=new Float32Array(256),Y=3*n,Z=3*n*n;
  for(let i=0;i<256;i++){const x=i/255*m;I[i]=Math.min(x|0,m-1);F[i]=x-I[i]}
  for(let i=0;i<px.length;i+=4){const r=px[i],g=px[i+1],b=px[i+2],fr=F[r],fg=F[g],fb=F[b];let q=(I[r]+I[g]*n+I[b]*n*n)*3;
    for(let c=0;c<3;c++,q++){const a=d[q]+(d[q+3]-d[q])*fr,e=d[q+Y]+(d[q+3+Y]-d[q+Y])*fr,h=d[q+Z]+(d[q+3+Z]-d[q+Z])*fr,k=d[q+Y+Z]+(d[q+3+Y+Z]-d[q+Y+Z])*fr,u=a+(e-a)*fg,w=h+(k-h)*fg;px[i+c]=u+(w-u)*fb+.5}}
}

// ---- 枠 ----
const FONT='Inter,"Noto Sans JP",sans-serif';
const lum=h=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);return.3*c[0]+.59*c[1]+.11*c[2]};
function modelInk(s,t){
  const ink=s.frame==="black"?"#f0f0f0":"#141414";let h=s.mcol==="match"?"":s.mcol==="pick"?s.cus:brandColor(t.make+" "+t.model);
  if(!h)return ink;const l=lum(h),c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
  if(s.frame==="black"){if(l<.02)return ink;const k=Math.max(0,.5-l);return`rgb(${c.map(v=>v+(255-v)*k|0)})`}
  return l>.65?`rgb(${c.map(v=>v*.8|0)})`:h;
}
function plan(pw,ph,s,t,short,ctx){ // すべて短辺を1とした大きさで決める
  const asp=pw/ph,B=s.border,shot=[t.focal,t.f,t.ss,t.iso,t.memo].filter(Boolean).join("  ·  "),two=t.lens&&shot,sub=[t.lens,shot].filter(Boolean),any=s.text&&(t.model||sub.length);
  const k=s.layout==="card"?1:.86;let W,H,photo;
  const bandOf=T=>any?T*k*((t.model?.066:.035)+sub.length*.031+.034):B;
  const wide=(f,px,str)=>{ctx.font=`${f} 100px ${FONT}`;return ctx.measureText(str).width*px/100};
  const need=Math.max(t.model?wide(500,.0345,"Shot on ")+wide(700,.0345,t.model):0,...sub.map(x=>wide(500,.0245,x)),.001);
  let T=s.tsize;
  if(s.layout==="only"){
    // 写真の短辺を基準に、枠の分だけ外へ広げる
    let w=asp>=1?asp:1,h=asp>=1?1:1/asp;T=Math.min(T,.96*w/need);const b=bandOf(T);W=w+2*B;H=h+B+b;const m=Math.min(W,H);
    photo={x:B/m,y:B/m,w:w/m,h:h/m,src:null};return fin(W/m,H/m,{x:0,y:0,w:W/m,h:H/m},photo,T/m);
  }
  const a=s.asp;W=a>=1?a:1;H=a>=1?1:1/a;
  if(s.layout==="full"){
    T=Math.min(T,.94*(W-2*B)/need);const b=bandOf(T),w=W-2*B,h=H-B-b,ba=w/h;let sw=1,sh=1;if(asp>ba)sw=ba/asp;else sh=asp/ba;
    photo={x:B,y:B,w,h,src:{x:(1-sw)*s.pos,y:(1-sh)*s.pos,w:sw,h:sh}};return fin(W,H,{x:0,y:0,w:W,h:H},photo,T);
  }
  const size=t2=>Math.min((.9*W-2*B)*s.zoom,((.88*H)*s.zoom-B-bandOf(t2))*asp);
  T=Math.min(T,.94*size(T)/need);const w=size(T),h=w/asp,b=bandOf(T),cw=w+2*B,ch=h+B+b,x=(W-cw)/2,y=(H-ch)/2;
  return fin(W,H,{x,y,w:cw,h:ch},{x:x+B,y:y+B,w,h,src:null},T);
  function fin(W,H,card,photo,T){return{W:Math.round(W*short),H:Math.round(H*short),u:short,card,photo,T,k,sub,any}}
}
function render(cv,img,P,s,t){ // img: 色を付けた写真
  cv.width=P.W;cv.height=P.H;const c=cv.getContext("2d"),u=P.u,q=o=>[o.x*u,o.y*u,o.w*u,o.h*u];
  c.imageSmoothingQuality="high";
  if(s.layout==="card")drawBack(c,img,P,s);
  drawPaper(c,P,s);
  const f=P.photo.src||{x:0,y:0,w:1,h:1};c.drawImage(img,f.x*img.width,f.y*img.height,f.w*img.width,f.h*img.height,...q(P.photo));
  drawText(c,P,s,t);
}
let blurCv=null;
function drawBack(c,img,P,s){ // ぼかした背景。小さく描いてぼかし、大きく伸ばす
  const bw=Math.max(8,Math.round(P.W/6)),bh=Math.max(8,Math.round(P.H/6)),z=blurCv||=document.createElement("canvas");if(z.width!==bw||z.height!==bh){z.width=bw;z.height=bh}
  const g=z.getContext("2d"),r=1.12*Math.max(bw/img.width,bh/img.height),iw=img.width*r,ih=img.height*r;let soft=img;
  if("filter" in g)g.filter=`blur(${Math.min(bw,bh)*.045}px)`;else{soft=document.createElement("canvas");soft.width=soft.height=24;soft.getContext("2d").drawImage(img,0,0,24,24)}
  g.fillStyle="#000";g.fillRect(0,0,bw,bh);g.drawImage(soft,(bw-iw)/2,(bh-ih)/2,iw,ih);
  c.drawImage(z,0,0,P.W,P.H);c.fillStyle=s.frame==="black"?"#ffffff14":"#00000026";c.fillRect(0,0,P.W,P.H);
}
function drawPaper(c,P,s){
  const u=P.u;c.fillStyle=s.frame==="black"?"#101010":"#fff";
  if(s.layout!=="card"){c.fillRect(0,0,P.W,P.H);return}
  c.save();c.shadowColor="#00000073";c.shadowBlur=.045*u;c.shadowOffsetY=.008*u;c.fillRect(P.card.x*u,P.card.y*u,P.card.w*u,P.card.h*u);c.restore();
}
function drawText(c,P,s,t){
  if(!P.any)return;
  const u=P.u,dark=s.frame==="black",T=P.T*u,k=P.k,cx=(P.card.x+P.card.w/2)*u;let y=(P.photo.y+P.photo.h)*u+T*k*(t.model?.05:.034);
  c.textBaseline="middle";
  if(t.model){const a="Shot on ",fa=`500 ${.0345*T}px ${FONT}`,fb=`700 ${.0345*T}px ${FONT}`;c.font=fa;const wa=c.measureText(a).width;c.font=fb;const wb=c.measureText(t.model).width,x=cx-(wa+wb)/2;
    c.textAlign="left";c.fillStyle=dark?"#f0f0f0":"#141414";c.font=fa;c.fillText(a,x,y);c.fillStyle=modelInk(s,t);c.font=fb;c.fillText(t.model,x+wa,y);y+=T*k*.042}
  c.textAlign="center";c.fillStyle=dark?"#e0e0e0":"#2e2e2e";c.font=`500 ${.0245*T}px ${FONT}`;for(const l of P.sub){c.fillText(l,cx,y);y+=T*k*.033}
}

// 見本の写真（海と夕日の絵）
function demoPhoto(){const c=document.createElement("canvas");c.width=1500;c.height=1000;const g=c.getContext("2d");let a=g.createLinearGradient(0,0,0,600);a.addColorStop(0,"#33557f");a.addColorStop(.6,"#d99a7c");a.addColorStop(1,"#ffd9a0");g.fillStyle=a;g.fillRect(0,0,1500,600);
  g.fillStyle="#fff3cf";g.beginPath();g.arc(1010,490,52,0,7);g.fill();
  [["#8a7f97",500,60,.004],["#5b5f7c",545,45,.007]].forEach(([f,y,h,w],i)=>{g.fillStyle=f;g.beginPath();g.moveTo(0,600);for(let x=0;x<=1500;x+=10)g.lineTo(x,y-h*Math.sin(x*w+i*2)-12*Math.sin(x*.023));g.lineTo(1500,600);g.fill()});
  a=g.createLinearGradient(0,600,0,1000);a.addColorStop(0,"#dba586");a.addColorStop(1,"#22405c");g.fillStyle=a;g.fillRect(0,600,1500,400);
  for(let i=0;i<150;i++){const y=604+i*2.5,w=30+i*.9,x=1010+Math.sin(i*12.9)*(18+i*.7);g.fillStyle=`rgba(255,232,185,${.75-i*.0045})`;g.fillRect(x-w/2,y,w*Math.abs(Math.sin(i*3.7)),2)}
  g.fillStyle="#141d29";g.beginPath();g.moveTo(0,1000);g.lineTo(0,760);g.quadraticCurveTo(170,720,300,800);g.quadraticCurveTo(470,820,620,1000);g.fill();
  return c}
