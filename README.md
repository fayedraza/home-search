# Hearth: home-search front page

A static front page for a home-search site:

- a split hero
- a pill search bar (Buy/Rent toggle, location, price, bedrooms)
- featured listings, both for sale and to rent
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

To open the page in rent mode, go to `http://localhost:8080/?mode=rent`.

## Run the tests

```sh
npm install        # once; installs jsdom for the page tests
npm test
```

This uses Node's built-in test runner (`node:test`). Any file named `*.test.js` is picked up.

- `tests/listings-data.test.js` checks that `data/listings.json` has the expected shape.
- `tests/search-filter.test.js` unit-tests the filtering in `js/search.js`.
- `tests/front-page.test.js` loads `index.html` and `js/main.js` in jsdom and drives the search form. Its expected addresses come from `data/listings.json`, so update them if you edit the sample listings. The page starts in buy mode, so rental listings only appear in these tests after switching to rent or loading `?mode=rent`.

`tests/helpers/page-harness.js` is shared test code, not a test file.

## Project layout

```
index.html            page markup (includes the Buy/Rent toggle and nav links)
css/tokens.css        colours, radii, shadows, spacing (edit the palette here)
css/base.css          reset, typography, focus styles, utilities
css/layout.css        header, hero, sections, grids, footer
css/components.css    buttons, chips, search bar and Buy/Rent toggle, cards, how-it-works
js/config.js          locale, currency, data URL, search modes, buy and rent price options, bedroom options
js/listings.js        loads and renders listing cards, works out each listing's buy/rent mode
js/search.js          search form, buy/rent mode, filtering, URL sync, results count
js/nav.js             mobile menu toggle
js/main.js            entry point (type="module"); updates heading, empty text and nav for the mode
data/listings.json    sample listings (l-001 … l-009 for sale, r-001 … r-005 to rent)
assets/images/        hero.jpg, listings/l-001.jpg … l-009.jpg, listings/r-001.jpg … r-005.jpg, placeholder.svg, favicon.svg
tests/                *.test.js and helpers/
```

## Common edits

- **Listings:** edit `data/listings.json`. Each entry needs:
  - `id`, `title`, `address`, `neighbourhood`, `city`
  - `price`, `beds`, `baths`, `sqft`
  - `image` (a relative path), `imageAlt`
  - `featured` (true or false)

  `zip` is optional. Only entries with `"featured": true` are shown, whether they are for sale or to rent. Run `npm test` afterwards to catch typos.
- **Listing type:** each entry should also have `listingType`, either `"sale"` or `"rent"`.
  - `"sale"` listings appear in Buy mode. `price` is the asking price.
  - `"rent"` listings appear in Rent mode. `price` is the **monthly** rent, as a plain number (for example `1250`). Cards show it as "$1,250/mo".
  - If `listingType` is missing or has any other value, the listing is treated as `"sale"`. Older data keeps working, but a typo such as `"rental"` or `"Rent"` silently puts a rental in Buy mode. Use exactly `"rent"`.
- **Photos:** add `assets/images/hero.jpg` (about 1440×1120) and listing photos in `assets/images/listings/` (about 800×600). The sample data expects `l-00N.jpg` for sale listings and `r-00N.jpg` for rentals. Any missing photo falls back to `placeholder.svg`. Use only images you are licensed to use, and don't hot-link stock photo sites.
- **Colours, spacing, radii:** change the custom properties in `css/tokens.css`. Check text contrast after changing any colour. Buttons and the selected Buy/Rent segment use `--color-primary-dk`, because white text on `--color-primary` does not pass WCAG AA at normal sizes.
- **Currency, locale, price and bedroom options:** edit `js/config.js`:
  - `PRICE_STEPS`: the Min/Max price options in Buy mode, for example `[100000, 200000, …]`. They are shown in compact form ("$100K").
  - `RENT_PRICE_STEPS`: the Min/Max rent options in Rent mode, per month. The default is `[500, 1000, 1500, 2000, 3000, 5000]`. They are shown in full ("$1,500").
  - In both lists, the last step appears as "N+" in the Min list.
  - `RENT_PERIOD_LABEL`: the suffix on rent prices. `short` is shown on the card ("/mo"). `long` is what screen readers hear ("per month").
  - `BED_OPTIONS`: shown as "N+". These are shared by both modes.
  - `MODES` and `DEFAULT_MODE`: the search modes (`buy`, `rent`) and the one used when the URL has no `mode`. Leave these as they are unless you also change the toggle in `index.html`.
- **Fonts:** Inter is loaded from Google Fonts. Self-host it in `assets/fonts/` to avoid third-party requests.

## Search behaviour

**Buy and Rent modes.** The search bar starts with a Buy/Rent toggle, built as a native radio group, so arrow keys switch between the two options.

- Buy shows only `"sale"` listings, and Rent shows only `"rent"` listings.
- The results count, the "Featured homes" / "Featured rentals" heading and the empty-state text all follow the current mode. For example, Rent mode shows "Showing all 5 featured rentals" or "2 rentals match your search (of 5 featured)".
- The Buy and Rent links in the header nav open the page in that mode. The link for the active mode is marked with `aria-current="page"`.

**Switching mode.**

- Your location and bedrooms are kept.
- The price lists are rebuilt for the new mode: the sale prices for Buy and the monthly rents for Rent. Both lists go back to "Any".
- In Rent mode, the price labels read "Min rent" and "Max rent".
- The results update straight away, without pressing Search.

**Filtering.** Submitting the form filters the featured listings for the current mode in the browser.

- The location search matches `address`, `neighbourhood`, `city` and `zip`, and every word you type must match.
- In Rent mode, the min/max filters compare against the monthly rent.
- If the minimum is higher than the maximum, the page shows an inline message instead of filtering ("…minimum rent…" in Rent mode).

**Reset filters.** This clears location, price and bedrooms but keeps the current mode.

**URL parameters.** Filters are reflected in the URL (`?mode=&location=&minPrice=&maxPrice=&beds=`), so a filtered view can be bookmarked or shared.

- `mode=rent` selects Rent mode. Buy is the default and is left out of the URL.
- Any other `mode` value falls back to Buy.
- `minPrice` and `maxPrice` must be one of the options for that mode. For example, `?mode=rent&minPrice=1500&maxPrice=3000` works. A value that isn't in the list falls back to "Any".

**Rent prices for screen readers.** On rental cards, the "/mo" suffix is hidden from screen readers, and a visually hidden "per month" is read instead. A rental card therefore reads as "$1,250 per month".
