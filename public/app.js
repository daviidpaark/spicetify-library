// Mobile copy of the Random Library and Release List apps. All data comes from the server in pages;
// albums and artists open in the service the server holds (Spotify or Tidal) through its web links.
const BATCH_SIZE = 60;
const MAX_PAGE_SIZE = 200;
const SYNC_RETRY_MS = 2000;
const SEARCH_DEBOUNCE_MS = 200;
const DAY_MS = 86400000;
const STORAGE_STATE = "spicetify-library:state";
const RELEASE_TYPES = ["album", "ep", "single"];
const TYPE_NAMES = { album: "Album", ep: "EP", single: "Single" };
const TYPE_PLURALS = { album: "Albums", ep: "EPs", single: "Singles" };
const DEFAULT_COLORS = { album: "#e0b766", ep: "#6ec6d8", single: "#bc8edd" };
const RANGES = [[7, "Last 7 days"], [14, "Last 14 days"], [30, "Last 30 days"], [60, "Last 60 days"], [90, "Last 90 days"], [0, "All time"], [-1, "Custom dates"]];
const RELEASE_SORTS = [["newest", "Newest first"], ["oldest", "Oldest first"]];
const ALBUM_SORTS = [
  ["shuffle", "Shuffled"], ["name-asc", "Album A–Z"], ["name-desc", "Album Z–A"], ["artist-asc", "Artist A–Z"],
  ["artist-desc", "Artist Z–A"], ["date-desc", "Newest first"], ["date-asc", "Oldest first"],
];
const ARTIST_SORTS = [["shuffle", "Shuffled"], ["name-asc", "Artist A–Z"], ["name-desc", "Artist Z–A"]];
const MODES = {
  albums: { label: "Albums", search: "Search albums or artists…", random: "Random Album" },
  artists: { label: "Artists", search: "Search artists…", random: "Random Artist" },
  discover: { label: "Discover", search: "Search albums or artists…", random: "Random Album" },
};
const GROUP_MODES = [["date", "Day"], ["date_type", "Day, split by type"], ["type", "Type (albums, EPs, singles)"]];
const GROUP_ORDERS = [["artist", "Artist A–Z"], ["album-group", "Type, then artist A–Z"], ["time", "Release date"]];
const ARTIST_FILTERS = [["all", "All"], ["album", "Albums"], ["ep", "EPs"], ["single", "Singles"], ["saved", "In Library"], ["has_editions", "Editions"]];

const ICONS = {
  check: '<svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor"><path d="M15.53 2.47a.75.75 0 0 1 0 1.06L4.907 14.153.47 9.716a.75.75 0 0 1 1.06-1.06l3.377 3.376L14.47 2.47a.75.75 0 0 1 1.06 0z"/></svg>',
  back: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>',
  disc: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 14.5c-2.49 0-4.5-2.01-4.5-4.5S9.51 7.5 12 7.5s4.5 2.01 4.5 4.5-2.01 4.5-4.5 4.5zm0-5.5c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1z"/></svg>',
  external: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M19 19H5V5h7V3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z"/></svg>',
  person: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>',
  previous: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z"/></svg>',
  search: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg>',
  gear: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/></svg>',
  next: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z"/></svg>',
  shuffle: '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M4.5 6.8l.7-.8C4.1 4.7 2.5 4 .9 4v1c1.3 0 2.6.6 3.5 1.6l.1.2zm7.5 4.7c-1.2 0-2.3-.5-3.2-1.3l-.6.8c1 1 2.4 1.5 3.8 1.5V14l3.5-2-3.5-2v1.5zm0-6V7l3.5-2L12 3v1.5c-1.6 0-3.2.7-4.2 2l-3.4 3.9c-.9 1-2.2 1.6-3.5 1.6v1c1.6 0 3.2-.7 4.2-2l3.4-3.9c.9-1 2.2-1.6 3.5-1.6z"/></svg>',
};

