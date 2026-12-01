import React, { useEffect, useRef, useState } from 'react';

/**
 * Code-split Three.js projector reel wrapper.
 * Loads `./reelSceneCore` dynamically inside `useEffect` so `three` and all 3D geometry/shader
 * code live exclusively in an async chunk, with a static SVG reel fallback if WebGL fails.
 */
export const ReelScene: React.FC<{ className?: string }> = ({ className = '' }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let cancelled = false;
    let cleanup: (() => void) | null = null;

    (async () => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl =
          probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
        if (!gl) {
          if (!cancelled) setFallback(true);
          return;
        }

        const { mountReelScene } = await import('./reelSceneCore');
        if (cancelled || !hostRef.current) return;
        cleanup = mountReelScene(hostRef.current);
      } catch {
        if (!cancelled) {
          setFallback(true);
        }
      }
    })();

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className={className}
      aria-hidden="true"
      style={{
        width: '100%',
        height: '100%',
        position: 'relative',
        pointerEvents: 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'var(--label-tertiary)'
      }}
    >
      {fallback && (
        <svg
          width="220"
          height="220"
          viewBox="0 0 200 200"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          style={{ opacity: 0.35 }}
          aria-hidden="true"
        >
          <circle cx="100" cy="100" r="82" />
          <circle cx="100" cy="100" r="74" strokeDasharray="3 3" />
          <circle cx="100" cy="100" r="16" />
          <circle cx="100" cy="100" r="5" />
          <circle cx="100" cy="52" r="16" />
          <circle cx="141.6" cy="76" r="16" />
          <circle cx="141.6" cy="124" r="16" />
          <circle cx="100" cy="148" r="16" />
          <circle cx="58.4" cy="124" r="16" />
          <circle cx="58.4" cy="76" r="16" />
          <path d="M36 150 C 20 168, 28 186, 54 192" strokeLinecap="round" />
        </svg>
      )}
    </div>
  );
};
