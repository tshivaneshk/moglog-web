import { Drama } from '../types/models';

interface WrappedCardData {
  archetype: string;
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

    // 1. Deep Obsidian Gradient Background
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, '#0E141B');
    bgGrad.addColorStop(0.55, '#121318');
    bgGrad.addColorStop(1, '#0B1F17');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle Radial Glow in top-right & bottom-left
    const glow1 = ctx.createRadialGradient(width - 150, 150, 10, width - 150, 150, 500);
    glow1.addColorStop(0, 'rgba(48, 209, 88, 0.18)');
    glow1.addColorStop(1, 'rgba(48, 209, 88, 0)');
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

    // 2. Card Frame Border
    drawRoundRect(
      54,
      54,
      width - 108,
      height - 108,
      44,
      'rgba(28, 30, 36, 0.72)',
      'rgba(48, 209, 88, 0.45)',
      2
    );

    // 3. Header Capsule Badge: MOGLOG WRAPPED IDENTITY
    const badgeX = 96;
    const badgeY = 110;
    const badgeW = 340;
    const badgeH = 46;
    drawRoundRect(
      badgeX,
      badgeY,
      badgeW,
      badgeH,
      23,
      'rgba(48, 209, 88, 0.16)',
      'rgba(48, 209, 88, 0.45)',
      1.5
    );

    ctx.fillStyle = '#30D158';
    ctx.font = 'bold 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.letterSpacing = '1px';
    ctx.fillText('MOGLOG WRAPPED IDENTITY', badgeX + 24, badgeY + 29);

    // 4. Archetype Title
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 54px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(data.archetype, 96, 218);

    // 5. Subtitle
    ctx.fillStyle = 'rgba(235, 235, 245, 0.75)';
    ctx.font = '22px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(
      `Top Genre: ${data.topGenre} · ${data.hoursWatched}h streamed across ${data.episodesWatched} episodes (${data.doneCount} series completed).`,
      96,
      266
    );

    // 6. Summary Metric Cards (2x2 grid)
    const metrics = [
      { label: 'TOTAL SHOWS', val: `${data.totalShows}`, sub: `${data.doneCount} completed`, color: '#30D158' },
      { label: 'EPISODES WATCHED', val: `${data.episodesWatched}`, sub: 'Across all shows', color: '#0A84FF' },
      { label: 'HOURS WATCHED', val: `${data.hoursWatched}h`, sub: `~${(data.hoursWatched / 24).toFixed(1)} days`, color: '#BF5AF2' },
      { label: 'ACTIVITY STREAK', val: `${data.streakMonths}m`, sub: 'Active months', color: '#FFD60A' }
    ];

    const gridX = 96;
    const gridY = 320;
    const cardW = 420;
    const cardH = 150;
    const gapX = 48;
    const gapY = 24;

    metrics.forEach((m, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = gridX + col * (cardW + gapX);
      const cy = gridY + row * (cardH + gapY);

      drawRoundRect(cx, cy, cardW, cardH, 20, 'rgba(38, 42, 52, 0.75)', 'rgba(255, 255, 255, 0.08)', 1);

      ctx.fillStyle = m.color;
      ctx.font = 'bold 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(m.label, cx + 24, cy + 38);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 44px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(m.val, cx + 24, cy + 92);

      ctx.fillStyle = 'rgba(235, 235, 245, 0.6)';
      ctx.font = '16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(m.sub, cx + 24, cy + 124);
    });

    // 7. Top 4 Rated Shows Section
    const topY = 690;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 28px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('Top Hall of Fame Shows', 96, topY);

    const topShows = data.topShows.slice(0, 4);
    const itemH = 100;
    const startItemsY = topY + 24;

    topShows.forEach((drama, idx) => {
      const iy = startItemsY + idx * (itemH + 14);
      drawRoundRect(96, iy, 888, itemH, 18, 'rgba(38, 42, 52, 0.65)', 'rgba(255, 255, 255, 0.06)', 1);

      // Rank number
      ctx.fillStyle = '#30D158';
      ctx.font = 'bold 28px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(`${idx + 1}`, 124, iy + 62);

      // Drama title
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      const truncatedTitle = drama.title.length > 38 ? `${drama.title.slice(0, 36)}…` : drama.title;
      ctx.fillText(truncatedTitle, 180, iy + 48);

      // Drama status & episodes
      ctx.fillStyle = 'rgba(235, 235, 245, 0.6)';
      ctx.font = '17px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      const epText = drama.totalEpisodes > 0 ? `${drama.totalEpisodes} episodes` : 'TV Series';
      ctx.fillText(`${drama.status} · ${epText}`, 180, iy + 78);

      // Rating score
      const score = drama.myRating > 0 ? drama.myRating : drama.rating;
      ctx.fillStyle = '#FFD60A';
      ctx.font = 'bold 22px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(`★ ${score.toFixed(1)}`, 910, iy + 58);
    });

    // 8. Watermark Footer
    ctx.fillStyle = 'rgba(235, 235, 245, 0.4)';
    ctx.font = '16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Moglog · Your Personal Drama Universe', width / 2, height - 80);
    ctx.textAlign = 'left';

    // 9. Convert to Blob & Download
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Moglog-Wrapped-${data.archetype.replace(/\s+/g, '-')}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onToast?.('Moglog Wrapped Card downloaded!');
    }, 'image/png');
  } catch (err) {
    console.warn('Failed to generate wrapped card image', err);
    onToast?.('Unable to generate card image');
  }
}
