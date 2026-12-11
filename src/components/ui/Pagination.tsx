import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export type PaginationProps = {
  // Zero-based.
  page: number;
  pageCount: number;
  onChange: (page: number) => void;
  // While a page loads.
  disabled?: boolean;
  // Names the navigation landmark ("Question pages").
  label: string;
  key?: React.Key;
};

// Previous, up to five page numbers around the current one, Next, and
// "Page 2 of 9" (FRA-267, Practice). Renders nothing for a single page.
export function Pagination({ page, pageCount, onChange, disabled = false, label }: PaginationProps) {
  if (pageCount <= 1) return null;
  const first = Math.max(0, Math.min(page - 2, pageCount - 5));
  const pages = Array.from({ length: Math.min(5, pageCount) }, (_, index) => first + index);
  return (
    <nav className="v2-pagination" aria-label={label}>
      <button type="button" className="v2-pagination__step" disabled={disabled || page === 0} onClick={() => onChange(page - 1)}>
        <ChevronLeft size={16} aria-hidden="true" />Previous
      </button>
      <span className="v2-pagination__pages">
        {pages.map(value => (
          <button
            type="button"
            key={value}
            className="v2-pagination__page"
            aria-current={value === page ? 'page' : undefined}
            aria-label={`Page ${value + 1}`}
            disabled={disabled}
            onClick={() => { if (value !== page) onChange(value); }}
          >
            {value + 1}
          </button>
        ))}
      </span>
      <button type="button" className="v2-pagination__step" disabled={disabled || page === pageCount - 1} onClick={() => onChange(page + 1)}>
        Next<ChevronRight size={16} aria-hidden="true" />
      </button>
      <span className="v2-pagination__status">Page {page + 1} of {pageCount}</span>
    </nav>
  );
}
