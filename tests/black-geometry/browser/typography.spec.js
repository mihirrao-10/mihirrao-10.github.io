import { test, expect } from '@playwright/test';

for (const [width, height] of [[1440, 900], [390, 844], [320, 568]]) {
  test(`shared text roles stay consistent at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.route('**/generated/world-*.js', route => route.abort());
    await page.goto('/');
    await expect(page.locator('.site-loader')).toBeHidden();
    for (const [selector, size, color, caps = 'normal'] of [
      ['.hero-name', '40px', 'rgb(32, 31, 29)', 'all-small-caps'],
      ['.hero-title', '20px', 'rgb(77, 75, 71)', 'all-small-caps'],
      ['.entry-title, .entry-title a, .note-link', '20px', 'rgb(32, 31, 29)'],
      ['.hero-interests h2, .entry-summary > p, .course-list li', '17.5px', 'rgb(77, 75, 71)'],
      ['.site-index a, .hero-links a, .hero-interests li, .entry-detail, .entry-dates, .entry-location, .course-list span, .note-byline, .coming-soon, .navigation-hint, .notes-scroll-hint, .rotation-hint', '15px', 'rgb(109, 106, 100)'],
    ]) {
      const styles = await page.locator(selector).evaluateAll(elements => elements.map(element => {
        const { fontSize, color, fontVariantCaps } = getComputedStyle(element);
        return [fontSize, color, fontVariantCaps].join(' ');
      }));
      expect([...new Set(styles)], selector).toEqual([size + ' ' + color + ' ' + caps]);
    }
    const lefts = [];
    for (const id of ['top', 'education', 'experience', 'publications', 'teaching', 'personal-projects', 'notes', 'blog']) {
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
    return {
      loaded: [...document.fonts].some(face => face.family.includes('STIX Two Full') && face.status === 'loaded'),
      divider: getComputedStyle(document.querySelector('.hero-interests h2'), '::after').content,
    };
  });
  expect(typography).toEqual({ loaded: true, divider: 'none' });
  for (const [width, height] of [[768, 1024], [390, 844], [320, 568], [844, 390]]) {
    await page.setViewportSize({ width, height });
    expect(await sizes()).toEqual(desktop);
    const nav = await page.locator('.site-index').boundingBox();
    const intro = await page.locator('.hero').boundingBox();
    expect(nav.y + nav.height).toBeLessThanOrEqual(intro.y);
  }
});