// Library badge icons, the same as the Library Badges userscript. Navidrome, Plex, Tidarr and slskd:
// selfh.st/icons (CC BY 4.0). Jellyfin, Bandcamp and Deezer (for Deemix): Simple Icons (CC0).
const LIBRARY_ICONS = {
  n: { color: "#0084ff", viewBox: "0 0 512 512", path: "M256 0C114.8 0 0 114.8 0 256s114.8 256 256 256 256-114.8 256-256S397.2 0 256 0m0 491.3C126.3 491.3 20.7 385.7 20.7 256S126.3 20.7 256 20.7 491.3 126.3 491.3 256 385.7 491.3 256 491.3m0-137.9c-53.7 0-97.4-43.7-97.4-97.4s43.7-97.4 97.4-97.4 97.4 43.7 97.4 97.4-43.7 97.4-97.4 97.4m0-174.8c-42.7 0-77.4 34.7-77.4 77.4s34.7 77.4 77.4 77.4 77.4-34.7 77.4-77.4-34.7-77.4-77.4-77.4m0 235c-5.5 0-10-4.5-10-10s4.5-10 10-10c75.9 0 137.6-61.7 137.6-137.6 0-5.5 4.5-10 10-10s10 4.5 10 10c0 86.9-70.7 157.6-157.6 157.6M108.4 266c-5.5 0-10-4.5-10-10 0-86.9 70.7-157.6 157.6-157.6 5.5 0 10 4.5 10 10s-4.5 10-10 10c-75.9 0-137.6 61.7-137.6 137.6 0 5.5-4.5 10-10 10M256 459.8c-5.5 0-10-4.5-10-10s4.5-10 10-10c85.4 0 160.9-60.3 179.5-143.4 1.2-5.4 6.6-8.8 11.9-7.6 5.4 1.2 8.8 6.6 7.6 11.9-10 44.5-35.1 84.8-70.7 113.7-36.1 29.3-81.7 45.4-128.3 45.4m193.6-186.4h-.8c-5.5-.5-9.6-5.3-9.1-10.8.2-2 .2-4.3.2-6.6 0-5.5 4.5-10 10-10s10 4.5 10 10c0 2.5 0 5.4-.2 8.2-.5 5.3-4.9 9.2-10.1 9.2M62.2 266c-5.5 0-10-4.5-10-10 0-2.4 0-4.9.2-7.5.5-5.5 5.4-9.5 10.9-9.1 5.5.5 9.6 5.4 9.1 10.9-.2 1.7-.2 3.7-.2 5.7 0 5.5-4.5 10-10 10m3.8-38.6c-.7 0-1.3-.1-2-.2-5.4-1.1-8.9-6.4-7.8-11.8C75.4 120.8 159.5 52.2 256 52.2c5.5 0 10 4.5 10 10s-4.5 10-10 10c-87.1 0-162.9 61.9-180.2 147.2-1 4.7-5.2 8-9.8 8M256 284c-15.4 0-28-12.6-28-28s12.6-28 28-28 28 12.6 28 28-12.6 28-28 28m0-36c-4.4 0-8 3.6-8 8s3.6 8 8 8 8-3.6 8-8-3.6-8-8-8" },
  p: { color: "#e5a00d", viewBox: "0 0 512 512", path: "M256 70H148l108 186-108 186h108l108-186z" },
  j: { color: "#00A4DC", viewBox: "0 0 24 24", path: "M12 .002C8.826.002-1.398 18.537.16 21.666c1.56 3.129 22.14 3.094 23.682 0C25.384 18.573 15.177 0 12 0zm7.76 18.949c-1.008 2.028-14.493 2.05-15.514 0C3.224 16.9 9.92 4.755 12.003 4.755c2.081 0 8.77 12.166 7.759 14.196zM12 9.198c-1.054 0-4.446 6.15-3.93 7.189.518 1.04 7.348 1.027 7.86 0 .511-1.027-2.874-7.19-3.93-7.19z" },
  d: { color: "#A238FF", viewBox: "0 0 24 24", path: "M.693 10.024c.381 0 .693-1.256.693-2.807 0-1.55-.312-2.807-.693-2.807C.312 4.41 0 5.666 0 7.217s.312 2.808.693 2.808ZM21.038 1.56c-.364 0-.684.805-.91 2.096C19.765 1.446 19.184 0 18.526 0c-.78 0-1.464 2.036-1.784 5-.312-2.158-.788-3.536-1.325-3.536-.745 0-1.386 2.704-1.62 6.472-.442-1.932-1.083-3.145-1.793-3.145s-1.35 1.213-1.793 3.145c-.242-3.76-.874-6.463-1.628-6.463-.537 0-1.013 1.378-1.325 3.535C6.938 2.036 6.262 0 5.474 0c-.658 0-1.247 1.447-1.602 3.665-.217-1.291-.546-2.105-.91-2.105-.675 0-1.221 2.807-1.221 6.272 0 3.466.546 6.273 1.221 6.273.277 0 .537-.476.736-1.273.32 2.928.996 4.938 1.776 4.938.606 0 1.143-1.204 1.507-3.11.251 3.622.875 6.195 1.602 6.195.46 0 .875-1.023 1.187-2.677C10.142 21.6 11 24 12.004 24c1.005 0 1.863-2.4 2.235-5.822.312 1.654.727 2.677 1.186 2.677.728 0 1.352-2.573 1.603-6.195.364 1.906.9 3.11 1.507 3.11.78 0 1.455-2.01 1.775-4.938.208.797.46 1.273.737 1.273.675 0 1.22-2.807 1.22-6.273-.008-3.457-.553-6.272-1.23-6.272ZM23.307 10.024c.381 0 .693-1.256.693-2.807 0-1.55-.312-2.807-.693-2.807-.381 0-.693 1.256-.693 2.807s.312 2.808.693 2.808Z" },
  t: { color: "#90d8ff", viewBox: "0 0 512 512", path: "M245.3.1c-.2.1-4.2.4-9 .8-4.8.3-10.5.8-12.7 1.1-4 .5-24.4 4.2-27.7 5.1-36 9-67.8 24.4-97 47C89 61.7 85.5 64.9 73 77.5c-36.2 36.4-60.6 84.4-69.4 135.9C1.1 228.7.2 239.3.2 256.3c0 19.8 1 30.3 4.4 47.9C18.2 375.8 61.6 438 124 475.7c28.5 17.1 64.2 29.9 94.8 34 2.5.4 5.4.8 6.6 1 9.5 1.5 36.4 2 51.7 1 5-.4 9.4-.8 9.7-1s2.9-.5 5.8-.9c2.9-.3 10-1.6 15.8-2.7 14.1-3 12.8-2.6 22.8-5.8 74.6-23.4 134.3-78.5 162.9-150.4 8-20.1 12.6-37.9 16.2-62 2.3-15.5 2.3-47.2.1-64.1-6.5-49-24.2-90.4-55.2-129.5-8.5-10.7-26.4-28.7-36.5-36.8-4.1-3.2-8.3-6.6-9.2-7.4-4.6-3.8-23-15.5-32-20.3C346.9 14.3 314.4 4.4 278.9 1c-5.7-.6-33.2-1.3-33.6-.9m33.8 143.1c23.2 5.1 41.6 15.2 58.2 31.6 16.4 16.3 26.7 35.2 31.7 58.6 2.3 10.5 2.2 36.1-.1 46-3.6 15.8-9.4 29.2-18.2 42.3-7.6 11.2-24.4 27-35.5 33.3-12.6 7.1-23.5 11.3-35.7 13.9-23.4 4.7-47.5 2.5-68.4-6.7-14.8-6.5-25.2-13.5-36.4-24.8-19.1-19.1-29.7-40.8-33.3-68.2-.6-4.1-.7-20.5-.2-25 2.1-19.1 9-37.8 20-53.8 4.1-6.1 17.9-20.8 23.4-25.1 14.8-11.5 36.4-20.8 52.7-22.9 2.2-.3 4.1-.6 4.3-.9 1.2-1 31.2.3 37.5 1.7m-30.3 88.4c-6.7 2-12.3 6.9-16.2 14.1-2.5 4.7-2.4 16.7.4 22 8.3 15.5 29 18.8 41 6.4 15.9-16.4 4.2-43.6-18.6-43.2-2.3-.1-5.3.2-6.6.7" },
  k: { color: "#cbd5e1", viewBox: "0 0 512 512", path: "M484.8 60.8C459.2 45.2 424.8 37 385 37c-60.9 0-128 19.2-188.3 52.7l-.4-.2s-.1.3-.1.5c-18.3 10.1-35.9 21.4-52.6 34.1C45.8 198.5 18.4 286.9 41.5 334.2 16.2 377.3.6 422 0 475c48.6-92.7 77.8-167.8 236.3-294.2-45.2 9.7-123.5 55.7-176.2 125.6-5-40.9 27.3-106.8 99.3-161.5 9.1-6.9 18.6-13.4 28.2-19.5-7.5 23.5-5.1 17.7-20.8 50.6 23.2-21.9 38.5-35.4 61.3-73 29.7-14.6 60.6-25.5 91.2-32.1-5.1 16.8-14.7 45.2-27.8 67.8 0 0 33.1-7.1 60.5-5.5-14.9 16.5-28.4 34.4-42.1 52.7-18.7 25-38 50.9-62.8 74.9-3 2.9-5.9 5.5-8.7 8.3-38-3.7-63.2 10.6-86.7 35.7 18.6-8.7 43.5-15.8 59.1-11.5-28.8 23.3-74.1 54.2-111.4 51.7-7.1 10.8-7.5 11.1-15.3 24.1 60.5 15 136.5-46.4 181.1-89.9 26.2-25.5 46.2-52.1 65.5-77.9 39.7-53.2 74.1-99.1 150.3-116.5l31-7.1z" },
  c: { color: "#629AA9", viewBox: "0 0 24 24", path: "M0 18.75l7.437-13.5H24l-7.438 13.5H0z" },
};

const WEEKDAY_FORMAT = new Intl.DateTimeFormat("en-US", { weekday: "long" });
const SHORT_DAY_FORMAT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const FULL_DATE_FORMAT = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric" });
const CARD_DAY_FORMAT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const CARD_DATE_FORMAT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const CARD_MONTH_FORMAT = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
const HOVER_OPEN_MS = 250;
const HOVER_CLOSE_MS = 200;

