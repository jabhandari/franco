import React from 'react';
import { AppLink, type NavigateHandler } from './AppLink';

export type LevelRailState = 'done' | 'current' | 'ahead';
export type LevelRailItem = {
  level: string;
  // "CLB 5–6" (approximate), or empty.
  clb: string;
  state: LevelRailState;
  // "You are here", "Done", or empty.
  stateLabel: string;
  // 0–100 of the level's lessons done; null while progress is unknown (no bar).
  percent: number | null;
  href: string;
};

export type LevelRailProps = {
  levels: LevelRailItem[];
  // The level on screen; its link carries aria-current="page".
  selected: string;
  onNavigate?: NavigateHandler;
  // A line under the rail, e.g. "CLB levels are approximate."
  note?: string;
};

// CEFR levels A1–C2 with CLB labels, state and progress (FRA-252, My path).
// Each level is a link, so Back and Forward move between levels. On phones
// it is one row that scrolls sideways.
export function LevelRail({ levels, selected, onNavigate, note }: LevelRailProps) {
  const list = React.useRef<HTMLOListElement>(null);
  const noteId = React.useId();
  // On phones the rail scrolls sideways: keep the selected level in view.
  React.useLayoutEffect(() => {
    const rail = list.current;
    const item = rail?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!rail || !item || rail.scrollWidth <= rail.clientWidth) return;
    rail.scrollLeft = Math.max(0, item.offsetLeft - rail.offsetLeft - 8);
  }, [selected]);
  return (
    <nav className="v2-level-rail" aria-label="Levels" aria-describedby={note ? noteId : undefined}>
      <ol ref={list} className="v2-level-rail__list">
        {levels.map(item => {
          const isSelected = item.level === selected;
          const progress = item.percent === null ? '' : `, ${item.percent}% done`;
          return (
            <li key={item.level} className="v2-level-rail__entry">
              <AppLink
                className={`v2-level-rail__item v2-level-rail__item--${item.state}${isSelected ? ' v2-level-rail__item--selected' : ''}`}
                href={item.href}
                onNavigate={onNavigate}
                aria-current={isSelected ? 'page' : undefined}
                aria-label={`${item.level}${item.clb ? `, ${item.clb}` : ''}${item.stateLabel ? `, ${item.stateLabel.toLowerCase()}` : ''}${progress}`}
              >
                <span className="v2-level-rail__head">
                  <strong className="v2-level-rail__code">{item.level}</strong>
                  {item.stateLabel ? <span className="v2-level-rail__state">{item.stateLabel}</span> : null}
                </span>
                {item.clb ? <span className="v2-level-rail__clb">{item.clb}</span> : null}
                {item.percent === null ? null : (
                  <span className="v2-level-rail__bar" aria-hidden="true">
                    <span className="v2-level-rail__fill" style={{ width: `${Math.max(0, Math.min(100, item.percent))}%` }} />
                  </span>
                )}
              </AppLink>
            </li>
          );
        })}
      </ol>
      {note ? <p id={noteId} className="v2-level-rail__note">{note}</p> : null}
    </nav>
  );
}
