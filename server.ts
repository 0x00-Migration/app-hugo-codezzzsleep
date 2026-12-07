import { spawn } from 'bun';
import { randomInt, randomUUID } from 'node:crypto';
import { existsSync, renameSync } from 'node:fs';
import { mkdir, readFile, readdir, rename, rm, stat, statfs, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const appData = process.env.ACDE_APP_DATA;
if (!appData) throw new Error('Dopame did not provide an application data directory.');

const executable = join(import.meta.dir, 'vendor/hugo/hugo');
const themes = join(import.meta.dir, 'themes');
const validId = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const projectRoute = new RegExp('^/api/projects/(' + validId + ')/(posts|build)(?:/(' + validId + '))?$');
const pageRoute = new RegExp('^/(preview|output)/(' + validId + ')(/.*)?$');
const origin = 'http://acde.local';
const tmpfs = 0x01021994;
const workbenchLink = new HTMLRewriter().on('head', {
  element(head) {
    head.append('<script type="module" src="/actions.js"></script>', { html: true });
  },
}).on('body', {
  element(body) {
    body.prepend('<nav aria-label="工作台"><a href="/">返回工作台</a></nav>', { html: true });
  },
});

function withWorkbenchLink(response: Response) {
  const headers = new Headers(response.headers);
  if (!response.body || response.status !== 200 || !headers.get('content-type')?.startsWith('text/html')) return response;
  headers.delete('content-length');
  headers.delete('etag');
  return workbenchLink.transform(new Response(response.body, { status: response.status, headers }));
}

type Project = { id: string; name: string; theme: 'paper' | 'journal' };
type Post = { id: string; title: string; content: string };
type FrontMatter = { title: string; date: string; draft: false; revision: string };

class RequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function workspaceDirectory(data: string) {
  await mkdir(data, { recursive: true });
  const primary = join(data, 'hugo-workspace');
  const isTemporary = (await statfs(data)).type === tmpfs;
  const appStorage = join(data, '..', '..', 'storage', 'app-hugo');
  const fallback = join(appStorage, 'hugo-workspace');
  // Some Dopame versions persist only the per-app storage mount.
  if (!isTemporary && (existsSync(primary) || !existsSync(fallback))) return primary;
  try {
    if ((await statfs(appStorage)).type !== tmpfs) return fallback;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  return primary;
}

const workspace = workspaceDirectory(appData);
const previews = new Map<string, Promise<Preview>>();
const builds = new Map<string, Promise<{ url: string }>>();

function startHugo(args: string[]) {
  return spawn([executable, ...args], { stdout: 'pipe', stderr: 'pipe' });
}

async function runHugo(args: string[]) {
  const child = startHugo(args);
  const timer = setTimeout(() => child.kill(), 60_000);
  try {
    const [status, out, err] = await Promise.all([
      child.exited, new Response(child.stdout).text(), new Response(child.stderr).text(),
    ]);
    if (status !== 0) throw new RequestError((err || out).trim() || 'Hugo 执行失败。', 500);
  } finally { clearTimeout(timer); }
}

async function jsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    if (body && typeof body === 'object' && !Array.isArray(body)) return body;
  } catch {
    // Invalid JSON uses the same error as an invalid request shape.
  }
  throw new RequestError('请求内容格式有误。', 400);
}

function shortText(value: unknown, label: string, length: number) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > length) {
    throw new RequestError(label + '应为 1 到 ' + length + ' 个字符。', 400);
  }
  return value.trim();
}

function projectPath(root: string, id: string) {
  return join(root, 'projects', id);
}

async function getProject(root: string, id: string): Promise<Project> {
  const metadata = Bun.file(join(projectPath(root, id), '.project.json'));
  if (!await metadata.exists()) throw new RequestError('找不到这个站点。', 404);
  return metadata.json();
}

async function listProjects(root: string) {
  const directory = join(root, 'projects');
  await mkdir(directory, { recursive: true });
  const entries = await readdir(directory, { withFileTypes: true });
  const projects = await Promise.all(entries.filter((entry) => entry.isDirectory()).map((entry) => getProject(root, entry.name)));
  return projects.sort((a, b) => a.name.localeCompare(b.name));
}

