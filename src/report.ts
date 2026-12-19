import { randomBytes } from "node:crypto";
import type { ReportData } from "./stats.js";
import { ROLES, STARTS, TYPES } from "./taxonomy.js";
import { YIR_SCRIPT } from "./yir-client.js";
import { agentReview } from "./review.js";
import { mountReview } from "./review-client.js";
import { recordCanvas } from "./record-client.js";

/**
 * A single self-contained HTML file: no network, no external fonts or scripts. The data is
 * embedded as JSON and rendered by a small inline script, so the file can be opened anywhere,
 * screenshotted for posts, or published as a static page.
 */
export function renderReport(data: ReportData, examples = false): string {
  const nonce = randomBytes(18).toString("base64");
  if (!examples) data = { ...data, examples: { byWeek: {}, byType: {}, corrections: {}, praise: {} } };
  const pick = (o: Record<string, { en: string; ru: string }>) => Object.fromEntries(Object.entries(o).map(([id, c]) => [id, { en: c.en, ru: c.ru }]));
  const labels = { categories: pick(TYPES), roles: pick(ROLES), starts: pick(STARTS) };
  const json = JSON.stringify({ data, labels }).replace(/</g, "\\u003c");
  const review = agentReview(data);
  const reviewScript = review ? `(${mountReview.toString()})(${JSON.stringify(review).replace(/</g, "\\u003c")}, recordCanvas);` : "";
  const title = data.lang === "ru" ? "Итоги года с ИИ-агентами" : "Your year with AI agents";
  return `<!doctype html>
<html lang="${data.lang}">
<head>
<meta charset="utf-8">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · hodman retro</title>
<style>${CSS}</style>
</head>
<body>
<script type="application/json" id="retro-data">${json}</script>
<div id="app"></div>
<script nonce="${nonce}">${SCRIPT}</script>
<script nonce="${nonce}">const recordCanvas = ${recordCanvas.toString()};</script>
<script nonce="${nonce}">${reviewScript}</script>
<script nonce="${nonce}">${YIR_SCRIPT}</script>
</body>
</html>
`;
}

