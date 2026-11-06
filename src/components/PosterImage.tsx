import React, { useState, useEffect } from 'react';
import { Film } from 'lucide-react';
import { getOptimizedPosterUrl } from '../services/tmdb';

const sessionImageCache = new Set<string>();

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
  size = 'w185',
  priority = false,
  className = '',
  style = {},
  showFallbackTitle = true
}) => {
  const url = getOptimizedPosterUrl(path, size);
  const alreadyCached = Boolean(url && sessionImageCache.has(url));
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
      setHasError(false);
    }
  }, [url]);

  if (!url || hasError) {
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
      {!isLoaded && (
        <div className="poster-shimmer">
          <Film size={22} style={{ opacity: 0.35 }} />
        </div>
      )}
      <img
        ref={(el) => {
          if (el && el.complete && el.naturalWidth > 0) {
            sessionImageCache.add(url);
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
          transition: alreadyCached ? 'none' : 'opacity 0.14s ease-out',
          ...style
        }}
        className={className}
      />
    </>
  );
};
