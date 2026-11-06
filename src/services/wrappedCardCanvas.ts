import { Drama } from '../types/models';

export interface BingePersona {
  title: string;
  rankBadge: string;
  tierLevel: number;
  accentColor: string;
  nextRankTitle: string;
  nextMilestoneHours: number;
  progressFraction: number;
}

export interface PrestigeTierInfo {
  level: number;
  minHours: number;
  maxHours: number;
  hoursRangeLabel: string;
  badge: string;
  sampleTitle: string;
  unlockCriteria: string;
  color: string;
}

function resolveCleanGenre(topGenre: string): string {
  const gLower = (topGenre || '').toLowerCase();
  if (gLower.includes('sci-fi')) return 'Sci-Fi';
  if (gLower.includes('action')) return 'Action';
  if (gLower.includes('mystery')) return 'Mystery';
  if (gLower.includes('comedy')) return 'Comedy';
  if (gLower.includes('romance')) return 'Romance';
  if (gLower.includes('crime')) return 'Crime';
  if (gLower.includes('animation')) return 'Animation';
  if (gLower.includes('fantasy')) return 'Fantasy';
  if (gLower.includes('drama')) return 'Drama';
  if (!topGenre || !topGenre.trim() || topGenre === 'Multi-Genre') return 'Cinema';
  return topGenre.split(' ')[0] || 'Drama';
}

