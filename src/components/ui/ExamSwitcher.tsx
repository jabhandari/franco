import React from 'react';
import type { ExamGoalDetail } from '../../types';
import { SegmentedControl } from './SegmentedControl';

export type ExamSwitcherProps = {
  value: ExamGoalDetail;
  onChange: (exam: ExamGoalDetail) => void;
  key?: React.Key;
};

const EXAMS: readonly { value: ExamGoalDetail; label: string }[] = [
  { value: 'tcf_canada', label: 'TCF Canada' },
  { value: 'tef_canada', label: 'TEF Canada' },
  { value: 'delf_dalf', label: 'DELF / DALF' },
];

// The Exam hub's exam picker (FRA-277): TCF Canada, TEF Canada, DELF/DALF.
// A SegmentedControl underneath: one Tab stop, arrows move the selection.
// It switches the data the page shows, not a set of tab panels, so it is a
// radio group rather than a tablist.
export function ExamSwitcher({ value, onChange }: ExamSwitcherProps) {
  return <SegmentedControl label="Exam" options={EXAMS} value={value} onChange={onChange} name="exam-switcher" />;
}
