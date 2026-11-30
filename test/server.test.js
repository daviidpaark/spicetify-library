const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "spicetify-library-"));
process.env.DATA_DIR = dataDir;
const { createServer, loadSnapshots, closeEvents } = require("../server.js");

const ARTIST = { uri: "spotify:artist:artist1", name: "Artist One", imageUrl: "spotify:image:abc" };
const LIBRARY = {
  albums: [
    { uri: "spotify:album:saved1", name: "First Album", artist: "Artist One", artistUri: ARTIST.uri, type: "album", releaseDate: "2020-05-01", trackCount: 10 },
    { uri: "spotify:album:saved2", name: "Long Single", artist: "Artist Two", type: "single", releaseDate: "2021-01-01", trackCount: 5, imageUrl: "http://example.com/tracker.png" },
    { uri: "spotify:playlist:nope", name: "Not an album" },
  ],
  artists: [ARTIST],
  groupColors: { album: "#112233", ep: "not-a-color" },
};
const today = new Date();
const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
const release = (id, name, extra = {}) => ({
  uri: "spotify:album:" + id, name, artist: "Artist One", artistUri: ARTIST.uri, type: "album", releaseDate: "2019-03-01", trackCount: 9, ...extra,
});
const RELEASES = {
  items: [
    release("saved1", "First Album", { releaseDate: "2020-05-01", trackCount: 10 }),
    release("deluxe1", "First Album (Deluxe Edition)", { releaseDate: "2021-05-01", trackCount: 15 }),
    release("second", "Second Album"),
    release("secondRemaster", "Second Album (2022 Remaster)", { releaseDate: "2022-03-01" }),
    release("new1", "Brand New", { type: "single", releaseDate: todayStr, trackCount: 1 }),
    // Same day at different precision, pushed in non-alphabetical artist order
    release("yearOnly", "Year Only", { artist: "Zed", artistUri: "", releaseDate: "2018" }),
    release("yearFull", "Year Full", { artist: "Abe", artistUri: "", releaseDate: "2018-01-01" }),
  ],
  settings: { groupColors: { single: "#abcdef" }, groupBy: "date_type", defaultRange: 90, sortOrder: "oldest", allowedTypes: ["single", "bogus", "album"] },
};

let publicUrl;
let syncUrl;
const servers = [];

async function listen(allowWrite) {
  const server = createServer(allowWrite);
  servers.push(server);
  await new Promise((resolve) => server.listen(0, resolve));
  return `http://localhost:${server.address().port}`;
}

const get = async (base, route) => {
  const res = await fetch(base + route);
  assert.equal(res.status, 200, route);
  return res.json();
};
const put = (base, route, body) => fetch(base + route, { method: "PUT", body: JSON.stringify(body) });

before(async () => {
  loadSnapshots();
  publicUrl = await listen(false);
  syncUrl = await listen(true);
});

