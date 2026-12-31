// Loads index.html + js/main.js in jsdom and checks that the search form
// filters the sample listings in data/listings.json, in buy and rent mode.
// Expected addresses below come from the sample data; update them if you edit it.
// Run with: npm test
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { loadPage, readSampleListings, jsonResponse } from "./helpers/page-harness.js";
import { PRICE_STEPS, RENT_PRICE_STEPS, BED_OPTIONS } from "../js/config.js";

let page;

afterEach(() => {
  page?.cleanup();
  page = undefined;
});

const sample = await readSampleListings();
const isRent = (listing) => listing.listingType === "rent";
const featured = sample.filter((listing) => listing.featured);
const buyFeatured = featured.filter((listing) => !isRent(listing));
const rentFeatured = featured.filter(isRent);

const featuredCount = buyFeatured.length;
const allFeaturedAddresses = buyFeatured.map((listing) => listing.address);
const rentCount = rentFeatured.length;
const allRentalAddresses = rentFeatured.map((listing) => listing.address);

const BUY_HEADING = "Featured homes";
const RENT_HEADING = "Featured rentals";

/* ---------- Buy mode (default) ---------- */

test("loads the sample listings and shows every featured home for sale", async () => {
  page = await loadPage();

  assert.deepEqual(page.requests, ["data/listings.json"]);
  assert.equal(page.mode(), "buy");
  assert.deepEqual(page.addresses(), allFeaturedAddresses);
  assert.equal(page.countText(), `Showing all ${featuredCount} featured homes`);
  assert.equal(page.emptyState().hidden, true);
  assert.equal(page.listingsError().hidden, true);
  assert.equal(page.consoleErrors.length, 0);
});

test("buy mode marks the Buy nav link as current and keeps the buy heading", async () => {
  page = await loadPage();

  assert.equal(page.heading(), BUY_HEADING);
  assert.equal(page.modeLink("buy").getAttribute("aria-current"), "page");
  assert.equal(page.modeLink("rent").hasAttribute("aria-current"), false);
});

test("populates the price and bedroom options", async () => {
  page = await loadPage();
  const { elements } = page.form;

  assert.equal(elements.minPrice.options.length, PRICE_STEPS.length + 1);
  assert.equal(elements.maxPrice.options.length, PRICE_STEPS.length + 1);
  assert.equal(elements.beds.options.length, BED_OPTIONS.length + 1);
  assert.equal(elements.minPrice.value, "");
  assert.equal(elements.maxPrice.value, "");
  assert.equal(elements.beds.value, "");
  assert.equal(page.document.getElementById("min-price-label").textContent, "Min price");
  assert.equal(page.document.getElementById("max-price-label").textContent, "Max price");
});

test("fills the form from the URL and filters on load", async () => {
  page = await loadPage({ query: "?location=harbourside&beds=4" });

  assert.equal(page.form.elements.location.value, "harbourside");
  assert.equal(page.form.elements.beds.value, "4");
  assert.deepEqual(page.addresses(), ["9 Harbour View, Harbourside"]);
  assert.equal(page.countText(), `1 home matches your search (of ${featuredCount} featured)`);
});

test("submitting a max price filters listings and updates the URL", async () => {
  page = await loadPage();
  page.setField("maxPrice", 300000);
  page.submit();

  assert.deepEqual(page.addresses(), [
    "7 Mill Lane, Apt 3B, Old Town",
    "22 Willow Close, Maple Heights",
    "41 Market Square, Apt 12, Old Town",
  ]);
  assert.equal(page.countText(), `3 homes match your search (of ${featuredCount} featured)`);
  assert.equal(page.query(), "?maxPrice=300000", "buy mode is the default and stays out of the URL");
});

test("submitting a multi-word location matches all words", async () => {
  page = await loadPage();
  page.setField("location", "old town");
  page.submit();

  assert.deepEqual(page.addresses(), [
    "7 Mill Lane, Apt 3B, Old Town",
    "41 Market Square, Apt 12, Old Town",
  ]);
  assert.equal(new URLSearchParams(page.query()).get("location"), "old town");
});

test("submitting a ZIP code matches listings in that ZIP", async () => {
  page = await loadPage();
  page.setField("location", "62704");
  page.submit();

  // r-005 (7 Birch Road) shares this ZIP but is a rental, so it stays hidden in buy mode.
  assert.deepEqual(page.addresses(), [
    "22 Willow Close, Maple Heights",
    "120 Birch Road, Maple Heights",
  ]);
});

