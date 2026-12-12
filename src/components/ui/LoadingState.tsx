import React from 'react';
import { LoaderCircle } from 'lucide-react';
import { Button } from './Button';

// FRA-299: the skeleton is the app's one loading state for content. Each
// layout reserves the shape of what is coming: cards and lists of panels,
// rows inside a panel, or a wrap of chips.
export type SkeletonLayout = 'cards' | 'list' | 'recommendations' | 'skills' | 'levels' | 'topics' | 'rows' | 'chips';
type SkeletonProps = { label?: string; layout?: SkeletonLayout; count?: number };

function slots(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index);
}

function SkeletonItem({ layout }: { layout: SkeletonLayout; key?: React.Key }) {
  if (layout === 'rows') return <span className="loading-row" />;
  if (layout === 'chips') return <span className="loading-chip" />;
  return <div className="loading-card"><div className="loading-shapes"><span /><span /><span /><span /></div></div>;
}

export function PageSkeleton({ label = 'Loading page…', layout = 'cards', count = 4 }: SkeletonProps) {
  return (
    <section className={`loading-page loading-page-${layout}`} role="status" aria-label={label} aria-busy="true">
      <span className="loading-label">{label}</span>
      <div aria-hidden="true" className="loading-grid">
        {slots(count).map(index => <SkeletonItem key={index} layout={layout} />)}
      </div>
    </section>
  );
}

const NAV_SLOTS = slots(7);
const TAB_SLOTS = slots(5);

// The first paint while the session and profile load (FRA-299): the app
// shell's shape (nav rail, phone top and tab bars, a page of cards) instead
// of a splash card, so the real shell replaces it without a jump.
export function LoadingScreen({ label = 'Loading your account…' }: { label?: string }) {
  return (
    <div className="app-shell">
      <aside className="v2-app-nav" aria-hidden="true">
        <span className="v2-app-nav__brand">
          <span className="v2-app-nav__mark">fr</span>
          <span className="v2-app-nav__name">Franco</span>
        </span>
        <span className="v2-app-nav__links">
          {NAV_SLOTS.map(index => <span key={index} className="loading-nav-item" />)}
        </span>
      </aside>
      <main className="main-content">
        <span className="loading-heading" aria-hidden="true"><span /><span /></span>
        <PageSkeleton label={label} layout="cards" count={4} />
      </main>
      <span className="v2-tab-bar" aria-hidden="true">
        {TAB_SLOTS.map(index => <span key={index} className="loading-tab-item" />)}
      </span>
    </div>
  );
}

export function RequestStatus({error,refreshing,slow,onRetry,label}:{label?:string;error?:string;refreshing?:boolean;slow?:boolean;onRetry:()=>void}) {
  return <div className="request-status"><p role={error?'alert':'status'}>{(error || refreshing || slow) && label ? `${label}: ` : ''}{error || (slow?'This is taking longer than usual…':refreshing?'Updating…':'')}</p>{error && <Button variant="secondary" size="sm" onClick={onRetry}>Retry</Button>}</div>;
}

// A short in-place action (saving, checking): a small spinner and its label.
export function ActionStatus({label}:{label:string}) {
  return <span className="action-status" role="status" aria-busy="true"><LoaderCircle size={18} className="action-status__icon" aria-hidden="true"/>{label}</span>;
}