export function getPrestigeTiersCatalog(topGenre: string): PrestigeTierInfo[] {
  const cleanGenre = resolveCleanGenre(topGenre);
  return [
    {
      level: 1,
      minHours: 0,
      maxHours: 10,
      hoursRangeLabel: '0–10h',
      badge: 'TIER I · PILOT SCOUT',
      sampleTitle: 'Pilot Episode Scout / Emerging Queue Curator',
      unlockCriteria: 'Starting rank (0 to 10h streamed)',
      color: '#94A3B8' // Frosted Steel Slate
    },
    {
      level: 2,
      minHours: 10,
      maxHours: 30,
      hoursRangeLabel: '10–30h',
      badge: 'TIER II · FIRST-ACT INITIATE',
      sampleTitle: `First-Act ${cleanGenre} Seeker`,
      unlockCriteria: 'Requires 10+ hours or 1+ completed show',
      color: '#38BDF8' // Sky Blue
    },
    {
      level: 3,
      minHours: 30,
      maxHours: 65,
      hoursRangeLabel: '30–65h',
      badge: 'TIER III · BRONZE VOYAGER',
      sampleTitle: `Dedicated Season Finisher / ${cleanGenre} Voyager`,
      unlockCriteria: 'Requires 30+ hours or 3+ completed shows',
      color: '#D97706' // Burnished Copper Bronze
    },
    {
      level: 4,
      minHours: 65,
      maxHours: 120,
      hoursRangeLabel: '65–120h',
      badge: 'TIER IV · SILVER AFICIONADO',
      sampleTitle: `Precision ${cleanGenre} Finisher / Silver Screen Devotee`,
      unlockCriteria: 'Requires 65+ hours or 7+ completed shows',
      color: '#A3E635' // Chartreuse Lime
    },
    {
      level: 5,
      minHours: 120,
      maxHours: 220,
      hoursRangeLabel: '120–220h',
      badge: 'TIER V · EMERALD MARATHONER',
      sampleTitle: `Midnight ${cleanGenre} Marathoner / Emerald Navigator`,
      unlockCriteria: 'Requires 120+ hours or 12+ completed shows',
      color: '#10B981' // Moglog Emerald
    },
    {
      level: 6,
      minHours: 220,
      maxHours: 350,
      hoursRangeLabel: '220–350h',
      badge: 'TIER VI · GOLD SPECIALIST',
      sampleTitle: `Veteran Cliffhanger Survivor / Golden Era Specialist`,
      unlockCriteria: 'Requires 220+ hours or 22+ completed shows',
      color: '#FACC15' // Imperial Gold
    },
    {
      level: 7,
      minHours: 350,
      maxHours: 500,
      hoursRangeLabel: '350–500h',
      badge: 'TIER VII · DIAMOND ARCHITECT',
      sampleTitle: `Prime Watchlist Architect / Diamond ${cleanGenre} Tactician`,
      unlockCriteria: 'Requires 350+ hours or 35+ completed shows',
      color: '#00F5D4' // Electric Mint Turquoise
    },
    {
      level: 8,
      minHours: 500,
      maxHours: 750,
      hoursRangeLabel: '500–750h',
      badge: 'TIER VIII · PLATINUM VANGUARD',
      sampleTitle: `Relentless Finale Commander / Platinum Vanguard`,
      unlockCriteria: 'Requires 500+ hours or 50+ completed shows',
      color: '#6366F1' // Royal Sapphire Indigo
    },
    {
      level: 9,
      minHours: 750,
      maxHours: 1000,
      hoursRangeLabel: '750–1,000h',
      badge: 'TIER IX · APEX ARCHIVIST',
      sampleTitle: `Imperial Series Archivist / Apex ${cleanGenre} Connoisseur`,
      unlockCriteria: 'Requires 750+ hours or 75+ completed shows',
      color: '#A855F7' // Amethyst Purple
    },
    {
      level: 10,
      minHours: 1000,
      maxHours: 1500,
      hoursRangeLabel: '1,000–1,500h',
      badge: 'TIER X · LEGENDARY CENTURION',
      sampleTitle: `Centurion ${cleanGenre} Virtuoso / Sovereign of 1,000 Hours`,
      unlockCriteria: 'Requires 1,000+ hours or 100+ completed shows',
      color: '#EF4444' // Scarlet Ruby Red
    },
    {
      level: 11,
      minHours: 1500,
      maxHours: 2200,
      hoursRangeLabel: '1,500–2,200h',
      badge: 'TIER XI · SUPREME LUMINARY',
      sampleTitle: `Grand Chancellor of Cinema / Supreme ${cleanGenre} Luminary`,
      unlockCriteria: 'Requires 1,500+ hours or 150+ completed shows',
      color: '#FF6B00' // Solar Blaze Orange
    },
    {
      level: 12,
      minHours: 2200,
      maxHours: 3500,
      hoursRangeLabel: '2,200–3,500h',
      badge: 'TIER XII · MYTHIC PANTHEON',
      sampleTitle: `Mythic ${cleanGenre} Sovereign`,
      unlockCriteria: 'Requires 2,200+ hours or 220+ completed shows',
      color: '#F43F9E' // Hot Neon Fuchsia Pink
    },
    {
      level: 13,
      minHours: 3500,
      maxHours: 5000,
      hoursRangeLabel: '3,500h+',
      badge: 'TIER XIII · CELESTIAL IMMORTAL',
      sampleTitle: `Celestial ${cleanGenre} Immortal / Eternal Showrunner`,
      unlockCriteria: 'Requires 3,500+ hours or 350+ completed shows',
      color: '#38BDF8' // Radiant Celestial Cyan
    }
  ];
}

