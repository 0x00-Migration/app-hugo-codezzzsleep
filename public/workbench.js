const $ = (id) => document.getElementById(id);
const editor = $('markdown');
const status = $('feedback');
let projects = [];
let posts = [];
let project = null;
let post = null;
let saving = null;
let changing = false;
let dirty = false;
let previewSequence = 0;

function message(text, error = false) {
  status.textContent = text;
  status.dataset.error = String(error);
}

async function api(path, method = 'GET', body) {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `请求失败（${response.status}）`);
  return result;
}

function list(element, items, id, choose, label) {
  element.replaceChildren(...items.map((item) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = item[label];
    if (item.id === id) button.setAttribute('aria-current', 'true');
    button.addEventListener('click', () => switchTo(() => choose(item)));
    return button;
  }));
}

function draw() {
  $('empty').hidden = Boolean(project);
  $('panes').hidden = !project;
  $('show-new-post').disabled = !project || changing;
  $('build').disabled = !project || changing;
  $('save').disabled = !post || !dirty || Boolean(saving);
  updateWriteLabels();
  editor.hidden = !post;
  editor.readOnly = changing;
  $('empty-post').hidden = Boolean(post);
  $('site-label').textContent = project?.name || '';
  $('post-title').textContent = post?.title || '选择文章';
  list($('sites'), projects, project?.id, selectProject, 'name');
  list($('posts'), posts, post?.id, selectPost, 'title');
}

function updateWriteLabels() {
  $('preview-link').textContent = dirty || saving ? '保存并打开预览' : '打开预览';
  $('build').textContent = dirty || saving ? '保存并构建网站' : '构建网站';
}

function generatedPath(kind, site, article) {
  const root = `/${kind}/${encodeURIComponent(site.id)}/`;
  return article ? `${root}posts/${encodeURIComponent(article.id)}/` : root;
}

const safeElements = new Set(['MAIN', 'ARTICLE', 'SECTION', 'DIV', 'HEADER', 'FOOTER', 'NAV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'P', 'UL', 'OL', 'LI', 'DL', 'DT', 'DD', 'PRE', 'CODE', 'BLOCKQUOTE', 'STRONG', 'EM', 'B', 'I', 'DEL', 'S', 'SPAN', 'SMALL', 'SUP', 'SUB', 'HR', 'BR', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'A', 'IMG', 'TIME']);

function copyGeneratedContent(node, base) {
  if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.textContent);
  if (node.nodeType !== Node.ELEMENT_NODE || !safeElements.has(node.tagName)) return null;
  const output = document.createElement(node.tagName.toLowerCase());
  if (node.tagName === 'A' || node.tagName === 'IMG') {
    const key = node.tagName === 'A' ? 'href' : 'src';
    const raw = node.getAttribute(key);
    if (raw) {
      try {
        const url = new URL(raw, base);
        if (url.origin === location.origin && url.pathname.startsWith('/preview/')) {
          output.setAttribute(key, `${url.pathname}${url.search}${url.hash}`);
        } else if (key === 'href' && ['https:', 'http:'].includes(url.protocol)) {
          output.setAttribute(key, url.href);
        }
      } catch {
        // A malformed link in Markdown does not interrupt the rendered preview.
      }
    }
    if (key === 'src') output.alt = node.getAttribute('alt') || '';
  }
  for (const child of node.childNodes) {
    const copy = copyGeneratedContent(child, base);
    if (copy) output.append(copy);
  }
  return output;
}

async function refreshPreview() {
  if (!project) return;
  const id = ++previewSequence;
  const path = generatedPath('preview', project, post);
  const activeTheme = project.theme;
  $('preview-link').href = path;
  $('preview-link').hidden = false;
  const stage = $('preview');
  try {
    const response = await fetch(path, { cache: 'no-store' });
    if (!response.ok) throw new Error(`预览暂不可用（${response.status}）`);
    const html = new DOMParser().parseFromString(await response.text(), 'text/html');
    const main = html.querySelector('main');
    if (!main) throw new Error('Hugo 返回了空白预览。');
    const rendered = copyGeneratedContent(main, new URL(path, location.href));
    if (id !== previewSequence) return;
    stage.dataset.theme = activeTheme;
    stage.replaceChildren(rendered);
  } catch (error) {
    if (id === previewSequence) stage.textContent = error.message;
  }
}

async function selectProject(item) {
  const result = await api(`/projects/${encodeURIComponent(item.id)}/posts`);
  project = item;
  posts = result.posts;
  localStorage.setItem('hugo-site', item.id);
  $('output-link').hidden = true;
  $('post-form').hidden = true;
  const remembered = localStorage.getItem(`hugo-post-${item.id}`);
  await selectPost(posts.find((article) => article.id === remembered) || posts[0] || null);
}

async function selectPost(item) {
  post = item;
  const draft = item ? localStorage.getItem(`hugo-draft-${item.id}`) : null;
  editor.value = draft ?? item?.content ?? '';
  dirty = Boolean(item && editor.value !== item.content);
  if (item) localStorage.setItem(`hugo-post-${project.id}`, item.id);
  draw();
  await refreshPreview();
  if (dirty) message('恢复了未保存的内容，请点保存。');
}

function markEdited() {
  if (!post) return;
  dirty = editor.value !== post.content;
  if (dirty) localStorage.setItem(`hugo-draft-${post.id}`, editor.value);
  else localStorage.removeItem(`hugo-draft-${post.id}`);
  $('save').disabled = !dirty || Boolean(saving);
  updateWriteLabels();
  if (dirty) message('有未保存的更改');
}

function savePost() {
  if (saving) return saving;
  if (!post || !dirty) return Promise.resolve(true);
  const content = editor.value;
  $('save').disabled = true;
  message('正在保存…');
  saving = (async () => {
    try {
      const saved = await api(`/projects/${encodeURIComponent(project.id)}/posts/${encodeURIComponent(post.id)}`, 'PUT', { content });
      posts = posts.map((item) => item.id === saved.id ? saved : item);
      post = saved;
      dirty = editor.value !== saved.content;
      if (dirty) localStorage.setItem(`hugo-draft-${saved.id}`, editor.value);
      else localStorage.removeItem(`hugo-draft-${saved.id}`);
      await refreshPreview();
      message(dirty ? '有未保存的更改' : '已保存');
      return true;
    } catch (error) {
      message(error.message, true);
      return false;
    } finally {
      saving = null;
      draw();
    }
  })();
  return saving;
}

async function switchTo(task) {
  if (changing) return;
  changing = true;
  draw();
  try {
    if (!await savePost()) return;
    if (dirty && !await savePost()) return;
    await task();
  } catch (error) {
    message(error.message, true);
  } finally {
    changing = false;
    draw();
  }
}

function toggleForm(id, input, show) {
  $(id).hidden = !show;
  if (show) $(input).focus();
}

$('show-new-site').addEventListener('click', () => toggleForm('site-form', 'site-name', true));
$('start-site').addEventListener('click', () => toggleForm('site-form', 'site-name', true));
$('cancel-site').addEventListener('click', () => toggleForm('site-form', 'site-name', false));
$('show-new-post').addEventListener('click', () => toggleForm('post-form', 'post-name', true));
$('cancel-post').addEventListener('click', () => toggleForm('post-form', 'post-name', false));

$('site-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const name = $('site-name').value.trim();
  if (!name) return;
  switchTo(async () => {
    const created = await api('/projects', 'POST', { name, theme: $('theme').value });
    projects.push(created);
    form.reset();
    form.hidden = true;
    await selectProject(created);
    message('站点已创建');
    toggleForm('post-form', 'post-name', true);
  });
});

