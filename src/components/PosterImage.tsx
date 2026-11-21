import React, { useState, useEffect } from 'react';
import { Film } from 'lucide-react';
import { getOptimizedPosterUrl } from '../services/tmdb';

const sessionImageCache = new Set<string>();
const cachedPreviewByPath = new Map<string, string>();

function normalizePosterKey(path?: string | null): string {
  if (!path || typeof path !== 'string') return '';
  const trimmed = path.trim();
  const idx = trimmed.lastIndexOf('/');
  return idx >= 0 ? trimmed.slice(idx) : trimmed;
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
  const cachedPreviewUrl = !alreadyCached && posterKey ? cachedPreviewByPath.get(posterKey) : undefined;

  const [isLoaded, setIsLoaded] = useState<boolean>(alreadyCached);
  const [hasError, setHasError] = useState<boolean>(false);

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

  if (!url || (hasError && !cachedPreviewUrl)) {
    return (
      <div className={`poster-fallback ${className}`} style={style}>
        <Film size={20} style={{ opacity: 0.5, marginBottom: 4 }} />
        {showFallbackTitle && (
          <span
            style={{
              display: '-webkit-box',
              WebkitLineClamp: 3,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden'
            }}
          >
            {alt}
          </span>
        )}
      </div>
    );
  }

  return (
    <>
      {!isLoaded && !cachedPreviewUrl && (
        <div className="poster-shimmer">
          <Film size={22} style={{ opacity: 0.35 }} />
        </div>
      )}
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
          transition: alreadyCached || cachedPreviewUrl ? 'opacity 0.16s ease-out' : 'opacity 0.14s ease-out',
          ...style
        }}
        className={className}
      />
    </>
  );
};
