import React, { useEffect, useMemo, useState } from 'react';
import { getOptimizedPosterUrl } from '../services/tmdb';

const sessionImageCache = new Set<string>();
const cachedPreviewByPath = new Map<string, string>();

function normalizePosterKey(path?: string | null): string {
  if (!path || typeof path !== 'string') return '';
  const trimmed = path.trim();
  const idx = trimmed.lastIndexOf('/');
  return idx >= 0 ? trimmed.slice(idx) : trimmed;
}

function hashTitle(title: string): { coolHue: number; warmHue: number; initial: string } {
  const clean = (title || 'Untitled').trim() || 'Untitled';
  let h1 = 2166136261;
  let h2 = 16777619;
  for (let i = 0; i < clean.length; i++) {
    const code = clean.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 16777619);
    h2 ^= code * (i + 1);
    h2 = Math.imul(h2, 2246822519);
  }
  // Cool hue: 190..280, Warm hue: 8..56
  const coolHue = 190 + (Math.abs(h1) % 91);
  const warmHue = 8 + (Math.abs(h2) % 49);
  const match = clean.match(/[A-Za-z0-9\u00C0-\u024F\u3040-\u30FF\uAC00-\uD7AF\u4E00-\u9FFF]/);
  const initial = (match ? match[0] : clean.charAt(0)).toUpperCase();
  return { coolHue, warmHue, initial };
}

export function getGenerativePosterBackground(title: string): string {
  const { coolHue, warmHue } = hashTitle(title);
  return [
    `radial-gradient(115% 85% at 14% 12%, hsla(${warmHue}, 68%, 42%, 0.44), transparent 62%)`,
    `radial-gradient(110% 90% at 88% 88%, hsla(${coolHue}, 52%, 36%, 0.42), transparent 64%)`,
    '#16130f'
  ].join(', ');
}

interface PosterImageProps {
  path?: string | null;
  alt: string;
  size?: 'w185' | 'w342' | 'w500' | 'w780';
  priority?: boolean;
  className?: string;
  style?: React.CSSProperties;
  showFallbackTitle?: boolean;
}

export const PosterImage: React.FC<PosterImageProps> = ({
  path,
  alt,
  size = 'w342',
  priority = false,
  className = '',
  style = {},
  showFallbackTitle = true
}) => {
  const url = getOptimizedPosterUrl(path, size);
  const posterKey = normalizePosterKey(path);
  const alreadyCached = Boolean(url && sessionImageCache.has(url));
  const cachedPreviewUrl =
    !alreadyCached && posterKey ? cachedPreviewByPath.get(posterKey) : undefined;

  const [isLoaded, setIsLoaded] = useState<boolean>(alreadyCached);
  const [hasError, setHasError] = useState<boolean>(false);
  const [isOffline, setIsOffline] = useState<boolean>(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  );

  useEffect(() => {
    const onOnline = () => {
      setIsOffline(false);
      setHasError(false);
    };
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!url) {
      setIsLoaded(false);
      setHasError(false);
      return;
    }
    if (sessionImageCache.has(url)) {
      setIsLoaded(true);
      setHasError(false);
    } else {
      setIsLoaded(false);
      setHasError(false);
    }
  }, [url]);

  const generative = useMemo(() => {
    const { initial } = hashTitle(alt);
    return {
      background: getGenerativePosterBackground(alt),
      initial
    };
  }, [alt]);

  const renderGenerativeFallback = () => (
    <div
      className={`poster-fallback ${className}`}
      style={{
        background: generative.background,
        padding: showFallbackTitle ? undefined : '8px',
        ...style
      }}
      aria-hidden="true"
    >
      <span
        className="poster-fallback-initial"
        style={showFallbackTitle ? undefined : { fontSize: 42, top: -6, right: -2 }}
      >
        {generative.initial}
      </span>
      <span
        className="poster-fallback-rule"
        style={showFallbackTitle ? undefined : { width: 16, marginBottom: 2 }}
      />
      {showFallbackTitle && <span className="poster-fallback-title">{alt}</span>}
    </div>
  );

  if (!url || (hasError && !cachedPreviewUrl)) {
    return renderGenerativeFallback();
  }

  return (
    <>
      {!isLoaded && !cachedPreviewUrl && (isOffline ? renderGenerativeFallback() : <div className="poster-shimmer" aria-hidden="true" />)}
      {cachedPreviewUrl && !isLoaded && (
        <img
          src={cachedPreviewUrl}
          alt=""
          aria-hidden="true"
          decoding="sync"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            ...style
          }}
          className={className}
        />
      )}
      <img
        ref={(el) => {
          if (el && el.complete && el.naturalWidth > 0) {
            sessionImageCache.add(url);
            if (posterKey) cachedPreviewByPath.set(posterKey, url);
            if (!isLoaded) setIsLoaded(true);
          }
        }}
        src={url}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        // @ts-expect-error fetchpriority is a modern W3C standard attribute
        fetchpriority={priority ? 'high' : 'low'}
        decoding="async"
        onLoad={() => {
          sessionImageCache.add(url);
          if (posterKey) cachedPreviewByPath.set(posterKey, url);
          setIsLoaded(true);
          setHasError(false);
        }}
        onError={() => {
          setHasError(true);
        }}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          opacity: isLoaded || alreadyCached ? 1 : 0,
          transition:
            alreadyCached || cachedPreviewUrl ? 'opacity 0.16s ease-out' : 'opacity 0.14s ease-out',
          ...style
        }}
        className={className}
      />
    </>
  );
};
