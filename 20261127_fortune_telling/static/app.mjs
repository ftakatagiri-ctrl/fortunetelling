import { cookingPoint, dailyRecommendation, dateText, expireDailyResults, validate } from './fortune.mjs';

const form = document.querySelector('#fortune');
const input = { birth: document.querySelector('#birth'), target: document.querySelector('#target') };
const submit = document.querySelector('#submit');
const result = document.querySelector('#result');
const status = document.querySelector('#status');
const source = document.querySelector('#source');
const credit = document.querySelector('#credit');
let storage;
let busy = false;
let shownDay;
try { storage = window.localStorage; } catch { /* Keep using the app in memory. */ }
input.target.value = dateText(new Date());
expireDailyResults(storage);

function clearExpiredDisplay() {
  expireDailyResults(storage);
  if (shownDay && shownDay !== dateText(new Date())) {
    result.hidden = true;
    status.textContent = '日付が変わりました。もう一度占ってください。';
    if (input.target.value === shownDay) input.target.value = dateText(new Date());
    shownDay = undefined;
  }
}

async function getCandidates(category) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const url = '/api/recipes?' + new URLSearchParams({ category });
    const response = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (!response.ok) return [];
    const data = await response.json();
    return Array.isArray(data.candidates) ? data.candidates : [];
  } finally {
    clearTimeout(timer);
  }
}

function showResult(recommendation, target) {
  const { fortune, meal, reused, saved } = recommendation;
  document.querySelector('#result-date').textContent = target + ' のおすすめ';
  document.querySelector('#rank').textContent = fortune.rank;
  document.querySelector('#meal').textContent = meal.title;
  document.querySelector('#commentary').textContent = fortune.commentary;
  document.querySelector('#hint').textContent = fortune.hint;
  document.querySelector('#point').textContent = cookingPoint(fortune, meal);
  const sourceInfo = document.querySelector('#source-info');
  sourceInfo.textContent = meal.url ? '出典：楽天レシピ' : '';
  sourceInfo.hidden = !meal.url;
  source.hidden = !meal.url;
  credit.hidden = !meal.url;
  if (meal.url) source.href = meal.url;
  else source.removeAttribute('href');
  status.textContent = saved
    ? (reused ? '当日のおすすめを再表示しました。' : '当日のおすすめを保存しました。')
    : 'この画面を開いている間は同じ料理を表示します。画面を閉じると変わる場合があります。';
  shownDay = dateText(new Date());
  result.hidden = false;
  result.focus();
}

form.addEventListener('input', event => {
  if (event.target !== input.birth && event.target !== input.target) return;
  event.target.removeAttribute('aria-invalid');
  document.querySelector('#' + event.target.id + '-error').textContent = '';
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  clearExpiredDisplay();
  for (const [key, field] of Object.entries(input)) {
    field.removeAttribute('aria-invalid');
    document.querySelector('#' + key + '-error').textContent = '';
  }
  const birth = input.birth.value;
  const target = input.target.value;
  const error = validate(birth, target, new Date());
  if (error) {
    result.hidden = true;
    status.textContent = '';
    input[error.field].setAttribute('aria-invalid', 'true');
    document.querySelector('#' + error.field + '-error').textContent = error.message;
    input[error.field].focus();
    return;
  }
  busy = true;
  submit.disabled = input.birth.disabled = input.target.disabled = true;
  result.hidden = true;
  status.textContent = 'おすすめの料理を探しています…';
  try {
    const get = () => dailyRecommendation({ birth, target, storage, getCandidates });
    const recommendation = navigator.locks ? await navigator.locks.request('hoshi-gohan-daily', get) : await get();
    showResult(recommendation, target);
  } catch {
    status.textContent = '結果を表示できませんでした。もう一度お試しください。';
  } finally {
    busy = false;
    submit.disabled = input.birth.disabled = input.target.disabled = false;
  }
});

if (globalThis.crypto?.subtle) submit.disabled = false;
else status.textContent = 'このページをHTTPSまたはローカルの127.0.0.1で開いてください。';
window.addEventListener('focus', clearExpiredDisplay);
setInterval(clearExpiredDisplay, 15_000);
