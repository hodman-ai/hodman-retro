import { CATEGORIES, LEVELS } from "./taxonomy.js";
import { YIR_SCRIPT } from "./yir-client.js";
import type { ReportData } from "./stats.js";

/**
 * A single self-contained HTML file: no network, no external fonts or scripts. The data is
 * embedded as JSON and rendered by a small inline script, so the file can be opened anywhere,
 * screenshotted for posts, or published as a static page.
 */
export function renderReport(data: ReportData): string {
  const labels = {
    categories: Object.fromEntries(Object.entries(CATEGORIES).map(([id, c]) => [id, { en: c.en, ru: c.ru }])),
    levels: Object.fromEntries(Object.entries(LEVELS).map(([id, l]) => [id, { en: l.en, ru: l.ru }])),
  };
  const json = JSON.stringify({ data, labels }).replace(/</g, "\\u003c");
  const title = data.lang === "ru" ? "Ретро работы с агентами" : "Retro of your work with coding agents";
  return `<!doctype html>
<html lang="${data.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · ${data.period.from} — ${data.period.to}</title>
<style>${CSS}</style>
</head>
<body>
<script type="application/json" id="retro-data">${json}</script>
<div id="app"></div>
<script>${SCRIPT}</script>
<script>${YIR_SCRIPT}</script>
</body>
</html>
`;
}

