import React, { useRef } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useDialogFocusTrap } from '../services/motion';

interface ProfilePhotoViewerModalProps {
  displayName: string;
  photoSrc: string;
  onClose: () => void;
}

export const ProfilePhotoViewerModal: React.FC<ProfilePhotoViewerModalProps> = ({
  displayName,
  photoSrc,
  onClose
}) => {
  const modalRef = useRef<HTMLDivElement | null>(null);
  useDialogFocusTrap(true, modalRef, onClose);

  return (
    <div
      ref={modalRef}
      role="dialog"
      aria-modal="true"
      aria-label="Profile photo viewer"
      className="ios-modal-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: '#000000',
        display: 'flex',
        flexDirection: 'column'
      }}
      onClick={onClose}
    >
      {/* Top Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '16px 20px',
          background: 'rgba(0, 0, 0, 0.65)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          zIndex: 10
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          className="ios-circle-btn ios-press"
          onClick={onClose}
          style={{
            width: 38,
            height: 38,
            borderRadius: '50%',
            background: 'rgba(255, 255, 255, 0.15)',
            color: '#FFFFFF',
            border: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer'
          }}
          aria-label="Back"
        >
          <ChevronLeft size={22} />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2
            style={{
              fontSize: 17,
              fontWeight: 700,
              color: '#FFFFFF',
              margin: 0,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}
          >
            {displayName || 'Profile Photo'}
          </h2>
        </div>
      </div>

      {/* Main Photo Center Container */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {photoSrc ? (
          <img
            src={photoSrc}
            alt={displayName}
            style={{
              maxWidth: '92vw',
              maxHeight: '78vh',
              borderRadius: 16,
              objectFit: 'contain',
              boxShadow: '0 20px 48px rgba(0, 0, 0, 0.7)'
            }}
          />
        ) : (
          <div style={{ color: 'rgba(255, 255, 255, 0.6)', fontSize: 15 }}>
            No profile photo available
          </div>
        )}
      </div>
    </div>
  );
};
