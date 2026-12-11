import React from 'react';

export type GoogleButtonProps = {
  onClick: () => void;
  disabled?: boolean;
  // Shows "Connecting…" and sets aria-busy while the sign-in starts.
  loading?: boolean;
  label?: string;
};

// "Continue with Google": a full-width outlined button with Google's mark
// (FRA-271). The mark keeps Google's colours in both themes.
export function GoogleButton({ onClick, disabled = false, loading = false, label = 'Continue with Google' }: GoogleButtonProps) {
  return (
    <button type="button" className="v2-google-button" disabled={disabled || loading} aria-busy={loading || undefined} onClick={onClick}>
      <svg className="v2-google-button__mark" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path fill="#4285F4" d="M22 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.6a4.8 4.8 0 0 1-2.1 3.1v2.6h3.4c2-1.8 3.1-4.5 3.1-7.5z" />
        <path fill="#34A853" d="M12 22c2.8 0 5.2-.9 6.9-2.5l-3.4-2.6c-.9.6-2.1 1-3.5 1-2.7 0-5-1.8-5.8-4.3H2.7v2.7A10 10 0 0 0 12 22z" />
        <path fill="#FBBC05" d="M6.2 13.6a6 6 0 0 1 0-3.8V7.1H2.7a10 10 0 0 0 0 9.2z" />
        <path fill="#EA4335" d="M12 5.9c1.5 0 2.9.5 4 1.5l3-3A10 10 0 0 0 2.7 7.1l3.5 2.7C7 7.7 9.3 5.9 12 5.9z" />
      </svg>
      {loading ? 'Connecting…' : label}
    </button>
  );
}
