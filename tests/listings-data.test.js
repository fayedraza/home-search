// Sanity checks for data/listings.json, the placeholder data the page renders.
// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PRICE_STEPS } from "../js/config.js";

const dataUrl = new URL("../data/listings.json", import.meta.url);
const LISTING_TYPES = ["sale", "rent"];

async function loadListings() {
  const raw = await readFile(dataUrl, "utf8");
  return JSON.parse(raw);
}

test("listings.json is a non-empty array", async () => {
  const listings = await loadListings();
  assert.ok(Array.isArray(listings), "expected an array");
  assert.ok(listings.length > 0, "expected at least one listing");
});

test("every listing has the expected fields and types", async () => {
  const listings = await loadListings();
  const stringFields = ["id", "title", "address", "neighbourhood", "city", "image", "imageAlt"];
  const numberFields = ["price", "beds", "baths", "sqft"];

  for (const item of listings) {
    const label = item && item.id ? item.id : JSON.stringify(item);
    for (const field of stringFields) {
      assert.equal(typeof item[field], "string", `${label}: "${field}" should be a string`);
      assert.ok(item[field].trim().length > 0, `${label}: "${field}" should not be empty`);
    }
    for (const field of numberFields) {
      assert.ok(
        Number.isFinite(item[field]) && item[field] >= 0,
        `${label}: "${field}" should be a non-negative number`
      );
    }
    assert.equal(typeof item.featured, "boolean", `${label}: "featured" should be a boolean`);
  }
});

test("every listing says whether it is for sale or for rent", async () => {
  // The page treats a missing or misspelled listingType as "sale", so catch it here instead.
  const listings = await loadListings();
  for (const item of listings) {
    assert.ok(
      LISTING_TYPES.includes(item.listingType),
      `${item.id}: "listingType" should be one of ${LISTING_TYPES.join(", ")}, got ${JSON.stringify(item.listingType)}`
    );
  }
});

test("both buy and rent mode have featured listings to show", async () => {
  const listings = await loadListings();
  for (const type of LISTING_TYPES) {
    assert.ok(
      listings.some((item) => item.featured && item.listingType === type),
      `expected at least one featured "${type}" listing`
    );
  }
});

test("rental prices are monthly rents, not sale prices", async () => {
  // Rentals store the monthly rent in "price"; anything at or above the cheapest buy step
  // is almost certainly a sale price entered on a rental by mistake.
  const listings = await loadListings();
  for (const item of listings.filter((listing) => listing.listingType === "rent")) {
    assert.ok(
      item.price > 0 && item.price < PRICE_STEPS[0],
      `${item.id}: rent ${item.price} looks like a sale price`
    );
  }
});

test("listing ids are unique", async () => {
  const listings = await loadListings();
  const ids = listings.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length, "duplicate ids found");
});

test("image paths are relative to the project root", async () => {
  const listings = await loadListings();
  for (const item of listings) {
    assert.ok(
      !/^https?:\/\//.test(item.image) && !item.image.startsWith("/"),
      `${item.id}: image should be a relative path like assets/images/listings/...`
    );
  }
});
