const API = 'https://api.github.com';
const TIMEOUT_MS = 20000;
const CONFLICTS = [409, 422];
const ERRORS = {
  401: 'The access token was rejected.',
  403: 'The token has no access to this repository.',
  404: 'Repository not found, or the token can’t see it.',
  409: 'The repository changed during sync. Try again.',
  422: 'GitHub rejected the update. Try again.',
};

let lastWrite = Promise.resolve();

export const isConflict = (error) => CONFLICTS.includes(error.status);

export async function readFile(repo, path) {
  const file = await request(repo, `contents/${path}`);
  if (!file) return null;
  const { content } = file.encoding === 'none' ? await request(repo, `git/blobs/${file.sha}`) : file;
  return { text: decodeBase64(content), sha: file.sha };
}

export function writeFile(repo, path, text, sha) {
  const body = JSON.stringify({ message: `Update ${path} from Logger`, content: encodeBase64(text), sha });
  const write = lastWrite.then(() => request(repo, `contents/${path}`, { method: 'PUT', body }));
  lastWrite = write.catch(() => {});
  return write;
}

async function request({ owner, repo, token }, endpoint, options = {}) {
  const response = await fetch(`${API}/repos/${owner}/${repo}/${endpoint}`, {
    ...options,
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}` },
  }).catch(() => { throw new Error('Can’t reach GitHub. Check your connection.'); });
  if (response.status === 404 && !options.method) return null;
  if (!response.ok) throw gitHubError(response.status);
  return response.json();
}

function gitHubError(status) {
  return Object.assign(new Error(ERRORS[status] ?? `GitHub error ${status}.`), { status });
}

function encodeBase64(text) {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function decodeBase64(base64) {
  const binary = atob(base64.replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
}