test("min price and bedrooms combine", async () => {
  page = await loadPage();
  page.setField("minPrice", 500000);
  page.setField("beds", 4);
  page.submit();

  assert.deepEqual(page.addresses(), [
    "120 Birch Road, Maple Heights",
    "9 Harbour View, Harbourside",
  ]);
  const params = new URLSearchParams(page.query());
  assert.equal(params.get("minPrice"), "500000");
  assert.equal(params.get("beds"), "4");
  assert.equal(params.has("mode"), false);
});

test("no matches shows the empty state, and reset brings everything back", async () => {
  page = await loadPage();
  page.setField("location", "nowhere");
  page.submit();

  assert.equal(page.cards().length, 0);
  assert.equal(page.emptyState().hidden, false);
  assert.equal(page.countText(), `0 homes match your search (of ${featuredCount} featured)`);

  page.document.getElementById("reset-filters").click();

  assert.deepEqual(page.addresses(), allFeaturedAddresses);
  assert.equal(page.emptyState().hidden, true);
  assert.equal(page.form.elements.location.value, "");
  assert.equal(page.mode(), "buy");
  assert.equal(page.query(), "");
  assert.equal(page.document.activeElement, page.form.elements.location);
});

test("a min price above the max price shows an error instead of filtering", async () => {
  page = await loadPage();
  page.setField("minPrice", 500000);
  page.setField("maxPrice", 300000);
  page.submit();

  const error = page.searchError();
  assert.equal(error.hidden, false);
  assert.match(error.textContent, /minimum price/i);
  assert.equal(page.form.elements.maxPrice.getAttribute("aria-invalid"), "true");
  assert.equal(page.cards().length, featuredCount, "results should be left unchanged");
  assert.equal(page.query(), "", "URL should not be updated");

  // Fixing the range clears the error straight away (on change).
  page.setField("maxPrice", 750000);
  assert.equal(error.hidden, true);
  assert.equal(page.form.elements.maxPrice.hasAttribute("aria-invalid"), false);

  page.submit();
  assert.deepEqual(page.addresses(), ["3 Quay Street, Harbourside"]);
});

test("an invalid price range in the URL shows the error and all homes", async () => {
  page = await loadPage({ query: "?minPrice=500000&maxPrice=300000" });

  assert.equal(page.searchError().hidden, false);
  assert.equal(page.cards().length, featuredCount);
  assert.equal(page.countText(), `Showing all ${featuredCount} featured homes`);
});

test("unknown option values in the URL fall back to Any", async () => {
  page = await loadPage({ query: "?beds=7&minPrice=abc" });

  assert.equal(page.form.elements.beds.value, "");
  assert.equal(page.form.elements.minPrice.value, "");
  assert.equal(page.cards().length, featuredCount);
  assert.equal(page.countText(), `Showing all ${featuredCount} featured homes`);
});

test("listings that are not featured are never shown", async () => {
  const base = {
    title: "Test home",
    neighbourhood: "Testville",
    city: "Springfield",
    price: 300000,
    beds: 2,
    baths: 1,
    sqft: 800,
    image: "assets/images/placeholder.svg",
    imageAlt: "",
  };
  page = await loadPage({
    listings: [
      { ...base, id: "t-1", address: "1 Shown Street", featured: true },
      { ...base, id: "t-2", address: "2 Hidden Street", featured: false },
    ],
  });

  // No listingType at all: treated as for sale.
  assert.deepEqual(page.addresses(), ["1 Shown Street"]);
  assert.equal(page.countText(), "Showing all 1 featured home");

  page.setField("location", "hidden");
  page.submit();
  assert.equal(page.cards().length, 0);
});

test("a failed data request shows the listings error", async () => {
  page = await loadPage({ response: jsonResponse(null, 500) });

  const error = page.listingsError();
  assert.equal(error.hidden, false);
  assert.match(error.textContent, /right now/);
  assert.equal(page.cards().length, 0);
  assert.equal(page.consoleErrors.length, 1);
});

test("sale cards show the plain price without a per-month suffix", async () => {
  page = await loadPage();
  const chip = page.cards()[0].querySelector(".chip-price");

  assert.equal(chip.querySelector(".price-period"), null);
  assert.equal(chip.textContent, "$425,000");
});

/* ---------- Rent mode ---------- */

test("?mode=rent loads with Rent selected and shows only rentals", async () => {
  page = await loadPage({ query: "?mode=rent" });

  assert.deepEqual(page.requests, ["data/listings.json"]);
  assert.equal(page.mode(), "rent");
  assert.deepEqual(page.addresses(), allRentalAddresses);
  assert.equal(page.countText(), `Showing all ${rentCount} featured rentals`);
  assert.equal(page.emptyState().hidden, true);
  assert.equal(page.query(), "?mode=rent", "loading should not rewrite the URL");
  assert.equal(page.consoleErrors.length, 0);
});