const $ = (id) => document.getElementById(id);
const view = $("view");
const grid = $("grid");

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
// False on a device that has never changed a Release List filter; it then starts from the
// range, sorting and release types set in the desktop app
let hasSavedFilters = false;

function loadState() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_STATE)) || {};
  } catch {}
  hasSavedFilters = Boolean(saved.rel);
  return {
    mode: MODES[saved.mode] ? saved.mode : "albums",
    seed: saved.seed || newSeed(),
    sort: { albums: "shuffle", artists: "shuffle", discover: "shuffle", ...saved.sort },
    discoverTypes: Array.isArray(saved.discoverTypes) && saved.discoverTypes.length ? saved.discoverTypes : ["album", "ep"],
    discoverSaved: saved.discoverSaved === true,
    artistFilter: saved.artistFilter || "all",
    rel: { days: 30, from: "", to: "", types: [...RELEASE_TYPES], saved: false, sort: "newest", upcomingCollapsed: false, ...saved.rel },
    // View settings for this device; null follows what the Spicetify apps synced
    settings: { groupBy: null, releasesOrder: null, colors: null, badges: false, ...saved.settings },
  };
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_STATE, JSON.stringify(state));
  } catch {}
}

function newSeed() {
  return (Math.random() * 2 ** 32) >>> 0 || 1;
}

const state = loadState();
const queries = { albums: "", artists: "", discover: "", artist: "", releases: "" };
const artistHistory = { stack: [], index: -1 };
let meta = { library: { albums: 0, artists: 0 }, releases: { count: 0, settings: {} } };
let colors = { library: DEFAULT_COLORS, releases: DEFAULT_COLORS };
let feed = null;
let currentLoad = null;
let pendingRestore = null;
let lastPick = null;
let openMenu = null;
let openMenuOwner = null;
let hoverTimer = null;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(className, label, onClick, icon) {
  const node = el("button", className);
  node.type = "button";
  if (icon) node.innerHTML = icon;
  node.append(label);
  node.addEventListener("click", onClick);
  return node;
}

function showBadges() {
  return Boolean(state.settings.badges && meta.badges?.enabled);
}

async function api(path, params = {}) {
  const query = new URLSearchParams(showBadges() ? { ...params, badges: 1 } : params);
  const res = await fetch(`api/${path}?${query}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const PROVIDER = document.documentElement.dataset.provider === "tidal" ? "tidal" : "spotify";
const PROVIDER_LABEL = PROVIDER === "tidal" ? "Tidal" : "Spotify";

function serviceLink(uri) {
  const [, kind, id] = String(uri || "").split(":");
  if (!id) return "";
  return PROVIDER === "tidal" ? `https://tidal.com/${kind}/${id}` : `https://open.spotify.com/${kind}/${id}`;
}

function iconButton(label, icon, onClick) {
  const node = button("rl-icon-btn", "", onClick, icon);
  node.title = label;
  node.setAttribute("aria-label", label);
  return node;
}

function typeDot(type, palette) {
  const dot = el("span", "rl-dot");
  dot.style.background = palette[type];
  return dot;
}

// Buttons of which several can be on; counts (by key) are filled in later through setCounts
function segments(options, isOn, onToggle) {
  const node = el("div", "rl-seg");
  const counts = {};
  for (const [key, label] of options) {
    const item = button("", label, () => onToggle(key));
    item.setAttribute("aria-pressed", isOn(key));
    counts[key] = item.appendChild(el("span", "rl-count"));
    node.appendChild(item);
  }
  node.setCounts = (values = {}) => {
    for (const key in counts) counts[key].textContent = values[key] || 0;
  };
  return node;
}

function chip(label, on, onClick, icon) {
  const node = button("rl-chip", label, onClick, icon);
  node.setAttribute("aria-pressed", on);
  return node;
}

function syncedAgo(syncedAt) {
  if (!syncedAt) return "";
  const minutes = Math.max(0, Math.round((Date.now() - new Date(syncedAt)) / 60000));
  const ago = minutes < 1 ? "just now" : minutes < 60 ? `${minutes} min ago` : minutes < 48 * 60 ? `${Math.round(minutes / 60)} h ago` : `${Math.round(minutes / 1440)} days ago`;
  return ` · synced ${ago}`;
}

// "2026-11-28" reads "Nov 28" this year and "Nov 28, 2025" otherwise; a year or month alone stays one
function formatCardDate(date) {
  const [, year, month, day] = String(date || "").match(/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?/) || [];
  if (!month) return year || "";
  const time = Date.UTC(Number(year), Number(month) - 1, Number(day || 1));
  const format = !day ? CARD_MONTH_FORMAT : Number(year) === new Date().getFullYear() ? CARD_DAY_FORMAT : CARD_DATE_FORMAT;
  return format.format(time);
}

// Same headings as Release List: Today, Yesterday and a weekday within the last week with the date, then the full date
function dayHeader(dateStr) {
  const [year, month = 1, day = 1] = dateStr.split("-").map(Number);
  if (!year) return "Unknown date";
  const target = new Date(year, month - 1, day);
  const now = new Date();
  const diffDays = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - target) / DAY_MS);
  const short = SHORT_DAY_FORMAT.format(target);
  if (diffDays === 0) return `Today, ${short}`;
  if (diffDays === 1) return `Yesterday, ${short}`;
  if (diffDays > 1 && diffDays <= 6) return `${WEEKDAY_FORMAT.format(target)}, ${short}`;
  return FULL_DATE_FORMAT.format(target);
}

function debounce(fn) {
  let timer = 0;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), SEARCH_DEBOUNCE_MS);
  };
}

function searchInput(key, placeholder, onChange) {
  const box = el("div", "rl-search");
  box.innerHTML = ICONS.search;
  const input = el("input");
  input.type = "text";
  input.inputMode = "search";
  input.enterKeyHint = "search";
  input.placeholder = placeholder;
  input.setAttribute("aria-label", placeholder);
  input.autocomplete = "off";
  input.value = queries[key];
  const apply = () => {
    if (queries[key] === input.value) return;
    queries[key] = input.value;
    onChange();
  };
  const clear = button("", "✕", () => {
    input.value = "";
    clear.hidden = true;
    apply();
    input.focus();
  });
  clear.setAttribute("aria-label", "Clear search");
  clear.hidden = !input.value;
  input.addEventListener("input", () => (clear.hidden = !input.value));
  input.addEventListener("input", debounce(apply));
  box.append(input, clear);
  box.setPlaceholder = (text) => {
    input.placeholder = text;
    input.setAttribute("aria-label", text);
  };
  return box;
}

