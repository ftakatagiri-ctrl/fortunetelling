import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { calculateFortune, cookingPoint, dailyRecommendation, themes, validate } from '../static/fortune.mjs';

function storageFixture() {
  const data = new Map();
  return {
    data, get length() { return data.size; },
    key: index => [...data.keys()][index] ?? null,
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  };
}

const base = { birth: '1995-04-15', target: '2026-11-27', cryptography: webcrypto };
const day = () => new Date(2026, 10, 27, 18);
const recipe = title => ({ title, url: 'https://recipe.rakuten.co.jp/recipe/123/' });

test('calendar validation and fortune score', () => {
  assert.equal(validate(base.birth, base.target, day()), null);
  assert.equal(validate('2026-02-30', base.target, day()).field, 'birth');
  assert.equal(validate('2026-11-28', base.target, day()).field, 'birth');
  assert.equal(validate('1870-01-01', base.target, day()).field, 'birth');
  assert.equal(validate(base.birth, '2028-01-01', day()).field, 'target');
  assert.equal(calculateFortune(base.birth, base.target).score, 9);
});

test('web result persists, sends only category, and expires at the next local midnight', async () => {
  const storage = storageFixture();
  let now = day();
  const queries = [];
  const options = { ...base, storage, clock: () => now, getCandidates: async category => {
    queries.push(category);
    return [recipe(queries.length === 1 ? '最初の料理' : '次の料理')];
  } };
  assert.equal((await dailyRecommendation(options)).meal.title, '最初の料理');
  assert.equal((await dailyRecommendation(options)).reused, true);
  assert.deepEqual(queries, ['14-129-560']);
  assert.equal(JSON.stringify([...storage.data]).includes(base.birth), false);
  now = new Date(2026, 10, 28, 0);
  assert.equal((await dailyRecommendation(options)).meal.title, '次の料理');
  assert.equal(queries.length, 2);
  assert.ok([...storage.data.values()].every(value => JSON.parse(value).day === '2026-11-28'));
});

test('fallback remains fixed even after connectivity returns', async () => {
  const options = { ...base, storage: storageFixture(), clock: day, getCandidates: async () => {
    throw new Error('offline');
  } };
  const first = await dailyRecommendation(options);
  assert.equal(first.meal.url, null);
  options.getCandidates = async () => assert.fail('same-day result should skip the network');
  assert.deepEqual((await dailyRecommendation(options)).meal, first.meal);
});

test('in-memory fallback works when browser storage is blocked', async () => {
  const options = { ...base, clock: day, getCandidates: async () => [recipe('一時保存')] };
  const first = await dailyRecommendation(options);
  assert.equal(first.saved, false);
  assert.equal((await dailyRecommendation(options)).reused, true);
});

test('every rank has texts and every built-in dish has its own cooking point', () => {
  for (const fortune of themes) {
    assert.ok(fortune.commentary && fortune.hint && fortune.point);
    for (const [title, point] of Object.entries(fortune.local)) {
      assert.equal(cookingPoint(fortune, { title, url: null }), point);
    }
    assert.equal(cookingPoint(fortune, recipe('外部の料理')), fortune.point);
  }
});
