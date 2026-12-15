import { test, expect } from '@playwright/test';

async function openStatic(page, path = '/') {
  await page.route('**/generated/world-*.js', route => route.abort());
  await page.goto(path);
  await expect(page.locator('html')).toHaveAttribute('data-boot', 'fallback', { timeout: 30000 });
}

async function current(page, id) {
  await expect(page.locator('[data-current-scene]')).toHaveAttribute('id', id);
}

test('trackpad scrolling and mouse drags outside the artwork do not change pages', async ({ page }) => {
  await openStatic(page);
  await expect(page.locator('.site-loader')).toBeHidden();
  await page.mouse.move(100, 600);
  await page.mouse.wheel(200, 0);
  await page.mouse.wheel(-200, 0);
  await page.mouse.wheel(0, 250);
  await page.mouse.move(400, 650);
  await page.mouse.down();
  await page.mouse.move(180, 650, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  await current(page, 'top');
  await expect(page.locator('.navigation-hint')).toBeVisible();
});

test('arrow keys wrap both ends and hide the hint until reload', async ({ page }) => {
  await openStatic(page);
  const hint = page.locator('.navigation-hint');
  await expect(hint).toBeVisible();
  await page.locator('.site-index a[href="#education"]').click();
  await current(page, 'education');
  await expect(hint).toBeVisible();
  await page.locator('.site-index a[href="#top"]').click();
  await expect(hint).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await current(page, 'blog');
  await expect(hint).toBeHidden();
  await page.keyboard.press('ArrowRight');
  await current(page, 'top');
  await page.keyboard.press('ArrowRight');
  await current(page, 'education');
  await page.locator('.site-index a[href="#teaching"]').click();
  await expect(hint).toBeHidden();
  await page.keyboard.press('ArrowLeft');
  await current(page, 'publications');
  await page.goBack();
  await current(page, 'teaching');
  await expect(hint).toBeHidden();
  await page.locator('.site-index a[href="#top"]').click();
  await expect(hint).toBeHidden();
  await page.reload();
  await expect(hint).toBeVisible();
});

test('every destination resets to the top after navigation', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openStatic(page, '/#teaching');
  const teaching = page.locator('#teaching');
  await teaching.evaluate(element => { element.style.maxHeight = '100px'; element.scrollTop = 100; });
  expect(await teaching.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  await page.keyboard.press('ArrowRight');
  await current(page, 'personal-projects');
  await page.keyboard.press('ArrowLeft');
  await current(page, 'teaching');
  expect(await teaching.evaluate(element => element.scrollTop)).toBe(0);
});

test('the sculpture retains its own mouse and keyboard controls', async ({ page }) => {
  await page.goto('/?bg-debug');
  await expect(page.locator('body')).toHaveAttribute('data-experience-state', 'ready', { timeout: 30000 });
  await expect(page.locator('.site-loader')).toBeHidden();
  const world = page.locator('.world');
  const box = await world.boundingBox();
  await page.mouse.move(box.x + box.width * .4, box.y + box.height * .5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * .65, box.y + box.height * .5, { steps: 5 });
  await page.mouse.up();
  await current(page, 'top');
  await world.focus();
  const before = await page.evaluate(() => window.__blackGeometry.snapshot().interaction.orientation);
  await page.keyboard.press('ArrowRight');
  const after = await page.evaluate(() => window.__blackGeometry.snapshot().interaction.orientation);
  expect(after).not.toEqual(before);
  await current(page, 'top');
  await expect(page.locator('.navigation-hint')).toBeVisible();
});

for (const [width, height] of [[1440, 900], [390, 844], [844, 390], [320, 568]]) {
  test(`blog scrolls independently and restores its top at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => { Math.random = () => .999; });
    await openStatic(page, '/#blog');
    const blog = page.locator('#blog'), cue = page.locator('#blog + .scroll-hint');
    await expect(page).toHaveTitle('Blog · Mihir Rao');
    await expect(page.locator('#sculpture-poster')).toHaveAttribute('src', /sculpture-blog\.svg\?v=/);
    const link = blog.getByRole('link', { name: 'AI in pedagogy' });
    await expect(link).toHaveAttribute('href', '#blog/ai-in-pedagogy');
    await expect(blog.locator('#blog-index time')).toHaveText('December 14, 2026');
    await expect(blog.locator('article')).toBeHidden();
    await expect(cue).toBeHidden();
    await link.click();
    await expect(page).toHaveTitle('AI in pedagogy · Mihir Rao');
    await expect(page.locator('.site-index a[href="#blog"]')).toHaveAttribute('aria-current', 'page');
    await expect(blog.locator('article')).toBeVisible();
    await expect(link).toBeHidden();
    await expect(cue).toBeVisible();
    const panel = await blog.boundingBox(), hint = await cue.boundingBox();
    const nav = await page.locator('.site-index').boundingBox();
    expect(nav.y + nav.height).toBeLessThan(panel.y);
    expect(panel.y + panel.height).toBeLessThan(hint.y);
    expect(hint.y + hint.height).toBeLessThan((await page.locator('.navigation-hint').boundingBox()).y);
    await blog.focus();
    await page.keyboard.press('End');
    await expect(cue).toBeHidden();
    await expect(blog.locator('p').last()).toBeInViewport({ ratio: .98 });
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await page.keyboard.press('ArrowLeft');
    await current(page, 'notes');
    await page.goBack();
    await current(page, 'blog');
    await expect(cue).toBeVisible();
    expect(await blog.evaluate(element => element.scrollTop)).toBe(0);
    await blog.getByRole('link', { name: /All posts/ }).click();
    await expect(link).toBeFocused();
    await expect(cue).toBeHidden();
    await page.goBack();
    await expect(blog.locator('article')).toBeVisible();
    await page.goForward();
    await expect(link).toBeVisible();
  });
}

test('blog sorts by publication date and opens only the requested post', async ({ page }) => {
  // Supply out-of-order fixtures only in this browser response.
  await page.route('http://127.0.0.1:8000/', async route => {
    const response = await route.fetch();
    const extra = ['2024-08-01', '2027-01-01'].map(date =>
      `<article class="blog-post" id="post-${date}" hidden>
        <h3>Post ${date}</h3><time datetime="${date}">${date}</time>
      </article>`).join('');
    const body = (await response.text()).replace('<article class="blog-post"', extra + '<article class="blog-post"');
    await route.fulfill({ response, body });
  });
  await openStatic(page, '/#blog/post-2024-08-01');
  await expect(page.locator('#blog article:visible h3')).toHaveText('Post 2024-08-01');
  await page.locator('.blog-back').click();
  const links = page.locator('#blog-index a');
  await expect(links).toHaveText(['Post 2027-01-01', 'AI in pedagogy', 'Post 2024-08-01']);
  await links.first().click();
  await expect(page.locator('#blog article:visible h3')).toHaveText('Post 2027-01-01');
  await page.locator('.site-index a[href="#blog"]').click();
  await expect(links.first()).toBeVisible();
});

test('a direct blog link keeps the same live artwork when returning to the index', async ({ page }) => {
  await page.goto('/?bg-debug#blog/ai-in-pedagogy');
  await expect(page.locator('body')).toHaveAttribute('data-experience-state', 'ready', { timeout: 30000 });
  const target = await page.locator('#blog').getAttribute('data-target');
  await expect(page.locator('#ai-in-pedagogy')).toBeVisible();
  await page.locator('.blog-back').click();
  await expect(page.locator('#blog-index')).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-sculpture', target);
  await expect(page.locator('.world canvas')).toBeVisible();
});