async function createProject(root: string, body: Record<string, unknown>): Promise<Project> {
  const name = shortText(body.name, '站点名称', 120);
  const theme = body.theme ?? 'paper';
  if (theme !== 'paper' && theme !== 'journal') throw new RequestError('请选择有效的主题。', 400);
  const project: Project = { id: randomUUID(), name, theme };
  const staging = join(root, '.new-' + project.id);
  try {
    await mkdir(join(root, 'projects'), { recursive: true });
    await runHugo(['new', 'site', staging, '--format', 'json']);
    const config = {
      baseURL: origin + '/',
      locale: 'zh-CN',
      title: name,
      theme: [theme, 'studio'],
      params: { theme },
      disableKinds: ['RSS', 'sitemap', 'taxonomy', 'term'],
      permalinks: { posts: '/posts/:contentbasename/' },
    };
    await Promise.all([
      writeFile(join(staging, 'hugo.json'), JSON.stringify(config, null, 2)),
      writeFile(join(staging, '.project.json'), JSON.stringify(project)),
      writeFile(join(staging, 'archetypes/default.md'), '+++\ndraft = false\n+++\n'),
      mkdir(join(staging, 'content/posts'), { recursive: true }),
    ]);
    await rename(staging, projectPath(root, project.id));
    return project;
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

function postPath(site: string, id: string) {
  return join(site, 'content/posts', id + '.md');
}

async function getPost(site: string, id: string) {
  const path = postPath(site, id);
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new RequestError('找不到这篇文章。', 404);
    throw error;
  }
  const lineEnd = text.indexOf('\n\n');
  const metadata = JSON.parse(text.slice(0, lineEnd)) as FrontMatter;
  return { metadata, post: { id, title: metadata.title, content: text.slice(lineEnd + 2) } };
}

async function listPosts(site: string) {
  const files = await readdir(join(site, 'content/posts'));
  const posts = await Promise.all(files.filter((file) => file.endsWith('.md')).map((file) => getPost(site, file.slice(0, -3))));
  return posts.sort((a, b) => b.metadata.date.localeCompare(a.metadata.date)).map(({ post }) => post);
}

async function writePost(site: string, post: Post, metadata: FrontMatter) {
  const staging = join(site, '.post-' + randomUUID());
  try {
    await writeFile(staging, JSON.stringify(metadata) + '\n\n' + post.content);
    await rename(staging, postPath(site, post.id));
  } finally {
    await rm(staging, { force: true });
  }
}

async function createPost(site: string, project: Project, body: Record<string, unknown>): Promise<Post> {
  const title = shortText(body.title, '文章标题', 160);
  const initialContent = body.content === undefined ? '' : body.content;
  if (typeof initialContent !== 'string' || initialContent.length > 65536) {
    throw new RequestError('Markdown 内容应为不超过 65536 个字符的文本。', 400);
  }
  const post = { id: randomUUID(), title, content: initialContent };
  const metadata = { title, date: new Date().toISOString(), draft: false as const, revision: randomUUID() };
  const staging = join(site, '.new-' + post.id);
  const draft = postPath(staging, post.id);
  const contentFile = 'posts/' + post.id + '.md';
  try {
    const content = join(staging, 'content');
    await mkdir(content, { recursive: true });
    await runHugo(['new', 'content', contentFile, '--source', site, '--themesDir', themes, '--contentDir', content, '--noBuildLock']);
    await writeFile(draft, JSON.stringify(metadata) + '\n\n' + post.content);
    await rename(draft, postPath(site, post.id));
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
  await waitForPreview(site, project.id, post.id, metadata.revision);
  return post;
}

async function updatePost(site: string, project: Project, id: string, body: Record<string, unknown>) {
  if (typeof body.content !== 'string') throw new RequestError('请输入 Markdown 内容。', 400);
  const { metadata, post } = await getPost(site, id);
  post.content = body.content;
  metadata.revision = randomUUID();
  await writePost(site, post, metadata);
  await waitForPreview(site, project.id, id, metadata.revision);
  return post;
}

type Preview = { port: number; child: ReturnType<typeof startHugo> };

function previewBase(id: string) {
  return '/preview/' + id + '/';
}

function fetchPreview(port: number, path: string, method = 'GET') {
  return fetch('http://127.0.0.1:' + port + path, {
    method, redirect: 'manual', signal: AbortSignal.timeout(2_000),
  });
}

async function startPreview(site: string, id: string): Promise<Preview> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const port = randomInt(49152, 65536);
    const child = spawn([executable,
      'server', '--source', site, '--themesDir', themes,
      '--bind', '127.0.0.1', '--port', String(port),
      '--baseURL', origin + previewBase(id), '--appendPort=false',
      '--disableLiveReload', '--noHTTPCache',
    ], { stdout: 'ignore', stderr: 'pipe' });
    let lastError = '';
    const readErrors = (async () => {
      const decoder = new TextDecoder();
      for await (const chunk of child.stderr) {
        lastError = (lastError + decoder.decode(chunk, { stream: true })).slice(-2_000);
      }
    })();
    const deadline = Date.now() + 8_000;
    while (child.exitCode === null && Date.now() < deadline) {
      try {
        const response = await fetchPreview(port, previewBase(id), 'HEAD');
        if (response.ok && child.exitCode === null) return { port, child };
      } catch {
        // The CLI has not finished its first render.
      }
      await Bun.sleep(60);
    }
    if (child.exitCode === null) child.kill();
    await child.exited;
    await readErrors;
    if (!/address already in use|port .* in use/i.test(lastError)) break;
  }
  throw new RequestError('Hugo 预览启动失败。', 503);
}

function getPreview(site: string, id: string) {
  const running = previews.get(id);
  if (running) return running;
  const started = startPreview(site, id);
  previews.set(id, started);
  const forget = () => { if (previews.get(id) === started) previews.delete(id); };
  void started.then(({ child }) => child.exited.then(forget), forget);
  return started;
}

