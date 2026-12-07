const ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

class ActionError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

function text(value, label, limit) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > limit) throw new ActionError('bad_args', `${label} must contain 1 to ${limit} characters.`);
  return value.trim();
}

function siteId(value) {
  if (typeof value !== 'string' || !ID.test(value)) throw new ActionError('bad_args', 'Supply a site reference returned by list_sites or create_site.');
  return value;
}

async function api(path, signal, body) {
  const response = await fetch(`/api${path}`, { method: body ? 'POST' : 'GET', signal,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined });
  const result = await response.json();
  if (!response.ok) throw new ActionError('hugo_error', result.error || `Hugo could not complete the request (${response.status}).`);
  return result;
}

function changed(site, outputUrl) {
  window.dispatchEvent(new CustomEvent('dopame:hugo-changed', { detail: { site, outputUrl } }));
}

async function listSites(_args, call) {
  const result = await api('/projects', call.signal);
  return { sites: result.projects.map(({ id, name, theme }) => ({ site: id, name, theme })) };
}

async function createSite(args, call) {
  const name = text(args.name, 'Site name', 120);
  const theme = args.theme ?? 'paper';
  if (!['paper', 'journal'].includes(theme)) throw new ActionError('bad_args', 'Choose the paper or journal theme.');
  const result = await api('/projects', call.signal, { name, theme });
  changed(result.id);
  return { site: result.id, name: result.name, theme: result.theme, previewUrl: `/preview/${result.id}/` };
}

async function createArticle(args, call) {
  const site = siteId(args.site);
  const title = text(args.title, 'Article title', 160);
  if (typeof args.content !== 'string' || args.content.length > 65536) throw new ActionError('bad_args', 'Markdown must be a string of up to 65536 characters.');
  const article = await api(`/projects/${site}/posts`, call.signal, { title, content: args.content });
  changed(site);
  return { site, article: article.id, title: article.title, previewUrl: `/preview/${site}/posts/${article.id}/` };
}

async function buildSite(args, call) {
  const site = siteId(args.site);
  call.progress(0, 'Building the saved site with Hugo.');
  const result = await api(`/projects/${site}/build`, call.signal, {});
  changed(site, result.url);
  return { site, outputUrl: result.url };
}

void import('acde:actions').then(({ actions }) => {
  for (const [name, handler] of Object.entries({ list_sites: listSites, create_site: createSite, create_article: createArticle, build_site: buildSite })) {
    actions.handle(name, async (args, call) => {
      try { return { ok: true, output: await handler(args, call) }; }
      catch (error) {
        if (call.signal.aborted) return { error: { code: 'cancelled', message: 'The Hugo action was cancelled.' } };
        return { error: { code: error instanceof ActionError ? error.code : 'hugo_error', message: error instanceof ActionError ? error.message : 'Hugo could not complete this action.' } };
      }
    });
  }
}).catch(() => {});
