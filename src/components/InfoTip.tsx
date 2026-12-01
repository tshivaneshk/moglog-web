import React, { useRef, useState } from 'react';
import { Info, X } from 'lucide-react';
import { useDialogFocusTrap } from '../services/motion';

interface InfoTipProps {
  title: string;
  details: string;
  label?: string;
}

/**
 * Compact 'i' icon button that keeps technical details out of the main UI
 * and reveals them on click in an accessible dialog sheet.
 */
export const InfoTip: React.FC<InfoTipProps> = ({ title, details, label }) => {
  const [open, setOpen] = useState(false);
  const sheetRef = useRef<HTMLDivElement | null>(null);

  useDialogFocusTrap(open, sheetRef, () => setOpen(false));

  return (
    <>
      <button
        type="button"
        className="ios-press info-tip-btn"
        aria-label={label || `More info about ${title}`}
        title={title}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
      >
        <Info size={14} aria-hidden="true" />
      </button>

      {open && (
        <div
          className="ios-modal-backdrop"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(false);
          }}
        >
          <div
            ref={sheetRef}
            className="ios-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="info-tip-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ios-sheet-handle" aria-hidden="true" />
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                marginBottom: 10
              }}
            >
              <h3 id="info-tip-title" style={{ margin: 0 }}>
                {title}
              </h3>
              <button
                type="button"
                className="ios-circle-btn ios-press"
                aria-label="Close details"
                onClick={() => setOpen(false)}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <p
              style={{
                fontSize: 13.5,
                lineHeight: 1.6,
                color: 'var(--label-secondary)',
                margin: 0
              }}
            >
              {details}
            </p>
          </div>
        </div>
      )}
    </>
  );
};
