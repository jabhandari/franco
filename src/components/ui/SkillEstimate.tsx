import React from 'react';

export type SkillEstimateItem = {
  id: string;
  label: string;
  // Lowest and highest level the estimate allows, on the component's scale
  // (min..max, inclusive). Null for both when there is not enough practice.
  low: number | null;
  high: number | null;
  // "NCLC 6–7", "Below NCLC 4", or the empty label.
  valueLabel: string;
  // The best single guess, drawn solid inside the tinted range.
  point?: number | null;
  // Under the bar: sample size and confidence.
  note?: string;
};

export type SkillEstimateProps = {
  items: readonly SkillEstimateItem[];
  // Scale ends, one cell per whole level. Defaults to NCLC: 3 stands for "below 4", then 4–10.
  min?: number;
  max?: number;
  // The learner's goal on the same scale, drawn as an outline on that level's cell.
  target?: number | null;
  targetLabel?: string;
  // Where the numbers come from ("TCF Canada scale · IRCC tables checked 2026-12-09").
  source?: string;
  'aria-label'?: string;
  key?: React.Key;
};

// Every estimate wears this line: these are practice numbers, not exam results.
export const PRACTICE_GRADE_CAPTION = 'Practice-grade, not official';

function range(min: number, max: number): number[] {
  return Array.from({ length: Math.max(0, max - min + 1) }, (_, index) => min + index);
}

// FRA-269: per-skill estimate bars. A row of level cells per skill with the
// estimated range filled and the learner's target outlined. The practice-grade
// caption is part of the component so no estimate can render without it.
export function SkillEstimate({ items, min = 3, max = 10, target = null, targetLabel, source, ...aria }: SkillEstimateProps) {
  const levels = range(min, max);
  return (
    <div className="v2-skill-estimate" {...aria}>
      <div className="v2-skill-estimate__scale" aria-hidden="true">
        {levels.map(level => <span key={level} className="v2-skill-estimate__tick">{level === 3 ? '<4' : level}</span>)}
      </div>
      <ul className="v2-skill-estimate__list">
        {items.map(item => {
          const { low, high, point = null } = item;
          const known = low !== null && high !== null;
          const description = `${item.label}: ${item.valueLabel}${target === null ? '' : `; target ${targetLabel ?? target}`}`;
          return (
            <li key={item.id} className="v2-skill-estimate__item">
              <div className="v2-skill-estimate__row">
                <span className="v2-skill-estimate__label">{item.label}</span>
                <strong className={`v2-skill-estimate__value${known ? '' : ' v2-skill-estimate__value--empty'}`}>{item.valueLabel}</strong>
              </div>
              <div className="v2-skill-estimate__bar" role="img" aria-label={description}>
                {levels.map(level => {
                  const inRange = low !== null && high !== null && level >= low && level <= high;
                  const isPoint = point !== null && level === point;
                  const isTarget = target !== null && level === target;
                  return (
                    <span
                      key={level}
                      className={`v2-skill-estimate__cell${inRange ? ' is-in-range' : ''}${isPoint ? ' is-point' : ''}${isTarget ? ' is-target' : ''}`}
                      aria-hidden="true"
                    />
                  );
                })}
              </div>
              {item.note ? <span className="v2-skill-estimate__note">{item.note}</span> : null}
            </li>
          );
        })}
      </ul>
      <p className="v2-skill-estimate__caption">
        <strong>{PRACTICE_GRADE_CAPTION}.</strong>
        {source ? ` ${source}` : ''}
        {target === null ? '' : ` Outlined cell: your target${targetLabel ? `, ${targetLabel}` : ''}.`}
      </p>
    </div>
  );
}
