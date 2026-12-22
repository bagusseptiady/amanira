import { useEffect, type ReactNode } from 'react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  labelledBy?: string;
  panelClassName?: string;
}

/**
 * Responsive dialog: bottom sheet on mobile, centered modal on larger screens.
 */
export function Modal({ open, onClose, children, labelledBy, panelClassName = '' }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-on-surface/50 backdrop-blur-[2px] p-0 sm:p-4 animate-fade-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className={`relative w-full max-h-[92vh] overflow-y-auto bg-surface-container-lowest border border-outline-variant shadow-sheet rounded-t-xl sm:rounded-lg animate-sheet-in sm:animate-scale-in ${panelClassName}`}
      >
        {children}
      </div>
    </div>
  );
}