function selectBox(label, options, value, onChange) {
  const select = el("select", "rl-select");
  select.setAttribute("aria-label", label);
  for (const [key, text] of options) select.add(new Option(text, key));
  select.value = value;
  select.addEventListener("change", () => onChange(select.value));
  return select;
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------
function artwork(item, className) {
  const wrapper = el("a", className);
  wrapper.href = serviceLink(item.uri);
  if (item.imageUrl) {
    const img = el("img", "rl-card-artwork");
    img.src = item.imageUrl;
    img.alt = item.name;
    img.loading = "lazy";
    img.decoding = "async";
    wrapper.appendChild(img);
  }
  return wrapper;
}

function closeMenu() {
  clearTimeout(hoverTimer);
  openMenu?.remove();
  openMenu = null;
  openMenuOwner?.setAttribute("aria-expanded", "false");
  openMenuOwner = null;
}

// Menus sit on the page, next to what opened them; on phones they are a sheet above the tab bar
function showMenu(owner, rows) {
  closeMenu();
  openMenu = el("div", "rl-menu");
  openMenu.append(...rows);
  openMenuOwner = owner;
  owner.setAttribute("aria-expanded", "true");
  document.body.appendChild(openMenu);
  if (matchMedia("(max-width: 599px)").matches) return;
  const at = owner.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = openMenu;
  const below = at.bottom + 6 + height <= innerHeight - 8 || at.top < height + 6;
  openMenu.style.top = `${Math.max(8, below ? at.bottom + 6 : at.top - height - 6)}px`;
  openMenu.style.left = `${Math.max(8, Math.min(at.left, innerWidth - width - 8))}px`;
}

function editionRows(album) {
  return album.editions.map((edition) => {
    const row = el("a", "rl-menu-item" + (edition.uri === album.uri ? " current" : ""));
    row.href = serviceLink(edition.uri);
    const text = el("span", "rl-menu-text", edition.name);
    const tracks = edition.trackCount > 0 ? `${edition.trackCount} ${edition.trackCount === 1 ? "track" : "tracks"}` : "";
    text.appendChild(el("span", "rl-sub", [tracks, String(edition.releaseDate || "").slice(0, 4)].filter(Boolean).join(" · ")));
    row.appendChild(text);
    if (edition.isSaved) row.insertAdjacentHTML("beforeend", ICONS.check);
    return row;
  });
}

function libraryIcon(code) {
  const icon = LIBRARY_ICONS[code];
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", icon.viewBox);
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", icon.path);
  path.setAttribute("fill", icon.color);
  svg.appendChild(path);
  return svg;
}

function libraryLink(link, className, text) {
  const a = el("a", className);
  if (link.href) {
    a.href = link.href;
    a.target = "_blank";
    a.rel = "noopener";
  }
  a.setAttribute("aria-label", link.title);
  if (text) a.append(text);
  a.appendChild(libraryIcon(link.code));
  return a;
}

// Badges the server matched, in one strip: icons for the libraries that have the album, and for one Navidrome doesn't
// have, a "not sure" link to a possible match and a ↓ to download it. Resting the mouse on the strip, or a first tap,
// lists every link with what it does.
function libraryBadges(badges) {
  const strip = el("span", "rl-lib-pill");
  if (!badges.have && !badges.maybe) strip.classList.add("rl-lib-missing");
  if (!badges.have && badges.maybe) strip.classList.add("rl-lib-unsure");
  const add = (...links) => {
    if (strip.childElementCount) strip.appendChild(el("span", "rl-lib-sep"));
    strip.append(...links);
  };
  if (badges.have) add(...badges.have.map((link) => libraryLink(link)));
  if (badges.maybe) {
    const link = libraryLink(badges.maybe, "rl-lib-maybe");
    link.append("?");
    add(link);
  }
  if (badges.get) add(libraryLink(badges.get[0], "rl-lib-get", "↓"));

  const rows = () =>
    [...(badges.have || []), ...(badges.maybe ? [badges.maybe] : []), ...(badges.get || [])].map((link) => {
      const row = libraryLink(link, "rl-menu-item");
      row.appendChild(el("span", "rl-menu-text", link.title));
      row.addEventListener("click", closeMenu);
      return row;
    });
  let touch = false;
  strip.addEventListener("pointerdown", (e) => (touch = e.pointerType !== "mouse"), true);
  strip.addEventListener("click", (e) => {
    if (!touch) return closeMenu();
    touch = false;
    e.preventDefault();
    e.stopPropagation();
    if (openMenuOwner === strip) closeMenu();
    else showMenu(strip, rows());
  }, true);
  strip.addEventListener("pointerenter", (e) => {
    if (e.pointerType !== "mouse" || openMenuOwner === strip) return clearTimeout(hoverTimer);
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => {
      showMenu(strip, rows());
      openMenu.addEventListener("pointerenter", () => clearTimeout(hoverTimer));
      openMenu.addEventListener("pointerleave", leave);
    }, HOVER_OPEN_MS);
  });
  const leave = (e) => {
    if (e.pointerType !== "mouse") return;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(closeMenu, HOVER_CLOSE_MS);
  };
  strip.addEventListener("pointerleave", leave);
  strip.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowDown") return;
    e.preventDefault();
    showMenu(strip, rows());
    openMenu.querySelector("a[href]")?.focus();
  });
  return strip;
}

// compact: a small row without the date, for singles under a day's albums. showSaved: off in Albums, where every
// album is saved.
function albumCard(album, palette, { compact = false, showSaved = true, date = formatCardDate(album.releaseDate) } = {}) {
  const card = el("div", "rl-card" + (compact ? " rl-single" : ""));
  const link = serviceLink(album.uri);

  // lbm-small-cover keeps the Library Badges userscript's icons small enough for this cover
  const art = artwork(album, "rl-card-artwork-wrapper" + (compact ? " lbm-small-cover" : ""));
  let saved = null;
  if (album.isSaved && showSaved) {
    saved = el("div", "rl-in-library-badge");
    saved.title = "In Your Library";
    saved.innerHTML = ICONS.check;
  }

  const text = el("div", "rl-card-text");
  const title = el("a", "rl-card-title", album.name);
  title.href = link;
  title.title = album.name;

  const artistRow = el("div", "rl-card-byline");
  const artistLink = serviceLink(album.artistUri);
  const artist = el(artistLink ? "a" : "span", "rl-card-artist", album.artist);
  if (artistLink) artist.href = artistLink;
  artistRow.appendChild(artist);
  if (album.editions) {
    const badge = button("rl-edition-badge", `${album.editions.length} editions`, (e) => {
      e.stopPropagation();
      if (openMenuOwner === badge) closeMenu();
      else showMenu(badge, editionRows(album));
    });
    badge.setAttribute("aria-expanded", "false");
    if (album.hasUpgradeAvailable) badge.title = "There's a fuller edition than the one you saved";
    artistRow.appendChild(badge);
  }
  text.append(title, artistRow);

  if (!compact) {
    const meta = el("div", "rl-card-meta");
    const label = el("span", "", [TYPE_NAMES[album.type], date].filter(Boolean).join(" · "));
    if (album.trackCount > 1) label.appendChild(el("span", "rl-card-tracks", ` · ${album.trackCount} tracks`));
    meta.title = label.textContent;
    meta.append(typeDot(album.type, palette), label);
    text.appendChild(meta);
    if (saved) art.appendChild(saved);
  }

  card.append(art, text);
  if (compact && saved) card.appendChild(saved);
  if (album.badges && showBadges()) card.appendChild(libraryBadges(album.badges));
  return card;
}

