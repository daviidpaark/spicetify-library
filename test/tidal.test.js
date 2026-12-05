const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "streaming-library-tidal-"));
process.env.PROVIDER = "tidal";
const { createServer, loadSnapshots, closeEvents } = require("../server.js");

const servers = [];
let syncUrl;

async function listen(allowWrite) {
  const server = createServer(allowWrite);
  servers.push(server);
  await new Promise((resolve) => server.listen(0, resolve));
  return `http://localhost:${server.address().port}`;
}

const put = (route, body, headers = {}) => fetch(syncUrl + route, { method: "PUT", headers, body: JSON.stringify(body) });

before(async () => {
  loadSnapshots();
  syncUrl = await listen(true);
});

after(() => {
  closeEvents();
  for (const server of servers) server.close();
});

test("tidal: keeps only tidal entries and names the service", async () => {
  const res = await put("/api/library", {
    albums: [
      { uri: "tidal:album:1", name: "Kept", artist: "A", artistUri: "tidal:artist:9", imageUrl: "https://resources.tidal.com/images/a/b/640x640.jpg" },
      { uri: "spotify:album:2", name: "Dropped", artist: "A" },
    ],
    artists: [{ uri: "tidal:artist:9", name: "A" }, { uri: "spotify:artist:8", name: "B" }],
  });
  assert.deepEqual(await res.json(), { albums: 1, artists: 1 });

  const meta = await (await fetch(syncUrl + "/api/meta")).json();
  assert.equal(meta.provider, "tidal");
  const artist = await (await fetch(syncUrl + "/api/artist?uri=tidal:artist:9")).json();
  assert.equal(artist.items[0].name, "Kept");

  const page = await (await fetch(syncUrl + "/")).text();
  assert.match(page, /<title>Tidal Library<\/title>/);
  assert.match(page, /data-provider="tidal"/);
  assert.doesNotMatch(page, /Spotify/);
  assert.match(await (await fetch(syncUrl + "/manifest.webmanifest")).text(), /"Tidal Library"/);
});

test("tidal: not-yet-released albums are kept for Coming Soon, and Tidal's origin may push", async () => {
  const res = await put(
    "/api/releases",
    { items: [], sync: { preReleases: [{ uri: "tidal:album:5", name: "Soon", artist: "A", releaseDate: "2999-01-01" }, { uri: "spotify:prerelease:6", name: "No" }] } },
    { Origin: "https://desktop.tidal.com" },
  );
  assert.equal(res.status, 200);
  const upcoming = await (await fetch(syncUrl + "/api/upcoming")).json();
  assert.deepEqual(upcoming.items.map((r) => r.uri), ["tidal:album:5"]);

  const refused = await put("/api/releases", { items: [] }, { Origin: "https://xpui.app.spotify.com" });
  assert.equal(refused.status, 403);
});
