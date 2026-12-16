import { access, api, ApiError, bytes, fillKeyFields, keys, readKeyFields, upload } from './common.js';

const form = document.getElementById('new-run');
const errorBox = document.getElementById('error');
const submit = document.getElementById('submit');
const accessField = document.getElementById('access-field');

/** Kept between attempts, so a rejected key does not mean uploading the files again. */
let runId = null;
const uploaded = { apk: null, video: null };

const showError = (message) => {
  errorBox.textContent = message;
  errorBox.hidden = !message;
};

const drop = (kind) => form.querySelector(`.drop[data-kind=${kind}]`);

for (const kind of ['apk', 'video']) {
  const input = form.querySelector(`[name=${kind}]`);
  input.addEventListener('change', () => {
    const file = input.files[0];
    drop(kind).querySelector('.drop-file').textContent = file ? `${file.name} · ${bytes(file.size)}` : '';
    drop(kind).classList.toggle('chosen', Boolean(file));
    uploaded[kind] = null;
  });
}

const progress = (kind, fraction) => {
  drop(kind).querySelector('.bar span').style.width = `${Math.round(fraction * 100)}%`;
  drop(kind).classList.toggle('uploading', fraction < 1);
};

const init = async () => {
  const config = await api('/api/config');
  accessField.hidden = !config.accessRequired;
  form.access.value = access.get();
  const size = (mb) => (mb >= 1024 ? `${Math.round(mb / 1024)} GB` : `${mb} MB`);
  document.getElementById('limits').textContent = `Up to ${size(config.maxApkMb)} for the APK and ${size(config.maxVideoMb)} for the video. Runs and their files are deleted after ${config.retentionHours} hours.`;
  fillKeyFields(form, keys.load());
  form.remember.checked = keys.remembered();
};

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  showError('');
  const apk = form.apk.files[0];
  const video = form.video.files[0];
  const given = readKeyFields(form);
  if (!form.game.value.trim()) return showError('Name the game.');
  if (!apk || !video) return showError('Choose the APK and the gameplay video.');
  if (!given.anthropic) return showError('Add your Anthropic key: Claude writes the game.');
  if (!form.owner.checked) return showError("Confirm you own the game or have the owner's permission.");
  if (!accessField.hidden) access.set(form.access.value.trim());

  submit.disabled = true;
  try {
    if (!runId) {
      submit.textContent = 'Creating the run…';
      runId = (await api('/api/runs', { method: 'POST', body: { game: form.game.value } })).id;
      uploaded.apk = uploaded.video = null;
    }
    for (const [kind, file] of [['apk', apk], ['video', video]]) {
      if (uploaded[kind] === file) continue;
      submit.textContent = `Uploading the ${kind === 'apk' ? 'APK' : 'video'}…`;
      await upload(`/api/runs/${runId}/files/${kind}`, file, (fraction) => progress(kind, fraction));
      progress(kind, 1);
      uploaded[kind] = file;
    }
    submit.textContent = 'Checking your keys…';
    await api(`/api/runs/${runId}/start`, { method: 'POST', body: { keys: given, ownerConfirmed: true } });
    keys.save(given, form.remember.checked);
    location.href = `/r/${runId}`;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) accessField.hidden = false;
    if (error instanceof ApiError && error.status === 404) runId = null;
    showError(error.message);
    submit.disabled = false;
    submit.textContent = 'Generate the playable';
  }
});

init().catch((error) => showError(error.message));