async function waitForPreview(site: string, id: string, post: string, revision: string) {
  const running = previews.get(id);
  if (!running) return;
  const preview = await running.catch(() => undefined);
  if (!preview) return;
  const deadline = Date.now() + 2_500;
  while (Date.now() < deadline) {
    try {
      const response = await fetchPreview(preview.port, previewBase(id) + 'posts/' + post + '/');
      if ((await response.text()).includes('data-revision="' + revision + '"')) return;
    } catch {
      break;
    }
    await Bun.sleep(75);
  }
  // Save is already committed. Restart a watcher that did not observe the edit.
  if ((await getPost(site, post)).metadata.revision !== revision) return;
  preview.child.kill();
  await preview.child.exited;
  if (previews.get(id) === running) previews.delete(id);
}

async function buildProject(root: string, site: string, id: string) {
  const parent = join(root, 'output');
  const output = join(parent, id);
  const temporary = join(parent, '.build-' + randomUUID());
  const backup = join(parent, '.previous-' + id);
  const url = '/output/' + id + '/';
  await mkdir(parent, { recursive: true });
  if (!existsSync(output) && existsSync(backup)) renameSync(backup, output);
  if (existsSync(output)) await rm(backup, { recursive: true, force: true });
  try {
    await runHugo(['--source', site, '--themesDir', themes, '--destination', temporary, '--baseURL', origin + url]);
    const hasOutput = existsSync(output);
    if (hasOutput) renameSync(output, backup);
    try {
      renameSync(temporary, output);
    } catch (error) {
      if (hasOutput) renameSync(backup, output);
      throw error;
    }
    await rm(backup, { recursive: true, force: true });
    return { url };
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

function buildOnce(root: string, site: string, id: string) {
  const running = builds.get(id);
  if (running) return running;
  const started = buildProject(root, site, id).finally(() => builds.delete(id));
  builds.set(id, started);
  return started;
}

async function serveOutput(root: string, id: string, path: string, method: string) {
  let segments: string[];
  try { segments = path.split('/').slice(1).map(decodeURIComponent); }
  catch { throw new RequestError('无效的文件路径。', 400); }
  if (segments.some((segment) => /[\\/\x00]/.test(segment) || segment === '..' || segment === '.')) {
    throw new RequestError('无效的文件路径。', 400);
  }
  const output = join(root, 'output', id);
  const backup = join(root, 'output', '.previous-' + id);
  if (!existsSync(output) && existsSync(backup)) renameSync(backup, output);
  let file = join(output, ...segments);
  const info = await stat(file).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
  });
  if (info?.isDirectory()) file = join(file, 'index.html');
  const artifact = Bun.file(file);
  if (!await artifact.exists()) throw new RequestError('还没有构建这一页。', 404);
  return new Response(method === 'HEAD' ? null : artifact, {
    headers: { 'content-type': artifact.type || 'application/octet-stream' },
  });
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    const { method } = request;
    try {
      const root = await workspace;
      if (pathname === '/' && (method === 'GET' || method === 'HEAD')) {
        const page = Bun.file(join(import.meta.dir, 'public/workbench.html'));
        return new Response(method === 'HEAD' ? null : page, { headers: { 'content-type': 'text/html; charset=utf-8' } });
      }
      if (pathname === '/api/projects') {
        if (method === 'GET') return Response.json({ projects: await listProjects(root) });
        if (method === 'POST') return Response.json(await createProject(root, await jsonBody(request)), { status: 201 });
      }
      const projectMatch = pathname.match(projectRoute);
      if (projectMatch) {
        const [, id, resource, postId] = projectMatch;
        const project = await getProject(root, id);
        const site = projectPath(root, id);
        if (resource === 'build' && !postId && method === 'POST') return Response.json(await buildOnce(root, site, id));
        if (resource === 'posts') {
          if (!postId && method === 'GET') return Response.json({ posts: await listPosts(site) });
          if (!postId && method === 'POST') return Response.json(await createPost(site, project, await jsonBody(request)), { status: 201 });
          if (postId && method === 'PUT') return Response.json(await updatePost(site, project, postId, await jsonBody(request)));
        }
      }
      const pageMatch = pathname.match(pageRoute);
      if (pageMatch && (method === 'GET' || method === 'HEAD')) {
        const [, kind, id, path] = pageMatch;
        await getProject(root, id);
        if (!path) return new Response(null, { status: 308, headers: { location: pathname + '/' + url.search } });
        if (kind === 'output') return withWorkbenchLink(await serveOutput(root, id, path, method));
        const preview = await getPreview(projectPath(root, id), id);
        const response = await fetchPreview(preview.port, pathname + url.search, method);
        const headers = new Headers(response.headers);
        headers.set('cache-control', 'no-store');
        return withWorkbenchLink(new Response(response.body, { status: response.status, headers }));
      }
      throw new RequestError('找不到这个页面。', 404);
    } catch (error) {
      if (error instanceof RequestError) return Response.json({ error: error.message }, { status: error.status });
      console.error(error);
      if ((error as NodeJS.ErrnoException).code === 'ENOSPC') {
        return Response.json({ error: '存储空间不足。请释放空间后重试。' }, { status: 507 });
      }
      return Response.json({ error: '无法完成操作，请重试。' }, { status: 500 });
    }
  },
};
