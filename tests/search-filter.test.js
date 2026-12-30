// Unit tests for the pure filter in js/search.js (no DOM needed).
// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { filterListings } from "../js/search.js";
import { listingMode } from "../js/listings.js";

const homes = [
  { id: "a", address: "1 Pine St, Northside", neighbourhood: "Northside", city: "Lakeview", zip: "10001", price: 200000, beds: 2 },
  { id: "b", address: "2 Cedar Ave, Old Town", neighbourhood: "Old Town", city: "Lakeview", zip: "10002", price: 350000, beds: 3 },
  { id: "c", address: "3 Birch Rd, Old Harbour", neighbourhood: "Old Harbour", city: "Bayside", price: 500000, beds: 4 },
  { id: "d", address: "4 Elm Ct, Townsend", neighbourhood: "Townsend", city: "Bayside", zip: "20001", price: 750000, beds: 5 },
];

const NONE = { location: "", minPrice: null, maxPrice: null, beds: null };
const run = (filters) => filterListings(homes, { ...NONE, ...filters }).map((home) => home.id);

test("no filters returns every listing in its original order", () => {
  assert.deepEqual(run({}), ["a", "b", "c", "d"]);
});

test("minimum price is inclusive", () => {
  assert.deepEqual(run({ minPrice: 350000 }), ["b", "c", "d"]);
});

test("maximum price is inclusive", () => {
  assert.deepEqual(run({ maxPrice: 350000 }), ["a", "b"]);
});

test("equal minimum and maximum keep listings at exactly that price", () => {
  assert.deepEqual(run({ minPrice: 500000, maxPrice: 500000 }), ["c"]);
});

test("price range keeps only listings inside it", () => {
  assert.deepEqual(run({ minPrice: 300000, maxPrice: 600000 }), ["b", "c"]);
});

test("bedrooms is a minimum, not an exact match", () => {
  assert.deepEqual(run({ beds: 4 }), ["c", "d"]);
});

test("location matching ignores case", () => {
  assert.deepEqual(run({ location: "NORTHSIDE" }), ["a"]);
});

test("every word of a multi-word location must match", () => {
  // "c" has "old" but not "town"; "d" has "town" (Townsend) but not "old".
  assert.deepEqual(run({ location: "old town" }), ["b"]);
});

test("commas separate location terms", () => {
  assert.deepEqual(run({ location: "Old Town, Lakeview" }), ["b"]);
});

test("location terms match inside words", () => {
  assert.deepEqual(run({ location: "town" }), ["b", "d"]);
});

test("location matches the city", () => {
  assert.deepEqual(run({ location: "bayside" }), ["c", "d"]);
});

test("location matches the ZIP and tolerates listings without one", () => {
  assert.deepEqual(run({ location: "20001" }), ["d"]);
  assert.deepEqual(run({ location: "1000" }), ["a", "b"]);
});

test("filters combine", () => {
  assert.deepEqual(run({ location: "bayside", beds: 5 }), ["d"]);
  assert.deepEqual(run({ location: "lakeview", minPrice: 300000, beds: 3 }), ["b"]);
});

test("no matches returns an empty array", () => {
  assert.deepEqual(run({ location: "nowhere" }), []);
  assert.deepEqual(run({ minPrice: 1000000 }), []);
});

test("does not mutate the input and returns a new array", () => {
  const before = structuredClone(homes);
  const result = filterListings(homes, { ...NONE });
  assert.notEqual(result, homes);
  assert.deepEqual(homes, before);
});

/* ---------- Buy / rent mode ---------- */

const mixed = [
  { id: "s1", listingType: "sale", address: "1 Pine St, Northside", neighbourhood: "Northside", city: "Lakeview", price: 300000, beds: 2 },
  { id: "r1", listingType: "rent", address: "2 Pine St, Northside", neighbourhood: "Northside", city: "Lakeview", price: 1200, beds: 1 },
  { id: "s2", address: "3 Cedar Ave, Old Town", neighbourhood: "Old Town", city: "Lakeview", price: 450000, beds: 3 },
  { id: "r2", listingType: "rent", address: "4 Cedar Ave, Old Town", neighbourhood: "Old Town", city: "Lakeview", price: 2400, beds: 3 },
  { id: "x1", listingType: "auction", address: "5 Elm Ct, Old Town", neighbourhood: "Old Town", city: "Lakeview", price: 600000, beds: 4 },
];

const runMixed = (filters) => filterListings(mixed, { ...NONE, ...filters }).map((home) => home.id);

test("listingMode treats only listingType 'rent' as rent", () => {
  assert.equal(listingMode({ listingType: "rent" }), "rent");
  assert.equal(listingMode({ listingType: "sale" }), "buy");
  assert.equal(listingMode({}), "buy", "missing listingType means for sale");
  assert.equal(listingMode({ listingType: "auction" }), "buy", "unknown listingType means for sale");
  assert.equal(listingMode({ listingType: "RENT" }), "buy", "the value is case-sensitive");
});

test("buy mode keeps sale listings, including untyped and unknown types", () => {
  assert.deepEqual(runMixed({ mode: "buy" }), ["s1", "s2", "x1"]);
});

test("rent mode keeps only rentals", () => {
  assert.deepEqual(runMixed({ mode: "rent" }), ["r1", "r2"]);
});

test("no mode in the filters keeps both kinds", () => {
  assert.deepEqual(runMixed({}), ["s1", "r1", "s2", "r2", "x1"]);
});

test("mode combines with location, price and bedrooms", () => {
  assert.deepEqual(runMixed({ mode: "rent", location: "old town" }), ["r2"]);
  assert.deepEqual(runMixed({ mode: "rent", maxPrice: 2000 }), ["r1"]);
  assert.deepEqual(runMixed({ mode: "rent", beds: 2 }), ["r2"]);
  assert.deepEqual(runMixed({ mode: "buy", maxPrice: 2000 }), [], "rent-sized prices never leak into buy mode");
});

test("rent price bounds are inclusive", () => {
  assert.deepEqual(runMixed({ mode: "rent", minPrice: 1200, maxPrice: 2400 }), ["r1", "r2"]);
  assert.deepEqual(runMixed({ mode: "rent", minPrice: 2400, maxPrice: 2400 }), ["r2"]);
});
