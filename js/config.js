// Site-wide settings. Adjust these for your market.
export const LOCALE = 'en-US';
export const CURRENCY = 'USD';

// Relative path, so the page also works from a sub-folder.
export const DATA_URL = 'data/listings.json';

// Shown when a listing or hero photo is missing or fails to load.
export const PLACEHOLDER_IMAGE = 'assets/images/placeholder.svg';

// Search modes. The default mode is left out of the URL (?mode=rent selects rent).
export const MODES = ['buy', 'rent'];
export const DEFAULT_MODE = 'buy';

// Price options (buy mode). The last step is shown as "N+" in the Min list.
export const PRICE_STEPS = [100000, 200000, 300000, 500000, 750000, 1000000];

// Monthly rent options (rent mode). The last step is shown as "N+" in the Min list.
export const RENT_PRICE_STEPS = [500, 1000, 1500, 2000, 3000, 5000];

// Suffix shown after rent prices on cards: short is visible, long is for screen readers.
export const RENT_PERIOD_LABEL = { short: '/mo', long: 'per month' };

// Bedroom options, shown as "N+". Shared by both modes.
export const BED_OPTIONS = [1, 2, 3, 4, 5];
