import { test, expect } from '@playwright/test';

for (const [width, height] of [[1440, 900], [390, 844], [320, 568]]) {
  test(`shared text roles stay consistent at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.route('**/generated/world-*.js', route => route.abort());
    await page.goto('/');
    await expect(page.locator('.site-loader')).toBeHidden();
    for (const selector of ['.entry-title, .note-link', '.entry-detail, .course-list', '.entry-dates, .entry-location, .note-byline', '.navigation-hint, .notes-scroll-hint, .rotation-hint']) {
      const sizes = await page.locator(selector).evaluateAll(elements => elements.map(element => getComputedStyle(element).fontSize));
      expect(new Set(sizes).size, selector).toBe(1);
    }
    const colors = await page.locator('.entry-dates, .entry-location, .note-byline, .notes-scroll-hint').evaluateAll(elements => elements.map(element => getComputedStyle(element).color));
    expect(new Set(colors).size).toBe(1);
    const lefts = [];
    for (const id of ['education', 'experience', 'teaching', 'personal-projects', 'notes']) {
      await page.locator(`.site-index a[href="#${id}"]`).click();
      lefts.push(await page.locator(`#${id}`).evaluate(element => element.getBoundingClientRect().left));
      await expect(page.locator(`#${id}`)).toHaveCSS('text-align', 'left');
    }
    expect(new Set(lefts).size).toBe(1);
  });
}

test('text sizes match across desktop, tablet and phone layouts', async ({ page }) => {
  await page.route('**/generated/world-*.js', route => route.abort());
  await page.goto('/');
  await expect(page.locator('.site-loader')).toBeHidden();
  const roles = '.site-index, .hero-name, .hero-title, .hero-links, .entry-title, .entry-summary p, .entry-detail, .entry-dates, .course-list, .note-link, .coming-soon';
  const sizes = () => page.locator(roles).evaluateAll(nodes => nodes.map(node => getComputedStyle(node).fontSize));
  const desktop = await sizes();
  const typography = await page.evaluate(async () => {
    await document.fonts.ready;
    const caps = selector => [...new Set([...document.querySelectorAll(selector)].map(el => getComputedStyle(el).fontVariantCaps))];
    return {
      loaded: [...document.fonts].some(face => face.family.includes('STIX Two Full') && face.status === 'loaded'),
      headings: caps('.hero-name, .site-index a, .hero-interests h2, #education h3, #experience h3 a, #teaching h3'),
      details: caps('.hero-title, .hero-interests li, .hero-links a, .entry p, .entry time, .course-list li, .course-list span, #personal-projects h3 a, .note-link, .note-byline a'),
      divider: getComputedStyle(document.querySelector('.hero-interests h2'), '::after').content,
    };
  });
  expect(typography).toEqual({ loaded: true, headings: ['all-small-caps'], details: ['normal'], divider: 'none' });
  for (const [width, height] of [[768, 1024], [390, 844], [320, 568], [844, 390]]) {
    await page.setViewportSize({ width, height });
    expect(await sizes()).toEqual(desktop);
    const nav = await page.locator('.site-index').boundingBox();
    const intro = await page.locator('.hero').boundingBox();
    expect(nav.y + nav.height).toBeLessThanOrEqual(intro.y);
  }
});
