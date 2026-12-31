import {
  PRICE_STEPS,
  RENT_PRICE_STEPS,
  BED_OPTIONS,
  LOCALE,
  CURRENCY,
  MODES,
  DEFAULT_MODE,
} from './config.js';
import { listingMode } from './listings.js';

const compactPrice = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: CURRENCY,
  notation: 'compact',
  maximumFractionDigits: 1,
});

const fullPrice = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: CURRENCY,
  maximumFractionDigits: 0,
});

const NUMERIC_FIELDS = ['minPrice', 'maxPrice', 'beds'];

const MODE_TEXT = {
  buy: {
    one: 'home',
    many: 'homes',
    minLabel: 'Min price',
    maxLabel: 'Max price',
    priceError: 'The minimum price must be lower than or equal to the maximum price.',
  },
  rent: {
    one: 'rental',
    many: 'rentals',
    minLabel: 'Min rent',
    maxLabel: 'Max rent',
    priceError: 'The minimum rent must be lower than or equal to the maximum rent.',
  },
};

function textFor(mode) {
  return MODE_TEXT[mode] ?? MODE_TEXT.buy;
}

function normaliseMode(value) {
  return MODES.includes(value) ? value : DEFAULT_MODE;
}

/** Current mode from the radio group; buy-only if the toggle isn't in the page. */
function getMode(form) {
  const input = form.elements.mode;
  return normaliseMode(input ? input.value : DEFAULT_MODE);
}

function setMode(form, mode) {
  const input = form.elements.mode;
  if (input) input.value = mode;
}

function addOptions(select, values, labelFor) {
  for (const value of values) {
    const option = document.createElement('option');
    option.value = String(value);
    option.textContent = labelFor(value);
    select.append(option);
  }
}

/** Rebuild the min/max price options for a mode, keeping the "Any" option. Leaves both on "Any". */
function populatePriceOptions(form, mode) {
  const isRent = mode === 'rent';
  const steps = isRent ? RENT_PRICE_STEPS : PRICE_STEPS;
  const fmt = isRent ? (v) => fullPrice.format(v) : (v) => compactPrice.format(v);
  const last = steps[steps.length - 1];
  const text = textFor(mode);

  for (const name of ['minPrice', 'maxPrice']) {
    const select = form.elements[name];
    const any = Array.from(select.options).find((option) => option.value === '');
    select.replaceChildren(...(any ? [any] : []));
    addOptions(select, steps, (v) => (name === 'minPrice' && v === last ? `${fmt(v)}+` : fmt(v)));
    select.value = '';
  }

  const minLabel = document.getElementById('min-price-label');
  const maxLabel = document.getElementById('max-price-label');
  if (minLabel) minLabel.textContent = text.minLabel;
  if (maxLabel) maxLabel.textContent = text.maxLabel;
}

function populateBedOptions(form) {
  addOptions(form.elements.beds, BED_OPTIONS, (v) => `${v}+`);
}

function toNumber(value) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function readFilters(form) {
  return {
    mode: getMode(form),
    location: form.elements.location.value.trim(),
    minPrice: toNumber(form.elements.minPrice.value),
    maxPrice: toNumber(form.elements.maxPrice.value),
    beds: toNumber(form.elements.beds.value),
  };
}

/**
 * Fill the form from ?mode=&location=&minPrice=&maxPrice=&beds=
 * The mode is set first so the price options match before min/max are assigned.
 */
function fillFormFromURL(form) {
  const params = new URLSearchParams(window.location.search);
  setMode(form, normaliseMode(params.get('mode')));
  const mode = getMode(form);
  populatePriceOptions(form, mode);

  form.elements.location.value = (params.get('location') ?? '').slice(0, 100);
  for (const name of NUMERIC_FIELDS) {
    const select = form.elements[name];
    const value = params.get(name) ?? '';
    select.value = value;
    // Values that aren't among the options fall back to "Any".
    if (select.value !== value) select.value = '';
  }
  return mode;
}

