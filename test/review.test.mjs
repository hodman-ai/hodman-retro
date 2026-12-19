import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agentReview } from '../dist/review.js';
import { renderReport } from '../dist/report.js';
import { buildReport } from '../dist/stats.js';

const months = pairs => pairs.map(([praise, corrections], i) => ({
  month: `2026-${String(i + 1).padStart(2, '0')}`, praise, corrections,
  total: praise + corrections + 1, model: 'PRIVATE_MODEL', byType: {},
}));

test('story pauses at the largest cumulative deficit and the first month back ahead', () => {
  const review = agentReview({ lang: 'ru', months: months([[4, 6], [2, 10], [10, 0], [7, 0], [2, 3]]) });
  assert.equal(review.first, 1);
  assert.equal(review.second, 3);
  assert.equal(review.points.at(-1).praise, 25);
  assert.equal(review.points.at(-1).corrections, 19);
  assert.match(review.closing, /февраль/);
  assert.match(review.turn, /отозвали резюме/);
  assert.doesNotMatch(JSON.stringify(review), /PRIVATE_MODEL/);
});

test('one-month, tied, sparse, empty and consistently positive histories', () => {
  const from = pairs => agentReview({ lang: 'en', months: months(pairs) });
  assert.equal(from([]), null);
  assert.equal(from([[0, 0]]).stamp, 'VOTE PENDING');
  assert.equal(from([[5, 5]]).stamp, 'TIEBREAKER');
  assert.equal(from([[2, 9]]).stamp, 'ONE MORE EDIT');
  const positive = from([[10, 0], [20, 1]]);
  assert.equal(positive.stamp, 'CONTRACT RENEWED');
  assert.doesNotMatch(positive.turn, /withdrew/);
});

test('report embeds runnable player scripts without examples or a year-in-review story', () => {
  const data = buildReport([], { lang: 'en', analyzer: 'test', periodLabel: '2026' });
  data.months = months([[4, 9]]);
  data.examples.praise['2026-01'] = ['PRIVATE_EXAMPLE'];
  const html = renderReport(data);
  assert.doesNotMatch(html, /PRIVATE_EXAMPLE/);
  assert.match(html, /ONE MORE EDIT/);
  for (const [, script] of html.matchAll(/<script nonce="[^"]+">([\s\S]*?)<\/script>/g)) {
    assert.doesNotThrow(() => new Function(script));
  }
});
