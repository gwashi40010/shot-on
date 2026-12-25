{ // 初めて開いたときの短い使い方。「？」でいつでも開ける
const movie=!!document.getElementById("fMov"),KEY=movie?"shoton-help-video":"shoton-help";
const T=movie?["動画を並べて、1本にします",[
  ["動画を追加","スマホで撮った動画を選びます。何本でもまとめて選べます。"],
  ["並び","順番を変えて、「はじめ」と「おわり」で使うところを決めます。"],
  ["枠・色","見本をタップして選びます。色は「film」が最初から入っています。"],
  ["書き出す","1本の動画になります。終わるまで画面を開いたままにしてください。"]],
  "最初は、5〜10秒の動画を2本くらいで試すのがおすすめです。"]
 :["写真に枠と撮影情報を付けます",[
  ["写真を選ぶ","機種名やF値は自動で入ります。RAWは「RAW」から選びます（DNG・RW2）。"],
  ["枠を選ぶ","自分の写真で作った見本が並ぶので、タップするだけです。"],
  ["色を変える","「film」をタップするとフィルム風の色になります。お持ちのLUT（.cube）も入れられます。"],
  ["保存する","仕上がりを見てから、保存や共有ができます。"]],
  "動画も作れます。上の「動画へ」から開いてください。"];
const css=document.createElement("style");css.textContent=`
#help{position:fixed;inset:0;z-index:10;background:#000b;display:grid;place-items:end center}
#help>div{background:var(--bg);color:var(--ink);width:100%;max-width:560px;max-height:92dvh;overflow:auto;border-radius:18px 18px 0 0;padding:22px 20px calc(20px + env(safe-area-inset-bottom,0px))}
#help h2{font-size:22px;line-height:1.3;margin:0 0 14px}
#help ol{list-style:none;margin:0;padding:0;counter-reset:n;display:grid;gap:12px}
#help li{counter-increment:n;display:grid;grid-template-columns:32px 1fr;column-gap:12px;font-size:15px;color:var(--sub)}
#help li::before{content:counter(n);grid-row:span 2;width:32px;height:32px;border-radius:50%;background:var(--ink);color:var(--bg);font-weight:700;display:grid;place-items:center}
#help b{color:var(--ink);font-size:16px}
#help details{border-top:1px solid var(--line);margin-top:14px;padding-top:4px}#help summary{min-height:44px;display:flex;align-items:center;cursor:pointer;font-weight:700}
#help summary::after{content:"＋";margin-left:auto}#help details[open] summary::after{content:"−"}
#help p{font-size:15px;margin:0 0 10px}#help .go{position:sticky;bottom:calc(-20px - env(safe-area-inset-bottom,0px));margin:0 -20px calc(-20px - env(safe-area-inset-bottom,0px));padding:10px 20px calc(16px + env(safe-area-inset-bottom,0px));background:var(--bg)}#help button{width:100%}
#q{position:absolute;right:10px;top:10px;width:44px;min-height:44px;padding:0;border-radius:50%;font-weight:700;z-index:1}`;
document.head.append(css);
const h=document.createElement("div");h.id="help";h.hidden=true;h.setAttribute("role","dialog");h.setAttribute("aria-modal","true");h.setAttribute("aria-labelledby","helpT");
h.innerHTML=`<div><h2 id="helpT">${T[0]}</h2><ol>${T[1].map(([a,b])=>`<li><b>${a}</b><span>${b}</span></li>`).join("")}</ol>
<details><summary>LUTの選び方</summary><p>LUTは、撮った素材に合ったものを選んでください。</p><p><b>普通に撮った写真・動画</b><br>普通用のLUT（名前にRec709など）を選ぶと、そのまま使えます。Log用のLUTも、「LUTの種類」を合わせれば当てられます。</p><p><b>Logで撮った動画</b><br>同じLog用のLUTを選び、「この動画は」を「Logで撮った」にします。</p></details>
<details><summary>うまくいかないとき</summary><p><b>保存できない</b><br>ほかのアプリの中で開いていると、保存できないことがあります。Chromeで開き直してください。</p><p><b>機種名が出ない</b><br>SNSや編集アプリを通した写真・動画は、撮影情報が消えています。「文字・保存」で入力できます。</p><p><b>ホーム画面に置きたい</b><br>Chromeの右上の「︙」から「ホーム画面に追加」を選びます。</p></details>
<details><summary>写真や動画はどこに送られる？</summary><p>どこにも送られません。すべてスマホの中で処理します。</p></details>
<p style="margin-top:14px">${T[2]}</p><div class="go"><button type="button" class="main" id="helpX">はじめる</button></div></div>`;
document.body.append(h);
if(window.claude)h.querySelector("p:last-of-type").textContent=movie?T[2]:"写真とLUTは、このブラウザの中だけで処理します。";
const q=document.createElement("button");q.type="button";q.id="q";q.textContent="？";q.setAttribute("aria-label","使い方");document.getElementById("stage").append(q);
const show=()=>{h.hidden=false;document.getElementById("helpX").focus({preventScroll:true})},hide=()=>{h.hidden=true;try{localStorage.setItem(KEY,"1")}catch{}};
q.onclick=e=>{e.stopPropagation();show()};document.getElementById("helpX").onclick=hide;h.onclick=e=>{if(e.target===h)hide()};addEventListener("keydown",e=>{if(e.key==="Escape"&&!h.hidden)hide()});
let seen=0;try{seen=localStorage.getItem(KEY)}catch{}
if(!seen&&!location.search.includes("shared"))show();
}