export function computeBingePersona(
  hoursWatched: number,
  doneCount: number,
  totalShows: number,
  episodesWatched: number,
  topGenre: string
): BingePersona {
  const cleanGenre = resolveCleanGenre(topGenre);
  const completionRatio = totalShows > 0 ? doneCount / totalShows : 0;
  const effectiveHours = Math.max(hoursWatched, doneCount * 10);

  interface TierDef {
    level: number;
    minHours: number;
    maxHours: number;
    badge: string;
    color: string;
    titleBuilder: () => string;
    nextTitle: string;
  }

  const tiers: TierDef[] = [
    {
      level: 1,
      minHours: 0,
      maxHours: 10,
      badge: 'TIER I · PILOT SCOUT',
      color: '#94A3B8',
      titleBuilder: () => (totalShows >= 5 ? 'Emerging Queue Curator' : 'Pilot Episode Scout'),
      nextTitle: 'First-Act Initiate (10h)'
    },
    {
      level: 2,
      minHours: 10,
      maxHours: 30,
      badge: 'TIER II · FIRST-ACT INITIATE',
      color: '#38BDF8',
      titleBuilder: () => `First-Act ${cleanGenre} Seeker`,
      nextTitle: 'Bronze Voyager (30h)'
    },
    {
      level: 3,
      minHours: 30,
      maxHours: 65,
      badge: 'TIER III · BRONZE VOYAGER',
      color: '#D97706',
      titleBuilder: () => (doneCount >= 5 ? 'Dedicated Season Finisher' : `${cleanGenre} Story Voyager`),
      nextTitle: 'Silver Aficionado (65h)'
    },
    {
      level: 4,
      minHours: 65,
      maxHours: 120,
      badge: 'TIER IV · SILVER AFICIONADO',
      color: '#A3E635',
      titleBuilder: () =>
        completionRatio >= 0.6 ? `Precision ${cleanGenre} Finisher` : `Silver Screen ${cleanGenre} Devotee`,
      nextTitle: 'Emerald Marathoner (120h)'
    },
    {
      level: 5,
      minHours: 120,
      maxHours: 220,
      badge: 'TIER V · EMERALD MARATHONER',
      color: '#10B981',
      titleBuilder: () =>
        episodesWatched >= 250 ? `Midnight ${cleanGenre} Marathoner` : `Emerald ${cleanGenre} Navigator`,
      nextTitle: 'Gold Specialist (220h)'
    },
    {
      level: 6,
      minHours: 220,
      maxHours: 350,
      badge: 'TIER VI · GOLD SPECIALIST',
      color: '#FACC15',
      titleBuilder: () =>
        doneCount >= 30 ? 'Veteran Cliffhanger Survivor' : `Golden Era ${cleanGenre} Specialist`,
      nextTitle: 'Diamond Architect (350h)'
    },
    {
      level: 7,
      minHours: 350,
      maxHours: 500,
      badge: 'TIER VII · DIAMOND ARCHITECT',
      color: '#00F5D4',
      titleBuilder: () => (totalShows >= 75 ? 'Prime Watchlist Architect' : `Diamond ${cleanGenre} Tactician`),
      nextTitle: 'Platinum Vanguard (500h)'
    },
    {
      level: 8,
      minHours: 500,
      maxHours: 750,
      badge: 'TIER VIII · PLATINUM VANGUARD',
      color: '#6366F1',
      titleBuilder: () => (doneCount >= 60 ? 'Relentless Finale Commander' : `Platinum ${cleanGenre} Vanguard`),
      nextTitle: 'Apex Archivist (750h)'
    },
    {
      level: 9,
      minHours: 750,
      maxHours: 1000,
      badge: 'TIER IX · APEX ARCHIVIST',
      color: '#A855F7',
      titleBuilder: () => (doneCount >= 80 ? 'Imperial Series Archivist' : `Apex ${cleanGenre} Connoisseur`),
      nextTitle: 'Legendary Centurion (1,000h)'
    },
    {
      level: 10,
      minHours: 1000,
      maxHours: 1500,
      badge: 'TIER X · LEGENDARY CENTURION',
      color: '#EF4444',
      titleBuilder: () => {
        if (doneCount >= 100) return `Centurion ${cleanGenre} Virtuoso`;
        if (episodesWatched >= 1400) return 'Sovereign of 1,000 Hours';
        return `Legendary ${cleanGenre} Auteur`;
      },
      nextTitle: 'Supreme Luminary (1,500h)'
    },
    {
      level: 11,
      minHours: 1500,
      maxHours: 2200,
      badge: 'TIER XI · SUPREME LUMINARY',
      color: '#FF6B00',
      titleBuilder: () => (doneCount >= 150 ? 'Grand Chancellor of Cinema' : `Supreme ${cleanGenre} Luminary`),
      nextTitle: 'Mythic Pantheon (2,200h)'
    },
    {
      level: 12,
      minHours: 2200,
      maxHours: 3500,
      badge: 'TIER XII · MYTHIC PANTHEON',
      color: '#F43F9E',
      titleBuilder: () => `Mythic ${cleanGenre} Sovereign`,
      nextTitle: 'Celestial Immortal (3,500h)'
    },
    {
      level: 13,
      minHours: 3500,
      maxHours: 5000,
      badge: 'TIER XIII · CELESTIAL IMMORTAL',
      color: '#38BDF8',
      titleBuilder: () => (doneCount >= 350 ? `Eternal ${cleanGenre} Showrunner` : `Celestial ${cleanGenre} Immortal`),
      nextTitle: 'Supreme Celestial Rank'
    }
  ];

  let matched = tiers[0];
  for (const t of tiers) {
    if (effectiveHours >= t.minHours) {
      matched = t;
    }
  }

  const span = Math.max(1, matched.maxHours - matched.minHours);
  const totalTiers = tiers.length; // 13
  const currentTierProgress =
    matched.level >= 13
      ? 1
      : Math.min(1, Math.max(0, (effectiveHours - matched.minHours) / span));

  const progress = Math.min(1, Math.max(0.04, (matched.level - 1 + currentTierProgress) / totalTiers));

  return {
    title: matched.titleBuilder(),
    rankBadge: matched.badge,
    tierLevel: matched.level,
    accentColor: matched.color,
    nextRankTitle: matched.nextTitle,
    nextMilestoneHours: matched.maxHours,
    progressFraction: progress
  };
}

