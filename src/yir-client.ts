/**
 * Year in Review player. One canvas renderer (1080×1920) draws the slides on screen and the
 * frames of the Instagram video, so what you see is exactly what you export. The video is
 * recorded in the browser with MediaRecorder (MP4 where the browser supports it, WebM otherwise).
 * Every frame carries the "hodman retro" mark. Plain ES2020, no dependencies.
 */
export const YIR_SCRIPT = String.raw`
(function(){
const root=JSON.parse(document.getElementById('retro-data').textContent);
const D=root.data, L=root.labels, Y=D.yir, S=D.story;
const slot=document.getElementById('yir-slot');
if(!Y||!S||!slot)return;
const ru=D.lang==='ru';const T=(en,r)=>ru?r:en;
const W=1080,H=1920;
const fmt=n=>Math.round(n).toLocaleString(ru?'ru-RU':'en-US');
const pct=x=>Math.round(x*100)+'%';
const cat=id=>(L.categories[id]||{})[D.lang]||id;
const year=(Y.to||'').slice(0,4);
const PAL=[['#0b1020','#1f3b8a'],['#140d24','#6d28d9'],['#07161a','#0f766e'],['#1a0f0a','#c2410c'],['#0d1117','#2563eb'],['#170a12','#be185d'],['#0a1410','#15803d'],['#121212','#7c3aed'],['#1b0d05','#d97706'],['#0b1020','#2a78d6']];
const CAT={build:'#3b82f6',tweak:'#9aa3ad',debug:'#ef4444',review:'#a855f7',architecture:'#14b8a6',infra:'#f97316',research:'#eab308',data:'#22c55e',writing:'#ec4899',steering:'#64748b'};
const AG={'claude-code':'#d97757',codex:'#10a37f',cline:'#a78bfa',cursor:'#e5e7eb',copilot:'#60a5fa',chatgpt:'#34d399','claude-ai':'#f59e0b'};
const MONTHS_EN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const MONTHS_RU=['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
const mon=m=>(ru?MONTHS_RU:MONTHS_EN)[+m.slice(5,7)-1]+(ru?'':'')+' '+m.slice(2,4);
const slideIds=['intro','volume','rhythm','agents','tasks','autonomy','models','corrections','archetype','outro'];
const text=id=>S.slides.find(s=>s.id===id)||{headline:'',sub:''};
const ease=t=>1-Math.pow(1-Math.min(1,Math.max(0,t)),3);
const FONT='system-ui,-apple-system,"Segoe UI","IBM Plex Sans",sans-serif';

function wrap(ctx,str,maxW){const words=String(str||'').split(/\s+/);const lines=[];let cur='';for(const w of words){const t=cur?cur+' '+w:w;if(ctx.measureText(t).width>maxW&&cur){lines.push(cur);cur=w}else cur=t}if(cur)lines.push(cur);return lines}
function textBlock(ctx,str,x,y,size,weight,color,maxW,lh,alpha){ctx.save();ctx.globalAlpha=alpha;ctx.fillStyle=color;ctx.font=weight+' '+size+'px '+FONT;const lines=wrap(ctx,str,maxW);lines.forEach((l,i)=>ctx.fillText(l,x,y+i*size*lh));ctx.restore();return y+lines.length*size*lh}
function bg(ctx,i,t){const p=PAL[i%PAL.length];const g=ctx.createLinearGradient(0,0,W,H);g.addColorStop(0,p[0]);g.addColorStop(1,p[0]);ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 const r=ctx.createRadialGradient(W*0.85,H*(0.12+0.04*Math.sin(t*2)),40,W*0.85,H*0.12,W*1.1);r.addColorStop(0,p[1]+'cc');r.addColorStop(1,p[1]+'00');ctx.fillStyle=r;ctx.fillRect(0,0,W,H);
 const r2=ctx.createRadialGradient(W*0.05,H*0.92,20,W*0.05,H*0.92,W*0.9);r2.addColorStop(0,p[1]+'55');r2.addColorStop(1,p[1]+'00');ctx.fillStyle=r2;ctx.fillRect(0,0,W,H)}
function brand(ctx){ctx.save();ctx.fillStyle='rgba(255,255,255,.92)';ctx.font='700 34px '+FONT;ctx.fillText('hodman',72,110);const w=ctx.measureText('hodman ').width;ctx.fillStyle='rgba(255,255,255,.55)';ctx.font='400 34px '+FONT;ctx.fillText('retro',72+w,110);
 ctx.textAlign='right';ctx.fillStyle='rgba(255,255,255,.55)';ctx.font='500 30px '+FONT;ctx.fillText(year?T('Year in Review ','Итоги ')+year:'',W-72,110);
 ctx.textAlign='left';ctx.fillStyle='rgba(255,255,255,.4)';ctx.font='400 26px '+FONT;ctx.fillText('© hodman retro · github.com/hodman-ai/hodman-retro',72,H-64);ctx.restore()}
let hideSub=false;
function head(ctx,id,a,y){const s=text(id);let yy=textBlock(ctx,s.headline,72,y,76,'800','#fff',W-144,1.12,a);if(s.sub&&!hideSub)yy=textBlock(ctx,s.sub,72,yy+24,40,'400','rgba(255,255,255,.75)',W-144,1.3,ease(a*1.2-0.2));return yy}
function bigNum(ctx,val,x,y,size,a,suffix){ctx.save();ctx.globalAlpha=Math.min(1,a*1.5);ctx.fillStyle='#fff';ctx.font='900 '+size+'px '+FONT;ctx.fillText(fmt(val*ease(a))+(suffix||''),x,y);ctx.restore()}
function hbars(ctx,rows,x,y,w,a,max){max=max||Math.max(...rows.map(r=>r.v),1);rows.forEach((r,i)=>{const yy=y+i*104;const k=ease(a*1.4-i*0.08);ctx.save();ctx.globalAlpha=Math.min(1,k*1.5);ctx.fillStyle='rgba(255,255,255,.9)';ctx.font='600 36px '+FONT;ctx.fillText(r.label,x,yy);ctx.fillStyle='rgba(255,255,255,.12)';rr(ctx,x,yy+18,w,34,10);ctx.fillStyle=r.c;rr(ctx,x,yy+18,Math.max(8,w*(r.v/max)*k),34,10);ctx.fillStyle='rgba(255,255,255,.7)';ctx.font='500 32px '+FONT;ctx.textAlign='right';ctx.fillText(r.right||'',x+w,yy);ctx.restore()})}
function rr(ctx,x,y,w,h,r){ctx.beginPath();ctx.roundRect?ctx.roundRect(x,y,w,h,r):ctx.rect(x,y,w,h);ctx.fill()}

const draw={
 intro(ctx,a){ctx.save();ctx.globalAlpha=ease(a);ctx.fillStyle='#fff';ctx.font='900 300px '+FONT;ctx.fillText(year||'',60,820);ctx.restore();head(ctx,'intro',ease(a*1.3-0.2),980);},
 volume(ctx,a){bigNum(ctx,Y.messages,72,620,200,a);textBlock(ctx,T('messages to AI agents','сообщений ИИ-агентам'),76,700,44,'500','rgba(255,255,255,.75)',W-144,1.2,ease(a));
  const m=Y.months;const max=Math.max(...m.map(x=>x.count),1);const bw=(W-144)/Math.max(1,m.length);m.forEach((x,i)=>{const h=320*(x.count/max)*ease(a*1.3-i*0.03);ctx.fillStyle='rgba(255,255,255,'+(x.month===Y.topMonth.month?0.95:0.35)+')';rr(ctx,72+i*bw+4,1180-h,bw-8,h,8)});
  textBlock(ctx,mon(Y.topMonth.month)+' — '+fmt(Y.topMonth.count),72,1240,34,'600','rgba(255,255,255,.8)',W-144,1.2,ease(a));head(ctx,'volume',ease(a*1.2-0.3),1400);},
 rhythm(ctx,a){const cx=W/2,cy=760,R0=150,R1=380;const max=Math.max(...Y.hours,1);Y.hours.forEach((v,h)=>{const ang=-Math.PI/2+h/24*Math.PI*2;const len=(R1-R0)*(v/max)*ease(a*1.3-h*0.01);ctx.save();ctx.strokeStyle=h===Y.peakHour?'#fff':'rgba(255,255,255,.45)';ctx.lineWidth=26;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(cx+Math.cos(ang)*R0,cy+Math.sin(ang)*R0);ctx.lineTo(cx+Math.cos(ang)*(R0+Math.max(4,len)),cy+Math.sin(ang)*(R0+Math.max(4,len)));ctx.stroke();ctx.restore()});
  ctx.save();ctx.textAlign='center';ctx.fillStyle='#fff';ctx.font='900 110px '+FONT;ctx.globalAlpha=ease(a);ctx.fillText(Y.peakHour+':00',cx,cy+38);ctx.restore();head(ctx,'rhythm',ease(a*1.2-0.3),1300);},
 agents(ctx,a){const m=Y.months;const max=Math.max(...m.map(x=>x.count),1);const bw=(W-144)/Math.max(1,m.length);m.forEach((x,i)=>{let y=1000;const k=ease(a*1.4-i*0.03);Object.entries(x.byAgent).forEach(([ag,v])=>{const h=520*(v/max)*k;y-=h;ctx.fillStyle=AG[ag]||'#888';rr(ctx,72+i*bw+4,y,bw-8,h,4)})});
  Y.agents.slice(0,4).forEach((ag,i)=>{ctx.save();ctx.globalAlpha=ease(a);ctx.fillStyle=AG[ag.id]||'#888';rr(ctx,72+i*240,1060,28,28,6);ctx.fillStyle='rgba(255,255,255,.85)';ctx.font='500 30px '+FONT;ctx.fillText(ag.label,112+i*240,1086);ctx.restore()});head(ctx,'agents',ease(a*1.2-0.3),1260);},
 tasks(ctx,a){hbars(ctx,Y.categories.slice(0,6).map(c=>({label:cat(c.id),v:c.share,c:CAT[c.id]||'#888',right:pct(c.share)})),72,300,W-144,a);head(ctx,'tasks',ease(a*1.2-0.3),1000+ 0);},
 autonomy(ctx,a){const m=Y.autonomy.months;if(m.length>1){const max=Math.max(...m.map(x=>x.stepsPerMessage),1);const x0=72,x1=W-72,y0=900,y1=420;const pts=m.map((x,i)=>[x0+(x1-x0)*i/(m.length-1),y0-(y0-y1)*x.stepsPerMessage/max]);const k=ease(a*1.2);const n=Math.max(2,Math.ceil(pts.length*k));
  ctx.save();ctx.strokeStyle='#fff';ctx.lineWidth=10;ctx.lineJoin='round';ctx.beginPath();pts.slice(0,n).forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.stroke();ctx.fillStyle='#fff';const lp=pts[n-1];ctx.beginPath();ctx.arc(lp[0],lp[1],18,0,7);ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.6)';ctx.font='500 28px '+FONT;ctx.fillText(mon(m[0].month),x0,y0+50);ctx.textAlign='right';ctx.fillText(mon(m[m.length-1].month),x1,y0+50);ctx.restore()}
  if(Y.autonomy.growth>0){ctx.save();ctx.globalAlpha=ease(a);ctx.fillStyle='#fff';ctx.font='900 180px '+FONT;ctx.fillText('×'+Y.autonomy.growth.toFixed(1),72,1180);ctx.restore()}head(ctx,'autonomy',ease(a*1.2-0.3),1320);},
 models(ctx,a){const ms=Y.models.slice(0,5);hbars(ctx,ms.map((x,i)=>({label:x.name,v:x.count,c:['#fff','#c7d2fe','#a5b4fc','#818cf8','#6366f1'][i],right:fmt(x.count)})),72,320,W-144,a);head(ctx,'models',ease(a*1.2-0.3),1000);},
 corrections(ctx,a){bigNum(ctx,Y.corrections,72,640,230,a);textBlock(ctx,T('times you said “no, not like that”','раз вы сказали «нет, не так»'),76,730,44,'500','rgba(255,255,255,.75)',W-144,1.2,ease(a));
  ctx.save();ctx.globalAlpha=ease(a*1.3-0.3);ctx.fillStyle='rgba(255,255,255,.12)';rr(ctx,72,860,W-144,40,12);ctx.fillStyle='#fb7185';rr(ctx,72,860,(W-144)*Math.min(1,Y.correctionRate*4)*ease(a),40,12);ctx.fillStyle='rgba(255,255,255,.8)';ctx.font='500 32px '+FONT;ctx.fillText(pct(Y.correctionRate)+T(' of all messages',' всех сообщений'),72,960);ctx.restore();head(ctx,'corrections',ease(a*1.2-0.3),1180);},
 archetype(ctx,a){textBlock(ctx,T('Your archetype','Ваш архетип'),72,560,40,'500','rgba(255,255,255,.7)',W-144,1.2,ease(a));const y=textBlock(ctx,S.archetype,72,700,120,'900','#fff',W-144,1.05,ease(a*1.3-0.1));textBlock(ctx,S.archetypeLine||text('archetype').sub,72,y+40,44,'400','rgba(255,255,255,.8)',W-144,1.3,ease(a*1.3-0.4));},
 outro(ctx,a){ctx.save();ctx.globalAlpha=ease(a);ctx.fillStyle='#fff';ctx.font='900 150px '+FONT;ctx.fillText('hodman',72,820);ctx.fillStyle='rgba(255,255,255,.6)';ctx.font='400 150px '+FONT;ctx.fillText('retro',72,980);ctx.restore();head(ctx,'outro',ease(a*1.2-0.3),1160);
  textBlock(ctx,'npx hodman-retro',72,1500,52,'700','#fff',W-144,1.2,ease(a*1.2-0.5));}
};

function render(ctx,id,a,t,caption,capA){hideSub=!!caption;ctx.clearRect(0,0,W,H);bg(ctx,slideIds.indexOf(id),t);(draw[id]||draw.intro)(ctx,a);
 if(caption){ctx.save();ctx.globalAlpha=capA;ctx.font='800 52px '+FONT;const lines=wrap(ctx,caption,W-200);const bh=lines.length*66+48;ctx.fillStyle='rgba(255,255,255,.95)';rr(ctx,72,H-320-bh,W-144,bh,24);ctx.fillStyle='#0b0b0b';lines.forEach((l,i)=>ctx.fillText(l,100,H-320-bh+78+i*66));ctx.restore()}
 brand(ctx)}

// --- UI
const box=document.createElement('section');box.id='yir';
box.innerHTML='<div class="wrap"><div class="player"><div><div class="stage"><canvas width="'+W+'" height="'+H+'"></canvas></div><div class="dots"></div><div class="controls"><button class="btn" data-a="prev">←</button><button class="btn" data-a="play">▶ '+T('Play','Смотреть')+'</button><button class="btn" data-a="next">→</button></div></div>'+
 '<div class="yir-side"><div class="num">'+T('Year in Review','Итоги года')+' · '+(Y.from||'')+' — '+(Y.to||'')+'</div><h2>'+esc(S.archetype)+'</h2><p class="sub">'+esc(S.archetypeLine||'')+'</p>'+
 '<div class="controls" style="justify-content:flex-start"><button class="btn on" data-a="video">'+T('Download Instagram video','Скачать видео для Instagram')+'</button><button class="btn" data-a="png">'+T('Download this slide','Скачать этот слайд')+'</button></div>'+
 '<p class="muted" style="font-size:13px;margin-top:12px" id="yir-status">'+T('Story and video edit by ','Сценарий и монтаж: ')+esc(S.author)+'. '+T('Only aggregates — no messages or project names.','Только агрегаты — без сообщений и названий проектов.')+'</p></div></div></div>';
slot.appendChild(box);
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
const canvas=box.querySelector('canvas');const ctx=canvas.getContext('2d');
const dots=box.querySelector('.dots');slideIds.forEach((_,i)=>{const d=document.createElement('i');d.onclick=()=>go(i);dots.appendChild(d)});
let idx=0,anim=0,playing=false,timer=null;
function go(i){idx=(i+slideIds.length)%slideIds.length;[...dots.children].forEach((d,j)=>d.classList.toggle('on',j===idx));const start=performance.now();cancelAnimationFrame(anim);
 const step=now=>{const a=Math.min(1,(now-start)/1100);render(ctx,slideIds[idx],a,now/1000);if(a<1)anim=requestAnimationFrame(step)};anim=requestAnimationFrame(step)}
function play(on){playing=on;box.querySelector('[data-a=play]').textContent=on?'❚❚':'▶ '+T('Play','Смотреть');clearInterval(timer);if(on)timer=setInterval(()=>go(idx+1),3200)}
box.addEventListener('click',e=>{const a=e.target.dataset&&e.target.dataset.a;if(!a)return;if(a==='prev')go(idx-1);if(a==='next')go(idx+1);if(a==='play')play(!playing);if(a==='png')downloadPng();if(a==='video')downloadVideo()});
go(0);

function downloadPng(){const a=document.createElement('a');a.download='hodman-retro-'+slideIds[idx]+'.png';a.href=canvas.toDataURL('image/png');a.click()}

// --- Video: storyboard scenes from the story, crossfade between scenes, recorded from the canvas.
function scenes(){return (S.video&&S.video.scenes&&S.video.scenes.length?S.video.scenes:slideIds.map(id=>({slide:id,seconds:3,caption:''})))}
function pickMime(){const c=['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4;codecs=avc1.42E01E','video/mp4','video/webm;codecs=vp9','video/webm'];for(const m of c){if(window.MediaRecorder&&MediaRecorder.isTypeSupported(m))return m}return ''}
function recordVideo(onProgress){return new Promise((resolve,reject)=>{const vc=document.createElement('canvas');vc.width=W;vc.height=H;const vctx=vc.getContext('2d');const mime=pickMime();if(!mime)return reject(new Error('MediaRecorder is not supported in this browser'));
 const stream=vc.captureStream(30);const rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:8e6});const chunks=[];rec.ondataavailable=e=>e.data.size&&chunks.push(e.data);rec.onstop=()=>resolve({blob:new Blob(chunks,{type:mime.split(';')[0]}),mime});
 const sc=scenes();const total=sc.reduce((s,x)=>s+x.seconds,0)+0.6;const start=performance.now();rec.start(250);
 const tick=()=>{const t=(performance.now()-start)/1000;if(t>=total){rec.stop();return}let acc=0,i=0;while(i<sc.length-1&&t>=acc+sc[i].seconds){acc+=sc[i].seconds;i++}const s=sc[i];const local=(t-acc)/s.seconds;
  render(vctx,s.slide,Math.min(1,(t-acc)/0.9),t,s.caption,ease((t-acc-0.5)/0.4));
  const fadeIn=Math.min(1,(t-acc)/0.25);if(fadeIn<1){vctx.fillStyle='rgba(0,0,0,'+(1-fadeIn)+')';vctx.fillRect(0,0,W,H)}
  onProgress&&onProgress(Math.min(1,t/total));if(local<=1)requestAnimationFrame(tick);else requestAnimationFrame(tick)};requestAnimationFrame(tick)})}
const status=box.querySelector('#yir-status');const original=status.innerHTML;
function downloadVideo(){status.textContent=T('Recording… keep this tab open','Записываю… не закрывайте вкладку');recordVideo(p=>status.textContent=T('Recording… ','Записываю… ')+Math.round(p*100)+'%').then(({blob,mime})=>{const a=document.createElement('a');a.download='hodman-retro-'+(year||'year')+(mime.includes('mp4')?'.mp4':'.webm');a.href=URL.createObjectURL(blob);a.click();status.innerHTML=original}).catch(e=>{status.textContent=e.message})}
// Used by the CLI to export the video headlessly.
window.__hodmanRetroVideo=()=>recordVideo().then(({blob,mime})=>new Promise(r=>{const fr=new FileReader();fr.onload=()=>r({mime,data:String(fr.result).split(',')[1]});fr.readAsDataURL(blob)}));
})();
`;