$('post-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const title = $('post-name').value.trim();
  if (!project || !title) return;
  switchTo(async () => {
    const created = await api(`/projects/${encodeURIComponent(project.id)}/posts`, 'POST', { title });
    posts.push(created);
    form.reset();
    form.hidden = true;
    await selectPost(created);
    message('文章已创建');
    editor.focus();
  });
});

editor.addEventListener('input', markEdited);
$('save').addEventListener('click', savePost);
document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's' && post) {
    event.preventDefault();
    void savePost();
  }
});

$('build').addEventListener('click', () => switchTo(async () => {
  message('Hugo 正在构建网站…');
  const result = await api(`/projects/${encodeURIComponent(project.id)}/build`, 'POST');
  const url = new URL(result.url, location.href);
  if (url.origin !== location.origin) throw new Error('构建结果地址无效。');
  $('output-link').href = url.href;
  $('output-link').hidden = false;
  message('静态网站已构建');
}));

$('preview-link').addEventListener('click', (event) => {
  if (!dirty && !saving) return;
  event.preventDefault();
  switchTo(() => location.assign($('preview-link').href));
});

window.addEventListener('dopame:hugo-changed', async ({ detail }) => {
  const current = project;
  try {
    projects = (await api('/projects')).projects;
    if (!project && !changing && projects.length) {
      await selectProject(projects.find((item) => item.id === detail.site) || projects[0]);
    } else if (current) {
      const latest = await api(`/projects/${current.id}/posts`);
      if (project?.id === current.id) posts = latest.posts;
    }
    // Refresh lists without replacing the editor or committing the user's draft.
    draw();
    if (detail.site === project?.id && detail.outputUrl) {
      $('output-link').href = detail.outputUrl;
      $('output-link').hidden = false;
    }
  } catch (error) { message(error.message, true); }
});

try {
  const result = await api('/projects');
  projects = result.projects;
  const remembered = localStorage.getItem('hugo-site');
  draw();
  const initial = projects.find((item) => item.id === remembered) || projects[0];
  if (initial) await selectProject(initial);
} catch (error) {
  message(error.message, true);
}
