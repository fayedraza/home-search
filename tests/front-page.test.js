// Loads index.html + js/main.js in jsdom and checks that the search form
// filters the sample listings in data/listings.json.
// Expected addresses below come from the sample data; update them if you edit it.
// Run with: npm test
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { loadPage, readSampleListings, jsonResponse } from "./helpers/page-harness.js";
import { PRICE_STEPS, BED_OPTIONS } from "../js/config.js";

let page;

afterEach(() => {
  page?.cleanup();
  page = undefined;
});

const sample = await readSampleListings();
const featuredCount = sample.filter((listing) => listing.featured).length;
const allFeaturedAddresses = sample.filter((listing) => listing.featured).map((listing) => listing.address);

test("loads the sample listings and shows every featured home", async () => {
  page = await loadPage();

  assert.deepEqual(page.requests, ["data/listings.json"]);
  assert.deepEqual(page.addresses(), allFeaturedAddresses);
  assert.equal(page.countText(), `Showing all ${featuredCount} featured homes`);
  assert.equal(page.emptyState().hidden, true);
  assert.equal(page.listingsError().hidden, true);
  assert.equal(page.consoleErrors.length, 0);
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
  assert.equal(page.query(), "?maxPrice=300000");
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
