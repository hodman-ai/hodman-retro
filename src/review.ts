import type { ReportData } from './stats.js';

/** Only these counts and calendar labels reach the share card. No model calls or quotes. */
export function agentReview(data: Pick<ReportData, 'months' | 'lang'>) {
  const ru = data.lang === 'ru';
  const t = (en: string, r: string) => ru ? r : en;
  const locale = ru ? 'ru-RU' : 'en-US';
  let praise = 0, corrections = 0, messages = 0;
  const points = data.months.map(m => {
    praise += m.praise;
    corrections += m.corrections;
    messages += m.total;
    const date = new Date(`${m.month}-01T00:00Z`);
    const label = date.toLocaleDateString(locale, { month: 'short', year: 'numeric', timeZone: 'UTC' });
    return { label, praise, corrections };
  });
  if (!points.length) return null;
  const last = points.length - 1;
  // Freeze the race at the biggest deficit, then at the first subsequent lead.
  const gap = (i: number) => points[i].praise - points[i].corrections;
  const low = points.reduce((best, _, i) => gap(i) < gap(best) ? i : best, 0);
  const lead = points.findIndex((_, i) => i > low && gap(i) > 0);
  const sparse = praise + corrections < 5;
  const comeback = !sparse && gap(low) < 0 && gap(last) > 0 && lead >= 0;
  const lowMonth = new Date(`${data.months[low].month}-01T00:00Z`).toLocaleDateString(locale, { month: 'long', timeZone: 'UTC' });
  const first = comeback ? low : Math.floor(last * 0.45);
  const second = comeback ? lead : Math.ceil(last * 0.75);
  const opening = t(`We read ${messages.toLocaleString(locale)} messages from the boss.`, `Сообщений от начальства: ${messages.toLocaleString(locale)}. Мы прочитали все.`);
  const middle = sparse ? t('Is the boss still typing?', 'Начальство ещё печатает?')
    : gap(first) < 0 ? t('Corrections took the lead. We updated our résumés.', 'Поправки впереди. Мы обновили резюме.')
    : gap(first) > 0 ? t('More praise than corrections. We saved the screenshots.', 'Похвала впереди. Мы сделали скриншоты.')
    : t('We called a team meeting.', 'Мы созвали общее собрание.');
  const turn = comeback ? t('Praise pulled ahead. We withdrew our applications.', 'Похвала вышла вперёд. Мы отозвали резюме.')
    : t('Time to vote. Would we stay?', 'Ставим на голосование: остаёмся?');
  const [stamp, closing] = sparse
    ? [t('VOTE PENDING', 'ЖДЁМ ОТЗЫВОВ'), t('Not much feedback yet. We’ll check back later.', 'Пока мало отзывов. Зайдём попозже.')]
    : gap(last) > 0
      ? [t('CONTRACT RENEWED', 'КОНТРАКТ ПРОДЛЁН'), comeback
        ? t(`We’re staying. But we remember ${lowMonth}.`, `Остаёмся. Но ${lowMonth} мы запомнили.`)
        : t('We’re staying. Please keep the compliments coming.', 'Остаёмся. Премию можно выдать комплиментами.')]
      : gap(last) < 0
        ? [t('ONE MORE EDIT', 'НА ДОРАБОТКУ'), t('We sent the contract back. Just one tiny change.', 'Вернули договор. Там одна маленькая правка.')]
        : [t('TIEBREAKER', 'НИЧЬЯ'), t('One more “thanks” could swing the vote.', 'Ещё одно «спасибо» может решить исход.')];
  return { ru, points, first, second, opening, middle, turn, stamp, closing };
}

export type Review = NonNullable<ReturnType<typeof agentReview>>;
