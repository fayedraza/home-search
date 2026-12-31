import { DATA_URL, LOCALE, CURRENCY, PLACEHOLDER_IMAGE, RENT_PERIOD_LABEL } from './config.js';

const priceFormatter = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: CURRENCY,
  maximumFractionDigits: 0,
});
const numberFormatter = new Intl.NumberFormat(LOCALE);

// Favourites are visual only and kept in memory so they survive re-filtering.
const savedIds = new Set();

const HEART_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
  '<path d="M12 20.5 4.7 13.4a4.8 4.8 0 0 1 6.8-6.8l.5.5.5-.5a4.8 4.8 0 0 1 6.8 6.8z"/></svg>';

/** Search mode of a listing. Missing or unknown listingType means "for sale" (buy). */
export function listingMode(listing) {
  return listing && listing.listingType === 'rent' ? 'rent' : 'buy';
}

/** Plain currency string. For rentals the per-month suffix is added in the DOM. */
export function formatPrice(value) {
  return priceFormatter.format(value);
}

/** Swap in the placeholder image if a photo is missing or broken. */
export function applyImageFallback(img) {
  const useFallback = () => {
    if (img.dataset.fallbackApplied) return;
    img.dataset.fallbackApplied = 'true';
    img.src = PLACEHOLDER_IMAGE;
  };
  img.addEventListener('error', useFallback);
  // The error may have fired before this module ran (e.g. the hero image).
  if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) {
    useFallback();
  }
}

/** Fetch listings and keep the featured ones (both sale and rent). */
export async function loadListings(url = DATA_URL) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not load listings (HTTP ${response.status})`);
  }
  const data = await response.json();
  if (!Array.isArray(data)) {
    throw new Error('Listings data must be a JSON array');
  }
  return data.filter((listing) => listing && listing.featured);
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function plural(count, one, many) {
  return `${numberFormatter.format(count)} ${count === 1 ? one : many}`;
}

function createPriceChip(listing) {
  const price = el('p', 'chip chip-price', formatPrice(listing.price));
  if (listingMode(listing) === 'rent') {
    // Visible "/mo", read aloud as "per month".
    const short = el('span', 'price-period', RENT_PERIOD_LABEL.short);
    short.setAttribute('aria-hidden', 'true');
    price.append(short, el('span', 'visually-hidden', ` ${RENT_PERIOD_LABEL.long}`));
  }
  return price;
}

export function createCard(listing) {
  const card = el('article', 'card');

  // Media: image, price chip, favourite button
  const media = el('div', 'card-media');
  const img = document.createElement('img');
  img.alt = listing.imageAlt || '';
  img.width = 800;
  img.height = 600;
  img.loading = 'lazy';
  img.decoding = 'async';
  applyImageFallback(img);
  img.src = listing.image || PLACEHOLDER_IMAGE;

  const price = createPriceChip(listing);

  const fav = el('button', 'fav');
  fav.type = 'button';
  fav.innerHTML = HEART_SVG;
  fav.setAttribute('aria-label', `Save ${listing.address}`);
  fav.setAttribute('aria-pressed', String(savedIds.has(listing.id)));
  fav.addEventListener('click', () => {
    const pressed = fav.getAttribute('aria-pressed') !== 'true';
    fav.setAttribute('aria-pressed', String(pressed));
    if (pressed) savedIds.add(listing.id);
    else savedIds.delete(listing.id);
  });

  media.append(img, price, fav);

  // Body
  const body = el('div', 'card-body');
  const title = el('h3', 'card-title', listing.address);
  const subtitle = el('p', 'card-subtitle', listing.title);

  const meta = el('ul', 'card-meta');
  meta.setAttribute('aria-label', 'Home details');
  meta.append(
    el('li', '', plural(listing.beds, 'bed', 'beds')),
    el('li', '', plural(listing.baths, 'bath', 'baths')),
    el('li', '', `${numberFormatter.format(listing.sqft)} sq ft`),
  );

  const tag = el('span', 'tag', listing.neighbourhood);

  body.append(title, subtitle, meta, tag);
  card.append(media, body);
  return card;
}

export function renderListings(grid, listings) {
  grid.replaceChildren(...listings.map(createCard));
}
