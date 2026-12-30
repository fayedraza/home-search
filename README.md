# Hearth: home-search front page

A static front page for a home-search site:

- a split hero
- a pill search bar (location, price, bedrooms)
- featured listings
- a "How it works" strip

It uses plain HTML, CSS and ES-module JavaScript, with no build step and no backend.

> "Hearth" is a placeholder brand name. Replace it in `index.html` (header, footer and `<title>`) and in this README.

## Run it locally

The page loads `data/listings.json` with `fetch`. Browsers block that, and some also block module scripts, when the page is opened as a file (`file://`). Serve the folder over HTTP instead.

With Node.js 20 or newer:

```sh
npm install
npm start          # serves at http://localhost:8080
# or
npm run dev        # same, and opens the browser
```

Caching is disabled, so a normal reload picks up your edits.

Without Node, any static server works:

```sh
python -m http.server 8080
# then open http://localhost:8080
```

## Run the tests

```sh
npm install        # once; installs jsdom for the page tests
npm test
```

This uses Node's built-in test runner (`node:test`). Any file named `*.test.js` is picked up.

- `tests/listings-data.test.js` checks that `data/listings.json` has the expected shape.
- `tests/search-filter.test.js` unit-tests the filtering in `js/search.js`.
- `tests/front-page.test.js` loads `index.html` and `js/main.js` in jsdom and drives the search form. Its expected addresses come from `data/listings.json`, so update them if you edit the sample listings.

`tests/helpers/page-harness.js` is shared test code, not a test file.

## Project layout

```
index.html            page markup
css/tokens.css        colours, radii, shadows, spacing (edit the palette here)
css/base.css          reset, typography, focus styles, utilities
css/layout.css        header, hero, sections, grids, footer
css/components.css    buttons, chips, search bar, cards, how-it-works
js/config.js          locale, currency, data URL, price and bedroom options
js/listings.js        loads and renders listing cards
js/search.js          search form, filtering, URL sync, results count
js/nav.js             mobile menu toggle
js/main.js            entry point (type="module")
data/listings.json    sample listings
assets/images/        hero.jpg, listings/l-001.jpg … l-009.jpg, placeholder.svg, favicon.svg
tests/                *.test.js and helpers/
```

## Common edits

- **Listings:** edit `data/listings.json`. Each entry needs:
  - `id`, `title`, `address`, `neighbourhood`, `city`
  - `price`, `beds`, `baths`, `sqft`
  - `image` (a relative path), `imageAlt`
  - `featured` (true or false)

  `zip` is optional. Only entries with `"featured": true` are shown. Run `npm test` afterwards to catch typos.
- **Photos:** add `assets/images/hero.jpg` (about 1440×1120) and `assets/images/listings/l-00N.jpg` (about 800×600). Any missing photo falls back to `placeholder.svg`. Use only images you are licensed to use, and don't hot-link stock photo sites.
- **Colours, spacing, radii:** change the custom properties in `css/tokens.css`. Check text contrast after changing any colour. Buttons use `--color-primary-dk`, because white text on `--color-primary` does not pass WCAG AA at normal sizes.
- **Currency, locale, price and bedroom options:** edit `js/config.js`.
- **Fonts:** Inter is loaded from Google Fonts. Self-host it in `assets/fonts/` to avoid third-party requests.

## Search behaviour

Submitting the form filters the featured listings in the browser. The location search matches `address`, `neighbourhood`, `city` and `zip`, and every word you type must match. Filters are reflected in the URL (`?location=&minPrice=&maxPrice=&beds=`), so a filtered view can be bookmarked or shared. If the minimum price is higher than the maximum, the page shows an inline message instead of filtering.
