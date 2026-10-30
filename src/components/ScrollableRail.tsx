import React, { useRef, useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface ScrollableRailProps {
  children: React.ReactNode;
  className?: string;
  scrollStep?: number;
  showArrowsAlways?: boolean;
}

export const ScrollableRail: React.FC<ScrollableRailProps> = ({
  children,
  className = 'horizontal-rail',
  scrollStep = 420,
  showArrowsAlways = false
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  const checkScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 6);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 6);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    checkScroll();
    el.addEventListener('scroll', checkScroll, { passive: true });
    window.addEventListener('resize', checkScroll);

    // MutationObserver to update scroll buttons when children load or change
    const observer = new MutationObserver(checkScroll);
    observer.observe(el, { childList: true, subtree: true });

    return () => {
      el.removeEventListener('scroll', checkScroll);
      window.removeEventListener('resize', checkScroll);
      observer.disconnect();
    };
  }, [checkScroll]);

  const scrollByAmount = (amount: number) => {
    const el = containerRef.current;
    if (el) {
      el.scrollBy({ left: amount, behavior: 'smooth' });
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    // If vertical scroll delta is non-zero, translate to horizontal scroll
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && containerRef.current) {
      containerRef.current.scrollLeft += e.deltaY;
    }
  };

  return (
    <div
      style={{ position: 'relative', width: '100%' }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Left Navigation Arrow */}
      {canScrollLeft && (
        <button
          type="button"
          aria-label="Scroll left"
          className="rail-arrow-btn rail-arrow-left ios-press"
          onClick={() => scrollByAmount(-scrollStep)}
          style={{
            position: 'absolute',
            left: 2,
            top: '50%',
            transform: 'translateY(-50%)',
            zIndex: 10,
            width: 34,
            height: 34,
            borderRadius: '50%',
            background: 'var(--bg-elevated, var(--bg-secondary))',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            border: '1px solid var(--separator-strong)',
            color: 'var(--label-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            boxShadow: '0 4px 16px rgba(0, 0, 0, 0.25)',
            opacity: isHovered || showArrowsAlways ? 1 : 0.9,
            transition: 'opacity 0.2s ease, transform 0.18s ease'
          }}
        >
          <ChevronLeft size={19} strokeWidth={2.5} />
        </button>
      )}

      {/* Scrollable Container */}
      <div
        ref={containerRef}
        className={className}
        onWheel={handleWheel}
        style={{
          scrollBehavior: 'smooth',
          WebkitOverflowScrolling: 'touch',
          paddingLeft: canScrollLeft ? 40 : 0,
          paddingRight: canScrollRight ? 40 : 0,
          transition: 'padding 0.15s ease'
        }}
      >
        {children}
      </div>

      {/* Right Navigation Arrow */}
      {canScrollRight && (
        <button
          type="button"
          aria-label="Scroll right"
          className="rail-arrow-btn rail-arrow-right ios-press"
          onClick={() => scrollByAmount(scrollStep)}
          style={{
            position: 'absolute',
            right: 2,
            top: '50%',
            transform: 'translateY(-50%)',
            zIndex: 10,
            width: 34,
            height: 34,
            borderRadius: '50%',
            background: 'var(--bg-elevated, var(--bg-secondary))',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            border: '1px solid var(--separator-strong)',
            color: 'var(--label-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            boxShadow: '0 4px 16px rgba(0, 0, 0, 0.25)',
            opacity: isHovered || showArrowsAlways ? 1 : 0.9,
            transition: 'opacity 0.2s ease, transform 0.18s ease'
          }}
        >
          <ChevronRight size={19} strokeWidth={2.5} />
        </button>
      )}
    </div>
  );
};