after(() => {
  closeEvents();
  for (const server of servers) server.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test("defaults: an empty data folder serves empty results and the page", async () => {
  const meta = await get(publicUrl, "/api/meta");
  assert.equal(meta.library.albums, 0);
  assert.equal(meta.releases.count, 0);
  assert.match(meta.version, /^\d+\.\d+\.\d+$/);
  for (const route of ["/api/albums", "/api/artists", "/api/discover", "/api/releases"]) {
    assert.equal((await get(publicUrl, route)).total, 0, route);
  }
  assert.equal((await fetch(publicUrl + "/api/random")).status, 404);
  assert.match(await (await fetch(publicUrl + "/")).text(), /<title>Spotify Library<\/title>/);
  assert.equal((await fetch(publicUrl + "/server.js")).status, 404);
  assert.equal((await fetch(publicUrl + "/badges.js")).status, 404);
  assert.deepEqual(meta.badges, { enabled: false, builtAt: null, failed: [] });
  assert.equal((await get(publicUrl, "/api/albums?badges=1")).total, 0);

  const manifest = await get(publicUrl, "/manifest.webmanifest");
  for (const icon of manifest.icons) {
    const res = await fetch(`${publicUrl}/${icon.src}`);
    assert.equal(res.status, 200, icon.src);
    assert.equal(res.headers.get("content-type"), icon.type);
  }
});

test("open pages hear about pushes on the event stream", async () => {
  const controller = new AbortController();
  const res = await fetch(publicUrl + "/api/events", { signal: controller.signal });
  assert.equal(res.headers.get("content-type"), "text/event-stream");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  const heard = (async () => {
    while (!text.includes("event: sync")) text += decoder.decode((await reader.read()).value);
  })();
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal((await put(syncUrl, "/api/library", { albums: [], artists: [] })).status, 200);
  await heard;
  assert.match(text, /event: sync\ndata: library\n\n/);
  controller.abort();
});

test("responses carry security headers", async () => {
  const res = await fetch(publicUrl + "/");
  assert.match(res.headers.get("content-security-policy"), /default-src 'self'/);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
});

test("the public port rejects pushes", async () => {
  assert.equal((await put(publicUrl, "/api/library", LIBRARY)).status, 405);
  assert.equal((await fetch(publicUrl + "/api/library", { method: "OPTIONS" })).status, 405);
  assert.equal((await get(publicUrl, "/api/meta")).library.albums, 0);
});

test("the sync port validates and stores pushes", async () => {
  const preflight = await fetch(syncUrl + "/api/library", { method: "OPTIONS" });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-origin"), "https://xpui.app.spotify.com");
  assert.equal((await fetch(publicUrl + "/api/meta")).headers.get("access-control-allow-origin"), null);
  assert.equal((await fetch(syncUrl + "/api/library", { method: "PUT", body: "not json" })).status, 400);
  const foreign = { method: "PUT", headers: { Origin: "http://rebound.example:8081" }, body: JSON.stringify(LIBRARY) };
  assert.equal((await fetch(syncUrl + "/api/library", foreign)).status, 403);
  const spotify = { method: "PUT", headers: { Origin: "https://xpui.app.spotify.com" }, body: JSON.stringify({ albums: [], artists: [] }) };
  assert.equal((await fetch(syncUrl + "/api/library", spotify)).status, 200);
  assert.deepEqual(await (await put(syncUrl, "/api/library", LIBRARY)).json(), { albums: 2, artists: 1 });
  const pushed = await (await put(syncUrl, "/api/releases", RELEASES)).json();
  assert.equal(pushed.items, 7);
  assert.ok(Date.parse(pushed.syncedAt) > 0);

  const meta = await get(publicUrl, "/api/meta");
  assert.equal(meta.library.albums, 2);
  assert.deepEqual(meta.library.groupColors, { album: "#112233" });
  assert.equal(meta.releases.settings.groupBy, "date_type");
  assert.equal(meta.releases.settings.defaultRange, 90);
  assert.equal(meta.releases.settings.sortOrder, "oldest");
  assert.deepEqual(meta.releases.settings.allowedTypes, ["album", "single"]);
  assert.ok(fs.existsSync(path.join(dataDir, "library.json")));
});

test("albums are searchable, sortable and paged, and long singles become EPs", async () => {
  const sorted = await get(publicUrl, "/api/albums?sort=name-asc&limit=1");
  assert.equal(sorted.total, 2);
  assert.deepEqual(sorted.items.map((a) => a.name), ["First Album"]);
  const second = await get(publicUrl, "/api/albums?sort=name-asc&limit=1&offset=1");
  assert.equal(second.items[0].type, "ep");
  assert.equal(second.items[0].imageUrl, "", "only https image addresses are kept");
  assert.equal("_search" in second.items[0], false, "index fields stay private");
  assert.equal((await get(publicUrl, "/api/albums?q=artist+two")).total, 1);

  const shuffled = await get(publicUrl, "/api/albums?seed=7");
  assert.deepEqual(shuffled.items, (await get(publicUrl, "/api/albums?seed=7")).items);
});

test("artist images are rewritten and discographies merge editions", async () => {
  const artists = await get(publicUrl, "/api/artists");
  assert.equal(artists.items[0].imageUrl, "https://i.scdn.co/image/abc");

  const data = await get(publicUrl, "/api/artist?uri=" + ARTIST.uri);
  assert.equal(data.counts.all, 3);
  assert.equal(data.counts.saved, 1);
  assert.equal(data.counts.has_editions, 2);
  const first = data.items.find((a) => a.name.startsWith("First Album"));
  assert.equal(first.uri, "spotify:album:saved1", "the saved edition is shown");
  assert.equal(first.hasUpgradeAvailable, true);
  const second = data.items.find((a) => a.name.startsWith("Second Album"));
  assert.equal(second.uri, "spotify:album:secondRemaster", "the remaster is preferred when none is saved");
  assert.equal((await get(publicUrl, `/api/artist?uri=${ARTIST.uri}&filter=saved`)).total, 1);
  assert.equal((await fetch(publicUrl + "/api/artist?uri=spotify:artist:missing")).status, 404);
});

test("discover leaves out titles saved in any edition", async () => {
  const data = await get(publicUrl, "/api/discover?types=album,ep,single&sort=name-asc");
  assert.deepEqual(data.items.map((r) => r.name), ["Brand New", "Second Album (2022 Remaster)", "Year Full", "Year Only"]);
  assert.equal(data.items[1].editions.length, 2);
  assert.equal((await get(publicUrl, "/api/discover?types=album")).total, 3);
  assert.equal((await get(publicUrl, "/api/random?kind=discover&types=single")).album.name, "Brand New");
  assert.equal((await fetch(publicUrl + "/api/random?kind=discover&types=single&q=nothing")).status, 404, "a pick comes from what the search shows");
});

test("discover includes saved titles with saved=1", async () => {
  const data = await get(publicUrl, "/api/discover?types=album,ep,single&sort=name-asc&saved=1");
  assert.deepEqual(data.items.map((r) => r.name), [
    "Brand New",
    "First Album (Deluxe Edition)",
    "Second Album (2022 Remaster)",
    "Year Full",
    "Year Only",
  ]);
  assert.equal(data.items[1].isSaved, true);
  assert.equal(data.items[1].editions.find((e) => e.isSaved).uri, "spotify:album:saved1");
  assert.equal(data.items[0].isSaved, undefined);
  assert.equal(data.counts.saved, 1);
  assert.equal((await get(publicUrl, "/api/discover?types=album")).counts.saved, 1);
  assert.equal((await get(publicUrl, "/api/discover?types=single")).counts.saved, 0);
  assert.equal((await get(publicUrl, "/api/discover?types=album&saved=1")).total, 4);
});

test("releases filter by range, type and library, with day counts", async () => {
  const all = await get(publicUrl, "/api/releases");
  assert.equal(all.total, 7);
  assert.equal(all.items[0].name, "Brand New");
  assert.equal(all.items[0].day, todayStr);
  assert.deepEqual(all.dayCounts[todayStr], { total: 1, single: 1 });
  const albumsToday = await get(publicUrl, `/api/releases?types=album&from=${todayStr}`);
  assert.deepEqual(albumsToday.counts, { single: 1 }, "type toggles count types that are off");
  assert.deepEqual(albumsToday.beyond, { total: 6, newest: "2022-03-01" }, "an empty range says what lies outside it");
  assert.equal(all.beyond, undefined);

  assert.equal((await get(publicUrl, "/api/releases?from=" + todayStr)).total, 1);
  assert.equal((await get(publicUrl, "/api/releases?to=2018-12-31")).total, 2, "a bare year falls inside a date range");
  assert.equal((await get(publicUrl, "/api/releases?types=album")).total, 6);
  assert.equal((await get(publicUrl, "/api/releases?from=2020-01-01&to=2021-12-31")).total, 2);
  const saved = await get(publicUrl, "/api/releases?saved=1");
  assert.deepEqual(saved.items.map((r) => [r.uri, r.isSaved]), [["spotify:album:saved1", true]]);
  assert.equal((await get(publicUrl, "/api/releases?sort=oldest")).items[0].day, "2018-01-01");
});

test("release grouping follows the synced setting unless the request overrides it", async () => {
  const synced = await get(publicUrl, "/api/releases");
  assert.equal(synced.group, "date_type");
  assert.deepEqual(synced.typeCounts, { single: 1, album: 6 });

  // A bare year and the full date are one day, and type groupings keep the synced order
  const lastTwo = synced.items.slice(-2);
  assert.deepEqual(lastTwo.map((r) => [r.artist, r.releaseDate, r.day]), [["Zed", "2018", "2018-01-01"], ["Abe", "2018-01-01", "2018-01-01"]]);
  assert.deepEqual(synced.dayCounts["2018-01-01"], { total: 2, album: 2 });
  // The plain day timeline applies the order-within-groups setting (artist A-Z by default)
  const timeline = await get(publicUrl, "/api/releases?group=date");
  assert.deepEqual(timeline.items.slice(-2).map((r) => r.artist), ["Abe", "Zed"]);

  const byType = await get(publicUrl, "/api/releases?group=type");
  assert.equal(byType.group, "type");
  assert.deepEqual(byType.items.map((r) => r.type), ["album", "album", "album", "album", "album", "album", "single"]);
  assert.equal(byType.items[0].releaseDate, "2022-03-01", "newest first inside a type");

  // Albums come before singles inside a day, whatever the artist
  const sameDay = (uri, type, artist) => ({ uri: `spotify:album:${uri}`, name: uri, artist, artistUri: "", imageUrl: "", type, releaseDate: "2020-05-05", trackCount: type === "album" ? 10 : 1 });
  await put(syncUrl, "/api/releases", { ...RELEASES, items: [sameDay("s", "single", "Abe"), sameDay("b", "album", "Zed"), sameDay("a", "album", "Moe")] });
  assert.deepEqual((await get(publicUrl, "/api/releases?group=date")).items.map((r) => r.artist), ["Moe", "Zed", "Abe"]);
  await put(syncUrl, "/api/releases", RELEASES);

  assert.equal((await get(publicUrl, "/api/releases?group=nonsense&order=nonsense")).group, "date");
  assert.equal((await get(publicUrl, "/api/meta")).releases.settings.releasesOrder, "artist");
});

test("snapshots are reloaded from disk", async () => {
  assert.doesNotMatch(fs.readFileSync(path.join(dataDir, "releases.json"), "utf8"), /_search|_time/);
  loadSnapshots();
  const meta = await get(publicUrl, "/api/meta");
  assert.equal(meta.library.albums, 2);
  assert.equal(meta.releases.count, 7);
  assert.equal(meta.releases.settings.groupBy, "date_type");
});

test("simultaneous pushes leave one complete snapshot and no temp files", async () => {
  const bodies = [1, 2, 3, 4, 5].map((n) => ({
    albums: Array.from({ length: n }, (_, i) => ({ uri: `spotify:album:c${n}-${i}`, name: `Album ${n}-${i}`, artist: "Artist" })),
    artists: [],
  }));
  const results = await Promise.all(bodies.map((body) => put(syncUrl, "/api/library", body)));
  assert.deepEqual(results.map((res) => res.status), [200, 200, 200, 200, 200]);

  const onDisk = JSON.parse(fs.readFileSync(path.join(dataDir, "library.json"), "utf8"));
  assert.ok(bodies.some((body) => body.albums.length === onDisk.albums.length), "the file holds one whole push");
  assert.deepEqual(fs.readdirSync(dataDir).filter((name) => name.endsWith(".tmp")), []);
  assert.equal((await get(publicUrl, "/api/meta")).library.albums, onDisk.albums.length);
});

test("both ports hand stored snapshots back to the apps", async () => {
  const sync = {
    artistTotals: { [ARTIST.uri]: 12, "spotify:album:nope": 3, "spotify:artist:bad": -1 },
    preReleases: [
      { uri: "spotify:prerelease:soon1", name: "Coming Up", artist: "Artist One", artistUri: ARTIST.uri, type: "album", releaseDate: "2030-01-01" },
      { uri: "spotify:album:notpre", name: "Wrong Kind" },
    ],
    preReleaseCheckedAt: 1700000000000,
  };
  await put(syncUrl, "/api/library", LIBRARY);
  await put(syncUrl, "/api/releases", { ...RELEASES, sync });

  assert.equal((await get(publicUrl, "/api/sync/releases")).items.length, 7);
  assert.equal((await fetch(syncUrl + "/api/sync/releases", { headers: { Origin: "http://rebound.example:8081" } })).status, 403);
  const res = await fetch(syncUrl + "/api/sync/releases", { headers: { Origin: "https://xpui.app.spotify.com" } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("access-control-allow-origin"), "https://xpui.app.spotify.com");
  const pulled = await res.json();
  assert.equal(pulled.items.length, 7);
  assert.ok(pulled.syncedAt);
  assert.deepEqual(pulled.sync.artistTotals, { [ARTIST.uri]: 12 });
  assert.deepEqual(pulled.sync.preReleases.map((r) => r.uri), ["spotify:prerelease:soon1"]);
  assert.equal(pulled.sync.preReleaseCheckedAt, 1700000000000);
  assert.ok(!JSON.stringify(pulled).includes("_search"));

  const lib = await get(syncUrl, "/api/sync/library");
  assert.deepEqual(lib.albums.map((a) => [a.uri, a.releaseDate, a.trackCount]), [
    ["spotify:album:saved1", "2020-05-01", 10],
    ["spotify:album:saved2", "2021-01-01", 5],
  ]);

  const upcoming = await get(publicUrl, "/api/upcoming?from=2026-01-01");
  assert.deepEqual(upcoming.items.map((r) => [r.uri, r.day, r.name]), [["spotify:prerelease:soon1", "2030-01-01", "Coming Up"]]);
  assert.equal((await get(publicUrl, "/api/upcoming?from=2031-01-01")).items.length, 0);
  assert.equal((await get(publicUrl, "/api/upcoming?q=nothing+like+it")).items.length, 0);

  loadSnapshots();
  assert.equal((await get(syncUrl, "/api/sync/releases")).sync.preReleases.length, 1);
});
