const aliases = {
  'education-uchicago': 'education', 'education-drexel': 'education',
  'experience-mathworks': 'experience', 'experience-resolution': 'experience',
  'project-surface': 'personal-projects', 'project-congestion': 'personal-projects',
  'industry-experience': 'experience', 'personal-notes': 'notes',
  projects: 'personal-projects', contact: 'notes', main: 'top',
};

export function resolveScene(hash, ids) {
  let id;
  try { id = decodeURIComponent(hash.replace(/^#/, '')); } catch { return 'top'; }
  if (id.startsWith('blog/')) id = 'blog';
  id = aliases[id] || id || 'top';
  return ids.includes(id) ? id : 'top';
}

// The article is the single source for its list title, date, and permanent link.
function createBlogIndex(blog) {
  const list = blog.querySelector('#blog-index');
  const back = blog.querySelector('.blog-back');
  const posts = new Map();
  const articles = [...blog.querySelectorAll('.blog-post')];
  const date = article => article.querySelector('time').dateTime;
  articles.sort((a, b) => date(b).localeCompare(date(a)));
  for (const article of articles) {
    const item = document.createElement('li');
    item.className = 'note';
    const link = document.createElement('a');
    link.className = 'note-link';
    link.href = `#blog/${article.id}`;
    link.textContent = article.querySelector('h3').textContent;
    item.append(link, article.querySelector('time').cloneNode(true));
    list.append(item);
    posts.set(link.hash, { article, link });
  }
  return { list, back, posts };
}

export function createNavigation({ scenes, onChange, signal }) {
  const ids = scenes.map(scene => scene.id);
  const { list, back, posts } = createBlogIndex(document.getElementById('blog'));
  let current, currentPost;
  const hint = document.querySelector('.navigation-hint');
  const readingPanels = scenes.filter(scene => scene.nextElementSibling?.matches('.scroll-hint'));
  const updateScrollHint = () => {
    for (const panel of readingPanels) {
      const hasMore = panel === current && panel.scrollHeight - panel.clientHeight - panel.scrollTop > 1;
      panel.nextElementSibling.hidden = !hasMore;
      panel.toggleAttribute('data-has-more', hasMore);
    }
  };
  if (hint) hint.hidden = false;
  const on = (target, name, handler) => target.addEventListener(name, handler, { signal });
  function select() {
    const id = resolveScene(location.hash, ids);
    const selected = scenes.find(scene => scene.id === id);
    const page = id === 'top' ? 'about' : id === 'personal-projects' ? 'projects' : id;
    const previous = current;
    const post = posts.get(location.hash);
    const previousPost = currentPost;
    const moveFocus = previous?.contains(document.activeElement);
    if (post !== previousPost) {
      if (previousPost) previousPost.article.hidden = true;
      if (post) post.article.hidden = false;
      list.hidden = !!post;
      back.hidden = !post;
      currentPost = post;
    }
    current = selected;
    for (const scene of scenes) {
      const active = scene === selected;
      scene.toggleAttribute('data-current-scene', active);
      scene.hidden = !active;
      scene.inert = !active;
    }
    document.body.dataset.page = page;
    for (const link of document.querySelectorAll('.site-index a')) {
      if (link.dataset.page === page) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    if (previous !== selected || post !== previousPost) {
      selected.scrollTop = 0;
      const title = post?.link.textContent || selected.querySelector('h2')?.textContent || page;
      document.title = page === 'about' ? 'Mihir Rao' : `${title} · Mihir Rao`;
      if (previous === selected && !post) {
        previousPost.link.focus();
      } else if (moveFocus || previous === selected) {
        if (!selected.hasAttribute('tabindex')) selected.tabIndex = -1;
        selected.focus({ preventScroll: true });
      }
      onChange?.(selected);
      requestAnimationFrame(updateScrollHint);
    }
  }
  on(document, 'click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest?.('a[href^="#"]');
    if (!link) return;
    event.preventDefault();
    if (link.classList.contains('skip-link')) {
      current.tabIndex = -1;
      current.focus({ preventScroll: true });
      return;
    }
    const hash = posts.has(link.hash) ? link.hash : `#${resolveScene(link.hash, ids)}`;
    if (location.hash !== hash) history.pushState(null, '', hash);
    select();
  });
  function step(direction) {
    const index = ids.indexOf(current.id);
    const id = ids[(index + direction + ids.length) % ids.length];
    if (id === current.id) return false;
    history.pushState(null, '', `#${id}`);
    select();
    return true;
  }

  on(document, 'keydown', event => {
    if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
        event.shiftKey || event.target.closest?.('.world, input, textarea, select, [contenteditable]')) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    if (step(event.key === 'ArrowRight' ? 1 : -1) && hint) hint.hidden = true;
  });
  if (readingPanels.length) {
    const observer = new ResizeObserver(updateScrollHint);
    for (const panel of readingPanels) {
      on(panel, 'scroll', updateScrollHint);
      observer.observe(panel);
      for (const entry of panel.querySelectorAll('.entry, .blog-post')) observer.observe(entry);
    }
    signal.addEventListener('abort', () => observer.disconnect(), { once: true });
  }
  on(window, 'hashchange', select);
  on(window, 'popstate', select);
  select();
  return { current: () => current };
}
