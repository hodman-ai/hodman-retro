import type { Review } from './review.js';
import type { recordCanvas } from './record-client.js';

/** Serialized by renderReport. Keep browser code self-contained and use only the review inputs. */
export function mountReview(r: Review, record: typeof recordCanvas) {
  const { ru, points } = r;
  const t = (en: string, ruText: string) => ru ? ruText : en;
  const format = new Intl.NumberFormat(ru ? 'ru-RU' : 'en-US');
  const box = document.getElementById('review')!;
  const last = points.at(-1)!;
  const question = t('Would my AI agents work for me again?', 'Мои ИИ-агенты продлили бы со мной контракт?');
  const praise = t('Praise', 'Похвала'), edits = t('Corrections', 'Поправки');
  const play = t('Play', 'Смотреть'), replay = t('Replay', 'Ещё раз');
  box.innerHTML = `<div class="wrap review-layout">
    <div class="review-intro"><div class="num">${t('Reverse review', 'Отзыв агентов')} · 9:16 · ${t('10 sec', '10 сек')}</div>
    <h2>${t('Your turn to get a performance review', 'Теперь агенты оценивают вас')}</h2>
    <p class="sub">${t('We counted messages with praise and corrections, month by month. The numbers are yours. The verdict is a joke.', 'Мы посчитали сообщения с похвалой и поправками по месяцам. Цифры ваши, а вердикт шуточный.')}</p></div>
    <canvas width="1080" height="1920" role="img"></canvas>
    <div class="review-actions">
    <div class="row"><button class="btn" id="review-play"></button>
    <button class="btn on" id="review-share" aria-expanded="false" aria-controls="review-files">${t('Share review', 'Поделиться отзывом')}</button></div>
    <div class="card" id="review-files" hidden>
    <div class="row"><button class="btn" id="review-png">${t('Save PNG', 'Сохранить PNG')}</button>
    <button class="btn" id="review-video">${t('Prepare video', 'Подготовить видео')}</button></div>
    <div id="review-progress" role="status"></div></div>
    <div class="note">${t('Only the card or clip is shared. No chat text, project names or report file.', 'В публикацию попадёт только карточка или ролик. Без переписок, названий проектов и самого отчёта.')}</div>
    </div></div>`;
  const canvas = box.querySelector('canvas')!;
  canvas.setAttribute('aria-label', `${question} ${praise}: ${last.praise}. ${edits}: ${last.corrections}. ${r.stamp}. ${r.closing}`);
  const ctx = canvas.getContext('2d')!;
  const button = (id: string) => box.querySelector<HTMLButtonElement>('#review-' + id)!;
  const duration = 10;
  const clamp = (n: number) => Math.max(0, Math.min(1, n));
  const peak = Math.max(1, last.praise, last.corrections);
  const ink = '#22212a', paper = '#faf6eb', lime = '#cbfa72', green = '#008363', red = '#e44b2d';
  const font = 'Arial, sans-serif';
  const mono = 'Menlo, Consolas, monospace';

  function draw(c: CanvasRenderingContext2D, time: number) {
    // Each stop is a real cumulative monthly total. Never infer the date of a mid-month change.
    const end = points.length;
    const a = r.first + 1, b = r.second + 1;
    const position = a * clamp((time - 0.6) / 2.3) + (b - a) * clamp((time - 4) / 0.7) + (end - b) * clamp((time - 6) / 1.2);
    const index = Math.floor(position), fraction = position - index;
    const value = (i: number, k: 'praise' | 'corrections') => points[i - 1]?.[k] ?? 0;
    const current = (k: 'praise' | 'corrections') => value(index, k) * (1 - fraction) + value(index + 1, k) * fraction;
    const final = time >= 7.2;
    const text = (s: string, x: number, y: number, size: number, color: string, max = 925, family = font, weight = 700) => {
      c.fillStyle = color;
      c.font = `${weight} ${size}px ${family}`;
      c.fillText(s, x, y, max);
    };
    const bg = c.createRadialGradient(935, 90, 0, 935, 90, 1470);
    bg.addColorStop(0, '#4b3578'); bg.addColorStop(1, '#1b1926');
    c.fillStyle = bg; c.fillRect(0, 0, 1080, 1920);
    text('hodman retro', 76, 115, 47, paper);
    c.textAlign = 'right';
    text(t('A MOCK REVIEW', 'ШУТОЧНЫЙ ОТЗЫВ'), 1004, 115, 31, '#d8c1ff', 480, mono);
    c.textAlign = 'left';
    const title = ru ? ['Мои ИИ-агенты', 'продлили бы со мной', 'контракт?'] : ['Would my AI agents', 'work for me again?'];
    title.forEach((s, i) => text(s, 72, 450 - (title.length - i - 1) * 94, ru ? 89 : 98, paper));
    c.fillStyle = paper;
    c.fillRect(70, 535, 940, 950);
    for (let x = 70; x < 1010; x += 20) {
      c.beginPath(); c.moveTo(x, 1484); c.lineTo(x + 10, 1495); c.lineTo(x + 20, 1484); c.fill();
    }
    text(t('FROM: YOUR AI TEAM', 'ОТ: КОМАНДЫ ИИ'), 122, 626, 34, '#615d6c', 490, mono);
    c.textAlign = 'right';
    text(points[Math.max(0, Math.ceil(position) - 1)].label.toUpperCase(), 952, 626, 34, ink, 330, mono);
    c.textAlign = 'left';
    const x = (i: number) => 125 + 826 * i / end;
    const y = (n: number) => 1160 - 229 * n / peak;
    c.fillStyle = '#dedbd4';
    for (const offset of [0, 0.5, 1]) c.fillRect(125, y(offset * peak), 826, 3);
    for (const k of ['praise', 'corrections'] as const) {
      const left = k === 'praise' ? 123 : 560, color = k === 'praise' ? green : red;
      text(k === 'praise' ? praise : edits, left, 737, 44, color);
      text(format.format(Math.round(current(k))), left - 5, 871, 137, ink, 390);
      c.strokeStyle = color; c.lineWidth = 11; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(x(0), y(0));
      for (let i = 1; i <= index; i++) c.lineTo(x(i), y(value(i, k)));
      c.lineTo(x(position), y(current(k))); c.stroke();
      c.fillStyle = color; c.beginPath(); c.arc(x(position), y(current(k)), 14, 0, 2 * Math.PI); c.fill();
    }
    const caption = final ? r.closing : time >= 4.7 ? r.turn : time >= 2.9 ? r.middle : r.opening;
    const lines: string[] = [];
    c.font = '700 50px ' + font;
    for (const word of caption.split(' ')) {
      const next = (lines.at(-1) || '') + ' ' + word;
      if (!lines.length || c.measureText(next).width > 835) lines.push(word);
      else lines[lines.length - 1] = next;
    }
    lines.forEach((line, i) => text(line, 122, 1256 + i * 55, 50, ink, 835));
    text(t('Cumulative messages · AI labels', 'Сообщения нарастающим итогом · разметка ИИ'), 122, 1430, 30, '#66616b', 832, mono, 400);
    if (final) {
      const f = clamp((time - 7.2) / 0.32);
      const scale = 0.91 + 0.7 * (1 - f) ** 3 - 0.05 * Math.sin(Math.PI * f);
      c.save(); c.translate(549, 1045); c.rotate(-0.12); c.scale(scale, scale); c.globalAlpha = f;
      c.fillStyle = lime; c.fillRect(-353, -80, 706, 160);
      c.strokeStyle = ink; c.lineWidth = 6; c.strokeRect(-345, -72, 690, 144);
      c.lineWidth = 3; c.strokeRect(-332, -59, 664, 118);
      c.textAlign = 'center'; text(r.stamp, 0, 21, 58, ink, 625); c.restore();
      c.globalAlpha = clamp((time - 7.5) / 0.3);
      text(t('Would yours stay?', 'А твои бы тебя оставили?'), 75, 1630, 62, paper);
      text('npx hodman-retro', 75, 1729, 54, lime, 900, mono); c.globalAlpha = 1;
    }
    c.fillStyle = lime; c.fillRect(0, 0, 1080 * clamp(time / duration), 9);
  }

  const toggle = button('play');
  let elapsed = 0, frame = 0, started = false;
  function pause() {
    cancelAnimationFrame(frame); frame = 0;
    toggle.textContent = elapsed >= duration ? '↻ ' + replay : '▶ ' + (elapsed ? t('Resume', 'Продолжить') : play);
  }
  function start() {
    started = true;
    if (elapsed >= duration) elapsed = 0;
    const origin = performance.now() - elapsed * 1000;
    toggle.textContent = 'Ⅱ ' + t('Pause', 'Пауза');
    function tick(now: number) {
      elapsed = Math.max(0, (now - origin) / 1000);
      draw(ctx, elapsed);
      if (elapsed < duration) frame = requestAnimationFrame(tick);
      else pause();
    }
    frame = requestAnimationFrame(tick);
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  elapsed = reduced ? duration : 0;
  draw(ctx, elapsed); pause();
  toggle.onclick = () => frame ? pause() : start();
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio >= 0.6 && !reduced && !started) start();
      if (!entry.isIntersecting && frame) pause();
    }, { threshold: [0, 0.6] }).observe(canvas);
  }

  const panel = document.getElementById('review-files')!;
  const progress = document.getElementById('review-progress')!;
  const share = button('share');
  const png = button('png'), video = button('video');
  function save(file: File) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  // Enable the native sheet only on a fresh click, after encoding, to retain user activation.
  function ready(btn: HTMLButtonElement, blob: Blob, ext: string) {
    const file = new File([blob], 'hodman-retro-review.' + ext, { type: blob.type });
    btn.disabled = false;
    btn.onclick = () => save(file);
    if (!navigator.share || !navigator.canShare?.({ files: [file] })) return;
    const send = document.createElement('button');
    send.className = 'btn on';
    send.textContent = ext === 'png' ? t('Share PNG', 'Отправить PNG') : t('Share video', 'Отправить видео');
    send.onclick = async () => {
      try { await navigator.share({ files: [file], title: question }); }
      catch (error) {
        if ((error as Error).name !== 'AbortError') progress.textContent = t('Please save the file and share it manually.', 'Сохраните файл и отправьте его вручную.');
      }
    };
    btn.after(send);
  }
  share.onclick = () => {
    panel.hidden = !panel.hidden;
    share.setAttribute('aria-expanded', String(!panel.hidden));
    if (panel.hidden) return;
    if (panel.getBoundingClientRect().bottom > innerHeight) panel.scrollIntoView({ block: 'nearest', behavior: reduced ? 'instant' : 'smooth' });
    if (png.onclick || png.disabled) return;
    png.disabled = true;
    const still = document.createElement('canvas');
    still.width = canvas.width; still.height = canvas.height;
    draw(still.getContext('2d')!, duration);
    still.toBlob(blob => {
      if (blob) ready(png, blob, 'png');
      else { png.disabled = false; progress.textContent = t('Cannot save PNG.', 'Не удалось сохранить PNG.'); }
    });
  };
  video.onclick = async () => {
    video.disabled = true;
    let percent = -1;
    try {
      const { blob, mime } = await record(duration, draw, p => {
        if (percent === Math.floor(p * 100)) return;
        percent = Math.floor(p * 100);
        progress.textContent = t('Keep this tab open · ', 'Не закрывайте вкладку · ') + percent + '%';
      });
      ready(video, blob, mime.includes('mp4') ? 'mp4' : 'webm');
      video.textContent = t('Save video', 'Сохранить видео');
      progress.textContent = t('Video ready.', 'Видео готово.');
    } catch {
      video.disabled = false;
      progress.textContent = t('Recording failed. Try Chrome or save the PNG.', 'Запись не удалась. Откройте отчёт в Chrome или сохраните PNG.');
    }
  };
}
