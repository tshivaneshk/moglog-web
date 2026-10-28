import React, { useEffect, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';

interface ProfilePhotoCropperModalProps {
  imageSrc: string;
  onCropCompleted: (croppedDataUrl: string) => void;
  onClose: () => void;
}

export const ProfilePhotoCropperModal: React.FC<ProfilePhotoCropperModalProps> = ({
  imageSrc,
  onCropCompleted,
  onClose
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [initialOffset, setInitialOffset] = useState({ x: 0, y: 0 });
  const [isProcessing, setIsProcessing] = useState(false);

  // Pinch-to-zoom tracking
  const initialTouchDistRef = useRef<number | null>(null);
  const initialTouchScaleRef = useRef<number>(1);

  // Measure container size
  useEffect(() => {
    const measure = () => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        setContainerSize({ width: rect.width, height: rect.height });
      }
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // Compute crop diameter and center
  const cropDiameter = Math.max(
    160,
    Math.min(containerSize.width - 48, containerSize.height - 180, 320)
  );
  const cropRadius = cropDiameter / 2;
  const cx = containerSize.width / 2;
  const cy = containerSize.height / 2 - 20;

  // Compute scale boundaries
  const minScale =
    naturalSize.width > 0 && naturalSize.height > 0
      ? Math.max(cropDiameter / naturalSize.width, cropDiameter / naturalSize.height)
      : 1;

  const totalScale = minScale * scale;

  // Clamp offset to ensure image always covers the circle
  const maxOffsetX = Math.max(
    0,
    (naturalSize.width * totalScale - cropDiameter) / 2
  );
  const maxOffsetY = Math.max(
    0,
    (naturalSize.height * totalScale - cropDiameter) / 2
  );

  const clampOffset = (x: number, y: number, currentScale = scale) => {
    const curTotalScale = minScale * currentScale;
    const curMaxX = Math.max(
      0,
      (naturalSize.width * curTotalScale - cropDiameter) / 2
    );
    const curMaxY = Math.max(
      0,
      (naturalSize.height * curTotalScale - cropDiameter) / 2
    );
    return {
      x: Math.min(curMaxX, Math.max(-curMaxX, x)),
      y: Math.min(curMaxY, Math.max(-curMaxY, y))
    };
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).tagName.toLowerCase() === 'button') return;
    setIsDragging(true);
    setDragStart({ x: e.clientX, y: e.clientY });
    setInitialOffset({ ...offset });
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    const deltaX = e.clientX - dragStart.x;
    const deltaY = e.clientY - dragStart.y;
    const next = clampOffset(initialOffset.x + deltaX, initialOffset.y + deltaY);
    setOffset(next);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (isDragging) {
      setIsDragging(false);
      (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
    }
  };

  // Mouse wheel zoom
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.08 : 0.92;
    const nextScale = Math.min(4.5, Math.max(1, scale * factor));
    setScale(nextScale);
    setOffset(clampOffset(offset.x, offset.y, nextScale));
  };

  // Touch pinch handlers
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      initialTouchDistRef.current = dist;
      initialTouchScaleRef.current = scale;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && initialTouchDistRef.current !== null) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const ratio = dist / initialTouchDistRef.current;
      const nextScale = Math.min(4.5, Math.max(1, initialTouchScaleRef.current * ratio));
      setScale(nextScale);
      setOffset(clampOffset(offset.x, offset.y, nextScale));
    }
  };

  const handleTouchEnd = () => {
    initialTouchDistRef.current = null;
  };

  const handleReset = () => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  };

  const handleApplyCrop = async () => {
    if (isProcessing || !imgRef.current) return;
    setIsProcessing(true);

    try {
      const img = imgRef.current;
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Could not get 2d canvas context');

      const renderedW = naturalSize.width * totalScale;
      const renderedH = naturalSize.height * totalScale;

      const imgLeft = (containerSize.width - renderedW) / 2 + offset.x;
      const imgTop = (containerSize.height - renderedH) / 2 - 20 + offset.y;

      const circleLeft = cx - cropRadius;
      const circleTop = cy - cropRadius;

      const cropXInBmp = Math.max(
        0,
        Math.min(naturalSize.width - 1, (circleLeft - imgLeft) / totalScale)
      );
      const cropYInBmp = Math.max(
        0,
        Math.min(naturalSize.height - 1, (circleTop - imgTop) / totalScale)
      );
      const cropDimInBmp = Math.min(
        cropDiameter / totalScale,
        naturalSize.width - cropXInBmp,
        naturalSize.height - cropYInBmp
      );

      ctx.drawImage(
        img,
        cropXInBmp,
        cropYInBmp,
        cropDimInBmp,
        cropDimInBmp,
        0,
        0,
        512,
        512
      );

      const croppedDataUrl = canvas.toDataURL('image/jpeg', 0.88);
      onCropCompleted(croppedDataUrl);
      onClose();
    } catch {
      setIsProcessing(false);
    }
  };

  const isModified = scale > 1.05 || Math.abs(offset.x) > 2 || Math.abs(offset.y) > 2;

  return (
    <div
      className="ios-modal-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: '#000000',
        display: 'flex',
        flexDirection: 'column',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        touchAction: 'none'
      }}
    >
      {/* Top Header */}
      <div
        style={{
          padding: '24px 16px 12px',
          textAlign: 'center',
          background: 'rgba(0, 0, 0, 0.7)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          zIndex: 10
        }}
      >
        <div style={{ fontSize: 18, fontWeight: 700, color: '#FFFFFF' }}>
          Move and Scale
        </div>
        <div
          style={{
            fontSize: 13,
            color: 'rgba(255, 255, 255, 0.72)',
            marginTop: 4
          }}
        >
          Drag to reposition · Pinch or scroll to zoom
        </div>
      </div>

      {/* Interactive Crop Viewport */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{
          flex: 1,
          position: 'relative',
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: isDragging ? 'grabbing' : 'grab'
        }}
      >
        {/* Source Image */}
        <img
          ref={imgRef}
          src={imageSrc}
          alt="To Crop"
          onLoad={(e) => {
            const img = e.currentTarget;
            setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
          }}
          draggable={false}
          style={{
            position: 'absolute',
            width: naturalSize.width > 0 ? `${naturalSize.width * minScale}px` : 'auto',
            height: naturalSize.height > 0 ? `${naturalSize.height * minScale}px` : 'auto',
            maxWidth: 'none',
            maxHeight: 'none',
            transform: `translate3d(${offset.x}px, ${offset.y - 20}px, 0) scale(${scale})`,
            transformOrigin: 'center center',
            pointerEvents: 'none',
            willChange: 'transform'
          }}
        />

        {/* Circular Mask Cutout & Guide */}
        {containerSize.width > 0 && containerSize.height > 0 && (
          <svg
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              pointerEvents: 'none'
            }}
          >
            <defs>
              <mask id="crop-circle-mask">
                <rect width="100%" height="100%" fill="white" />
                <circle cx={cx} cy={cy} r={cropRadius} fill="black" />
              </mask>
            </defs>
            {/* Dark translucent backdrop outside the circle */}
            <rect
              width="100%"
              height="100%"
              fill="rgba(0, 0, 0, 0.74)"
              mask="url(#crop-circle-mask)"
            />
            {/* Guide circle outline */}
            <circle
              cx={cx}
              cy={cy}
              r={cropRadius}
              fill="none"
              stroke="rgba(255, 255, 255, 0.85)"
              strokeWidth="2"
            />
          </svg>
        )}
      </div>

      {/* Bottom Controls Bar: Zoom Slider + Buttons */}
      <div
        style={{
          padding: '16px 24px calc(env(safe-area-inset-bottom, 20px) + 20px)',
          background: 'rgba(0, 0, 0, 0.88)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          zIndex: 10,
          display: 'flex',
          flexDirection: 'column',
          gap: 16
        }}
      >
        {/* Zoom Slider Control */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            maxWidth: 360,
            width: '100%',
            margin: '0 auto'
          }}
        >
          <button
            className="ios-press"
            onClick={() => {
              const next = Math.max(1, scale - 0.25);
              setScale(next);
              setOffset(clampOffset(offset.x, offset.y, next));
            }}
            style={{
              background: 'rgba(255, 255, 255, 0.15)',
              border: 'none',
              borderRadius: '50%',
              width: 32,
              height: 32,
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
            title="Zoom Out"
          >
            <Minus size={16} />
          </button>

          <input
            type="range"
            min={1}
            max={4.5}
            step={0.01}
            value={scale}
            onChange={(e) => {
              const next = parseFloat(e.target.value);
              setScale(next);
              setOffset(clampOffset(offset.x, offset.y, next));
            }}
            style={{
              flex: 1,
              height: 4,
              accentColor: 'var(--accent, #10B981)',
              cursor: 'pointer'
            }}
          />

          <button
            className="ios-press"
            onClick={() => {
              const next = Math.min(4.5, scale + 0.25);
              setScale(next);
              setOffset(clampOffset(offset.x, offset.y, next));
            }}
            style={{
              background: 'rgba(255, 255, 255, 0.15)',
              border: 'none',
              borderRadius: '50%',
              width: 32,
              height: 32,
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
            title="Zoom In"
          >
            <Plus size={16} />
          </button>
        </div>

        {/* Action Buttons: Cancel, Reset, Set Photo */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            maxWidth: 440,
            width: '100%',
            margin: '0 auto',
            gap: 12
          }}
        >
          <button
            className="ios-btn-secondary ios-press"
            onClick={onClose}
            style={{
              borderRadius: 999,
              padding: '11px 22px',
              fontSize: 15,
              fontWeight: 600,
              background: 'rgba(255, 255, 255, 0.16)',
              color: '#FFFFFF',
              border: 'none',
              cursor: 'pointer'
            }}
          >
            Cancel
          </button>

          {isModified && (
            <button
              className="ios-btn-secondary ios-press"
              onClick={handleReset}
              style={{
                borderRadius: 999,
                padding: '11px 18px',
                fontSize: 14,
                fontWeight: 500,
                background: 'rgba(255, 255, 255, 0.16)',
                color: 'rgba(255, 255, 255, 0.85)',
                border: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                cursor: 'pointer'
              }}
            >
              <RotateCcw size={14} />
              <span>Reset</span>
            </button>
          )}

          <button
            className="ios-btn-primary ios-press"
            onClick={handleApplyCrop}
            disabled={isProcessing}
            style={{
              borderRadius: 999,
              padding: '11px 26px',
              fontSize: 15,
              fontWeight: 700,
              background: 'var(--accent, #10B981)',
              color: 'var(--on-accent, #000000)',
              border: 'none',
              cursor: isProcessing ? 'wait' : 'pointer'
            }}
          >
            {isProcessing ? 'Saving…' : 'Set Photo'}
          </button>
        </div>
      </div>
    </div>
  );
};
