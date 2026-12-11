import React from 'react';
import { ArrowRight, BookOpen, Compass, Flag, HeartHandshake, Search, Tent, Zap } from 'lucide-react';

// French Expedition's run pieces (FRA-276): the fork between encounters and
// the trail provisions. They sit inside ExpeditionMap.

export type ExpeditionRouteKind = 'easy' | 'hard' | 'camp';
export type ExpeditionRoute = { kind: ExpeditionRouteKind; eyebrow: string; title: string; line: string };
export type ExpeditionWager = { on: boolean; label: string; onToggle: () => void };

export type ExpeditionForkProps = {
  title: string;
  routes: readonly ExpeditionRoute[];
  disabled?: boolean;
  onChoose: (kind: ExpeditionRouteKind) => void;
  // The high road's double-or-nothing toggle, under its card.
  wager?: ExpeditionWager | null;
  key?: React.Key;
};

const ROUTE_ICON = { easy: Compass, hard: Flag, camp: Tent };

// The fork: one card per route, each a single button with its art.
export function ExpeditionFork({ title, routes, disabled = false, onChoose, wager = null }: ExpeditionForkProps) {
  return (
    <div className="expedition-fork-sheet">
      <p className="expedition-fork-title">{title}</p>
      <div className="expedition-routes">
        {routes.map(route => {
          const Icon = ROUTE_ICON[route.kind];
          return (
            <div key={route.kind} className={`expedition-route is-${route.kind}`}>
              <button type="button" className="expedition-route-main" disabled={disabled} onClick={() => onChoose(route.kind)} aria-label={`${route.title}: ${route.line}`}>
                <span className={`expedition-route-art art-${route.kind}`} aria-hidden="true">
                  <span className="expedition-route-sun" /><span className="expedition-route-hill" /><span className="expedition-route-track" /><Icon size={34} />
                </span>
                <small>{route.eyebrow}</small>
                <strong>{route.title}</strong>
                <span className="expedition-route-line">{route.line}</span>
                <ArrowRight size={19} aria-hidden="true" />
              </button>
              {route.kind === 'hard' && wager ? (
                <button type="button" className={`expedition-wager${wager.on ? ' is-on' : ''}`} aria-pressed={wager.on} disabled={disabled} onClick={wager.onToggle}>
                  <Zap size={14} aria-hidden="true" /><span>{wager.label}</span>
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export type TrailProvisionsProps = {
  loupe: number;
  dictionary: number;
  secondChance: boolean;
  loupeDisabled: boolean;
  dictionaryDisabled: boolean;
  onLoupe: () => void;
  onDictionary: () => void;
  key?: React.Key;
};

// The run's provisions: Loupe (50/50) and Dico (a hint) as buttons with
// their counts; Seconde chance as a passive status.
export function TrailProvisions({ loupe, dictionary, secondChance, loupeDisabled, dictionaryDisabled, onLoupe, onDictionary }: TrailProvisionsProps) {
  return (
    <div className="expedition-provisions" role="group" aria-label="Trail provisions">
      <button type="button" className="expedition-provision" disabled={loupeDisabled} onClick={onLoupe} title="Remove two wrong answers">
        <Search size={16} aria-hidden="true" /><span>Loupe</span><small>50/50 · ×{loupe}</small>
      </button>
      <button type="button" className="expedition-provision" disabled={dictionaryDisabled} onClick={onDictionary} title="Reveal a hint">
        <BookOpen size={16} aria-hidden="true" /><span>Dico</span><small>indice · ×{dictionary}</small>
      </button>
      <span className="expedition-provision is-passive" title="Your first miss of the run is forgiven with a retry">
        <HeartHandshake size={16} aria-hidden="true" /><span>Seconde chance</span><small>{secondChance ? 'filet actif' : 'épuisée'}</small>
      </span>
    </div>
  );
}