interface WrappedCardData {
  persona: BingePersona;
  topGenre: string;
  hoursWatched: number;
  episodesWatched: number;
  doneCount: number;
  totalShows: number;
  streakMonths: number;
  topShows: Drama[];
}

export async function generateAndDownloadWrappedCard(
  data: WrappedCardData,
  onToast?: (msg: string) => void
): Promise<void> {
  try {
    const width = 1080;
    const height = 1350;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const tierColor = data.persona.accentColor || '#30D158';

    // 1. Deep Obsidian Gradient Background
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, '#0E141B');
    bgGrad.addColorStop(0.55, '#121318');
    bgGrad.addColorStop(1, '#0B1F17');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle Radial Glow in top-right using the Tier's unique color
    const glow1 = ctx.createRadialGradient(width - 150, 150, 10, width - 150, 150, 500);
    glow1.addColorStop(0, `${tierColor}2E`);
    glow1.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow1;
    ctx.fillRect(0, 0, width, height);

    // Helper for rounded rect
    const drawRoundRect = (
      x: number,
      y: number,
      w: number,
      h: number,
      radius: number,
      fill?: string,
      stroke?: string,
      lineWidth = 1
    ) => {
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.lineTo(x + w - radius, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
      ctx.lineTo(x + w, y + h - radius);
      ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
      ctx.lineTo(x + radius, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
      ctx.lineTo(x, y + radius);
      ctx.quadraticCurveTo(x, y, x + radius, y);
      ctx.closePath();
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
      }
    };

    // 2. Card Frame Border tinted with Tier Color
    drawRoundRect(
      54,
      54,
      width - 108,
      height - 108,
      44,
      'rgba(28, 30, 36, 0.84)',
      `${tierColor}80`,
      2.5
    );

    // 3. Top Header Line: MOGLOG WRAPPED · PRESTIGE RANK BADGE
    ctx.fillStyle = tierColor;
    ctx.font = 'bold 21px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(`MOGLOG WRAPPED  ·  ${data.persona.rankBadge}`, 96, 132);

    // 4. Auto-Fitting Binge Persona Title (Never truncates!)
    const maxContentWidth = width - 192;
    let titleSize = 54;
    ctx.font = `800 ${titleSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    while (ctx.measureText(data.persona.title).width > maxContentWidth && titleSize > 32) {
      titleSize -= 2;
      ctx.font = `800 ${titleSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(data.persona.title, 96, 206);

    // 5. Subtitle + Prestige Rank Progress Bar
    ctx.fillStyle = 'rgba(235, 235, 245, 0.78)';
    ctx.font = '22px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    const daysStreamed = (data.hoursWatched / 24).toFixed(1);
    ctx.fillText(
      `Top Genre: ${data.topGenre}  ·  ~${daysStreamed} full days streamed  ·  Rank ${data.persona.tierLevel}/12`,
      96,
      254
    );

    // Progress bar toward next rank
    drawRoundRect(96, 276, width - 192, 12, 6, 'rgba(255, 255, 255, 0.1)');
    const fillW = Math.max(18, (width - 192) * data.persona.progressFraction);
    drawRoundRect(96, 276, fillW, 12, 6, tierColor);

    // 6. Summary Metric Cards (2x2 grid)
    const metrics = [
      { label: 'HOURS STREAMED', val: `${data.hoursWatched}h`, sub: `~${daysStreamed} full days`, color: tierColor },
      { label: 'EPISODES LOGGED', val: `${data.episodesWatched}`, sub: 'Across all shows', color: '#0A84FF' },
      { label: 'TOTAL SERIES', val: `${data.totalShows}`, sub: `${data.doneCount} completed`, color: '#BF5AF2' },
      { label: 'COMPLETED', val: `${data.doneCount}`, sub: `${data.streakMonths}m active streak`, color: '#FFD60A' }
    ];

    const gridX = 96;
    const gridY = 324;
    const cardW = 420;
    const cardH = 152;
    const gapX = 48;
    const gapY = 24;

    metrics.forEach((m, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = gridX + col * (cardW + gapX);
      const cy = gridY + row * (cardH + gapY);

      drawRoundRect(cx, cy, cardW, cardH, 22, 'rgba(38, 42, 52, 0.78)', 'rgba(255, 255, 255, 0.08)', 1);

      ctx.fillStyle = m.color;
      ctx.font = 'bold 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(m.label, cx + 26, cy + 40);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 46px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(m.val, cx + 26, cy + 96);

      ctx.fillStyle = 'rgba(235, 235, 245, 0.6)';
      ctx.font = '16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(m.sub, cx + 26, cy + 128);
    });

    // 7. Top 4 Rated Shows Section
    const topY = 702;
    ctx.fillStyle = tierColor;
    ctx.font = 'bold 22px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('TOP RATED IN MY LIBRARY', 96, topY);

    const topShows = data.topShows.slice(0, 4);
    const itemH = 100;
    const startItemsY = topY + 24;

    topShows.forEach((drama, idx) => {
      const iy = startItemsY + idx * (itemH + 14);
      drawRoundRect(96, iy, 888, itemH, 18, 'rgba(38, 42, 52, 0.65)', 'rgba(255, 255, 255, 0.06)', 1);

      // Rank number
      ctx.fillStyle = tierColor;
      ctx.font = 'bold 28px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(`${idx + 1}`, 124, iy + 60);

      // Drama title (measured truncation)
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      let displayTitle = drama.title;
      while (ctx.measureText(displayTitle).width > 640 && displayTitle.length > 8) {
        displayTitle = `${displayTitle.slice(0, -2)}…`;
      }
      ctx.fillText(displayTitle, 176, iy + 48);

      // Drama status & episodes
      ctx.fillStyle = 'rgba(235, 235, 245, 0.6)';
      ctx.font = '17px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      const epText = drama.totalEpisodes > 0 ? `${drama.totalEpisodes} episodes` : 'TV Series';
      ctx.fillText(`${drama.status} · ${epText}`, 176, iy + 78);

      // Rating score
      const score = drama.myRating > 0 ? drama.myRating : drama.rating;
      ctx.fillStyle = '#FFD60A';
      ctx.font = 'bold 23px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(`${score.toFixed(1)} / 10`, 846, iy + 58);
    });

    // 8. Watermark Footer
    ctx.fillStyle = 'rgba(235, 235, 245, 0.45)';
    ctx.font = '18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(
      `Tracked privately with Moglog  ·  Next Rank: ${data.persona.nextRankTitle}`,
      96,
      height - 84
    );

    // 9. Convert to Blob & Download
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Moglog-Wrapped-${data.persona.title.replace(/\s+/g, '-')}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onToast?.('Moglog Wrapped Card saved to device!');
    }, 'image/png');
  } catch (err) {
    console.warn('Failed to generate wrapped card image', err);
    onToast?.('Unable to generate card image');
  }
}