function writeFiltersToURL(filters) {
  const params = new URLSearchParams();
  if (filters.mode && filters.mode !== DEFAULT_MODE) params.set('mode', filters.mode);
  if (filters.location) params.set('location', filters.location);
  for (const name of NUMERIC_FIELDS) {
    if (filters[name] !== null) params.set(name, String(filters[name]));
  }
  const query = params.toString();
  const url = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
  window.history.replaceState(null, '', url);
}

/** The mode alone doesn't count as a filter: rent with nothing else is "all rentals". */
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
  return listings.filter(
    (listing) => (!filters.mode || listingMode(listing) === filters.mode) && matches(listing, filters),
  );
}

function describe(count, total, filtered, mode) {
  const { one, many } = textFor(mode);
  if (!filtered) {
    if (total === 0) return `No featured ${many} right now`;
    return `Showing all ${total} featured ${total === 1 ? one : many}`;
  }
  return `${count} ${count === 1 ? `${one} matches` : `${many} match`} your search (of ${total} featured)`;
}

/**
 * Wire up the search form.
 * @param {object} opts
 * @param {HTMLFormElement} opts.form
 * @param {Array} opts.listings     all featured listings (every mode)
 * @param {(results: Array) => void} opts.render
 * @param {HTMLElement} opts.countEl  aria-live results count
 * @param {HTMLElement} opts.emptyEl  empty-state container
 * @param {HTMLElement} opts.errorEl  inline validation message
 * @param {HTMLButtonElement} [opts.resetButton]
 * @param {(mode: string) => void} [opts.onModeChange]  called at init and whenever the mode changes
 */
export function initSearch({ form, listings, render, countEl, emptyEl, errorEl, resetButton, onModeChange }) {
  const maxSelect = form.elements.maxPrice;

  const byMode = {};
  for (const mode of MODES) byMode[mode] = [];
  for (const listing of listings) {
    const mode = listingMode(listing);
    (byMode[mode] ??= []).push(listing);
  }
  const listingsFor = (mode) => byMode[mode] ?? [];

  populateBedOptions(form);
  const initialMode = fillFormFromURL(form);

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

  function showResults(results, filtered, mode) {
    render(results);
    emptyEl.hidden = results.length > 0;
    countEl.textContent = describe(results.length, listingsFor(mode).length, filtered, mode);
  }

  function apply({ updateURL = true, focusOnError = true } = {}) {
    const filters = readFilters(form);
    if (priceRangeInvalid(filters)) {
      showError(textFor(filters.mode).priceError);
      if (focusOnError) maxSelect.focus();
      return false;
    }
    clearError();
    showResults(filterListings(listings, filters), hasFilters(filters), filters.mode);
    if (updateURL) writeFiltersToURL(filters);
    return true;
  }

  // Initial state: everything for the mode, then whatever the URL asks for.
  showResults(listingsFor(initialMode), false, initialMode);
  apply({ updateURL: false, focusOnError: false });
  onModeChange?.(initialMode);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    apply();
  });

  // Mode toggle: keep location and beds, reset the price range, apply at once.
  form.addEventListener('change', (event) => {
    if (event.target?.name !== 'mode') return;
    const mode = getMode(form);
    populatePriceOptions(form, mode);
    clearError();
    apply({ focusOnError: false });
    onModeChange?.(mode);
  });

  // Clear a stale price error as soon as the range becomes valid again.
  for (const name of ['minPrice', 'maxPrice']) {
    form.elements[name].addEventListener('change', () => {
      if (!errorEl.hidden && !priceRangeInvalid(readFilters(form))) clearError();
    });
  }

  // Reset clears the filters but keeps the current mode.
  resetButton?.addEventListener('click', () => {
    const mode = getMode(form);
    form.reset();
    setMode(form, mode);
    populatePriceOptions(form, mode);
    apply();
    form.elements.location.focus();
  });

  return { apply, getMode: () => getMode(form) };
}
