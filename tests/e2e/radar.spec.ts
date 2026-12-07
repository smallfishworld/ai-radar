import { expect, test } from '@playwright/test';

test('home loads static shards, opens detail drawer, saves bookmark, and switches theme/language', async ({
  page,
}) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: /AI 行业情报概览/ })).toBeVisible();

  // Open first news detail drawer
  const firstPick = page.locator('article[role="button"]').first();
  await expect(firstPick).toBeVisible();
  await firstPick.click();
  await expect(page.getByRole('link', { name: /查看原文/ })).toBeVisible();

  // Save bookmark inside drawer and close
  await page.locator('aside button[aria-label="收藏"]').click();
  await page.keyboard.press('Escape');

  // Navigate to Saved page and verify bookmark persists
  await page.getByRole('button', { name: /我的收藏/ }).first().click();
  await expect(page.getByRole('heading', { name: /我的收藏/ })).toBeVisible();
  await expect(page.locator('article[role="button"]')).toHaveCount(1);

  // Switch theme and language
  const html = page.locator('html');
  const beforeTheme = await html.getAttribute('data-theme');
  await page.getByRole('button', { name: '切换主题' }).click();
  await expect(html).toHaveAttribute('data-theme', beforeTheme === 'dark' ? 'light' : 'dark');
  await page.getByRole('button', { name: '切换语言' }).click();
  await expect(page.getByRole('heading', { name: /Saved Bookmarks/ })).toBeVisible();
});

test('feed watchlist, models, tools, trends, archive, and settings pages render cleanly', async ({
  page,
}) => {
  await page.goto('./#/feed');
  await expect(page.getByRole('heading', { name: /实时情报流/ })).toBeVisible();

  // Add a watchlist keyword
  const watchInput = page.getByPlaceholder('添加关键词…');
  await watchInput.fill('AI');
  await watchInput.press('Enter');
  await expect(page.getByRole('button', { name: '只看关注' })).toBeVisible();

  // Repos page (Zread-style cards with Stars, language, and Zread/DeepWiki links)
  await page.goto('./#/repos');
  await expect(page.getByRole('heading', { name: /GitHub 开源雷达/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Zread', exact: true }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'DeepWiki', exact: true }).first()).toBeVisible();

  // Models page
  await page.goto('./#/models');
  await expect(page.getByRole('heading', { name: /大模型动态/ })).toBeVisible();

  // Tools page
  await page.goto('./#/tools');
  await expect(page.getByRole('heading', { name: /AI 工具发现/ })).toBeVisible();

  // Trends page
  await page.goto('./#/trends');
  await expect(page.getByRole('heading', { name: /趋势分析/ })).toBeVisible();

  // Archive page
  await page.goto('./#/archive');
  await expect(page.getByRole('heading', { name: /历史情报/ })).toBeVisible();

  // Settings page
  await page.goto('./#/settings');
  await expect(page.getByRole('heading', { name: /分析设置与数据源/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'RSS 2.0 Feed' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'llms.txt (AI Agent)' })).toBeVisible();
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
});
