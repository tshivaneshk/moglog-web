import assert from 'node:assert/strict';
import '../lib/parser.js';

const parser = globalThis.MoglogParser;

const cases = [
  {
    name: 'Netflix overlay (domTitle + S2:E7 subtitle)',
    signals: {
      hostname: 'www.netflix.com',
      url: 'https://www.netflix.com/watch/81234567?trackId=secret123',
      domTitle: 'Stranger Things',
      domSubtitle: 'S4:E7 The Massacre at Hawkins Lab',
      documentTitle: 'Netflix'
    },
    expect: { title: 'Stranger Things', season: 4, episode: 7, sourceDomain: 'www.netflix.com' }
  },
  {
    name: 'Prime Video overlay (domTitle + Season 2, Ep. 5)',
    signals: {
      hostname: 'www.primevideo.com',
      url: 'https://www.primevideo.com/detail/0ABC123',
      domTitle: 'The Boys',
      domSubtitle: 'Season 3, Ep. 5 The Last Time to Look on This World of Lies'
    },
    expect: { title: 'The Boys', season: 3, episode: 5, sourceDomain: 'www.primevideo.com' }
  },
  {
    name: 'Disney+ / JioHotstar (mediaSession album + title)',
    signals: {
      hostname: 'www.hotstar.com',
      url: 'https://www.hotstar.com/in/shows/shogun/12345/watch',
      mediaSessionAlbum: 'Shogun',
      mediaSessionTitle: 'S1 E4 The Eightfold Fence'
    },
    expect: { title: 'Shogun', season: 1, episode: 4, sourceDomain: 'www.hotstar.com' }
  },
  {
    name: 'Crunchyroll (domTitle + E12 subtitle)',
    signals: {
      hostname: 'www.crunchyroll.com',
      url: 'https://www.crunchyroll.com/watch/GR12345',
      domTitle: 'Frieren: Beyond Journey’s End',
      domSubtitle: 'E12 A Real Hero'
    },
    expect: { title: 'Frieren: Beyond Journey’s End', season: 1, episode: 12, sourceDomain: 'www.crunchyroll.com' }
  },
  {
    name: 'Rakuten Viki (documentTitle)',
    signals: {
      hostname: 'www.viki.com',
      url: 'https://www.viki.com/videos/123456v',
      documentTitle: 'Lovely Runner Episode 11 | Rakuten Viki'
    },
    expect: { title: 'Lovely Runner', season: 1, episode: 11, sourceDomain: 'www.viki.com' }
  },
  {
    name: 'NetMirror / net11.cc player overlay (S1 • E17 A Korean Odyssey – Episode 17)',
    signals: {
      hostname: 'net11.cc',
      url: 'https://net11.cc/tv/watch',
      playerOverlayText: 'S1 • E17 A Korean Odyssey – Episode 17',
      documentTitle: 'NetMirror'
    },
    expect: { title: 'A Korean Odyssey', season: 1, episode: 17, sourceDomain: 'net11.cc' }
  },
  {
    name: 'NetMirror glued adjacent spans (S1 • E17A Korean Odyssey –Episode 17)',
    signals: {
      hostname: 'net11.cc',
      url: 'https://net11.cc/tv/watch',
      playerOverlayText: 'S1 • E17A Korean Odyssey –Episode 17',
      documentTitle: 'NetMirror'
    },
    expect: { title: 'A Korean Odyssey', season: 1, episode: 17, sourceDomain: 'net11.cc' }
  },
  {
    name: 'NetMirror with episode subtitle (S1 • E1 When Life Gives You Tangerines – Spring in a Heartbeat)',
    signals: {
      hostname: 'net11.cc',
      url: 'https://net11.cc/tv/watch',
      playerOverlayText: 'S1 • E1 When Life Gives You Tangerines – Spring in a Heartbeat',
      domTitle: '18',
      activeEpisodeText: 'Episode 18',
      documentTitle: 'NetMirror'
    },
    expect: { title: 'When Life Gives You Tangerines', season: 1, episode: 1, sourceDomain: 'net11.cc' }
  },
  {
    name: 'NetMirror (S02E05 in title)',
    signals: {
      hostname: 'netmirror.app',
      url: 'https://netmirror.app/watch/80057281?token=private',
      documentTitle: 'Breaking Bad S02E05 - NetMirror'
    },
    expect: { title: 'Breaking Bad', season: 2, episode: 5, sourceDomain: 'netmirror.app' }
  },
  {
    name: 'NetMirror / NetFree2 (Season 2 Episode 3)',
    signals: {
      hostname: 'netfree2.cc',
      url: 'https://netfree2.cc/home/watch',
      documentTitle: 'Squid Game Season 2 Episode 3 - NetFree2'
    },
    expect: { title: 'Squid Game', season: 2, episode: 3, sourceDomain: 'netfree2.cc' }
  },
  {
    name: 'AnimeIO (Watch ... Episode 12 English Subbed)',
    signals: {
      hostname: 'animeio.to',
      url: 'https://animeio.to/watch/solo-leveling-ep-12',
      documentTitle: 'Watch Solo Leveling Episode 12 English Subbed - AnimeIO'
    },
    expect: { title: 'Solo Leveling', season: 1, episode: 12, sourceDomain: 'animeio.to' }
  },
  {
    name: 'AnimeIO URL query fallback (/watch/solo-leveling-season-2?ep=8)',
    signals: {
      hostname: 'animeio.to',
      url: 'https://animeio.to/watch/solo-leveling-season-2?ep=8&server=hd1',
      documentTitle: 'AnimeIO Player'
    },
    expect: { title: 'solo leveling', season: 2, episode: 8, sourceDomain: 'animeio.to' }
  },
  {
    name: 'HiAnime (2nd Season - Episode 17)',
    signals: {
      hostname: 'hianime.to',
      url: 'https://hianime.to/watch/jujutsu-kaisen-2nd-season-18413?ep=107500',
      documentTitle: 'Watch Jujutsu Kaisen 2nd Season - Episode 17 English Sub - HiAnime'
    },
    expect: { title: 'Jujutsu Kaisen', season: 2, episode: 17, sourceDomain: 'hianime.to' }
  },
  {
    name: 'HiAnime active episode DOM + show title',
    signals: {
      hostname: 'hianime.to',
      url: 'https://hianime.to/watch/dandadan-19319',
      domTitle: 'Dan Da Dan',
      activeEpisodeText: 'Episode 6'
    },
    expect: { title: 'Dan Da Dan', season: 1, episode: 6, sourceDomain: 'hianime.to' }
  },
  {
    name: 'DramaCool / KissAsian (Watch ... Episode 14 English Sub)',
    signals: {
      hostname: 'dramacool.bg',
      url: 'https://dramacool.bg/queen-of-tears-episode-14.html',
      documentTitle: 'Watch Queen of Tears Episode 14 English Sub - DramaCool'
    },
    expect: { title: 'Queen of Tears', season: 1, episode: 14, sourceDomain: 'dramacool.bg' }
  },
  {
    name: 'YouTube with notification counter prefix',
    signals: {
      hostname: 'www.youtube.com',
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      documentTitle: '(3) Alchemy of Souls Ep 5 Full Episode - YouTube'
    },
    expect: { title: 'Alchemy of Souls', season: 1, episode: 5, sourceDomain: 'www.youtube.com' }
  },
  {
    name: 'reanime.cz breadcrumb prefix (Home Naruto: Shippuden Episode 1)',
    signals: {
      hostname: 'reanime.cz',
      url: 'https://reanime.cz/watch/naruto-shippuden-ep-1',
      playerOverlayText: 'Home Naruto: Shippuden Episode 1'
    },
    expect: { title: 'Naruto: Shippuden', season: 1, episode: 1, sourceDomain: 'reanime.cz' }
  },
  {
    name: 'Arbitrary user-added custom domain (og:title + bare dash episode)',
    signals: {
      hostname: 'custom-stream.example.org',
      url: 'https://custom-stream.example.org/player',
      ogTitle: 'Severance Season 2 - 9'
    },
    expect: { title: 'Severance', season: 2, episode: 9, sourceDomain: 'custom-stream.example.org' }
  }
];

