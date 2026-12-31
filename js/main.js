import { initNav } from './nav.js';
import { loadListings, renderListings, applyImageFallback } from './listings.js';
import { initSearch } from './search.js';

initNav();

document.querySelectorAll('img[data-fallback]').forEach(applyImageFallback);

const year = document.getElementById('year');
if (year) year.textContent = String(new Date().getFullYear());

// Footer newsletter is visual only for now.
const newsletter = document.getElementById('newsletter-form');
newsletter?.addEventListener('submit', (event) => {
  event.preventDefault();
  const note = document.getElementById('newsletter-note');
  if (note) note.textContent = "Thanks! Newsletter sign-up isn't connected yet.";
});

// Rent-mode copy. Buy-mode copy is whatever the page already says.
const RENT_COPY = {
  heading: 'Featured rentals',
  empty: 'No rentals match those filters. Try widening your search.',
};

/** Nav links for the two modes: [data-mode-link="buy|rent"], or the Buy/Rent hrefs inside <nav>. */
function modeLinks() {
  const tagged = Array.from(document.querySelectorAll('a[data-mode-link]'));
  if (tagged.length > 0) {
    return tagged.map((link) => ({ link, mode: link.dataset.modeLink === 'rent' ? 'rent' : 'buy' }));
  }
  return Array.from(document.querySelectorAll('nav a[href="./"], nav a[href="?mode=rent"]')).map((link) => ({
    link,
    mode: link.getAttribute('href') === '?mode=rent' ? 'rent' : 'buy',
  }));
}

function createModeChangeHandler() {
  const heading = document.getElementById('featured-heading');
  const emptyText = document.getElementById('listings-empty-text');
  const buyCopy = {
    heading: heading?.textContent ?? '',
    empty: emptyText?.textContent ?? '',
  };
  const links = modeLinks();

  return (mode) => {
    const copy = mode === 'rent' ? RENT_COPY : buyCopy;
    if (heading) heading.textContent = copy.heading;
    if (emptyText) emptyText.textContent = copy.empty;
    for (const { link, mode: linkMode } of links) {
      if (linkMode === mode) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
  };
}

async function start() {
  const grid = document.getElementById('listings-grid');
  const errorEl = document.getElementById('listings-error');
  const form = document.getElementById('search-form');
  if (!grid) return;

  // Clear any message the inline file:// script may have shown; this module is running.
  if (errorEl) {
    errorEl.textContent = '';
    errorEl.hidden = true;
  }

  const loading = document.createElement('p');
  loading.className = 'loading';
  loading.textContent = 'Loading homes…';
  grid.replaceChildren(loading);
  grid.setAttribute('aria-busy', 'true');

  try {
    const listings = await loadListings();
    // Pass every featured listing; initSearch filters by mode.
    initSearch({
      form,
      listings,
      render: (results) => renderListings(grid, results),
      countEl: document.getElementById('results-count'),
      emptyEl: document.getElementById('listings-empty'),
      errorEl: document.getElementById('search-error'),
      resetButton: document.getElementById('reset-filters'),
      onModeChange: createModeChangeHandler(),
    });
  } catch (error) {
    console.error(error);
    grid.replaceChildren();
    // Without data the filters can't work, so stop the form doing a native reload.
    const submit = form?.querySelector('button[type="submit"]');
    if (submit) submit.disabled = true;
    if (errorEl) {
      errorEl.textContent = window.location.protocol === 'file:'
        ? "We couldn't load the featured homes. Browsers block this when the page is opened as a file, so serve the folder with a local web server (see README)."
        : "We couldn't load the featured homes right now. Please try again later.";
      errorEl.hidden = false;
    }
  } finally {
    grid.removeAttribute('aria-busy');
  }
}

start();
