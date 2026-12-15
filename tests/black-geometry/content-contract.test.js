import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { parse } from 'parse5';
import { contentContract, all, attr, hasClass, text, normalize } from './contract.js';
const root = new URL('../../', import.meta.url);

async function document() { return parse(await fs.readFile(new URL('index.html', root), 'utf8')); }

test('concise content matches the authorized revision and retains its destinations', async () => {
  const html = await fs.readFile(new URL('index.html', root), 'utf8');
  const baseline = JSON.parse(await fs.readFile(new URL('fixtures/content-baseline.json', import.meta.url), 'utf8'));
  assert.deepEqual(contentContract(html), baseline);
});

test('the eight main links reach one complete page each, without secondary controls', async () => {
  const doc = await document();
  const scenes = all(doc, node => attr(node, 'data-scene'));
  assert.deepEqual(scenes.map(node => attr(node, 'id')), ['top', 'education', 'experience', 'publications', 'teaching', 'personal-projects', 'notes', 'blog']);
  const index = all(doc, node => hasClass(node, 'site-index'))[0];
  const links = all(index, node => node.tagName === 'a');
  assert.deepEqual(links.map(node => normalize(text(node))), ['About', 'Education', 'Industry experience', 'Publications', 'Teaching', 'Projects', 'Personal notes', 'Blog']);
  assert.deepEqual(links.map(node => attr(node, 'href')), scenes.map(node => `#${attr(node, 'id')}`));
  assert.equal(new Set(scenes.map(node => attr(node, 'data-target'))).size, 8);
  assert.equal(links.filter(node => attr(node, 'aria-current') === 'page').length, 1);
  assert.equal(all(doc, node => ['page-index', 'detail-pagination', 'education-pagination', 'scene-next'].some(name => hasClass(node, name))).length, 0);
  for (const id of ['education', 'experience', 'personal-projects']) {
    const page = scenes.find(node => attr(node, 'id') === id);
    assert.equal(all(page, node => hasClass(node, 'entry')).length, 2);
    assert.ok(normalize(text(page)).split(/\s+/).length < (id === 'personal-projects' ? 115 : 85), `${id} remains a short page`);
  }
});

test('projects keep their direct links and the interface adds no detail buttons', async () => {
  const doc = await document();
  const projects = all(doc, node => attr(node, 'id') === 'personal-projects')[0];
  const links = all(projects, node => node.tagName === 'a');
  assert.equal(links.length, 2);
  for (const link of links) {
    assert.equal(attr(link, 'target'), '_blank');
    assert.ok(attr(link, 'rel').split(/\s+/).includes('noopener'));
  }
  const buttons = all(doc, node => node.tagName === 'button');
  assert.equal(buttons.length, 0);
});

