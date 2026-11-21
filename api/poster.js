export default async function handler(req, res) {
  const rawPath = String(req.query.path || '').trim();
  const cleanFile = rawPath.replace(/^\/+/, '');

  // Strict allowlist: only TMDB poster filenames (prevents SSRF)
  if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(cleanFile)) {
    res.status(400).json({ error: 'Invalid poster path' });
    return;
  }

  try {
    const upstream = await fetch(`https://image.tmdb.org/t/p/w500/${cleanFile}`);
    if (!upstream.ok) {
      res.status(upstream.status).end();
      return;
    }
    const contentType = upstream.headers.get('content-type') || 'image/jpeg';
    const buffer = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Type', contentType);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
    res.status(200).send(buffer);
  } catch {
    res.status(502).json({ error: 'Failed to fetch poster' });
  }
}
