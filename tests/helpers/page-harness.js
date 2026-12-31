// Loads index.html into jsdom and runs the real entry point (js/main.js) against it.
// Not a test file itself: the name doesn't match node --test's discovery patterns.
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";

const root = new URL("../../", import.meta.url);
let runCounter = 0;

export async function readSampleListings() {
  return JSON.parse(await readFile(new URL("data/listings.json", root), "utf8"));
}

export function jsonResponse(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

async function waitFor(predicate, { timeout = 2000, interval = 5 } = {}) {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeout) {
      throw new Error("Timed out waiting for the page to finish loading listings");
    }
    await new Promise((resolve) => setTimeout(resolve, interval));
  }
}

function fakeMatchMedia(query) {
  return {
    matches: false,
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent() {
      return false;
    },
  };
}

/**
 * Load the front page and wait until main.js has finished its initial render.
 * @param {object} [options]
 * @param {string} [options.query]     e.g. "?mode=rent&location=harbourside&beds=2"
 * @param {Array}  [options.listings]  data served for data/listings.json (defaults to the sample file)
 * @param {object} [options.response]  a full fake fetch response (overrides listings)
 */
export async function loadPage({ query = "", listings, response } = {}) {
  const html = await readFile(new URL("index.html", root), "utf8");
  const data = listings ?? (await readSampleListings());

  // No runScripts and no resources: jsdom won't fetch fonts, CSS or images.
  const dom = new JSDOM(html, { url: `http://localhost/${query}` });
  const { window } = dom;
  window.matchMedia = fakeMatchMedia;

  const saved = {
    hadWindow: "window" in globalThis,
    window: globalThis.window,
    hadDocument: "document" in globalThis,
    document: globalThis.document,
    fetch: globalThis.fetch,
    consoleError: console.error,
  };

  const requests = [];
  const consoleErrors = [];

  globalThis.window = window;
  globalThis.document = window.document;
  globalThis.fetch = async (url) => {
    requests.push(String(url));
    return response ?? jsonResponse(data);
  };
  console.error = (...args) => consoleErrors.push(args);

  function cleanup() {
    if (saved.hadWindow) globalThis.window = saved.window;
    else delete globalThis.window;
    if (saved.hadDocument) globalThis.document = saved.document;
    else delete globalThis.document;
    globalThis.fetch = saved.fetch;
    console.error = saved.consoleError;
    window.close();
  }

  const doc = window.document;
  const grid = doc.getElementById("listings-grid");

  try {
    runCounter += 1;
    await import(new URL(`js/main.js?run=${runCounter}`, root).href);
    await waitFor(() => !grid.hasAttribute("aria-busy"));
  } catch (error) {
    cleanup();
    throw error;
  }

  const form = doc.getElementById("search-form");

  function modeRadio(mode) {
    return form.querySelector(`input[type="radio"][name="mode"][value="${mode}"]`);
  }

  return {
    window,
    document: doc,
    form,
    requests,
    consoleErrors,
    cleanup,

    cards: () => [...grid.querySelectorAll(".card")],
    addresses: () => [...grid.querySelectorAll(".card-title")].map((node) => node.textContent),
    countText: () => doc.getElementById("results-count").textContent,
    emptyState: () => doc.getElementById("listings-empty"),
    emptyText: () => doc.getElementById("listings-empty-text").textContent,
    heading: () => doc.getElementById("featured-heading").textContent,
    searchError: () => doc.getElementById("search-error"),
    listingsError: () => doc.getElementById("listings-error"),
    modeLink: (mode) => doc.querySelector(`a[data-mode-link="${mode}"]`),
    query: () => window.location.search,

    /** The checked buy/rent radio, or "" if none is checked. */
    mode: () => form.querySelector('input[name="mode"]:checked')?.value ?? "",

    /** Set a form field the way a user would, then fire "change". Use setMode for the toggle. */
    setField(name, value) {
      const field = form.elements[name];
      if (!field) throw new Error(`No form field named "${name}"`);
      if (typeof field.dispatchEvent !== "function") {
        throw new Error(`"${name}" is a radio group; use setMode() instead`);
      }
      field.value = String(value);
      if (field.value !== String(value)) {
        throw new Error(`"${value}" is not an option of the "${name}" field`);
      }
      field.dispatchEvent(new window.Event("change", { bubbles: true }));
    },

    /** Pick Buy or Rent on the toggle the way a user would: check the radio, then fire "change". */
    setMode(mode) {
      const radio = modeRadio(mode);
      if (!radio) throw new Error(`No mode radio with value "${mode}"`);
      radio.checked = true;
      radio.dispatchEvent(new window.Event("change", { bubbles: true }));
    },

    submit() {
      form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    },
  };
}
