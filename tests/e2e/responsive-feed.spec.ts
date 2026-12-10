import { expect, test, type Locator } from '@playwright/test';
import type { NewsItem, Repo } from '../../src/types';

const longTitle = 'Atlas' + 'Interoperability'.repeat(8);
const paper: NewsItem = {
  id: 'atlas-policy',
  title: 'Atlas interoperability report',
  titleZh: longTitle,
  summary: '报告地址 https://example.invalid/' + 'publication'.repeat(12) + ' 本节记录跨平台互操作测试的执行过程与结果。'.repeat(72),
  url: 'https://example.invalid/atlas-policy',
  category: 'policy',
  source: 'Radar Lab',
  sourceType: 'rss',
  tags: ['atlas'],
  publishedAt: '2026-01-05T12:00:00Z',
  collectedAt: '2026-01-05T12:00:00Z',
  importance: 85,
  heat: 60,
  credibility: 80,
  analysisMode: 'heuristic',
  analysisConfidence: 0.8,
  alsoReportedBy: [],
  impact: null,
  outlook: null,
  advice: null,
  language: 'en',
};

test.beforeEach(async ({ page }) => {
  const other = {
    ...paper,
    id: 'agent',
    title: 'Meridian toolkit',
    titleZh: '工具更新',
    category: 'agent',
    summary: '开发工具',
    tags: ['tools'],
    url: 'https://example.invalid/toolkit',
  };
  await page.route('**/data/latest.json', (route) => route.fulfill({ json: { news: [paper, other] } }));
});

async function expectTextFits(element: Locator) {
  await expect(element).toBeVisible();
  await expect.poll(() => element.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
}

for (const [width, height] of [[320, 568], [360, 640], [390, 844], [430, 932]]) {
  test.describe(`phone ${width}×${height}`, () => {
    test.use({ viewport: { width, height }, isMobile: true, hasTouch: true });

    test('filters and clears the feed, then reads and saves a full-width detail', async ({ page, browserName }) => {
      await page.goto('./#/feed');
      const rows = page.locator('article[role="button"]');
      await expect(rows).toHaveCount(2);
      await page.getByRole('button', { name: '行业政策', exact: true }).tap();
      await expect(rows).toHaveCount(1);
      const headline = rows.getByRole('heading', { name: longTitle });
      await expectTextFits(headline);

      const search = page.getByPlaceholder('在情报流中搜索…');
      await search.fill('Meridian');
      await expect(page.getByText('没有匹配的情报', { exact: true })).toBeVisible();
      const clear = page.getByRole('button', { name: '关闭', exact: true });
      await expect(clear).toBeInViewport({ ratio: 1 });
      await clear.tap();
      await headline.tap();
      const drawer = page.locator('aside');
      await expectTextFits(drawer.getByRole('heading', { name: longTitle }));
      await expectTextFits(drawer.getByText(paper.summary, { exact: true }));
      const original = drawer.getByRole('link', { name: '查看原文' });
      await expect(original).toHaveAttribute('href', paper.url);
      await expect(original).not.toBeInViewport();
      const pageScroll = await page.evaluate(() => window.scrollY);
      if (browserName === 'webkit') {
        // Playwright does not synthesize mouse-wheel events in mobile WebKit.
        await original.scrollIntoViewIfNeeded();
      } else {
        await page.mouse.move(width / 2, height / 2);
        await page.mouse.wheel(0, 10000);
      }
      expect(await page.evaluate(() => window.scrollY)).toBe(pageScroll);
      await expect(original).toBeInViewport({ ratio: 1 });
      const save = drawer.getByRole('button', { name: '收藏', exact: true });
      const close = drawer.getByRole('button', { name: '关闭', exact: true });
      await expect(save).toBeInViewport({ ratio: 1 });
      await expect(close).toBeInViewport({ ratio: 1 });
      await save.tap();
      await close.tap();

      await page.goto('./#/saved');
      const savedTab = page.getByRole('navigation', { name: 'Mobile navigation' }).getByRole('button', { name: /我的收藏/ });
      await expect(savedTab).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole('heading', { name: longTitle })).toBeVisible();
    });
  });
}

test.describe('phone shortcuts', () => {
  test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });

  test('removes a long watchlist keyword using its visible touch target', async ({ page }) => {
    await page.goto('./#/feed');
    const keyword = 'interoperability'.repeat(8);
    await page.getByPlaceholder('添加关键词…').fill(keyword);
    await page.getByRole('button', { name: '添加关注词' }).tap();
    const remove = page.getByRole('button', { name: `Remove ${keyword}`, exact: true });
    await expect(remove).toBeInViewport({ ratio: 1 });
    const bounds = await remove.boundingBox();
    expect(bounds?.width).toBeGreaterThanOrEqual(24);
    expect(bounds?.height).toBeGreaterThanOrEqual(24);
    await remove.tap();
    await expect(remove).toHaveCount(0);
    await expect(page.getByRole('button', { name: '只看关注' })).toHaveCount(0);
  });

  test('keeps the repository card inside the screen for a long identifier', async ({ page }) => {
    const name = 'interoperability'.repeat(5);
    const fullName = `radar-lab/${name}`;
    const repo: Repo = {
      id: 'long-repository',
      fullName,
      name,
      description: 'Reference implementation for the interoperability report.',
      url: `https://example.invalid/${fullName}`,
      stars: 12400,
      forks: 750,
      language: 'TypeScript',
      license: 'Apache-2.0',
      topics: ['interoperability'],
      createdAt: paper.publishedAt,
      pushedAt: paper.publishedAt,
      activity: 'active',
      valueAnalysis: null,
      snapshots: [],
      growthDay: 152,
      growthWeek: 640,
      discoveredAt: paper.publishedAt,
    };
    await page.route('**/data/latest.json', (route) => route.fulfill({ json: { repos: [repo] } }));
    await page.goto('./#/repos');
    const card = page.getByRole('article').filter({ has: page.getByRole('link', { name: fullName }) });
    await expect(card).toBeVisible();
    const bounds = await card.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(320);
    await expect(card.getByRole('link', { name: 'DeepWiki' })).toHaveAttribute('href', `https://deepwiki.com/${fullName}`);
  });

  test('shows the active tab when arriving directly at Saved', async ({ page }) => {
    await page.goto('./#/saved');
    const tab = page.getByRole('navigation', { name: 'Mobile navigation' }).getByRole('button', { name: /我的收藏/ });
    await expect(tab).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('heading', { name: '我的收藏' })).toBeVisible();
  });

  test('opens the matching English result through the mobile search button', async ({ page }) => {
    await page.goto('./#/saved');
    await page.getByRole('button', { name: '切换语言' }).tap();
    await page.getByRole('button', { name: 'Search', exact: true }).tap();
    await page.getByPlaceholder('Search news, tags, sources…').fill('atlas');
    await page.getByRole('button', { name: /Atlas interoperability report/ }).tap();
    await expect(page.locator('aside').getByRole('heading', { name: paper.title, exact: true })).toBeVisible();
  });
});

test('desktop navigation and keyboard search open and dismiss the selected detail', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('./#/saved');
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toBeHidden();
  await page.keyboard.press('Control+k');
  const input = page.getByPlaceholder('搜索情报、标签、来源…');
  await input.fill('Meridian');
  await expect(page.getByRole('button', { name: /工具更新/ })).toBeVisible();
  await expect(page.getByRole('button', { name: new RegExp(longTitle) })).toHaveCount(0);
  await input.press('Enter');
  const detail = page.locator('aside').getByRole('heading', { name: '工具更新' });
  await expect(detail).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(detail).toBeHidden();
});