const CSS = `
:root{color-scheme:light;--bg:#f6f5f1;--surface-1:#fcfcfb;--surface-2:#efeee9;--line:#dcdad3;--text:#0b0b0b;--text-2:#52514e;--muted:#7a7873;
  --accent:#2a78d6;--grid:#e7e5df;--bad:#e5484d;--good:#1baf7a;--shadow:0 1px 2px rgba(0,0,0,.04),0 8px 24px rgba(0,0,0,.05)}
@media (prefers-color-scheme:dark){:root:where(:not([data-theme=light])){color-scheme:dark;--bg:#12141a;--surface-1:#1a1c22;--surface-2:#23252c;--line:#33353d;
  --text:#f0efec;--text-2:#c3c2b7;--muted:#8f8d86;--accent:#3987e5;--grid:#2a2c33;--shadow:none}}
:root[data-theme=dark]{color-scheme:dark;--bg:#12141a;--surface-1:#1a1c22;--surface-2:#23252c;--line:#33353d;--text:#f0efec;--text-2:#c3c2b7;--muted:#8f8d86;--accent:#3987e5;--grid:#2a2c33;--shadow:none}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.55 "IBM Plex Sans","Inter","Segoe UI",system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased}
body::before{content:"";position:fixed;inset:0;pointer-events:none;z-index:-1;background:radial-gradient(900px 500px at 85% -10%,color-mix(in oklab,var(--accent) 14%,transparent),transparent 70%),radial-gradient(700px 420px at -10% 30%,color-mix(in oklab,var(--good) 9%,transparent),transparent 70%)}
a{color:var(--accent)}
.wrap{max-width:1120px;margin:0 auto;padding:0 24px}
nav{position:sticky;top:0;z-index:10;background:color-mix(in oklab,var(--bg) 85%,transparent);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
nav .wrap{display:flex;gap:18px;align-items:center;height:52px;overflow-x:auto;white-space:nowrap;font-size:14px}
nav a{color:var(--text-2);text-decoration:none}nav a:hover{color:var(--text)}nav .sp{flex:1}
.btn{border:1px solid var(--line);background:var(--surface-1);color:var(--text);border-radius:8px;padding:6px 12px;font:inherit;font-size:14px;cursor:pointer}
.btn:hover{border-color:var(--accent)}.btn.on{background:var(--accent);border-color:var(--accent);color:#fff}
.seg{display:inline-flex;border:1px solid var(--line);border-radius:9px;overflow:hidden}.seg .btn{border:0;border-radius:0}
header.hero{padding:56px 0 18px}
.kicker,.num{font-size:13px;letter-spacing:.07em;text-transform:uppercase;color:var(--muted)}
h1{font-size:clamp(32px,4.6vw,54px);line-height:1.06;letter-spacing:-.02em;margin:10px 0 14px;max-width:20ch}
h2{font-size:clamp(24px,3vw,34px);line-height:1.15;letter-spacing:-.015em;margin:8px 0 10px;max-width:30ch}
.lede{font-size:19px;color:var(--text-2);max-width:66ch;margin:0}
.sub{color:var(--text-2);max-width:70ch;margin:0 0 22px}
.kpis{display:flex;flex-wrap:wrap;gap:28px;margin:26px 0 8px}.kpi b{display:block;font-size:30px;letter-spacing:-.02em;font-variant-numeric:tabular-nums}.kpi span{color:var(--muted);font-size:14px}
section{padding:52px 0;border-top:1px solid var(--line)}
.card{background:var(--surface-1);border:1px solid var(--line);border-radius:16px;padding:20px 22px;box-shadow:var(--shadow)}
.row{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:14px}.row .sp{flex:1}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:16px}.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}
@media (max-width:820px){.grid2,.grid3{grid-template-columns:1fr}}
.legend{display:flex;gap:6px 14px;flex-wrap:wrap;font-size:13px;color:var(--text-2);margin-top:12px}
.legend span{display:inline-flex;align-items:center;gap:6px;cursor:pointer;opacity:1}.legend span.dim{opacity:.35}
.legend button{display:inline-flex;align-items:center;gap:6px;border:0;background:none;font:inherit;color:inherit;cursor:pointer;padding:4px 0;border-radius:4px}
.legend button[aria-pressed=true],.legend button:hover{color:var(--text);box-shadow:0 2px var(--ink)}
.legend button.dim{opacity:.48}.legend button.dim:hover{opacity:1}
[data-work]{transition:opacity .12s}.work-muted{opacity:.11}
.model-row{display:grid;grid-template-columns:200px 1fr 90px;gap:12px;align-items:center;margin:7px 0}
.model-track{display:flex;height:22px;border-radius:6px;overflow:hidden;background:var(--surface-2)}
.model-value{text-align:right;font-variant-numeric:tabular-nums;line-height:1.2}.model-value small{display:block;font-size:11px;color:var(--muted)}
@media(max-width:680px){.model-row{grid-template-columns:1fr 86px;gap:5px;margin:15px 0}.model-track{grid-row:2;grid-column:1/-1;height:15px}}
.dot{width:10px;height:10px;border-radius:3px;flex:none;display:inline-block}
svg text{fill:var(--muted);font:12px system-ui,sans-serif}
.mini h4{margin:0;font-size:15px}.mini .delta{font-size:26px;font-weight:700;letter-spacing:-.01em;font-variant-numeric:tabular-nums}.mini .muted{font-size:13px}
.up,.down{color:var(--text)}.muted{color:var(--muted)}
table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:8px;border-bottom:1px solid var(--line)}th{color:var(--muted);font-weight:500}td.n{text-align:right;font-variant-numeric:tabular-nums}
.panel{margin-top:14px;border-top:1px dashed var(--line);padding-top:12px;font-size:14px;color:var(--text-2)}
.panel .ex{border-left:3px solid var(--line);padding:4px 10px;margin:6px 0}
.hide-private .private{display:none!important}
.note{font-size:13px;color:var(--muted);margin-top:10px}
.big{font-size:44px;font-weight:800;letter-spacing:-.02em;line-height:1;font-variant-numeric:tabular-nums}
footer{padding:44px 0 80px;color:var(--muted);font-size:14px;border-top:1px solid var(--line)}
#mood .card{overflow-x:auto}
#review{scroll-margin-top:52px}
.review-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,380px);gap:0 48px;align-items:center}
.review-intro{align-self:end}.review-actions{align-self:start;max-width:510px}
#review canvas{grid-column:2;grid-row:1/3;display:block;width:min(100%,40vh);height:auto;justify-self:center;border-radius:20px;box-shadow:var(--shadow)}
#review .btn{min-height:44px;font-weight:600}#review .btn:disabled{opacity:.55;cursor:wait}
#review-files .row{margin:0}#review-progress:not(:empty){margin-top:10px;font-size:14px}
@media(max-width:760px){#review{padding:28px 0}.review-layout{grid-template-columns:minmax(0,1fr);gap:16px}#review canvas{grid-area:auto;width:min(100%,36vh,360px)}.review-actions{justify-self:center}.review-actions .row{justify-content:center;gap:8px}.review-intro .sub{margin:0;font-size:14px}#review .btn{padding:7px 10px}#review-files{padding:12px}}
@media(max-width:480px){.grid2{grid-template-columns:minmax(0,1fr)}#time .card,#tasks .card{overflow-x:auto}}
#yir{padding:48px 0 56px;border-top:1px solid var(--line)}
.player{display:grid;grid-template-columns:minmax(0,420px) 1fr;gap:32px;align-items:center}@media (max-width:860px){.player{grid-template-columns:1fr}}
.stage{position:relative;aspect-ratio:9/16;width:100%;max-height:78vh;border-radius:22px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.25);background:#0b1020;margin:0 auto}
.stage canvas{width:100%;height:100%;display:block}
.controls{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;justify-content:center}
.yir-side h2{margin-top:0}.dots{display:flex;gap:6px;justify-content:center;margin-top:12px}.dots i{width:7px;height:7px;border-radius:50%;background:var(--line);cursor:pointer}.dots i.on{background:var(--accent)}
`;