test('generated notes remain unique links to real PDFs in non-empty groups', async () => {
  const doc = await document();
  assert.equal(all(doc, node => node.tagName === 'h1').length, 1);
  assert.equal(all(doc, node => node.tagName === 'main').length, 1);
  const notes = all(doc, node => attr(node, 'id') === 'notes')[0];
  const cards = all(notes, node => hasClass(node, 'note'));
  const links = all(notes, node => node.tagName === 'a' && hasClass(node, 'note-link'));
  assert.equal(links.length, cards.length);
  assert.equal(new Set(links.map(node => attr(node, 'href'))).size, links.length);
  for (const link of links) {
    assert.ok(hasClass(link, 'note-link'));
    assert.match(attr(link, 'href'), /^notes\/[a-z0-9-]+\.pdf$/);
    await fs.access(new URL(attr(link, 'href'), root));
  }
  const courseGroup = all(notes, node => attr(node, 'aria-labelledby') === 'notes-courses')[0];
  for (const summary of all(notes, node => hasClass(node, 'notes-summary')))
    assert.doesNotMatch(normalize(text(summary)), /\blectures?\b/i);
  for (const card of courseGroup ? all(courseGroup, node => hasClass(node, 'note')) : []) {
    assert.equal(attr(card, 'style'), undefined);
    const children = card.childNodes.filter(node => node.tagName);
    assert.deepEqual(children.map(node => attr(node, 'class')), ['note-link', 'note-byline']);
    assert.match(normalize(text(children[1])), /^.+ · .+ · Course Link$/);
    const sources = all(card, node => node.tagName === 'a' && hasClass(node, 'course-source'));
    assert.equal(sources.length, 1);
    assert.match(attr(sources[0], 'href'), /^https?:\/\//);
    assert.match(attr(sources[0], 'aria-label'), /^Course Link: .+/);
    assert.equal(normalize(text(sources[0])), 'Course Link');
  }
  for (const group of all(notes, node => hasClass(node, 'notes-group')))
    assert.ok(all(group, node => hasClass(node, 'note')).length > 0);
});

test('education and employment use separate month ranges and the requested teams', async () => {
  const doc = await document();
  const dates = all(doc, node => hasClass(node, 'entry-dates'));
  assert.deepEqual(dates.map(node => normalize(text(node))), [
    'Sept 2025 – Dec 2026', 'Sept 2020 – Jun 2025',
    'Jun 2026 – Sept 2026', 'Apr 2024 – Sept 2024',
  ]);
  for (const date of dates) assert.equal(all(date, node => node.tagName === 'time').length, 2);
  assert.equal(all(doc, node => hasClass(node, 'hero-description')).length, 0);
  const education = all(doc, node => attr(node, 'id') === 'education')[0];
  assert.deepEqual(all(education, node => hasClass(node, 'entry-detail')).map(node => normalize(text(node))), [
    'Specialization: Foundations of Artificial Intelligence',
    'Specialization: Algorithms & Data Structures, Artificial Intelligence',
  ]);
  const experience = all(doc, node => attr(node, 'id') === 'experience')[0];
  assert.deepEqual(all(experience, node => hasClass(node, 'entry-detail')).map(node => normalize(text(node))),
    ['Team: MATLAB Data Analysis', 'Team: Investment Process Engineering, Portfolio Analytics']);
});

test('new sections include publication status, teaching courses, locations, and book subtitles', async () => {
  const doc = await document();
  const publication = all(doc, node => attr(node, 'id') === 'publications')[0];
  assert.match(text(publication), /Coming soon\.\.\./);
  assert.equal(all(doc, node => hasClass(node, 'entry-location')).length, 4);
  const teaching = all(doc, node => attr(node, 'id') === 'teaching')[0];
  assert.equal(all(teaching, node => node.tagName === 'li').length, 7);
  const main = all(doc, node => node.tagName === 'main')[0];
  assert.equal(all(main, node => hasClass(node, 'section-description')).length, 0);
  for (const heading of all(main, node => node.tagName === 'h2'))
    assert.ok(hasClass(heading, 'sr-only'));
  for (const note of all(doc, node => hasClass(node, 'note')))
    assert.ok(normalize(text(all(note, node => hasClass(node, 'note-byline'))[0])).length > 10);
});

test('each location sits with its dates in a separate metadata column', async () => {
  const doc = await document();
  const columns = all(doc, node => hasClass(node, 'entry-meta'));
  assert.equal(columns.length, 4);
  for (const column of columns) {
    assert.equal(all(column, node => hasClass(node, 'entry-dates')).length, 1);
    assert.equal(all(column, node => hasClass(node, 'entry-location')).length, 1);
  }
  assert.equal(all(doc, node => hasClass(node, 'entry-summary')).length, 4);
});

test('AI in pedagogy retains its verified date and exact body without the introductory note', async () => {
  const blog = all(await document(), node => attr(node, 'id') === 'blog')[0];
  const post = all(blog, node => node.tagName === 'article' && attr(node, 'id') === 'ai-in-pedagogy')[0];
  const blocks = all(post, node => ['p', 'li'].includes(node.tagName)).map(text);
  const published = all(post, node => node.tagName === 'time')[0];
  assert.equal(attr(published, 'datetime'), '2026-12-14');
  assert.equal(text(published), 'December 14, 2026');
  assert.equal(blocks.length, 9);
  assert.equal(all(post, node => node.tagName === 'img').length, 0);
  const digest = createHash('sha256').update(blocks.join('\n\n') + '\n').digest('hex');
  assert.equal(digest, '5679093b148719f6baa9d427b2593163116e5c51af663ea53f0a9548a1ee1c9b');
});