let passed = 0;
for (const tc of cases) {
  const res = parser.detectEpisodeFromSignals(tc.signals);
  assert.ok(res, `Expected detection for: ${tc.name}`);
  assert.equal(res.title.toLowerCase(), tc.expect.title.toLowerCase(), `Title mismatch in ${tc.name}: got "${res.title}"`);
  assert.equal(res.season, tc.expect.season, `Season mismatch in ${tc.name}`);
  assert.equal(res.episode, tc.expect.episode, `Episode mismatch in ${tc.name}`);
  assert.equal(res.sourceDomain, tc.expect.sourceDomain, `Domain mismatch in ${tc.name}`);
  assert.ok(!res.sourceDomain.includes('?'), `Query string leaked into sourceDomain in ${tc.name}`);
  passed++;
}

// Negative / anti-false-positive test: release year should NOT be treated as episode number
const yearFalsePos = parser.detectEpisodeFromSignals({
  hostname: 'custom.example.com',
  documentTitle: 'Severance - 2022'
});
assert.equal(yearFalsePos, null, 'Release year 2022 must not be parsed as episode number');

// Negative test: numeric-only title like "18" + "Episode 18" must NEVER be detected as a show
const numericFalsePos = parser.detectEpisodeFromSignals({
  hostname: 'net11.cc',
  domTitle: '18',
  activeEpisodeText: 'Episode 18',
  documentTitle: 'NetMirror'
});
assert.equal(numericFalsePos, null, 'Numeric title "18" must be rejected');
passed += 2;

// Security tests for normalizeUserSiteOrigin
assert.equal(parser.normalizeUserSiteOrigin('javascript:alert(1)'), null);
assert.equal(parser.normalizeUserSiteOrigin('file:///etc/passwd'), null);
assert.equal(parser.normalizeUserSiteOrigin('chrome://settings'), null);
assert.equal(parser.normalizeUserSiteOrigin('not a host'), null);

const netmirror = parser.normalizeUserSiteOrigin('netmirror.app/watch/123?token=abc');
assert.deepEqual(netmirror, {
  originPattern: 'https://netmirror.app/*',
  hostname: 'netmirror.app',
  displayOrigin: 'https://netmirror.app'
});

const httpUpgrade = parser.normalizeUserSiteOrigin('http://animeio.to/watch');
assert.equal(httpUpgrade.originPattern, 'https://animeio.to/*', 'Non-localhost HTTP should upgrade to HTTPS');

const local = parser.normalizeUserSiteOrigin('http://localhost:4173/home');
assert.equal(local.originPattern, 'http://localhost:4173/*');
passed += 7;

console.log(`ALL ${passed} EXTENSION PARSER & SECURITY TESTS PASSED`);