// Client script: plain ES2020, SVG strings, no dependencies.
const SCRIPT = String.raw`
(function(){
const {data:D,labels:L}=JSON.parse(document.getElementById('retro-data').textContent);
const ru=D.lang==='ru';const T=(en,r)=>ru?r:en;
const cat=id=>(L.categories[id]||{})[D.lang]||id;
const st=id=>(L.starts[id]||{})[D.lang]||id;
const pct=x=>(x*100>=10||x===0?Math.round(x*100):Math.round(x*1000)/10)+'%';
const fmt=n=>Math.round(n).toLocaleString(ru?'ru-RU':'en-US');
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const MON=ru?['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек']:['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const mon=m=>MON[+m.slice(5,7)-1];
const TOP=D.topTypes.slice(0,10);const tkey=t=>TOP.includes(t)?t:'other';
const TCOL=['#2a78d6','#e5484d','#14b8a6','#f59e0b','#8e4ec6','#eb6834','#1baf7a','#c2418a','#64748b','#a16207'];
const tcol=t=>t==='other'?'#9aa3ad':TCOL[TOP.indexOf(t)]||'#9aa3ad';
const KEYS=[...TOP,'other'];
// Model colours: OpenAI warm, Anthropic cool, lightness by order of use.
const MODELS=D.byModel.map(m=>m.name);
function mcol(name){if(!name)return '#9aa3ad';const gptRe=/^gpt|codex|astra|sol|luna|terra/i,claudeRe=/claude|opus|sonnet|haiku|fable/i;const gpt=gptRe.test(name),claude=claudeRe.test(name);
 const list=MODELS.filter(n=>gpt?gptRe.test(n):claude?claudeRe.test(n):!gptRe.test(n)&&!claudeRe.test(n));const k=Math.max(0,list.indexOf(name)),t=list.length>1?k/(list.length-1):0;
 // OpenAI: amber → crimson; Anthropic: sky → violet; lighter = earlier.
 return gpt?'hsl('+Math.round(42-t*80)+',85%,'+Math.round(58-t*16)+'%)':claude?'hsl('+Math.round(205+t*60)+',75%,'+Math.round(68-t*14)+'%)':'hsl(215,10%,'+Math.round(65-t*20)+'%)'}
const sum=o=>Object.values(o||{}).reduce((a,b)=>a+b,0);
const OC={first:'#1baf7a',second:'#f59e0b',long:'#e5484d'};
let wmode='count';
const filters={weekly:null,modelBars:null,clock:null};
function countFor(by,k){return k==='other'?Object.entries(by).filter(([id])=>!TOP.includes(id)).reduce((a,[,n])=>a+n,0):(by[k]||0)}
function workLegend(id){return '<div class="legend" data-for="'+id+'">'+KEYS.map(k=>'<button type="button" data-filter="'+k+'" aria-pressed="false" style="--ink:'+tcol(k)+'"><i class="dot" style="background:'+tcol(k)+'"></i>'+esc(cat(k))+'</button>').join('')+'</div><div class="note">'+T('Hover to highlight. Click to compare one category. Click again to reset.','Наведи для подсветки. Нажми для сравнения одной категории. Повторное нажатие вернёт все.')+'</div>'}


let h='';
h+='<nav><div class="wrap"><b>hodman retro</b><a href="#year">'+T('Your year','Год')+'</a><a href="#change">'+T('What changed','Что изменилось')+'</a><a href="#models">'+T('Models','Модели')+'</a><a href="#tasks">'+T('How you set tasks','Постановка задач')+'</a><a href="#mood">'+T('Mood','Настроение')+'</a><a href="#time">'+T('Your time','Ваше время')+'</a><a href="#yir">'+T('Share','Поделиться')+'</a><span class="sp"></span><button class="btn" id="priv">'+T('Hide examples','Скрыть примеры')+'</button><button class="btn" id="theme">◐</button></div></nav>';

// 1. Hero + year map
const top=D.changes[0];
h+='<header class="hero wrap" id="year"><div class="kicker">'+esc(D.period.label)+' · '+esc(D.period.from)+' — '+esc(D.period.to)+'</div>';
h+='<h1>'+esc(D.story&&D.story.archetype?D.story.archetype:T('Your year with AI agents','Ваш год с ИИ-агентами'))+'</h1>';
h+='<p class="lede">'+esc(D.story&&D.story.archetypeLine||'')+'</p>';
h+='<div class="kpis">'+[[fmt(D.totals.messages),T('messages to agents','сообщений агентам')],[fmt(D.totals.episodes),T('tasks','задач')],[fmt(D.totals.activeDays),T('active days','активных дней')],[fmt(D.totals.models),T('models','моделей')],[D.totals.agents.join(' · '),T('tools','инструменты')]].map(([b,s])=>'<div class="kpi"><b>'+esc(b)+'</b><span>'+esc(s)+'</span></div>').join('')+'</div></header>';
h+='<div class="wrap"><div class="card"><div class="row"><b>'+T('What you asked agents to do, week by week','Что вы поручали агентам, по неделям')+'</b><span class="sp"></span><span class="seg"><button class="btn on" data-wm="count">'+T('Count','Количество')+'</button><button class="btn" data-wm="share">'+T('Share','Доля')+'</button></span></div><div id="weekly"></div>'+workLegend('weekly')+'<div class="panel private" id="wpanel" hidden></div></div></div>';

// 2. What changed
if(D.changes.length)h+='<section id="change"><div class="wrap"><div class="num">'+T('What changed','Что изменилось')+'</div><h2>'+changeHeadline()+'</h2><p class="sub">'+T('First vs last three months with 30+ messages','Первые и последние три месяца с 30+ сообщениями')+' ('+esc(D.changeWindow.from)+' → '+esc(D.changeWindow.to)+')</p><div class="grid3">'+D.changes.slice(0,6).map(miniCard).join('')+'</div></div></section>';

// 3. By model
h+='<section id="models"><div class="wrap"><div class="num">'+T('Models','Модели')+'</div><h2>'+T('What each model worked on','Чем занималась каждая модель')+'</h2><p class="sub">'+T('Models with 50+ messages, by median usage date. Bars show the mix of work for each.','Модели с 50+ сообщениями, по медианной дате использования. Полоса — из чего состояла их работа.')+'</p><div class="card"><div id="modelBars">'+modelBars()+'</div>'+workLegend('modelBars')+'</div></div></section>';

// 4. How you set tasks + target
const so=D.starts.overall,soT=sum(so);const tgt=D.target.overall;const known=tgt.first+tgt.second+tgt.long;
h+='<section id="tasks"><div class="wrap"><div class="num">'+T('How you set tasks','Как вы ставили задачи')+'</div>';
h+='<h2>'+(known?T(pct(tgt.first/known)+' of observed tasks had no follow-up edits',pct(tgt.first/known)+' задач с продолжением — без уточнений и поправок'):'')+'</h2>';
h+='<p class="sub">'+T('A task starts with a new request and runs until the next one. “First try” — no refinements or corrections; “second” — one round; “long” — two or more.','Задача — от новой просьбы до следующей. «С первого раза» — без уточнений и поправок, «со второй» — один круг, «долго» — два и больше.')+' '+T('Tasks with no reply afterwards are not counted as hits: ','Задачи без ответа после них не считаем попаданием: ')+fmt(tgt.unknown)+'.</p>';
h+='<div class="grid2"><div class="card"><b>'+T('How tasks were set','Как ставились задачи')+'</b><div style="margin-top:12px">'+Object.keys(L.starts).map(k=>barRow(st(k),(so[k]||0)/(soT||1),startCol(k),fmt(so[k]||0))).join('')+'</div><div style="margin-top:18px"><b>'+T('By quarter','По кварталам')+'</b>'+quarterStarts()+'</div></div>';
h+='<div class="card"><b>'+T('Hitting the vision, by how the task was set','Попадание в вижен — по способу постановки')+'</b><div style="margin-top:12px">'+Object.keys(L.starts).map(k=>outcomeRow(st(k),D.target.byStart[k])).join('')+'</div>'+outLegend()+'</div></div>';
h+='<div class="card" style="margin-top:16px"><div class="row"><b>'+T('Targets: up to 160 dots per group','Мишени: до 160 точек на группу')+'</b><span class="sp"></span><span class="seg"><button class="btn on" data-tg="byModel">'+T('By model','По моделям')+'</button><button class="btn" data-tg="byQuarter">'+T('By quarter','По кварталам')+'</button></span></div><div id="targets" style="display:flex;flex-wrap:wrap;gap:18px"></div><p class="note">'+T('Centre — first try, middle ring — second, outer ring — long alignment. Models with fewer than 30 tasks are not shown.','Центр — с первого раза, среднее кольцо — со второй, внешнее — долго притирались. Модели меньше чем с 30 задачами не показаны.')+'</p></div></div></section>';

// 5. Mood
const mm=D.mood.byModel;
h+='<section id="mood"><div class="wrap"><div class="num">'+T('Mood','Настроение')+'</div><h2>'+esc(moodHeadline())+'</h2><p class="sub">'+T('Corrections — “no, not like that”, redo requests, irritation. Praise — “great”, “thanks”. Share of your messages.','Поправки — «нет, не так», просьбы переделать, раздражение. Похвала — «отлично», «спасибо». Доля ваших сообщений.')+'</p>';
h+='<div class="card"><div class="row"><span class="seg"><button class="btn on" data-mv="month">'+T('By month','По месяцам')+'</button><button class="btn" data-mv="model">'+T('By model','По моделям')+'</button></span><span class="sp"></span><span class="legend" style="margin:0"><span><i class="dot" style="background:var(--bad)"></i>'+T('corrections','поправки')+'</span><span><i class="dot" style="background:var(--good)"></i>'+T('praise','похвала')+'</span></span></div><div id="moodchart"></div><div class="panel private" id="mpanel" hidden></div><p class="note">'+T('Models replaced each other over time: part of the difference is the time and the kind of work, not the model.','Модели сменяли друг друга: часть разницы объясняется временем и задачами, а не моделью.')+'</p></div>';
h+='<div class="card" style="margin-top:16px"><table><tr><th>'+T('Model','Модель')+'</th><th>'+T('Period','Период')+'</th><th class="n">'+T('Messages','Сообщений')+'</th><th class="n">'+T('Corrections','Поправки')+'</th><th class="n">'+T('Praise','Похвала')+'</th></tr>'+mm.map(m=>'<tr><td><i class="dot" style="background:'+mcol(m.name)+'"></i> '+esc(m.name)+'</td><td class="muted">'+esc(m.from)+' — '+esc(m.to)+'</td><td class="n">'+fmt(m.n)+'</td><td class="n">'+pct(m.corrections/m.n)+'</td><td class="n">'+pct(m.praise/m.n)+'</td></tr>').join('')+'</table></div></div></section>';

if(D.months.length)h+='<section id="review"></section>';

// 6. Time
h+='<section id="time"><div class="wrap"><div class="num">'+T('Your time','Ваше время')+'</div><h2>'+timeHeadline()+'</h2><p class="sub">'+T('Every sector is an hour of the day; colours are kinds of work.','Каждый сектор — час суток, цвет — вид работы.')+'</p><div class="grid2"><div class="card"><div class="row"><span class="seg"><button class="btn on" data-tm="all">'+T('All','Все')+'</button><button class="btn" data-tm="weekday">'+T('Weekdays','Будни')+'</button><button class="btn" data-tm="weekend">'+T('Weekends','Выходные')+'</button></span></div><div id="clock"></div>'+workLegend('clock')+' </div><div class="card"><b>'+T('Days of the week','Дни недели')+'</b>'+weekdayBars()+'<div style="margin-top:18px"><b>'+T('What you do when','Что вы делаете в какое время')+'</b>'+slotTable()+'</div></div></div></div></section>';

h+='<div id="yir-slot"></div>';
h+='<footer><div class="wrap">© hodman retro · '+T('generated locally, analyzed by','сделано локально, анализ:')+' '+esc(D.analyzer)+' · '+esc(D.generatedAt.slice(0,10))+'<br>'+T('Review before sharing. Hiding examples does not remove them from this file.','Проверьте отчёт перед публикацией. Скрытие примеров не удаляет их из файла.')+'<br><br><a href="https://github.com/hodman-ai/hodman-retro">github.com/hodman-ai/hodman-retro</a> · by <a href="https://hodman.ai/?utm_source=retro&utm_medium=report&utm_campaign=footer">Hodman</a></div></footer>';
document.getElementById('app').innerHTML=h;
if(!D.changes.length)document.querySelector('[href="#change"]').hidden=true;
if(D.months.length){const link=document.createElement('a');link.href='#review';link.textContent=T('Agent review','Отзыв агентов');document.querySelector('[href="#mood"]').after(link)}

// ---------- builders
function changeHeadline(){const up=D.changes.filter(c=>c.to>c.from).sort((a,b)=>(b.to-b.from)-(a.to-a.from))[0];const down=D.changes.filter(c=>c.to<c.from).sort((a,b)=>(a.to-a.from)-(b.to-b.from))[0];
 if(!up||!down)return T('How your work changed','Как менялась ваша работа');
 return T(cat(down.type)+' went from '+pct(down.from)+' to '+pct(down.to)+', '+cat(up.type).toLowerCase()+' grew to '+pct(up.to),cat(down.type)+': '+pct(down.from)+' → '+pct(down.to)+', а '+cat(up.type).toLowerCase()+' выросли до '+pct(up.to))}
function miniCard(c){const d=c.to-c.from;const s=c.series;const max=Math.max(...s,0.01);const w=280,hh=60;const pts=s.map((v,i)=>(i*(w/(Math.max(1,s.length-1))))+','+(hh-4-v/max*(hh-10))).join(' ');
 return '<div class="card mini" data-type="'+c.type+'" style="cursor:pointer"><h4><i class="dot" style="background:'+tcol(c.type)+'"></i> '+esc(cat(c.type))+'</h4><div class="delta '+(d>=0?'up':'down')+'">'+pct(c.from)+' → '+pct(c.to)+' '+(d>=0?'↑':'↓')+'</div><svg viewBox="0 0 '+w+' '+hh+'" width="100%" height="'+hh+'"><polyline points="'+pts+'" fill="none" stroke="'+tcol(c.type)+'" stroke-width="2.5"/></svg><div class="panel private" hidden></div></div>'}
function modelBars(){const key=filters.modelBars;
 return D.byModel.map(m=>{
  const segs=(key?[key]:KEYS).map(k=>{const n=countFor(m.byType,k),ratio=n/m.n;
   return '<i data-work="'+k+'" title="'+esc(cat(k))+' · '+fmt(n)+' / '+fmt(m.n)+' · '+pct(ratio)+'" style="width:'+ratio*100+'%;background:'+tcol(k)+'"></i>'}).join('');
  const value=key?'<b>'+pct(countFor(m.byType,key)/m.n)+'</b><small>'+fmt(countFor(m.byType,key))+' / '+fmt(m.n)+'</small>':fmt(m.n);
  return '<div class="model-row"><div><i class="dot" style="background:'+mcol(m.name)+'"></i> '+esc(m.name)+'<div class="muted" style="font-size:12px">'+esc(m.from.slice(0,7))+' — '+esc(m.to.slice(0,7))+'</div></div><div class="model-track">'+segs+'</div><div class="model-value">'+value+'</div></div>'}).join('')}
function startCol(k){return {spec:'#0d9488',prompt:'#2a78d6',generated:'#8e4ec6',discuss:'#f59e0b'}[k]||'#9aa3ad'}
function barRow(label,v,c,right){return '<div style="display:grid;grid-template-columns:190px 1fr 80px;gap:10px;align-items:center;margin:6px 0"><span>'+esc(label)+'</span><div style="height:18px;background:var(--surface-2);border-radius:5px;overflow:hidden"><i style="display:block;height:100%;width:'+(v*100)+'%;background:'+c+'"></i></div><span class="muted" style="text-align:right">'+pct(v)+' · '+right+'</span></div>'}
function quarterStarts(){return D.starts.byQuarter.map(q=>{const t=sum(q.counts)||1;return '<div style="display:grid;grid-template-columns:90px 1fr 60px;gap:10px;align-items:center;margin:6px 0"><span class="muted">'+esc(q.quarter)+'</span><div style="display:flex;height:16px;border-radius:5px;overflow:hidden">'+Object.keys(L.starts).map(k=>'<i title="'+esc(st(k))+'" style="display:block;height:100%;width:'+((q.counts[k]||0)/t*100)+'%;background:'+startCol(k)+'"></i>').join('')+'</div><span class="muted" style="text-align:right">'+fmt(t)+'</span></div>'}).join('')+'<div class="legend">'+Object.keys(L.starts).map(k=>'<span><i class="dot" style="background:'+startCol(k)+'"></i>'+esc(st(k))+'</span>').join('')+'</div>'}
function outLegend(){return '<div class="legend"><span><i class="dot" style="background:'+OC.first+'"></i>'+T('first try','с первого раза')+'</span><span><i class="dot" style="background:'+OC.second+'"></i>'+T('second try','со второй')+'</span><span><i class="dot" style="background:'+OC.long+'"></i>'+T('long alignment','долго притирались')+'</span></div>'}
function outcomeRow(label,o){o=o||{first:0,second:0,long:0};const t=(o.first+o.second+o.long)||1;return '<div style="display:grid;grid-template-columns:190px 1fr 90px;gap:10px;align-items:center;margin:7px 0"><span>'+esc(label)+'</span><div style="display:flex;height:18px;border-radius:5px;overflow:hidden">'+['first','second','long'].map(k=>'<i style="display:block;height:100%;width:'+(o[k]/t*100)+'%;background:'+OC[k]+'"></i>').join('')+'</div><span class="muted" style="text-align:right">'+pct(o.first/t)+' · n='+fmt(t)+'</span></div>'}
function target(label,o,color){const n=o.first+o.second+o.long;if(n<30)return '';const S=170,c=S/2;let s='<svg viewBox="0 0 '+S+' '+S+'" width="170" height="170">';[[78,OC.long],[52,OC.second],[26,OC.first]].forEach(([r,col])=>{s+='<circle cx="'+c+'" cy="'+c+'" r="'+r+'" fill="'+col+'" fill-opacity=".12" stroke="'+col+'" stroke-opacity=".5"/>'});
 let seed=label.length*97;const rnd=()=>{seed=(seed*9301+49297)%233280;return seed/233280};const scale=Math.min(1,160/n);
 [['first',0,24],['second',28,50],['long',54,76]].forEach(([k,r0,r1])=>{const cnt=Math.round(o[k]*scale);for(let i=0;i<cnt;i++){const a=rnd()*Math.PI*2,r=r0+rnd()*(r1-r0);s+='<circle cx="'+(c+Math.cos(a)*r).toFixed(1)+'" cy="'+(c+Math.sin(a)*r).toFixed(1)+'" r="2.4" fill="'+OC[k]+'"/>'}});
 s+='</svg>';return '<div style="text-align:center;width:180px"><div>'+s+'</div><div style="font-size:14px"><i class="dot" style="background:'+(color||'transparent')+'"></i> '+esc(label)+'</div><div class="muted" style="font-size:13px">'+pct(o.first/n)+' '+T('first try','с первого раза')+' · n='+fmt(n)+'</div></div>'}
function renderTargets(mode){document.getElementById('targets').innerHTML=(mode==='byModel'?D.target.byModel.map(m=>target(m.name,m.counts,mcol(m.name))):D.target.byQuarter.map(q=>target(q.quarter,q.counts))).join('')}
function moodHeadline(){if(mm.length<2)return T('Corrections and praise','Поправки и похвала');const a=mm[0],b=mm[mm.length-1];return T('From '+a.name+' to '+b.name+': corrections '+pct(a.corrections/a.n)+' → '+pct(b.corrections/b.n),'От '+a.name+' к '+b.name+': поправки '+pct(a.corrections/a.n)+' → '+pct(b.corrections/b.n))}
function moodChart(mode){const W=1040,H=300,pl=44,pr=16,pt=16,pb=56;let s='<svg viewBox="0 0 '+W+' '+H+'" width="100%">';
 const rows=mode==='model'?mm.map(m=>({x:m.name,n:m.n,c:m.corrections/m.n,p:m.praise/m.n,col:mcol(m.name),key:null})):D.mood.byMonth.filter(m=>m.n>=10).map(m=>({x:mon(m.month)+' '+m.month.slice(2,4),n:m.n,c:m.corrections/m.n,p:m.praise/m.n,col:mcol(m.model),key:m.month}));
 if(!rows.length)return '';const max=Math.max(...rows.map(r=>Math.max(r.c,r.p)),0.05)*1.15;const step=(W-pl-pr)/Math.max(1,rows.length-1);const X=i=>pl+(rows.length===1?(W-pl-pr)/2:i*step);const Y=v=>pt+(H-pt-pb)*(1-v/max);
 for(let g=0;g<=4;g++){const v=max*g/4;s+='<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+Y(v)+'" y2="'+Y(v)+'" stroke="var(--grid)"/><text x="4" y="'+(Y(v)+4)+'">'+pct(v)+'</text>'}
 rows.forEach((r,i)=>{if(i<rows.length-1)s+='<rect x="'+X(i)+'" y="'+(H-pb+8)+'" width="'+Math.max(2,step)+'" height="8" fill="'+r.col+'"/>'});
 ['c','p'].forEach(k=>{const col=k==='c'?'var(--bad)':'var(--good)';s+='<polyline points="'+rows.map((r,i)=>X(i)+','+Y(r[k])).join(' ')+'" fill="none" stroke="'+col+'" stroke-width="2.5"/>';rows.forEach((r,i)=>{const rad=3+Math.min(9,Math.sqrt(r.n)/4);s+='<circle cx="'+X(i)+'" cy="'+Y(r[k])+'" r="'+rad+'" fill="'+col+'" fill-opacity=".85" data-month="'+(r.key||'')+'" style="cursor:'+(r.key?'pointer':'default')+'"><title>'+esc(r.x)+' · '+pct(r[k])+' · n='+r.n+'</title></circle>'})});
 const every=Math.ceil(rows.length/12);rows.forEach((r,i)=>{if(i%every===0)s+='<text x="'+X(i)+'" y="'+(H-pb+34)+'" text-anchor="middle">'+esc(r.x)+'</text>'});
 return s+'</svg>'}
function timeHeadline(){const t=D.time;return T(pct(t.nightShare)+' at night, '+pct(t.weekendShare)+' on weekends',pct(t.nightShare)+' ночью, '+pct(t.weekendShare)+' в выходные')}
function clock(mode){const S=420,c=S/2,R0=60,R1=190;const hs=D.time.hours;const val=h=>mode==='weekday'?h.weekday:mode==='weekend'?h.weekend:h.all;const max=Math.max(...hs.map(val),1);let s='<svg viewBox="0 0 '+S+' '+S+'" width="100%" style="max-width:440px;display:block;margin:0 auto">';
 s+='<circle cx="'+c+'" cy="'+c+'" r="'+R1+'" fill="none" stroke="var(--grid)"/><circle cx="'+c+'" cy="'+c+'" r="'+R0+'" fill="none" stroke="var(--grid)"/>';
 hs.forEach((h,i)=>{const total=val(h);if(!total)return;const by=mode==='weekend'?h.byTypeWeekend:mode==='weekday'?subtract(h.byType,h.byTypeWeekend):h.byType;const a0=-Math.PI/2+i/24*Math.PI*2+0.012,a1=-Math.PI/2+(i+1)/24*Math.PI*2-0.012;let r=R0;const len=(R1-R0)*total/max;
  KEYS.forEach(k=>{if(filters.clock&&filters.clock!==k)return;const v=countFor(by,k);if(!v)return;const r2=r+len*v/total;s+='<path data-work="'+k+'" d="'+arc(c,r,r2,a0,a1)+'" fill="'+tcol(k)+'"><title>'+i+':00 · '+esc(cat(k))+' '+v+'</title></path>';r=r2})});
 for(let i=0;i<24;i+=3){const a=-Math.PI/2+i/24*Math.PI*2;s+='<text x="'+(c+Math.cos(a)*(R1+14))+'" y="'+(c+Math.sin(a)*(R1+14)+4)+'" text-anchor="middle">'+i+'</text>'}
 s+='<text x="'+c+'" y="'+(c+6)+'" text-anchor="middle" style="font:700 18px system-ui;fill:var(--text)">'+pct(D.time.nightShare)+'</text><text x="'+c+'" y="'+(c+24)+'" text-anchor="middle">'+T('at night','ночью')+'</text>';
 return s+'</svg>'}
function subtract(a,b){const o={};for(const k in a)o[k]=(a[k]||0)-((b||{})[k]||0);return o}
function arc(c,r1,r2,a0,a1){const p=(r,a)=>(c+Math.cos(a)*r).toFixed(1)+' '+(c+Math.sin(a)*r).toFixed(1);return 'M'+p(r1,a0)+' L'+p(r2,a0)+' A'+r2+' '+r2+' 0 0 1 '+p(r2,a1)+' L'+p(r1,a1)+' A'+r1+' '+r1+' 0 0 0 '+p(r1,a0)+' Z'}
function weekdayBars(){const wd=D.time.weekdays;const max=Math.max(...wd,1);const names=ru?['Пн','Вт','Ср','Чт','Пт','Сб','Вс']:['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];return '<div style="display:flex;gap:8px;align-items:flex-end;height:120px;margin-top:12px">'+wd.map((v,i)=>'<div style="flex:1;text-align:center"><div style="height:'+(v/max*96)+'px;background:'+(i>=5?'var(--good)':'var(--accent)')+';border-radius:5px 5px 0 0" title="'+v+'"></div><div class="muted" style="font-size:12px">'+names[i]+'</div></div>').join('')+'</div>'}
function slotTable(){const slots=[[T('Night 0–6','Ночь 0–6'),0,6],[T('Morning 6–12','Утро 6–12'),6,12],[T('Day 12–18','День 12–18'),12,18],[T('Evening 18–24','Вечер 18–24'),18,24]];
 return '<table style="margin-top:8px">'+slots.map(([name,a,b])=>{const by={};let tot=0;for(let i=a;i<b;i++){tot+=D.time.hours[i].all;for(const k in D.time.hours[i].byType)by[k]=(by[k]||0)+D.time.hours[i].byType[k]}const top=Object.entries(by).filter(([k])=>k!=='steering'&&k!=='other').sort((x,y)=>y[1]-x[1]).slice(0,2);return '<tr><td>'+esc(name)+'</td><td class="n">'+fmt(tot)+'</td><td>'+top.map(([k])=>'<i class="dot" style="background:'+tcol(k)+'"></i> '+esc(cat(k))).join(', ')+'</td></tr>'}).join('')+'</table>'}

// ---------- weekly chart
function weekly(){const Wk=D.weekly;const W=1060,H=320,pl=36,pb=44,ribbon=14;const bw=(W-pl)/Wk.length;const max=Math.max(...Wk.map(w=>w.total),1);let s='<svg viewBox="0 0 '+W+' '+(H+ribbon+26)+'" width="100%">';
 for(let g=0;g<=4;g++){const y=H-pb-(H-pb-10)*g/4;s+='<line x1="'+pl+'" x2="'+W+'" y1="'+y+'" y2="'+y+'" stroke="var(--grid)"/><text x="0" y="'+(y+4)+'">'+(wmode==='share'?Math.round(g*25)+'%':fmt(max*g/4))+'</text>'}
 Wk.forEach((w,i)=>{let y=H-pb;KEYS.forEach(k=>{if(filters.weekly&&filters.weekly!==k)return;const v=countFor(w.byType,k);if(!v)return;const ht=(wmode==='share'?v/w.total:v/max)*(H-pb-10);y-=ht;s+='<rect x="'+(pl+i*bw+0.5)+'" y="'+y+'" width="'+Math.max(1,bw-1)+'" height="'+ht+'" fill="'+tcol(k)+'" data-work="'+k+'" data-week="'+w.week+'" style="cursor:pointer"><title>'+esc(w.week)+' · '+esc(cat(k))+': '+v+'</title></rect>'});
  s+='<rect x="'+(pl+i*bw)+'" y="'+(H-pb+8)+'" width="'+bw+'" height="'+ribbon+'" fill="'+mcol(w.model)+'"><title>'+esc(w.model||'')+'</title></rect>';
  const prev=Wk[i-1];if(!prev||prev.model!==w.model){let run=0;while(Wk[i+run]&&Wk[i+run].model===w.model)run++;if(run>=4)s+='<text x="'+(pl+i*bw+2)+'" y="'+(H-pb+ribbon+24)+'" style="font-size:11px">'+esc(w.model||'')+'</text>'}
});
 const months=[];Wk.forEach((w,i)=>{const m=w.week.slice(0,7);if(!months.length||months[months.length-1].m!==m)months.push({m,i})});months.forEach(({m,i})=>{s+='<text x="'+(pl+i*bw+2)+'" y="'+(H-pb-(H-pb-10)-2)+'" style="font-size:11px">'+mon(m)+'</text><line x1="'+(pl+i*bw)+'" x2="'+(pl+i*bw)+'" y1="10" y2="'+(H-pb)+'" stroke="var(--grid)" stroke-dasharray="2 4"/>'});
 return s+'</svg><div class="note">'+T('The strip under the bars shows which model led each week.','Полоса под столбиками — какая модель вела эту неделю.')+'</div>'}
function drawWeekly(){document.getElementById('weekly').innerHTML=weekly()}
let clockMode='all';
for(const legend of document.querySelectorAll('[data-for]')){
 const id=legend.dataset.for, chart=document.getElementById(id), buttons=legend.querySelectorAll('button');
 function highlight(key){
  chart.querySelectorAll('[data-work]').forEach(el=>el.classList.toggle('work-muted',!!key&&key!==el.dataset.work));
  buttons.forEach(b=>b.classList.toggle('dim',!!key&&key!==b.dataset.filter));
 }
 function select(key){
  filters[id]=key;
  chart.innerHTML=id==='weekly'?weekly():id==='clock'?clock(clockMode):modelBars();
  buttons.forEach(b=>b.setAttribute('aria-pressed',String(key===b.dataset.filter)));
  highlight(key);
 }
 for(const b of buttons){
  const k=b.dataset.filter;
  b.onmouseenter=b.onfocus=()=>highlight(filters[id]||k);
  b.onmouseleave=b.onblur=()=>highlight(filters[id]);
  b.onclick=()=>select(filters[id]===k?null:k);
  b.onkeydown=e=>{if(e.key==='Escape')select(null)};
 }
}
drawWeekly();renderTargets('byModel');document.getElementById('moodchart').innerHTML=moodChart('month');document.getElementById('clock').innerHTML=clock('all');

// ---------- interactions
document.addEventListener('click',e=>{const t=e.target.closest('[data-wm],[data-week],[data-tg],[data-mv],[data-tm],[data-month],.mini');if(!t)return;
 if(t.dataset.wm){wmode=t.dataset.wm;t.parentNode.querySelectorAll('.btn').forEach(b=>b.classList.toggle('on',b===t));drawWeekly()}

 else if(t.dataset.week){const p=document.getElementById('wpanel');const ex=D.examples.byWeek[t.dataset.week]||[];p.hidden=false;p.innerHTML='<b>'+T('Week of ','Неделя с ')+esc(t.dataset.week)+'</b>'+(ex.length?ex.map(x=>'<div class="ex"><i class="dot" style="background:'+tcol(tkey(x.type))+'"></i> '+esc(x.text)+'</div>').join(''):'<div class="muted">'+T('No examples','Нет примеров')+'</div>')}
 else if(t.dataset.tg){t.parentNode.querySelectorAll('.btn').forEach(b=>b.classList.toggle('on',b===t));renderTargets(t.dataset.tg)}
 else if(t.dataset.mv){t.parentNode.querySelectorAll('.btn').forEach(b=>b.classList.toggle('on',b===t));document.getElementById('moodchart').innerHTML=moodChart(t.dataset.mv)}
 else if(t.dataset.tm){t.parentNode.querySelectorAll('.btn').forEach(b=>b.classList.toggle('on',b===t));clockMode=t.dataset.tm;document.getElementById('clock').innerHTML=clock(clockMode)}
 else if(t.dataset.month){const p=document.getElementById('mpanel');const m=t.dataset.month;p.hidden=false;p.innerHTML='<b>'+mon(m)+' '+m.slice(0,4)+'</b><div style="margin-top:6px">'+T('Corrections','Поправки')+':</div>'+(D.examples.corrections[m]||[]).map(x=>'<div class="ex">'+esc(x)+'</div>').join('')+'<div style="margin-top:6px">'+T('Praise','Похвала')+':</div>'+(D.examples.praise[m]||[]).map(x=>'<div class="ex">'+esc(x)+'</div>').join('')}
 else if(t.classList.contains('mini')){const p=t.querySelector('.panel');p.hidden=!p.hidden;p.innerHTML=(D.examples.byType[t.dataset.type]||[]).map(x=>'<div class="ex">'+esc(x)+'</div>').join('')||'<div class="muted">—</div>'}
});
if(!Object.keys(D.examples.byWeek).length)document.getElementById('priv').hidden=true;
document.getElementById('priv').addEventListener('click',e=>{document.body.classList.toggle('hide-private');e.target.classList.toggle('on')});
document.getElementById('theme').addEventListener('click',()=>{const r=document.documentElement;const cur=r.dataset.theme||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');r.dataset.theme=cur==='dark'?'light':'dark'});
})();
`;