const CSS = `
#yir{padding:40px 0 56px;border-top:none}
.player{display:grid;grid-template-columns:minmax(0,420px) 1fr;gap:32px;align-items:center}
@media (max-width:860px){.player{grid-template-columns:1fr}}
.stage{position:relative;aspect-ratio:9/16;width:100%;max-height:78vh;border-radius:22px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.25);background:#0b1020;margin:0 auto}
.stage canvas{width:100%;height:100%;display:block}
.controls{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;justify-content:center}
.yir-side h2{margin-top:0}
.dots{display:flex;gap:6px;justify-content:center;margin-top:12px}.dots i{width:7px;height:7px;border-radius:50%;background:var(--line);cursor:pointer}.dots i.on{background:var(--accent)}

:root{color-scheme:light;
  --bg:#f6f5f1;--surface-1:#fcfcfb;--surface-2:#efeee9;--line:#dcdad3;
  --text:#0b0b0b;--text-2:#52514e;--muted:#7a7873;--accent:#2a78d6;--warn:#b54708;--grid:#e7e5df;
  --shadow:0 1px 2px rgba(0,0,0,.04),0 8px 24px rgba(0,0,0,.05);
  --c-build:#2a78d6;--c-tweak:#9aa3ad;--c-debug:#e5484d;--c-review:#8e4ec6;--c-architecture:#0d9488;
  --c-infra:#eb6834;--c-research:#d4a017;--c-data:#1baf7a;--c-writing:#c2418a;--c-steering:#5b6b7a;
  --l-routine:#c9d4e3;--l-scoped:#6f9be0;--l-open:#1f4f9e;
}
@media (prefers-color-scheme:dark){:root:where(:not([data-theme=light])){color-scheme:dark;
  --bg:#121211;--surface-1:#1a1a19;--surface-2:#232321;--line:#34332f;--text:#f0efec;--text-2:#c3c2b7;--muted:#8f8d86;
  --accent:#3987e5;--warn:#f0a35e;--grid:#2c2b28;--shadow:none;--l-routine:#3a4658;--l-scoped:#4f7fcf;--l-open:#9cc0ff}}
:root[data-theme=dark]{color-scheme:dark;--bg:#121211;--surface-1:#1a1a19;--surface-2:#232321;--line:#34332f;--text:#f0efec;
  --text-2:#c3c2b7;--muted:#8f8d86;--accent:#3987e5;--warn:#f0a35e;--grid:#2c2b28;--shadow:none;--l-routine:#3a4658;--l-scoped:#4f7fcf;--l-open:#9cc0ff}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.55 "IBM Plex Sans","Inter","Segoe UI",system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased}
body::before{content:"";position:fixed;inset:0;pointer-events:none;z-index:-1;
  background:radial-gradient(900px 500px at 85% -10%,color-mix(in oklab,var(--accent) 14%,transparent),transparent 70%),
  radial-gradient(700px 420px at -10% 30%,color-mix(in oklab,var(--c-data) 10%,transparent),transparent 70%)}
a{color:var(--accent)}
.wrap{max-width:1080px;margin:0 auto;padding:0 24px}
nav{position:sticky;top:0;z-index:10;background:color-mix(in oklab,var(--bg) 85%,transparent);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
nav .wrap{display:flex;gap:18px;align-items:center;height:52px;overflow-x:auto;white-space:nowrap;font-size:14px}
nav a{color:var(--text-2);text-decoration:none}nav a:hover{color:var(--text)}
nav .sp{flex:1}
.btn{border:1px solid var(--line);background:var(--surface-1);color:var(--text);border-radius:8px;padding:6px 12px;font:inherit;font-size:14px;cursor:pointer}
.btn:hover{border-color:var(--accent)}
.btn.on{background:var(--accent);border-color:var(--accent);color:#fff}
header.hero{padding:72px 0 40px}
.kicker{font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
h1{font-size:clamp(34px,5vw,56px);line-height:1.05;letter-spacing:-.02em;margin:12px 0 18px;max-width:16ch}
.lede{font-size:19px;color:var(--text-2);max-width:62ch}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-top:36px}
.kpi{background:var(--surface-1);border:1px solid var(--line);border-radius:14px;padding:16px 18px;box-shadow:var(--shadow)}
.kpi b{display:block;font-size:30px;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.kpi span{color:var(--muted);font-size:14px}
section{padding:56px 0;border-top:1px solid var(--line)}
.num{font-size:13px;color:var(--muted);letter-spacing:.06em;text-transform:uppercase}
h2{font-size:clamp(24px,3.2vw,34px);line-height:1.15;letter-spacing:-.015em;margin:8px 0 10px;max-width:28ch}
.sub{color:var(--text-2);max-width:68ch;margin:0 0 26px}
.card{background:var(--surface-1);border:1px solid var(--line);border-radius:16px;padding:22px;box-shadow:var(--shadow)}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:16px}
@media (max-width:760px){.grid2{grid-template-columns:1fr}}
.bars{display:flex;flex-direction:column;gap:10px}
.bar{display:grid;grid-template-columns:minmax(120px,190px) 1fr 92px;gap:12px;align-items:center;cursor:pointer;border-radius:8px;padding:2px 4px}
.bar:hover,.bar.sel{background:var(--surface-2)}
.bar .lab{font-size:15px;display:flex;align-items:center;gap:8px}
.dot{width:10px;height:10px;border-radius:3px;flex:none}
.track{height:22px;background:var(--surface-2);border-radius:6px;overflow:hidden;display:flex}
.track i{display:block;height:100%}
.bar .val{text-align:right;font-variant-numeric:tabular-nums;color:var(--text-2);font-size:14px}
.legend{display:flex;gap:16px;flex-wrap:wrap;font-size:13px;color:var(--text-2);margin:14px 0 0}
.legend span{display:inline-flex;align-items:center;gap:6px}
.examples{margin-top:18px}
.ex{border-left:3px solid var(--line);padding:6px 12px;margin:8px 0;color:var(--text-2);font-size:14px}
.ex b{color:var(--text);font-weight:600}
.quotes{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}
.q{background:var(--surface-1);border:1px solid var(--line);border-radius:14px;padding:14px 16px;font-size:14px}
.q .prev{color:var(--muted);font-size:13px;margin-bottom:8px;border-left:2px solid var(--line);padding-left:8px}
.q .meta{color:var(--muted);font-size:12px;margin-top:8px}
.q.i2{border-color:color-mix(in oklab,var(--c-debug) 45%,var(--line))}
.big{font-size:44px;letter-spacing:-.02em;font-variant-numeric:tabular-nums;line-height:1}
.muted{color:var(--muted)}
table{width:100%;border-collapse:collapse;font-size:14px}
th,td{text-align:left;padding:9px 8px;border-bottom:1px solid var(--line)}
th{color:var(--muted);font-weight:500}
td.n{text-align:right;font-variant-numeric:tabular-nums}
.rule{display:grid;grid-template-columns:1fr auto;gap:12px;padding:14px 0;border-bottom:1px solid var(--line)}
.rule p{margin:0}.rule .why{color:var(--text-2);font-size:14px;margin-top:4px}
.rule code,.mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px}
pre{background:var(--surface-2);border-radius:10px;padding:12px 14px;overflow:auto;font-size:13px}
svg text{fill:var(--muted);font:12px system-ui,sans-serif}
.share-wrap{overflow:auto}
footer{padding:48px 0 80px;color:var(--muted);font-size:14px;border-top:1px solid var(--line)}
.hide-private .private{display:none!important}
.pill{display:inline-block;border:1px solid var(--line);border-radius:999px;padding:2px 10px;font-size:12px;color:var(--text-2)}
`;

