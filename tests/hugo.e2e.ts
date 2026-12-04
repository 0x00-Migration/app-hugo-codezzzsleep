import { expect, test } from 'acdev/test';

test('Hugo creates a themed site, auto-refreshes preview, and opens the build', async ({ app }) => {
  if (!app) throw new Error('Hugo window did not open');
  const siteName = '星际验收站 ' + Date.now();
  const postTitle = '验收文章';
  const siteList = app.locator('#sites');
  const postList = app.locator('#posts');
  const markdown = app.getByRole('textbox', { name: 'Markdown 正文', exact: true });
  const save = app.getByRole('button', { name: '保存', exact: true });
  const preview = app.locator('#preview');

  await app.locator('#show-new-site').click();
  await app.getByRole('textbox', { name: '站点名称', exact: true }).fill(siteName);
  await app.locator('#theme').selectOption('journal');
  await app.getByRole('button', { name: '创建站点', exact: true }).click();
  await expect(siteList.getByText(siteName, { exact: false })).toBeVisible({ timeout: 20_000 });

  await app.locator('#show-new-post').click();
  await app.getByRole('textbox', { name: '文章标题', exact: true }).fill(postTitle);
  await app.getByRole('button', { name: '创建文章', exact: true }).click();
  await expect(postList.getByText(postTitle, { exact: false })).toBeVisible({ timeout: 20_000 });

  await markdown.fill('# Preview round one\n\nThis is **formatted** Markdown.');
  await save.click();
  await expect(preview.getByText('Preview round one', { exact: true })).toBeVisible({ timeout: 20_000 });
  if (!await app.evaluate<boolean>(`document.querySelector('#preview strong')?.textContent === 'formatted'`)) {
    throw new Error('Hugo did not render Markdown emphasis as HTML');
  }
  await markdown.fill('# Preview round two\n\nThe edited preview refreshed automatically.');
  await save.click();
  await expect(preview.getByText('Preview round two', { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(preview.getByText('Preview round one', { exact: true })).not.toBeVisible();

  await app.getByRole('button', { name: '构建网站', exact: true }).click();
  const output = app.getByRole('link', { name: '打开构建结果', exact: true });
  await expect(output).toBeVisible({ timeout: 20_000 });
  const href = await output.evaluate((element) => element.getAttribute('href'));
  if (!href || !new URL(href, 'http://acde.local').pathname.startsWith('/output/')) {
    throw new Error(`Built result URL missing: ${href}`);
  }
  const rendered = await app.evaluate<{ index: number; post: number; postText: boolean }>(`(async () => {
    const href = ${JSON.stringify(href)};
    const index = await fetch(href);
    const link = new DOMParser().parseFromString(await index.text(), 'text/html')
      .querySelector('a[href*="/posts/"]');
    if (!link) return { index: index.status, post: 0, postText: false };
    const post = await fetch(new URL(link.getAttribute('href'), new URL(href, location.href)));
    return { index: index.status, post: post.status, postText: (await post.text()).includes('Preview round two') };
  })()`);
  if (rendered.index !== 200 || rendered.post !== 200 || !rendered.postText) {
    throw new Error(`Static output did not contain the updated article: ${JSON.stringify(rendered)}`);
  }
  await output.click();
  await expect.poll(() => app.evaluate<boolean>(`location.pathname.startsWith('/output/')`)).toBe(true);
  await expect(app.getByText(postTitle, { exact: false }).first()).toBeVisible();
});
