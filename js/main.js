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
    initSearch({
      form,
      listings,
      render: (results) => renderListings(grid, results),
      countEl: document.getElementById('results-count'),
      emptyEl: document.getElementById('listings-empty'),
      errorEl: document.getElementById('search-error'),
      resetButton: document.getElementById('reset-filters'),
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
