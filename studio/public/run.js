import { access, api, ApiError, duration, element, fillKeyFields, keys, readKeyFields } from './common.js';

const id = location.pathname.split('/').pop();
const $ = (name) => document.getElementById(name);

const LABEL = {
  uploading: ['Waiting for files', 'The run was created but never started. Start a new one from the home page.'],
  queued: ['Queued', ''],
  running: ['Working', 'This takes a while: the code agent alone can work for an hour. You can close this page and come back.'],
  storyboards: ['Your turn', 'Pick the storyboard to build.'],
  ready: ['Ready', 'Download the playable, or play it below.'],
  failed: ['Failed', ''],
  interrupted: ['Interrupted', ''],
};
const ACTIVE = new Set(['queued', 'running']);
let timer = null;
let current = null;

const showError = (message) => {
  $('error').textContent = message;
  $('error').hidden = !message;
};

/** Keys for a step that calls the models: from this browser, or from the form when there are none. */
const keysForStep = () => {
  const card = $('keys-card');
  const typed = readKeyFields(card);
  const stored = keys.load();
  if (typed.anthropic) {
    keys.save(typed, keys.remembered());
    return typed;
  }
  if (stored?.anthropic) return stored;
  card.hidden = false;
  card.querySelector('[name=anthropic]').focus();
  throw new Error('Add your Anthropic key below, then try again.');
};

const act = async (path, body, button) => {
  showError('');
  const code = $('keys-card').querySelector('[name=access]').value.trim();
  if (code) access.set(code);
  try {
    if (button) button.disabled = true;
    render(await api(path, { method: 'POST', body: { ...body, keys: keysForStep() } }));
    $('keys-card').hidden = true;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 400 || error.status === 401)) $('keys-card').hidden = false;
    showError(error.message);
  } finally {
    if (button) button.disabled = false;
  }
};

const renderSteps = (run) => {
  $('steps').replaceChildren(
    ...run.steps.map((step) =>
      element(
        'li',
        { class: `step ${step.status}` },
        element('span', { class: 'dot' }),
        element('span', { class: 'step-label' }, step.label),
        element('span', { class: 'step-meta' }, step.note ?? '', step.seconds !== undefined && step.status !== 'pending' ? ` ${duration(step.seconds)}` : ''),
      ),
    ),
  );
};

const renderStoryboards = (run) => {
  const show = run.status === 'storyboards' && run.storyboards?.length;
  $('storyboards-card').hidden = !show;
  if (!show) return;
  $('storyboards').replaceChildren(
    ...run.storyboards.map((board, index) => {
      const button = element('button', { type: 'button', class: 'primary' }, 'Build this one');
      button.addEventListener('click', () => act(`/api/runs/${id}/pick`, { pick: index + 1 }, button));
      return element(
        'article',
        { class: 'storyboard' },
        element('h3', {}, `${index + 1}. ${board.title}`),
        element('p', { class: 'why' }, board.why),
        element('p', { class: 'loop' }, element('strong', {}, 'Loop: '), board.loop),
        element(
          'ol',
          { class: 'beats' },
          board.beats.map((beat) => element('li', {}, element('span', { class: 'beat-time' }, `${beat.adSec}s`), element('span', {}, element('strong', {}, beat.title), ` ${beat.viewer}`))),
        ),
        element('p', { class: 'note small' }, `About ${board.adSeconds} seconds long.`),
        button,
      );
    }),
  );
};

const renderResult = (run) => {
  const result = run.status === 'ready' ? run.result : null;
  $('result-card').hidden = !result;
  if (!result) return;
  const playable = Boolean(result.playable);
  $('download').hidden = !playable;
  $('open').hidden = !playable;
  $('preview').parentElement.hidden = !playable;
  if (playable) {
    $('download').href = result.download;
    $('open').href = result.playable;
    if ($('preview').dataset.src !== result.playable) {
      $('preview').dataset.src = result.playable;
      $('preview').src = result.playable;
    }
  }
  $('checks').replaceChildren(...result.checks.map((check) => element('li', { class: check.ok ? 'ok' : 'bad' }, check.name)));
  $('shots').replaceChildren(...result.shots.filter((shot) => shot.endsWith('-end.png')).map((shot) => element('img', { src: shot, alt: shot.split('/').pop().replace('-end.png', ''), loading: 'lazy' })));
  $('cost').textContent = result.costUsd ? `The code agent reported $${result.costUsd.toFixed(2)} of model use on your Anthropic key.` : '';
};

const render = (run) => {
  current = run;
  document.title = `${run.game} · Playable Studio`;
  $('title').textContent = run.game;
  const [label, detail] = LABEL[run.status];
  $('status').textContent = label;
  $('status').className = `pill ${run.status}`;
  $('status-detail').textContent = run.status === 'queued' ? `Number ${run.queuePosition} in line.` : (run.error ?? detail);
  renderSteps(run);
  renderStoryboards(run);
  renderResult(run);
  $('retry').hidden = !(run.status === 'failed' || run.status === 'interrupted');
  clearTimeout(timer);
  if (ACTIVE.has(run.status)) timer = setTimeout(refresh, 3000);
};

const refresh = async () => {
  try {
    render(await api(`/api/runs/${id}`));
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      $('keys-card').hidden = false;
      showError('Enter the access code below, then reload.');
      return;
    }
    showError(error.message);
    if (!(error instanceof ApiError) || error.status >= 500) timer = setTimeout(refresh, 10_000);
  }
};

$('retry').addEventListener('click', () => act(`/api/runs/${id}/retry`, {}, $('retry')));
$('delete').addEventListener('click', async () => {
  if (!confirm('Delete this run, its uploads and the playable? This cannot be undone.')) return;
  try {
    await api(`/api/runs/${id}`, { method: 'DELETE' });
    location.href = '/';
  } catch (error) {
    showError(error.message);
  }
});
$('keys-card').querySelector('[name=access]').value = access.get();
fillKeyFields($('keys-card'), keys.load());
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && current && ACTIVE.has(current.status) && refresh());
refresh();