function artistCard(artist) {
  const card = el("div", "rl-card");
  const art = artwork(artist, "rl-card-artwork-wrapper avatar");
  art.href = "#/library/artist/" + artist.uri.split(":").pop();
  art.addEventListener("click", () => recordArtist(artist));
  const name = el("a", "rl-artist-name", artist.name);
  name.href = art.href;
  name.addEventListener("click", () => recordArtist(artist));
  card.append(art, name, el("div", "rl-artist-label", "Artist"));
  return card;
}

// ---------------------------------------------------------------------------
// Paged feed with infinite scroll
// ---------------------------------------------------------------------------
// A restore reloads the feed in place after a sync: the old cards stay until the new ones
// arrive, as many items as were loaded come back, and the scroll position is kept
function startFeed(path, params, onPage) {
  closeMenu();
  const restore = pendingRestore;
  pendingRestore = null;
  if (!restore) showSkeletons();
  $("empty").hidden = true;
  feed = { path, params, onPage, offset: 0, done: false, loading: false, restore };
  loadMore();
}

async function loadMore() {
  const current = feed;
  if (!current || current.loading || current.done) return;
  current.loading = true;
  const restore = current.restore;
  const limit = restore ? Math.min(MAX_PAGE_SIZE, Math.max(BATCH_SIZE, restore.count - current.offset)) : BATCH_SIZE;
  let data;
  try {
    data = await api(current.path, { ...current.params, offset: current.offset, limit });
  } catch {
    if (current === feed && !restore) {
      if (current.offset === 0) grid.textContent = "";
      showEmpty("Couldn't reach the server.", "Try again", () => currentLoad?.());
    }
    return;
  }
  if (current !== feed) return;

  const first = current.offset === 0;
  if (first) grid.textContent = "";
  current.offset += data.items.length;
  current.done = data.items.length === 0 || current.offset >= data.total;
  current.loading = false;
  current.onPage(data, first);
  if (first && data.total === 0) showEmpty(...(current.empty?.(data) || ["Nothing matches."]));
  if (restore && (current.done || current.offset >= restore.count)) {
    current.restore = null;
    window.scrollTo(0, restore.scrollY);
  }
  if (current.restore || $("sentinel").getBoundingClientRect().top < innerHeight + 800) loadMore();
}

// Pick up pushes from the desktop apps while the page is open: the server announces each push
// on an event stream, which stays closed while the tab is hidden
let events = null;
let syncRetry = null;

async function checkForSync() {
  clearTimeout(syncRetry);
  if (document.hidden) return;
  const busy = () => !currentLoad || !feed || feed.loading || openMenu;
  if (busy()) {
    syncRetry = setTimeout(checkForSync, SYNC_RETRY_MS);
    return;
  }
  const data = await api("meta").catch(() => null);
  if (!data) return;
  const badgesChanged = showBadges() && data.badges?.builtAt !== meta.badges?.builtAt;
  if (data.library.syncedAt === meta.library.syncedAt && data.releases.syncedAt === meta.releases.syncedAt && !badgesChanged) return;
  if (busy()) {
    syncRetry = setTimeout(checkForSync, SYNC_RETRY_MS);
    return;
  }
  meta = data;
  applyColors();
  pendingRestore = { count: feed.offset, scrollY: window.scrollY };
  currentLoad();
}

function connectEvents() {
  if (events || document.hidden || !window.EventSource) return;
  events = new EventSource("api/events");
  events.addEventListener("sync", checkForSync);
  // Also fires on every reconnect, covering pushes missed while disconnected
  events.addEventListener("open", checkForSync);
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) return connectEvents();
  events?.close();
  events = null;
  clearTimeout(syncRetry);
});

function showSkeletons() {
  grid.textContent = "";
  for (let i = 0; i < 12; i++) {
    const card = el("div", "rl-skeleton");
    card.append(el("div", "rl-card-artwork-wrapper"), el("div"), el("div"));
    grid.appendChild(card);
  }
}

function showEmpty(text, action, onAction) {
  const empty = $("empty");
  empty.textContent = "";
  empty.appendChild(el("div", "", text));
  if (action) empty.appendChild(button("rl-btn", action, onAction));
  empty.hidden = false;
}


new IntersectionObserver((entries) => {
  if (entries.some((entry) => entry.isIntersecting)) loadMore();
}, { rootMargin: "800px" }).observe($("sentinel"));

// ---------------------------------------------------------------------------
// Random Library
// ---------------------------------------------------------------------------
function randomButton() {
  return button("rl-btn", MODES[state.mode].random, () => randomPick(), state.mode === "artists" ? ICONS.person : ICONS.disc);
}

function settingsButton() {
  return iconButton("Settings", ICONS.gear, () => openSettings());
}

function switchMode(mode) {
  state.mode = mode;
  saveState();
  artistHistory.stack = [];
  artistHistory.index = -1;
  if (location.hash === "#/library") render();
  else location.hash = "#/library";
}

function renderLibrary() {
  const mode = state.mode;
  const header = el("div", "rl-row between rl-header");
  const titleRow = el("div", "rl-row rl-title-row");
  const modes = segments(Object.entries(MODES).map(([key, { label }]) => [key, label]), (key) => mode === key, switchMode);
  titleRow.append(el("h1", "rl-title", "Random Library"), modes);
  const controls = el("div", "rl-row rl-controls");
  controls.append(
    button("rl-btn primary", "Shuffle", () => {
      state.seed = newSeed();
      state.sort[mode] = "shuffle";
      saveState();
      render();
    }, ICONS.shuffle),
    randomButton(),
    settingsButton()
  );
  header.append(titleRow, controls);
  view.appendChild(header);

  const count = el("span", "rl-sub");
  count.setAttribute("role", "status");
  let typeToggles = null;
  let savedChip = null;
  if (mode === "discover") {
    typeToggles = segments(RELEASE_TYPES.map((type) => [type, TYPE_PLURALS[type]]), (type) => state.discoverTypes.includes(type), (type) => {
      const next = state.discoverTypes.includes(type) ? state.discoverTypes.filter((t) => t !== type) : [...state.discoverTypes, type];
      if (next.length === 0) return;
      state.discoverTypes = next;
      saveState();
      render();
    });
    savedChip = chip("In Library", state.discoverSaved, () => {
      state.discoverSaved = !state.discoverSaved;
      saveState();
      render();
    }, ICONS.check);
    savedChip.appendChild(el("span", "rl-count"));
  }

  const load = () => {
    const params = { q: queries[mode], sort: state.sort[mode], seed: state.seed };
    if (mode === "discover") {
      params.types = state.discoverTypes.join(",");
      if (state.discoverSaved) params.saved = 1;
    }
    const noun = { albums: "album", artists: "artist", discover: state.discoverSaved ? "release" : "unsaved release" }[mode];
    startFeed(mode, params, (data, first) => {
      if (first) {
        const synced = mode === "discover" ? meta.releases.syncedAt : meta.library.syncedAt;
        count.textContent = `${data.total.toLocaleString()} ${noun}${data.total === 1 ? "" : "s"}${syncedAgo(synced)}`;
        typeToggles?.setCounts(data.counts);
        if (savedChip) savedChip.lastChild.textContent = data.counts?.saved || 0;
      }
      const fragment = document.createDocumentFragment();
      for (const item of data.items) fragment.appendChild(mode === "artists" ? artistCard(item) : albumCard(item, colors.library, { showSaved: mode !== "albums" }));
      grid.appendChild(fragment);
    });
    feed.empty = () => {
      const source = mode === "discover" ? meta.releases.count : meta.library[mode];
      if (!source) return [`Nothing synced yet. Press Refresh in ${mode === "discover" ? "Release List" : "Random Library"} on the desktop.`];
      if (queries[mode].trim()) return [`No ${noun}s match your search.`, "Clear search", () => clearSearch(mode)];
      if (mode !== "discover") return null;
      return [`No ${noun}s of these types.`, "Show all types", () => {
        state.discoverTypes = [...RELEASE_TYPES];
        saveState();
        render();
      }];
    };
  };

  const toolbar = el("div", "rl-row rl-filters");
  toolbar.append(
    searchInput(mode, MODES[mode].search, load),
    selectBox("Sort", mode === "artists" ? ARTIST_SORTS : ALBUM_SORTS, state.sort[mode], (value) => {
      state.sort[mode] = value;
      saveState();
      load();
    }),
    ...(typeToggles ? [typeToggles, savedChip] : []),
    count
  );
  view.appendChild(toolbar);
  currentLoad = load;
  load();
}