test("rent mode uses the rent price options and labels", async () => {
  page = await loadPage({ query: "?mode=rent" });
  const { minPrice, maxPrice, beds } = page.form.elements;

  const values = (select) => [...select.options].map((option) => option.value);
  assert.deepEqual(values(minPrice), ["", ...RENT_PRICE_STEPS.map(String)]);
  assert.deepEqual(values(maxPrice), ["", ...RENT_PRICE_STEPS.map(String)]);
  assert.equal(beds.options.length, BED_OPTIONS.length + 1, "bedroom options are shared");

  // Only the last Min option is shown as "N+".
  assert.match(minPrice.options[minPrice.options.length - 1].textContent, /\+$/);
  assert.doesNotMatch(maxPrice.options[maxPrice.options.length - 1].textContent, /\+$/);
  assert.equal(minPrice.options[0].textContent, "Any");

  assert.equal(page.document.getElementById("min-price-label").textContent, "Min rent");
  assert.equal(page.document.getElementById("max-price-label").textContent, "Max rent");
});

test("rent mode updates the heading and the current nav link", async () => {
  page = await loadPage({ query: "?mode=rent" });

  assert.equal(page.heading(), RENT_HEADING);
  assert.equal(page.modeLink("rent").getAttribute("aria-current"), "page");
  assert.equal(page.modeLink("buy").hasAttribute("aria-current"), false);
});

test("rent prices in the URL are kept and filter on load", async () => {
  page = await loadPage({ query: "?mode=rent&minPrice=1500&maxPrice=3000" });

  assert.equal(page.form.elements.minPrice.value, "1500");
  assert.equal(page.form.elements.maxPrice.value, "3000");
  assert.deepEqual(page.addresses(), [
    "30 Elm Row, Flat 4, Riverside",
    "64 Oak Avenue, Westfield",
  ]);
  assert.equal(page.countText(), `2 rentals match your search (of ${rentCount} featured)`);
});

test("rent and location filters combine", async () => {
  page = await loadPage({ query: "?mode=rent" });
  page.setField("location", "harbourside");
  page.submit();

  assert.deepEqual(page.addresses(), ["18 Quay Street, Apt 9, Harbourside"]);
  assert.equal(page.countText(), `1 rental matches your search (of ${rentCount} featured)`);
  assert.equal(page.query(), "?mode=rent&location=harbourside", "mode is written first");
});

test("an unknown mode in the URL falls back to Buy", async () => {
  page = await loadPage({ query: "?mode=foo" });

  assert.equal(page.mode(), "buy");
  assert.deepEqual(page.addresses(), allFeaturedAddresses);
  assert.equal(page.countText(), `Showing all ${featuredCount} featured homes`);
  assert.equal(page.form.elements.minPrice.options.length, PRICE_STEPS.length + 1);
  assert.equal(page.heading(), BUY_HEADING);
});

test("buy price values are not accepted in rent mode", async () => {
  page = await loadPage({ query: "?mode=rent&maxPrice=300000" });

  assert.equal(page.form.elements.maxPrice.value, "");
  assert.deepEqual(page.addresses(), allRentalAddresses);
  assert.equal(page.countText(), `Showing all ${rentCount} featured rentals`);
});

test("switching to Rent keeps location and beds, resets prices and updates the URL", async () => {
  page = await loadPage();
  const emptyBuyText = page.emptyText();

  page.setField("location", "old town");
  page.setField("beds", 1);
  page.setField("maxPrice", 300000);
  page.submit();

  page.setMode("rent");

  const { elements } = page.form;
  assert.equal(page.mode(), "rent");
  assert.equal(elements.location.value, "old town");
  assert.equal(elements.beds.value, "1");
  assert.equal(elements.minPrice.value, "");
  assert.equal(elements.maxPrice.value, "");
  assert.equal(elements.maxPrice.options.length, RENT_PRICE_STEPS.length + 1);

  // Applied straight away, without pressing Search.
  assert.deepEqual(page.addresses(), ["12 Mill Lane, Apt 5A, Old Town"]);
  assert.equal(page.countText(), `1 rental matches your search (of ${rentCount} featured)`);
  assert.equal(page.query(), "?mode=rent&location=old+town&beds=1");

  // main.js wiring via onModeChange.
  assert.equal(page.heading(), RENT_HEADING);
  assert.notEqual(page.emptyText(), emptyBuyText);
  assert.match(page.emptyText(), /rentals/i);
  assert.equal(page.modeLink("rent").getAttribute("aria-current"), "page");
  assert.equal(page.modeLink("buy").hasAttribute("aria-current"), false);

  // And back again: buy copy comes back from what the page originally said.
  page.setMode("buy");
  assert.equal(page.mode(), "buy");
  assert.equal(elements.maxPrice.options.length, PRICE_STEPS.length + 1);
  assert.deepEqual(page.addresses(), [
    "7 Mill Lane, Apt 3B, Old Town",
    "41 Market Square, Apt 12, Old Town",
  ]);
  assert.equal(page.query(), "?location=old+town&beds=1");
  assert.equal(page.heading(), BUY_HEADING);
  assert.equal(page.emptyText(), emptyBuyText);
  assert.equal(page.modeLink("buy").getAttribute("aria-current"), "page");
  assert.equal(page.modeLink("rent").hasAttribute("aria-current"), false);
});

