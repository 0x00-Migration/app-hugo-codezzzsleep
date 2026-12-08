import { expect, test } from 'acdev/test';

test('AI creates a site and complete article, builds real HTML and preserves unsaved editor drafts', async ({ app, acde }) => {
  if (!app) throw new Error('Hugo did not open');
  const name = `AI Journal ${Date.now()}`;
  const created = await acde.action('hugo', 'create_site', { name, theme: 'journal' });
  if (!('ok' in created)) throw new Error('AI could not create a site');
  const site = (created.output as { site: string }).site;
  const listed = await acde.action('hugo', 'list_sites', {});
  expect('ok' in listed && (listed.output as { sites: { site: string }[] }).sites.some((row) => row.site === site)).toBe(true);

  const title = 'AI 创建的文章';
  const content = '# AI 标题\n\n**AI 内容**';
  const written = await acde.action('hugo', 'create_article', { site, title, content });
  if (!('ok' in written)) throw new Error('AI could not create an article');
  const article = written.output as { article: string; previewUrl: string };
  const preview = await app.evaluate<string>(`fetch(${JSON.stringify(article.previewUrl)}).then(r => r.text())`);
  expect(preview.includes('<strong>AI 内容</strong>')).toBe(true);
  await expect(app.getByRole('button', { name: title, exact: true })).toBeVisible();
  await app.getByRole('button', { name: title, exact: true }).click();
  const editor = app.getByRole('textbox', { name: 'Markdown 正文', exact: true });
  await editor.fill('Unsaved human draft');
  expect(await app.evaluate<string>(`localStorage.getItem('hugo-draft-${article.article}')`)).toBe('Unsaved human draft');
  const built = await acde.action('hugo', 'build_site', { site });
  if (!('ok' in built)) throw new Error('AI could not build the site');
  const outputUrl = (built.output as { outputUrl: string }).outputUrl;
  const output = await app.evaluate<string>(`fetch(${JSON.stringify(outputUrl + 'posts/' + article.article + '/')}).then(r => r.text())`);
  expect(output.includes('<strong>AI 内容</strong>')).toBe(true);
  expect(await editor.evaluate((input: HTMLTextAreaElement) => input.value)).toBe('Unsaved human draft');
  expect(await app.evaluate<string>(`localStorage.getItem('hugo-draft-${article.article}')`)).toBe('Unsaved human draft');
  const posts = await app.evaluate<{ posts: { content: string }[] }>(`fetch('/api/projects/${site}/posts').then(r => r.json())`);
  expect(posts.posts[0].content).toBe(content);

  const rejected = await app.evaluate<number>(`fetch('/api/projects/${site}/posts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Invalid content', content: null }) }).then(r => r.status)`);
  expect(rejected).toBe(400);
  const count = await app.evaluate<number>(`fetch('/api/projects/${site}/posts').then(r => r.json()).then(r => r.posts.length)`);
  expect(count).toBe(1);
  await app.getByRole('link', { name: '打开构建结果', exact: true }).click();
  await expect(app.getByRole('link', { name: '返回工作台', exact: true })).toBeVisible();
  const fromOutput = await acde.action('hugo', 'list_sites', {});
  expect('ok' in fromOutput && (fromOutput.output as { sites: { site: string }[] }).sites.some(row => row.site === site)).toBe(true);
});

test('preview announces saving while static output leaves saved source unchanged', async ({ app, acde }) => {
  if (!app) throw new Error('Hugo did not open');
  const siteName = `Preview semantics ${Date.now()}`;
  const created = await acde.action('hugo', 'create_site', { name: siteName, theme: 'journal' });
  if (!('ok' in created)) throw new Error('Could not create fixture site');
  const site = (created.output as { site: string }).site;
  await expect(app.getByRole('button', { name: siteName, exact: true })).toBeVisible();
  await app.getByRole('button', { name: siteName, exact: true }).click();
  const title = 'Preview save semantics';
  const savedText = '# Saved preview source';
  const draftText = '# Deliberately unsaved draft';
  const written = await acde.action('hugo', 'create_article', { site, title, content: savedText });
  if (!('ok' in written)) throw new Error('Could not create fixture article');
  const article = (written.output as { article: string }).article;
  await expect(app.getByRole('button', { name: title, exact: true })).toBeVisible();
  await app.getByRole('button', { name: title, exact: true }).click();
  const editor = app.getByRole('textbox', { name: 'Markdown 正文', exact: true });
  await editor.fill(draftText);
  await expect(app.getByRole('link', { name: '保存并打开预览', exact: true })).toBeVisible();
  await expect(app.getByRole('link', { name: '打开预览', exact: true })).not.toBeVisible();
  const built = await acde.action('hugo', 'build_site', { site });
  if (!('ok' in built)) throw new Error('Could not build saved source');
  await app.getByRole('link', { name: '打开构建结果', exact: true }).click();
  await expect(app.getByRole('link', { name: '返回工作台', exact: true })).toBeVisible();
  const stored = await app.evaluate<{ posts: { id: string; content: string }[] }>(`fetch('/api/projects/${site}/posts').then(r => r.json())`);
  expect(stored.posts.find(row => row.id === article)?.content).toBe(savedText);
  await app.getByRole('link', { name: '返回工作台', exact: true }).click();
  await expect(editor).toBeVisible();
  // The development fixture resets localStorage during full-page navigation.
  // Cross-exit draft restoration is verified in the complete OS separately.
  await editor.fill(draftText);
  await expect(app.getByRole('link', { name: '保存并打开预览', exact: true })).toBeVisible();
  await app.getByRole('link', { name: '保存并打开预览', exact: true }).click();
  await expect(app.getByText('Deliberately unsaved draft', { exact: true })).toBeVisible();
  const committed = await app.evaluate<{ posts: { id: string; content: string }[] }>(`fetch('/api/projects/${site}/posts').then(r => r.json())`);
  expect(committed.posts.find(row => row.id === article)?.content).toBe(draftText);
});
