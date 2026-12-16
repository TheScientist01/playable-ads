const ACCESS = 'studio.access';
const KEYS = 'studio.keys';

export const access = {
  get: () => localStorage.getItem(ACCESS) ?? '',
  set: (code) => (code ? localStorage.setItem(ACCESS, code) : localStorage.removeItem(ACCESS)),
};

/** Keys stay in this browser: this tab only, or this device when the user asks to remember them. */
export const keys = {
  load: () => JSON.parse(sessionStorage.getItem(KEYS) ?? localStorage.getItem(KEYS) ?? 'null'),
  save: (value, remember) => {
    sessionStorage.setItem(KEYS, JSON.stringify(value));
    if (remember) localStorage.setItem(KEYS, JSON.stringify(value));
    else localStorage.removeItem(KEYS);
  },
  remembered: () => localStorage.getItem(KEYS) !== null,
  forget: () => {
    sessionStorage.removeItem(KEYS);
    localStorage.removeItem(KEYS);
  },
};

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const api = async (path, { method = 'GET', body } = {}) => {
  const response = await fetch(path, {
    method,
    headers: { 'x-access-code': access.get(), ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, data.error ?? `The server answered ${response.status}.`);
  return data;
};

/** A raw PUT with upload progress (fetch cannot report it). */
export const upload = (path, file, onProgress) =>
  new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', path);
    request.setRequestHeader('x-access-code', access.get());
    request.setRequestHeader('x-file-name', encodeURIComponent(file.name));
    request.upload.onprogress = (event) => event.lengthComputable && onProgress(event.loaded / event.total);
    request.onload = () => {
      const data = JSON.parse(request.responseText || '{}');
      if (request.status >= 200 && request.status < 300) resolve(data);
      else reject(new ApiError(request.status, data.error ?? `The upload failed (${request.status}).`));
    };
    request.onerror = () => reject(new ApiError(0, 'The upload was interrupted. Check the connection and try again.'));
    request.send(file);
  });

export const bytes = (value) => {
  if (value >= 1e9) return `${(value / 1e9).toFixed(1)} GB`;
  if (value >= 1e6) return `${(value / 1e6).toFixed(0)} MB`;
  return `${Math.max(1, Math.round(value / 1e3))} KB`;
};

export const duration = (seconds) => {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes}m ${seconds % 60}s` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
};

export const element = (tag, attributes = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (name === 'class') node.className = value;
    else if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
    else if (value !== false && value !== undefined) node.setAttribute(name, value === true ? '' : value);
  }
  node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return node;
};

/** Reads the key fields of a form section. */
export const readKeyFields = (root) => ({
  anthropic: root.querySelector('[name=anthropic]').value.trim(),
  openai: root.querySelector('[name=openai]').value.trim(),
  gemini: root.querySelector('[name=gemini]').value.trim(),
});

export const fillKeyFields = (root, value) => {
  if (!value) return;
  for (const name of ['anthropic', 'openai', 'gemini']) root.querySelector(`[name=${name}]`).value = value[name] ?? '';
};