test("switching mode with no other filters shows all listings for that mode", async () => {
  page = await loadPage();
  page.setMode("rent");

  assert.deepEqual(page.addresses(), allRentalAddresses);
  assert.equal(page.countText(), `Showing all ${rentCount} featured rentals`);
  assert.equal(page.query(), "?mode=rent");

  page.setMode("buy");
  assert.deepEqual(page.addresses(), allFeaturedAddresses);
  assert.equal(page.query(), "");
});

test("switching mode does not fetch the data again", async () => {
  page = await loadPage();
  page.setMode("rent");
  page.setMode("buy");
  page.setMode("rent");

  assert.deepEqual(page.requests, ["data/listings.json"]);
});

test("switching mode clears a stale price error", async () => {
  page = await loadPage();
  page.setField("minPrice", 500000);
  page.setField("maxPrice", 300000);
  page.submit();
  assert.equal(page.searchError().hidden, false);

  page.setMode("rent");

  assert.equal(page.searchError().hidden, true);
  assert.equal(page.form.elements.maxPrice.hasAttribute("aria-invalid"), false);
  assert.deepEqual(page.addresses(), allRentalAddresses);
});

test("an invalid rent range shows the rent wording of the error", async () => {
  page = await loadPage({ query: "?mode=rent" });
  page.setField("minPrice", 3000);
  page.setField("maxPrice", 1000);
  page.submit();

  const error = page.searchError();
  assert.equal(error.hidden, false);
  assert.match(error.textContent, /minimum rent/i);
  assert.equal(page.cards().length, rentCount, "results should be left unchanged");
  assert.equal(page.query(), "?mode=rent", "URL should not be updated");
});

test("no rental matches shows the empty state, and reset keeps rent mode", async () => {
  page = await loadPage({ query: "?mode=rent&location=nowhere" });

  assert.equal(page.cards().length, 0);
  assert.equal(page.emptyState().hidden, false);
  assert.equal(page.countText(), `0 rentals match your search (of ${rentCount} featured)`);
  assert.match(page.emptyText(), /rentals/i);

  page.document.getElementById("reset-filters").click();

  assert.equal(page.mode(), "rent");
  assert.deepEqual(page.addresses(), allRentalAddresses);
  assert.equal(page.emptyState().hidden, true);
  assert.equal(page.form.elements.location.value, "");
  assert.equal(page.form.elements.maxPrice.options.length, RENT_PRICE_STEPS.length + 1);
  assert.equal(page.query(), "?mode=rent");
  assert.equal(page.heading(), RENT_HEADING);
});

test("rent cards show the price per month, with an accessible suffix", async () => {
  page = await loadPage({ query: "?mode=rent" });
  const card = page.cards().find((node) => node.querySelector(".card-title").textContent === "12 Mill Lane, Apt 5A, Old Town");
  assert.ok(card, "expected the r-001 card");

  const chip = card.querySelector(".chip-price");
  const short = chip.querySelector(".price-period");
  const long = chip.querySelector(".visually-hidden");

  assert.equal(short.textContent, "/mo");
  assert.equal(short.getAttribute("aria-hidden"), "true");
  assert.equal(long.textContent.trim(), "per month");
  assert.equal(long.hasAttribute("aria-hidden"), false);
  assert.equal(chip.textContent, "$1,250/mo per month");
});

test("rent mode with no rentals in the data says so", async () => {
  const base = {
    title: "Test home",
    neighbourhood: "Testville",
    city: "Springfield",
    price: 300000,
    beds: 2,
    baths: 1,
    sqft: 800,
    image: "assets/images/placeholder.svg",
    imageAlt: "",
    featured: true,
  };
  page = await loadPage({
    query: "?mode=rent",
    listings: [
      { ...base, id: "t-1", address: "1 Sale Street", listingType: "sale" },
      { ...base, id: "t-2", address: "2 Untyped Street" },
    ],
  });

  assert.equal(page.cards().length, 0);
  assert.equal(page.countText(), "No featured rentals right now");
  assert.equal(page.emptyState().hidden, false);

  page.setMode("buy");
  assert.deepEqual(page.addresses(), ["1 Sale Street", "2 Untyped Street"]);
  assert.equal(page.countText(), "Showing all 2 featured homes");
});
