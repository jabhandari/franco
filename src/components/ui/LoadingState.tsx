import React from 'react';
import { LoaderCircle } from 'lucide-react';

type SkeletonProps = { label?:string; layout?:'cards'|'list'|'profile'|'recommendations'|'skills'|'levels'|'topics'; count?:number };
export function CardSkeleton({label='Loading content…',kind='lesson'}:{label?:string;kind?:'lesson'|'words'|'streak'|'activity'}) {
  return <div className={`loading-card loading-card-${kind}`} role="status" aria-label={label} aria-busy="true"><span className="loading-label">{label}</span><div aria-hidden="true" className="loading-shapes"><span/><span/><span/><span/></div></div>;
}
export function PageSkeleton({label='Loading page…',layout='cards',count=4}:SkeletonProps) {
  return <section className={`loading-page loading-page-${layout}`} role="status" aria-label={label} aria-busy="true"><span className="loading-label">{label}</span><div aria-hidden="true" className="loading-grid">{Array.from({length:count},(_,index)=><div key={index} className="loading-card"><div className="loading-shapes"><span/><span/><span/><span/></div></div>)}</div></section>;
}
export function RequestStatus({error,refreshing,slow,onRetry,label}:{label?:string;error?:string;refreshing?:boolean;slow?:boolean;onRetry:()=>void}) {
  return <div className="request-status"><p role={error?'alert':'status'}>{(error || refreshing || slow) && label ? `${label}: ` : ''}{error || (slow?'This is taking longer than usual…':refreshing?'Updating…':'')}</p>{error && <button type="button" className="retry-button" onClick={onRetry}>Retry</button>}</div>;
}

export function ActionStatus({label}:{label:string}) {
  return <span className="loading-spinner" role="status" aria-busy="true"><LoaderCircle size={18} className="loading-spinner__icon" aria-hidden="true"/>{label}</span>;
}