// The client script is plain ES2020, kept small and dependency-free.
const SCRIPT = String.raw`
(function(){
const {data:D,labels:L}=JSON.parse(document.getElementById('retro-data').textContent);
const ru=D.lang==='ru';
const T=(en,r)=>ru?r:en;
const cat=id=>L.categories[id]?.[D.lang]||id;
const lvl=id=>L.levels[id]?.[D.lang]||id;
const pct=x=>(x*100>=10?Math.round(x*100):Math.round(x*1000)/10)+'%';
const fmt=n=>n.toLocaleString(ru?'ru-RU':'en-US');
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const color=id=>'var(--c-'+id+')';
const agentName=a=>({'claude-code':'Claude Code','codex':'Codex'}[a]||a);
const top=D.categories[0];
const share=id=>(D.categories.find(c=>c.id===id)||{share:0}).share;
const lvShare=id=>(D.levels.find(c=>c.id===id)||{share:0}).share;
const notCode=share('steering')+share('research')+share('writing')+share('review')+share('infra');

let h='';
h+='<nav><div class="wrap"><b>hodman retro</b>'+(D.yir?'<a href="#yir">'+T('Year in Review','Итоги года')+'</a>':'')+'<a href="#tasks">'+T('Tasks','Задачи')+'</a><a href="#judgement">'+T('Judgement','Уровень')+'</a><a href="#frustration">'+T('Frustration','Недовольство')+'</a><a href="#time">'+T('Over time','Во времени')+'</a><a href="#lessons">'+T('Lessons','Уроки')+'</a><a href="#share">'+T('Share card','Карточка')+'</a><span class="sp"></span><button class="btn" id="priv">'+T('Share mode','Режим для публикации')+'</button><button class="btn" id="theme">◐</button></div></nav>';

h+='<div id="yir-slot"></div>';
h+='<header class="hero wrap"><div class="kicker">'+esc(D.period.label)+' · '+esc(D.period.from)+' — '+esc(D.period.to)+'</div>';
h+='<h1>'+T(pct(top?top.share:0)+' of what you ask agents is '+cat(top?.id).toLowerCase(), cat(top?.id)+' — '+pct(top?top.share:0)+' того, что вы просите у агентов')+'</h1>';
h+='<p class="lede">'+T('Only '+pct(share('build'))+' of your requests are new features. '+pct(lvShare('open'))+' need the agent’s own judgement, and in '+pct(D.frustration.rate)+' you were correcting it.','Новые функции — только '+pct(share('build'))+' запросов. Собственного суждения агента требуют '+pct(lvShare('open'))+', а в '+pct(D.frustration.rate)+' вы его поправляли.')+'</p>';
h+='<div class="kpis">'+[[fmt(D.totals.requests),T('requests','запросов')],[fmt(D.totals.sessions),T('sessions','сессий')],[fmt(D.totals.projects),T('projects','проектов')],[fmt(D.totals.activeDays),T('active days','активных дней')],[D.agents.map(a=>agentName(a.id)).join(' + '),T('agents','агенты')]].map(([b,s])=>'<div class="kpi"><b>'+esc(b)+'</b><span>'+esc(s)+'</span></div>').join('')+'</div></header>';

// 1. Task character
h+='<section id="tasks"><div class="wrap"><div class="num">1 · '+T('Task character','Характер задач')+'</div>';
h+='<h2>'+T('Writing new code is a minority of the work','Писать новый код — меньшая часть работы')+'</h2>';
h+='<p class="sub">'+T('Every message you sent was classified by your own model. Bars are split by how much judgement the task needed. Click a row to see examples.','Каждое ваше сообщение разобрала ваша же модель. Полосы поделены по тому, сколько суждения требовала задача. Нажмите на строку — появятся примеры.')+'</p>';
h+='<div class="card"><div class="bars">'+D.categories.map(c=>{const lv=D.categoryLevels[c.id]||{};const w=c.share/D.categories[0].share*100;return '<div class="bar" data-cat="'+c.id+'"><div class="lab"><span class="dot" style="background:'+color(c.id)+'"></span>'+esc(cat(c.id))+'</div><div class="track"><div style="display:flex;width:'+w+'%">'+['routine','scoped','open'].map(l=>'<i style="width:'+((lv[l]||0)*100)+'%;background:var(--l-'+l+')"></i>').join('')+'</div></div><div class="val">'+fmt(c.count)+' · '+pct(c.share)+'</div></div>'}).join('')+'</div>';
h+='<div class="legend">'+['routine','scoped','open'].map(l=>'<span><span class="dot" style="background:var(--l-'+l+')"></span>'+esc(lvl(l))+'</span>').join('')+'</div><div class="examples private" id="examples"></div></div></div></section>';

// 2. Judgement
h+='<section id="judgement"><div class="wrap"><div class="num">2 · '+T('How much judgement','Сколько суждения нужно')+'</div>';
h+='<h2>'+T(pct(lvShare('routine'))+' of requests are routine: narrow, explicit, easy to check',pct(lvShare('routine'))+' запросов — рутина: узко, явно и легко проверить')+'</h2>';
h+='<p class="sub">'+T('Routine tasks need no judgement from the agent. Open-ended ones — product, architecture, trade-offs — are where the strongest model and your attention matter.','Рутина не требует от агента собственного суждения. Задачи без готового ответа — продукт, архитектура, компромиссы — вот где важны сильная модель и ваше внимание.')+'</p>';
h+='<div class="grid2"><div class="card">'+['open','scoped','routine'].map(id=>'<div style="display:flex;align-items:baseline;gap:14px;padding:10px 0;border-bottom:1px solid var(--line)"><span class="big" style="min-width:3.2ch">'+pct(lvShare(id))+'</span><span><b>'+esc(lvl(id))+'</b><br><span class="muted" style="font-size:14px">'+esc(({open:T("product, architecture, trade-offs","продукт, архитектура, компромиссы"),scoped:T("clear goal, the agent picks how","цель ясна, как делать — решает агент"),routine:T("narrow, explicit, easy to check","узко, явно, легко проверить")})[id])+'</span></span></div>').join('')+'</div><div class="card"><table><tr><th>'+T('Category','Категория')+'</th><th class="n">'+esc(lvl('open'))+'</th><th class="n">'+esc(lvl('routine'))+'</th></tr>'+D.categories.slice(0,8).map(c=>'<tr><td>'+esc(cat(c.id))+'</td><td class="n">'+pct(D.categoryLevels[c.id].open)+'</td><td class="n">'+pct(D.categoryLevels[c.id].routine)+'</td></tr>').join('')+'</table></div></div></div></section>';

// 3. Frustration
const fc=D.frustration.byCategory.filter(x=>x.count>=3)[0];
h+='<section id="frustration"><div class="wrap"><div class="num">3 · '+T('Frustration','Недовольство моделью')+'</div>';
h+='<h2>'+T('In '+pct(D.frustration.rate)+' of messages you were fixing the agent'+(fc?', most of all in '+cat(fc.id).toLowerCase():''),'В '+pct(D.frustration.rate)+' сообщений вы поправляли агента'+(fc?', чаще всего — '+cat(fc.id).toLowerCase():''))+'</h2>';
h+='<p class="sub">'+T('Corrections: “no, not like that”, repeated requests, “you forgot”. Irritation: caps, “again?!”, giving up. You also stopped the agent mid-run '+fmt(D.frustration.afterInterrupt)+' times.','Поправки — «нет, не так», повтор просьбы, «ты забыл». Раздражение — капс, «опять?!», «сам сделаю». Ещё вы '+fmt(D.frustration.afterInterrupt)+' раз останавливали агента посреди работы.')+'</p>';
h+='<div class="grid2"><div class="card"><div class="big">'+fmt(D.frustration.corrections)+' <span class="muted" style="font-size:18px">'+T('corrections','поправок')+'</span></div><div class="big" style="margin-top:10px">'+fmt(D.frustration.irritations)+' <span class="muted" style="font-size:18px">'+T('irritations','раз с раздражением')+'</span></div><div style="margin-top:18px">'+D.frustration.byAgent.map(a=>'<div class="muted">'+esc(agentName(a.id))+': '+pct(a.share)+T(' of messages',' сообщений')+'</div>').join('')+'</div></div>';
h+='<div class="card"><div class="bars">'+D.frustration.byCategory.filter(x=>x.count>0).slice(0,7).map(c=>'<div class="bar" style="cursor:default"><div class="lab"><span class="dot" style="background:'+color(c.id)+'"></span>'+esc(cat(c.id))+'</div><div class="track"><i style="width:'+(c.share/Math.max(...D.frustration.byCategory.map(x=>x.share))*100)+'%;background:'+color(c.id)+'"></i></div><div class="val">'+pct(c.share)+'</div></div>').join('')+'</div><p class="muted" style="font-size:13px;margin:12px 0 0">'+T('Share of messages in the category where you corrected the agent','Доля сообщений категории, где вы поправляли агента')+'</p></div></div>';
h+='<div class="quotes private" style="margin-top:16px">'+D.quotes.slice(0,9).map(q=>'<div class="q i'+q.frustration+'">'+(q.prev?'<div class="prev">'+esc(q.prev)+'</div>':'')+'<div>'+esc(q.text)+'</div><div class="meta">'+esc(agentName(q.agent))+' · '+esc(q.project)+' · '+esc(q.ts.slice(0,10))+'</div></div>').join('')+'</div></div></section>';

// 4. Over time
h+='<section id="time"><div class="wrap"><div class="num">4 · '+T('Over time','Во времени')+'</div><h2>'+T('Week by week','По неделям')+'</h2><p class="sub">'+T('Requests per week by task character; the line is the share of corrections.','Запросы по неделям и характеру задач; линия — доля поправок.')+'</p><div class="card">'+weekly()+'</div>';
h+='<div class="grid2" style="margin-top:16px"><div class="card"><table><tr><th>'+T('Project','Проект')+'</th><th class="n">'+T('Requests','Запросы')+'</th><th>'+T('Mostly','Чаще всего')+'</th><th class="n">'+T('Corrections','Поправки')+'</th></tr>'+D.projects.map(p=>'<tr><td class="private-name">'+esc(p.id)+'</td><td class="n">'+fmt(p.count)+'</td><td>'+esc(cat(p.top))+'</td><td class="n">'+pct(p.frustrationRate)+'</td></tr>').join('')+'</table></div><div class="card"><div class="muted" style="margin-bottom:8px">'+T('When you work with agents (local time)','Когда вы работаете с агентами (местное время)')+'</div>'+hours()+'</div></div></div></section>';

// 5. Lessons
h+='<section id="lessons"><div class="wrap"><div class="num">5 · '+T('Lessons for your agents','Уроки для агентов')+'</div><h2>'+T('Rules that would have prevented the corrections','Правила, которые сняли бы эти поправки')+'</h2><p class="sub">'+T('Grounded in your own frustrated moments. Add a rule to CLAUDE.md or AGENTS.md, then run','Основаны на ваших моментах недовольства. Добавьте правило в CLAUDE.md или AGENTS.md и выполните')+' <span class="mono">hodman-retro adopt &lt;id&gt;</span> — '+T('next retro shows whether corrections in that category went down.','следующая ретро покажет, стало ли меньше поправок в этой категории.')+'</p>';
if(D.rules.length){h+='<div class="card">'+D.rules.map(r=>'<div class="rule"><div><p>'+esc(r.rule)+'</p><p class="why">'+esc(r.why)+' · <span class="pill">'+esc(cat(r.category))+'</span> · <span class="mono">'+esc(r.id)+'</span> · '+r.evidence.length+T(' moments',' моментов')+'</p></div><button class="btn copy" data-text="'+esc(r.rule)+'">'+T('Copy','Копировать')+'</button></div>').join('')+'<div style="margin-top:14px"><button class="btn copy" data-text="'+esc('## Lessons from my retro\n'+D.rules.map(r=>'- '+r.rule).join('\n'))+'">'+T('Copy all as a CLAUDE.md block','Скопировать всё блоком для CLAUDE.md')+'</button></div></div>';}
else h+='<div class="card muted">'+T('Not enough frustrated moments for rules in this period.','В этом периоде слишком мало моментов недовольства для правил.')+'</div>';
if(D.experiments.length){h+='<h2 style="margin-top:40px;font-size:24px">'+T('Experiments','Эксперименты')+'</h2><div class="card"><table><tr><th>'+T('Rule','Правило')+'</th><th>'+T('Since','С')+'</th><th class="n">'+T('Before','До')+'</th><th class="n">'+T('After','После')+'</th></tr>'+D.experiments.map(e=>'<tr><td>'+esc(e.rule)+' <span class="pill">'+esc(cat(e.category))+'</span></td><td>'+esc(e.since.slice(0,10))+'</td><td class="n">'+pct(e.before.rate)+' <span class="muted">('+e.before.requests+')</span></td><td class="n">'+(e.after.requests?pct(e.after.rate)+' <span class="muted">('+e.after.requests+')</span>':'—')+'</td></tr>').join('')+'</table></div>';}
h+='</div></section>';

// 6. Share card
h+='<section id="share"><div class="wrap"><div class="num">6 · '+T('Share card','Карточка')+'</div><h2>'+T('Your retro in one picture','Ваша ретро одной картинкой')+'</h2><p class="sub">'+T('Only aggregates: no messages, no project names.','Только агрегаты: без сообщений и названий проектов.')+'</p><div class="card share-wrap" id="cardbox">'+card()+'</div><div style="margin-top:12px"><button class="btn" id="png">'+T('Download PNG','Скачать PNG')+'</button></div></div></section>';

const infra=share('infra');
h+='<footer><div class="wrap">'+T('Generated locally by','Сделано локально с помощью')+' <b>hodman-retro</b> · '+T('analyzed by','анализ:')+' '+esc(D.analyzer)+' · '+esc(D.generatedAt.slice(0,16).replace('T',' '))+'<br>'+T('Your transcripts never left your machine, except for calls to the model you chose.','Переписки не покидали ваш компьютер — кроме вызовов выбранной вами модели.')+(infra>=0.05?'<br><br>'+T(pct(infra)+' of your requests were about environment, databases and deploy. <a href="https://hodman.ai/?utm_source=retro&utm_medium=report&utm_campaign=infra">Hodman</a> gives your agent a database, preview and publishing out of the box.',pct(infra)+' запросов ушло на окружение, базы и деплой. <a href="https://hodman.ai/ru?utm_source=retro&utm_medium=report&utm_campaign=infra">Hodman</a> даёт агенту базу, предпросмотр и публикацию из коробки.'):'')+'<br><br><a href="https://github.com/hodman-ai/hodman-retro">github.com/hodman-ai/hodman-retro</a> · by <a href="https://hodman.ai/?utm_source=retro&utm_medium=report&utm_campaign=footer">Hodman</a></div></footer>';
document.getElementById('app').innerHTML=h;

function weekly(){const W=D.weekly;if(!W.length)return '';const w=1000,hh=240,pad=30;const max=Math.max(...W.map(x=>x.total));const bw=(w-pad*2)/W.length;const order=D.categories.map(c=>c.id);let s='<svg viewBox="0 0 '+w+' '+(hh+40)+'" width="100%">';
for(let g=0;g<=4;g++){const y=hh-(hh-10)*g/4;s+='<line x1="'+pad+'" x2="'+(w-pad)+'" y1="'+y+'" y2="'+y+'" stroke="var(--grid)"/>';}
W.forEach((wk,i)=>{let y=hh;order.forEach(id=>{const v=wk.byCategory[id]||0;if(!v)return;const ht=v/max*(hh-10);y-=ht;s+='<rect x="'+(pad+i*bw+1)+'" y="'+y+'" width="'+Math.max(1,bw-2)+'" height="'+ht+'" fill="'+color(id)+'"><title>'+esc(wk.week)+' · '+esc(cat(id))+': '+v+'</title></rect>';});if(i%Math.ceil(W.length/8)===0)s+='<text x="'+(pad+i*bw)+'" y="'+(hh+18)+'">'+esc(wk.week.slice(5))+'</text>';});
const pts=W.map((wk,i)=>(pad+i*bw+bw/2)+','+(hh-(wk.total?wk.frustrated/wk.total:0)*(hh-10)*2.5)).join(' ');s+='<polyline points="'+pts+'" fill="none" stroke="var(--text)" stroke-width="1.5" stroke-dasharray="4 3"/>';
return s+'</svg><div class="legend">'+order.map(id=>'<span><span class="dot" style="background:'+color(id)+'"></span>'+esc(cat(id))+'</span>').join('')+'<span>- - - '+T('corrections (×2.5)','поправки (×2,5)')+'</span></div>';}
function hours(){const m=Math.max(...D.hours,1);return '<svg viewBox="0 0 480 140" width="100%">'+D.hours.map((v,i)=>'<rect x="'+(i*20)+'" y="'+(110-v/m*100)+'" width="16" height="'+(v/m*100)+'" rx="3" fill="var(--accent)"><title>'+i+':00 · '+v+'</title></rect>'+(i%3===0?'<text x="'+(i*20)+'" y="130">'+i+'</text>':'')).join('')+'</svg>';}
function card(){const W=1200,H=630;let s='<svg id="sharecard" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+W+' '+H+'" width="100%" style="max-width:900px;display:block">';
s+='<defs><radialGradient id="g1" cx="85%" cy="0%" r="70%"><stop offset="0" stop-color="#2a78d6" stop-opacity=".25"/><stop offset="1" stop-color="#2a78d6" stop-opacity="0"/></radialGradient></defs><rect width="'+W+'" height="'+H+'" fill="#f6f5f1"/><rect width="'+W+'" height="'+H+'" fill="url(#g1)"/>';
s+='<text x="64" y="92" style="font:600 22px system-ui;fill:#7a7873;letter-spacing:2px">'+esc((T('MY WORK WITH CODING AGENTS','МОЯ РАБОТА С ИИ-АГЕНТАМИ')))+' · '+esc(D.period.from.slice(0,7))+' — '+esc(D.period.to.slice(0,7))+'</text>';
s+='<text x="64" y="170" style="font:700 56px system-ui;fill:#0b0b0b">'+esc(fmt(D.totals.requests))+' '+esc(T('requests','запросов'))+' · '+esc(D.agents.map(a=>agentName(a.id)).join(' + '))+'</text>';
let y=230;const maxS=D.categories[0].share;D.categories.slice(0,6).forEach(c=>{const w=c.share/maxS*560;s+='<text x="64" y="'+(y+26)+'" style="font:500 24px system-ui;fill:#0b0b0b">'+esc(cat(c.id))+'</text><rect x="380" y="'+(y+4)+'" width="'+w+'" height="30" rx="6" fill="'+getComputedStyle(document.documentElement).getPropertyValue('--c-'+c.id).trim()+'"/><text x="'+(392+w)+'" y="'+(y+28)+'" style="font:600 22px system-ui;fill:#52514e">'+pct(c.share)+'</text>';y+=52;});
s+='<text x="64" y="'+(H-56)+'" style="font:600 26px system-ui;fill:#0b0b0b">'+esc(T('Fixing the agent: ','Поправлял агента: ')+pct(D.frustration.rate)+' · '+T('Needs judgement: ','Требует суждения: ')+pct(lvShare('open')))+'</text><text x="'+(W-64)+'" y="'+(H-56)+'" text-anchor="end" style="font:500 20px system-ui;fill:#7a7873">hodman-retro · github.com/hodman-ai/hodman-retro</text></svg>';return s;}

document.querySelectorAll('.bar[data-cat]').forEach(el=>el.addEventListener('click',()=>{document.querySelectorAll('.bar.sel').forEach(b=>b.classList.remove('sel'));el.classList.add('sel');const id=el.dataset.cat;document.getElementById('examples').innerHTML='<div class="muted" style="margin-bottom:6px">'+esc(cat(id))+'</div>'+(D.examples[id]||[]).map(e=>'<div class="ex"><b>'+esc(e.topic)+'</b> · '+esc(lvl(e.level))+'<br>'+esc(e.text)+'</div>').join('');}));
document.querySelectorAll('.copy').forEach(b=>b.addEventListener('click',()=>{navigator.clipboard.writeText(b.dataset.text);const t=b.textContent;b.textContent='✓';setTimeout(()=>b.textContent=t,1200);}));
document.getElementById('priv').addEventListener('click',e=>{document.body.classList.toggle('hide-private');e.target.classList.toggle('on');document.querySelectorAll('.private-name').forEach((td,i)=>{td.dataset.n=td.dataset.n||td.textContent;td.textContent=document.body.classList.contains('hide-private')?T('project ','проект ')+(i+1):td.dataset.n;});});
document.getElementById('theme').addEventListener('click',()=>{const r=document.documentElement;const cur=r.dataset.theme||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');r.dataset.theme=cur==='dark'?'light':'dark';});
document.getElementById('png').addEventListener('click',()=>{const svg=document.getElementById('sharecard');const blob=new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'});const url=URL.createObjectURL(blob);const img=new Image();img.onload=()=>{const c=document.createElement('canvas');c.width=1200;c.height=630;c.getContext('2d').drawImage(img,0,0);URL.revokeObjectURL(url);const a=document.createElement('a');a.download='retro-card.png';a.href=c.toDataURL('image/png');a.click();};img.src=url;});
})();
`;
