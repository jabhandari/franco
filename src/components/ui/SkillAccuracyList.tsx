import React from 'react';
import { Meter } from './Meter';

export type SkillAccuracy = {
  id: string;
  label: string;
  // 0–1 share right; null when there are no answers to judge.
  accuracy: number | null;
};

export type SkillAccuracyListProps = {
  skills: readonly SkillAccuracy[];
  // Shown in place of a percentage for a skill with no answers.
  emptyLabel?: string;
  'aria-label'?: string;
  key?: React.Key;
};

// FRA-266: accuracy by skill. One labelled Meter per skill, in the order given.
export function SkillAccuracyList({ skills, emptyLabel = 'No answers yet', ...aria }: SkillAccuracyListProps) {
  return (
    <ul className="v2-skill-list" {...aria}>
      {skills.map(skill => (
        <li key={skill.id} className="v2-skill-list__item">
          <Meter
            label={skill.label}
            value={skill.accuracy === null ? 0 : skill.accuracy * 100}
            valueLabel={skill.accuracy === null ? emptyLabel : `${Math.round(skill.accuracy * 100)}%`}
            tone={skill.accuracy === null ? 'muted' : 'primary'}
          />
        </li>
      ))}
    </ul>
  );
}