function clearSearch(key) {
  queries[key] = "";
  render();
}

function recordArtist(artist) {
  artistHistory.stack = [...artistHistory.stack.slice(0, artistHistory.index + 1), artist];
  artistHistory.index = artistHistory.stack.length - 1;
}

function stepArtist(delta) {
  const next = artistHistory.stack[artistHistory.index + delta];
  if (!next) return;
  artistHistory.index += delta;
  location.hash = "#/library/artist/" + next.uri.split(":").pop();
}

function renderArtist(artistId) {
  const uri = `${PROVIDER}:artist:${artistId}`;
  const header = el("div", "rl-row between rl-header");
  const who = el("div", "rl-row rl-who");
  const avatar = el("img", "rl-avatar");
  avatar.alt = "";
  const info = el("div", "rl-who-text");
  const name = el("a", "rl-title");
  name.href = serviceLink(uri);
  name.title = `Open in ${PROVIDER_LABEL}`;
  const count = el("div", "rl-sub", "Loading…");
  count.setAttribute("role", "status");
  info.append(name, count);
  who.append(
    iconButton("Back to artists", ICONS.back, () => {
      artistHistory.stack = [];
      artistHistory.index = -1;
      location.hash = "#/library";
    }),
    avatar,
    info
  );

  const controls = el("div", "rl-row rl-controls");
  controls.appendChild(randomButton());
  if (artistHistory.stack.length > 1) {
    const history = el("div", "rl-seg");
    const step = (label, icon, delta) => {
      const target = artistHistory.stack[artistHistory.index + delta];
      const node = button("icon", "", () => stepArtist(delta), icon);
      node.setAttribute("aria-label", label);
      node.title = target ? `${label}: ${target.name}` : label;
      node.disabled = !target;
      return node;
    };
    history.append(step("Previous artist", ICONS.previous, -1), el("span", "label", `${artistHistory.index + 1} of ${artistHistory.stack.length}`), step("Next artist", ICONS.next, 1));
    controls.appendChild(history);
  }
  controls.appendChild(settingsButton());
  header.append(who, controls);
  view.appendChild(header);

  const filters = el("div", "rl-row rl-filters");
  const counts = {};
  for (const [key, label] of ARTIST_FILTERS) {
    const item = chip(label, state.artistFilter === key, () => {
      state.artistFilter = key;
      saveState();
      render();
    });
    counts[key] = item.appendChild(el("span", "rl-count"));
    filters.appendChild(item);
  }
  const search = searchInput("artist", "Search releases…", () => load());
  filters.appendChild(search);
  view.appendChild(filters);

  const load = () => {
    startFeed("artist", { uri, filter: state.artistFilter, q: queries.artist }, (data, first) => {
      if (first) {
        name.textContent = data.artist.name;
        name.insertAdjacentHTML("beforeend", ICONS.external);
        if (data.artist.imageUrl) avatar.src = data.artist.imageUrl;
        avatar.hidden = !data.artist.imageUrl;
        count.textContent = releaseCount(data.counts.all);
        search.setPlaceholder(`Search ${data.artist.name}…`);
        for (const [key] of ARTIST_FILTERS) counts[key].textContent = data.counts[key] || 0;
      }
      const fragment = document.createDocumentFragment();
      for (const item of data.items) fragment.appendChild(albumCard(item, colors.library));
      grid.appendChild(fragment);
    });
    feed.empty = (data) =>
      data.counts?.all
        ? ["No releases match your filters.", "Clear filters", () => {
            state.artistFilter = "all";
            saveState();
            clearSearch("artist");
          }]
        : ["No releases found for this artist."];
  };
  currentLoad = load;
  load();
}

// Random Album and Random Release show the pick before leaving for the service
async function randomPick() {
  if (state.mode === "artists") {
    // With an artist open, the pick comes from all of them
    const q = location.hash.startsWith("#/library/artist/") ? "" : queries.artists;
    const data = await api("random", { kind: "artist", q }).catch(() => null);
    if (!data) return;
    recordArtist(data.artist);
    location.hash = "#/library/artist/" + data.artist.uri.split(":").pop();
    return;
  }
  lastPick =
    state.mode === "discover"
      ? { kind: "discover", q: queries.discover, types: state.discoverTypes.join(","), ...(state.discoverSaved ? { saved: 1 } : {}) }
      : { kind: "album", q: queries.albums };
  showPick();
}

async function showPick() {
  const data = await api("random", lastPick).catch(() => null);
  if (!data) return;
  const album = data.album;
  const art = $("pickArt");
  art.textContent = "";
  if (album.imageUrl) {
    const img = el("img", "rl-card-artwork");
    img.src = album.imageUrl;
    img.alt = album.name;
    art.appendChild(img);
  }
  $("pickTitle").textContent = album.name;
  $("pickArtist").textContent = album.artist + (album.releaseDate ? " · " + album.releaseDate.slice(0, 4) : "");
  $("pickOpen").href = serviceLink(album.uri);
  $("pickModal").hidden = false;
  showModal();
}

// ---------------------------------------------------------------------------
// Release List
// ---------------------------------------------------------------------------
// First day inside an N-day range. Release List dates a release at midday local time and
// keeps it when that is within the last N days, so the cut-off day depends on the time of day.
function todayDay() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function rangeStart(days) {
  const cutoff = new Date(Date.now() - days * DAY_MS);
  if (cutoff.getHours() >= 12 && (cutoff.getHours() > 12 || cutoff.getMinutes() > 0 || cutoff.getSeconds() > 0)) {
    cutoff.setDate(cutoff.getDate() + 1);
  }
  const pad = (value) => String(value).padStart(2, "0");
  return `${cutoff.getFullYear()}-${pad(cutoff.getMonth() + 1)}-${pad(cutoff.getDate())}`;
}

