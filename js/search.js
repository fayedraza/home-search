import { PRICE_STEPS, BED_OPTIONS, LOCALE, CURRENCY } from './config.js';

const compactPrice = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: CURRENCY,
  notation: 'compact',
  maximumFractionDigits: 1,
});

const NUMERIC_FIELDS = ['minPrice', 'maxPrice', 'beds'];

function addOptions(select, values, labelFor) {
  for (const value of values) {
    const option = document.createElement('option');
    option.value = String(value);
    option.textContent = labelFor(value);
    select.append(option);
  }
}

function populateOptions(form) {
  const last = PRICE_STEPS[PRICE_STEPS.length - 1];
  addOptions(form.elements.minPrice, PRICE_STEPS, (v) =>
    v === last ? `${compactPrice.format(v)}+` : compactPrice.format(v));
  addOptions(form.elements.maxPrice, PRICE_STEPS, (v) => compactPrice.format(v));
  addOptions(form.elements.beds, BED_OPTIONS, (v) => `${v}+`);
}

function toNumber(value) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function readFilters(form) {
  return {
    location: form.elements.location.value.trim(),
    minPrice: toNumber(form.elements.minPrice.value),
    maxPrice: toNumber(form.elements.maxPrice.value),
    beds: toNumber(form.elements.beds.value),
  };
}

/** Fill the form from ?location=&minPrice=&maxPrice=&beds= */
function fillFormFromURL(form) {
  const params = new URLSearchParams(window.location.search);
  form.elements.location.value = (params.get('location') ?? '').slice(0, 100);
  for (const name of NUMERIC_FIELDS) {
    const select = form.elements[name];
    const value = params.get(name) ?? '';
    select.value = value;
    // Values that aren't among the options fall back to "Any".
    if (select.value !== value) select.value = '';
  }
}

function writeFiltersToURL(filters) {
  const params = new URLSearchParams();
  if (filters.location) params.set('location', filters.location);
  for (const name of NUMERIC_FIELDS) {
    if (filters[name] !== null) params.set(name, String(filters[name]));
  }
  const query = params.toString();
  const url = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
  window.history.replaceState(null, '', url);
}

function hasFilters(filters) {
  return Boolean(filters.location) || NUMERIC_FIELDS.some((name) => filters[name] !== null);
}

function matches(listing, filters) {
  if (filters.minPrice !== null && listing.price < filters.minPrice) return false;
  if (filters.maxPrice !== null && listing.price > filters.maxPrice) return false;
  if (filters.beds !== null && listing.beds < filters.beds) return false;
  if (filters.location) {
    const haystack = [listing.address, listing.neighbourhood, listing.city, listing.zip]
      .filter(Boolean)
      .join(' ')
      .toLocaleLowerCase(LOCALE);
    const terms = filters.location.toLocaleLowerCase(LOCALE).split(/[\s,]+/).filter(Boolean);
    if (!terms.every((term) => haystack.includes(term))) return false;
  }
  return true;
}

export function filterListings(listings, filters) {
  return listings.filter((listing) => matches(listing, filters));
}

function describe(count, total, filtered) {
  if (!filtered) {
    return `Showing all ${total} featured ${total === 1 ? 'home' : 'homes'}`;
  }
  return `${count} ${count === 1 ? 'home matches' : 'homes match'} your search (of ${total} featured)`;
}

/**
 * Wire up the search form.
 * @param {object} opts
 * @param {HTMLFormElement} opts.form
 * @param {Array} opts.listings     all featured listings
 * @param {(results: Array) => void} opts.render
 * @param {HTMLElement} opts.countEl  aria-live results count
 * @param {HTMLElement} opts.emptyEl  empty-state container
 * @param {HTMLElement} opts.errorEl  inline validation message
 * @param {HTMLButtonElement} [opts.resetButton]
 */
export function initSearch({ form, listings, render, countEl, emptyEl, errorEl, resetButton }) {
  const total = listings.length;
  const maxSelect = form.elements.maxPrice;

  populateOptions(form);
  fillFormFromURL(form);

  function priceRangeInvalid(filters) {
    return filters.minPrice !== null && filters.maxPrice !== null && filters.minPrice > filters.maxPrice;
  }

  function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = false;
    maxSelect.setAttribute('aria-invalid', 'true');
  }

  function clearError() {
    errorEl.textContent = '';
    errorEl.hidden = true;
    maxSelect.removeAttribute('aria-invalid');
  }

  function showResults(results, filtered) {
    render(results);
    emptyEl.hidden = results.length > 0;
    countEl.textContent = describe(results.length, total, filtered);
  }

  function apply({ updateURL = true, focusOnError = true } = {}) {
    const filters = readFilters(form);
    if (priceRangeInvalid(filters)) {
      showError('The minimum price must be lower than or equal to the maximum price.');
      if (focusOnError) maxSelect.focus();
      return false;
    }
    clearError();
    showResults(filterListings(listings, filters), hasFilters(filters));
    if (updateURL) writeFiltersToURL(filters);
    return true;
  }

  // Initial state: everything, then whatever the URL asks for.
  showResults(listings, false);
  apply({ updateURL: false, focusOnError: false });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    apply();
  });

  // Clear a stale price error as soon as the range becomes valid again.
  for (const name of ['minPrice', 'maxPrice']) {
    form.elements[name].addEventListener('change', () => {
      if (!errorEl.hidden && !priceRangeInvalid(readFilters(form))) clearError();
    });
  }

  resetButton?.addEventListener('click', () => {
    form.reset();
    apply();
    form.elements.location.focus();
  });

  return { apply };
}