function releaseCount(count) {
  return count === 1 ? "1 release" : `${count || 0} releases`;
}

// "2 albums · 1 EP · 5 singles"
function typeSummary(counts) {
  return RELEASE_TYPES.filter((type) => counts[type])
    .map((type) => `${counts[type]} ${type === "ep" ? "EP" : type}${counts[type] === 1 ? "" : "s"}`)
    .join(" · ");
}

function renderReleases() {
  const rel = state.rel;
  const update = (changes) => {
    Object.assign(rel, changes);
    saveState();
    render();
  };

  const header = el("div", "rl-row between rl-header");
  const titleRow = el("div", "rl-row rl-title-row");
  const subtitle = el("span", "rl-sub", "Loading…");
  subtitle.setAttribute("role", "status");
  titleRow.append(el("h1", "rl-title", "Release List"), subtitle);
  header.append(titleRow, settingsButton());
  view.appendChild(header);

  const filters = el("div", "rl-row rl-filters");
  filters.append(
    searchInput("releases", "Search releases or artists…", () => load()),
    selectBox("Range", RANGES, rel.days, (value) => update({ days: Number(value) }))
  );
  if (rel.days === -1) {
    const custom = el("div", "rl-row rl-dates");
    for (const key of ["from", "to"]) {
      const input = el("input", "rl-date");
      input.type = "date";
      input.value = rel[key];
      input.setAttribute("aria-label", key === "from" ? "From" : "To");
      input.addEventListener("change", () => update({ [key]: input.value }));
      if (key === "to") custom.append("to");
      custom.appendChild(input);
    }
    filters.appendChild(custom);
  }
  const typeToggles = segments(RELEASE_TYPES.map((type) => [type, TYPE_PLURALS[type]]), (type) => rel.types.includes(type), (type) => {
    const next = rel.types.includes(type) ? rel.types.filter((t) => t !== type) : [...rel.types, type];
    if (next.length) update({ types: next });
  });
  filters.append(
    selectBox("Sort", RELEASE_SORTS, rel.sort === "oldest" ? "oldest" : "newest", (sort) => update({ sort })),
    typeToggles,
    chip("In Library", rel.saved, () => update({ saved: !rel.saved }), ICONS.check)
  );
  view.appendChild(filters);

  // Upcoming releases sit above the feed; the in-library filter hides them since they cannot be saved yet
  const upcoming = el("section", "rl-upcoming");
  upcoming.hidden = true;
  view.appendChild(upcoming);
  let upcomingRequest = 0;
  const loadUpcoming = async () => {
    const request = ++upcomingRequest;
    const data = rel.saved ? { items: [] } : await api("upcoming", { from: todayDay(), q: queries.releases }).catch(() => ({ items: [] }));
    if (request !== upcomingRequest) return;
    upcoming.textContent = "";
    upcoming.hidden = !data.items.length;
    if (!data.items.length) return;
    const header = el("div", "rl-day");
    const toggle = button("rl-day-toggle" + (rel.upcomingCollapsed ? " collapsed" : ""), "Coming Soon", () => {
      rel.upcomingCollapsed = !rel.upcomingCollapsed;
      saveState();
      loadUpcoming();
    });
    toggle.setAttribute("aria-expanded", !rel.upcomingCollapsed);
    toggle.insertAdjacentHTML("beforeend", ICONS.next);
    header.append(toggle, el("span", "", releaseCount(data.items.length)));
    upcoming.appendChild(header);
    if (rel.upcomingCollapsed) return;
    const cards = el("div", "rl-grid");
    for (const item of data.items) {
      cards.appendChild(albumCard(item, colors.releases, { date: `Out ${formatCardDate(item.day) || "soon"}` }));
    }
    upcoming.appendChild(cards);
  };

  const load = () => {
    loadUpcoming();
    const params = { q: queries.releases, sort: rel.sort, types: rel.types.join(",") };
    if (rel.days > 0) params.from = rangeStart(rel.days);
    if (rel.days === -1) Object.assign(params, { from: rel.from, to: rel.to });
    if (rel.saved) params.saved = 1;
    if (state.settings.groupBy) params.group = state.settings.groupBy;
    if (state.settings.releasesOrder) params.order = state.settings.releasesOrder;

    let lastDate = null;
    let lastType = null;
    let singles = null;
    startFeed("releases", params, (data, first) => {
      if (first) {
        subtitle.textContent = `${releaseCount(data.total)}${syncedAgo(meta.releases.syncedAt)}`;
        typeToggles.setCounts(data.counts);
      }
      const fragment = document.createDocumentFragment();
      const heading = (title, summary) => {
        const group = el("div", "rl-day sticky");
        group.append(el("h2", "", title), el("span", "", summary));
        fragment.appendChild(group);
        singles = null;
      };
      for (const item of data.items) {
        const counts = data.dayCounts[item.day] || {};
        if (data.group === "type") {
          // One section per release type, with no day headings
          if (item.type !== lastType) {
            lastType = item.type;
            heading(TYPE_PLURALS[item.type], String(data.typeCounts[item.type] || 0));
          }
        } else {
          if (item.day !== lastDate) {
            lastDate = item.day;
            lastType = null;
            heading(dayHeader(item.day), typeSummary(counts));
          }
          if (data.group === "date_type" && item.type !== lastType) {
            lastType = item.type;
            const subgroup = el("div", "rl-subgroup");
            subgroup.append(typeDot(item.type, colors.releases), `${TYPE_PLURALS[item.type]} (${counts[item.type] || 0})`);
            fragment.appendChild(subgroup);
          }
        }
        // Singles follow the albums and EPs as small rows, which the next page of results may continue
        if (item.type !== "single") {
          singles = null;
          fragment.appendChild(albumCard(item, colors.releases));
          continue;
        }
        if (!singles) singles = fragment.appendChild(el("div", "rl-singles"));
        singles.appendChild(albumCard(item, colors.releases, { compact: true }));
      }
      grid.appendChild(fragment);
    });
    feed.empty = (data) => {
      if (!meta.releases.count) return ["Nothing synced yet. Press Refresh in Release List on the desktop."];
      if (!data.beyond?.total || rel.days === 0) {
        return ["No releases match your filters.", "Clear filters", () => {
          queries.releases = "";
          update({ types: [...RELEASE_TYPES], saved: false });
        }];
      }
      // The narrowest wider range that has something, or all time
      const wider = rel.days > 0 && RANGES.find(([days]) => days > rel.days && data.beyond.newest >= rangeStart(days) && data.beyond.newest <= todayDay());
      const [days, label] = wider || [0, "All time"];
      const where = rel.days > 0 ? `in the last ${rel.days} days` : "between those dates";
      return [`No releases ${where}. ${data.beyond.total} in all.`, `Show ${label.toLowerCase()}`, () => update({ days })];
    };
  };
  currentLoad = load;
  load();
}

// ---------------------------------------------------------------------------
// Settings (kept on this device; unset values follow what the Spicetify apps synced)
// ---------------------------------------------------------------------------
function applyColors() {
  const custom = state.settings.colors;
  colors = {
    library: { ...DEFAULT_COLORS, ...meta.library.groupColors, ...custom },
    releases: { ...DEFAULT_COLORS, ...meta.releases.settings?.groupColors, ...custom },
  };
}

function settingsSelect(label, options, key) {
  const field = el("label", "rl-field", label);
  const synced = meta.releases.settings?.[key] || options[0][0];
  const select = selectBox(label, options, state.settings[key] || synced, (value) => {
    state.settings[key] = value === synced ? null : value;
    saveState();
    render();
  });
  field.appendChild(select);
  return field;
}

function hint(text) {
  return el("p", "rl-hint", text);
}

function syncedTime(value) {
  return value ? new Date(value).toLocaleString() : "never";
}

const SETTINGS_SECTIONS = {
  Feed: () => [
    settingsSelect("Group by", GROUP_MODES, "groupBy"),
    settingsSelect("Order within a day", GROUP_ORDERS, "releasesOrder"),
    hint("Follows the desktop app until you change it here. Albums always come before EPs, and singles last. Grouping by type keeps each type in date order."),
    hint("The range, sort and types on Release List's filter bar are remembered on this device."),
  ],
  Colors: () => {
    const changed = () => {
      saveState();
      applyColors();
      render();
      openSettings("Colors");
    };
    const rows = RELEASE_TYPES.map((type) => {
      const row = el("label", "rl-row");
      const picker = el("input", "rl-color-picker");
      picker.type = "color";
      picker.value = colors.releases[type];
      picker.addEventListener("change", () => {
        state.settings.colors = { ...colors.releases, [type]: picker.value };
        changed();
      });
      row.append(picker, typeDot(type, colors.releases), TYPE_PLURALS[type]);
      return row;
    });
    const reset = button("rl-btn", "Use synced colors", () => {
      state.settings.colors = null;
      changed();
    });
    reset.disabled = !state.settings.colors;
    return [...rows, reset, hint(state.settings.colors ? "Using custom colors on this device." : "Following the colors set in the desktop apps.")];
  },
  "Library Badges": () => {
    const field = el("label", "rl-field", "Navidrome, Plex and Jellyfin badges");
    field.appendChild(
      selectBox("Library badges", [["on", "Show"], ["off", "Hide"]], state.settings.badges ? "on" : "off", (value) => {
        state.settings.badges = value === "on";
        saveState();
        render();
      })
    );
    const failed = meta.badges.failed?.length ? ` Could not reach ${meta.badges.failed.join(", ")} on the last update.` : "";
    return [
      field,
      hint(`Marks albums that are in your libraries, with links to download the ones Navidrome doesn't have. Matched on the server, last updated ${syncedTime(meta.badges.builtAt)}.${failed}`),
    ];
  },
  Status: () =>
    [
      ["Saved albums", meta.library.albums],
      ["Followed artists", meta.library.artists],
      ["Library synced", syncedTime(meta.library.syncedAt)],
      ["Releases", meta.releases.count],
      ["Releases synced", syncedTime(meta.releases.syncedAt)],
      ["Server version", meta.version ? "v" + meta.version : "unknown"],
    ].map(([label, value]) => {
      const row = el("div", "rl-row between");
      row.append(label, el("span", "rl-sub", String(value)));
      return row;
    }),
};

function openSettings(current = "Feed") {
  const wasOpen = !$("settingsModal").hidden;
  const box = $("settingsWindow");
  box.textContent = "";
  const head = el("div", "rl-window-head");
  const close = button("rl-icon-btn", "✕", closeModals);
  close.setAttribute("aria-label", "Close");
  head.append(el("h2", "", "Settings"), close);
  const main = el("div", "rl-window-main");
  const nav = el("nav", "rl-window-nav");
  for (const name of Object.keys(SETTINGS_SECTIONS)) {
    if (name === "Library Badges" && !meta.badges?.enabled) continue;
    const item = button("", name, () => openSettings(name));
    item.setAttribute("aria-current", name === current);
    nav.appendChild(item);
  }
  const body = el("div", "rl-window-body");
  body.append(...SETTINGS_SECTIONS[current]());
  main.append(nav, body);
  box.append(head, main);
  $("settingsModal").hidden = false;
  if (wasOpen) nav.querySelector('[aria-current="true"]').focus({ preventScroll: true });
  else showModal();
}

// Focus moves into an open window, stays there, and goes back to what opened it
let modalOpener = null;

function openModal() {
  return [$("pickModal"), $("settingsModal")].find((modal) => !modal.hidden);
}

function showModal() {
  modalOpener ||= document.activeElement;
  openModal()?.querySelector("a[href], button")?.focus({ preventScroll: true });
}

function closeModals() {
  $("pickModal").hidden = true;
  $("settingsModal").hidden = true;
  modalOpener?.focus?.({ preventScroll: true });
  modalOpener = null;
}

// ---------------------------------------------------------------------------
// Routing
// ---------------------------------------------------------------------------
function render() {
  const [, tab, section, id] = location.hash.split("/");
  const releasesTab = tab === "releases";
  for (const link of $("tabbar").children) link.classList.toggle("active", (link.dataset.tab === "releases") === releasesTab);
  view.textContent = "";
  currentLoad = null;
  if (releasesTab) renderReleases();
  else if (section === "artist" && id) {
    state.mode = "artists";
    renderArtist(id);
  } else renderLibrary();
}

window.addEventListener("hashchange", () => {
  window.scrollTo(0, 0);
  render();
});
document.addEventListener("pointerdown", (e) => {
  if (openMenu && !openMenu.contains(e.target) && !openMenuOwner.contains(e.target)) closeMenu();
}, true);
addEventListener("scroll", () => {
  // A phone's sheet stays; a menu beside a card would be left behind
  if (openMenu?.style.top) closeMenu();
}, { passive: true });
addEventListener("resize", closeMenu);
$("pickAgain").addEventListener("click", showPick);
for (const modal of [$("pickModal"), $("settingsModal")]) {
  modal.addEventListener("click", (e) => {
    if (e.target === e.currentTarget) closeModals();
  });
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    const owner = openMenuOwner;
    if (!openMenu) return closeModals();
    const inside = openMenu.contains(document.activeElement);
    closeMenu();
    if (inside) (owner.matches("button") ? owner : owner.querySelector("a"))?.focus({ preventScroll: true });
    return;
  }
  const modal = e.key === "Tab" && openModal();
  if (!modal) return;
  const stops = [...modal.querySelectorAll("a[href], button, select, input")].filter((node) => !node.disabled && node.offsetParent);
  const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
  if (document.activeElement !== edge && modal.contains(document.activeElement)) return;
  e.preventDefault();
  (e.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
});

api("meta")
  .then((data) => {
    meta = data;
    applyColors();
    const synced = data.releases.settings || {};
    if (!hasSavedFilters) {
      if (RANGES.some(([days]) => days === synced.defaultRange)) state.rel.days = synced.defaultRange;
      if (synced.sortOrder) state.rel.sort = synced.sortOrder;
      if (Array.isArray(synced.allowedTypes) && synced.allowedTypes.length) state.rel.types = synced.allowedTypes;
    }
  })
  .catch(() => {})
  .finally(() => {
    render();
    connectEvents();
  });
