import React from 'react';
import {Check,X} from 'lucide-react';
import type {StoryQuestion} from '../../types';

export type StoryAnswerOptionsProps = {
  options: StoryQuestion['options'];
  selected: string;
  disabled: boolean;
  onSelect: (id: string) => void;
  // FRA-202: the option just graded, if it belongs to the question on
  // screen. Rendered correct (green + check) or incorrect (red + X) so
  // an instant tap gives a really noticeable result, not just .selected.
  gradedId?: string | null;
  gradedCorrect?: boolean;
};

export function StoryAnswerOptions({options, selected, disabled, onSelect, gradedId = null, gradedCorrect = false}: StoryAnswerOptionsProps) {
  return (
    <div className="story-answer-options" role="group" aria-label="Answer options">
      {options.map((option, index) => {
        const graded = gradedId === option.id;
        const tone = graded ? (gradedCorrect ? ' correct' : ' incorrect') : '';
        return (
        <button
          key={option.id}
          type="button"
          className={`story-answer-option${selected === option.id ? ' selected' : ''}${tone}`}
          aria-pressed={selected === option.id}
          disabled={disabled}
          onClick={() => onSelect(option.id)}
        >
          <span className="story-answer-letter">{String.fromCharCode(65 + index)}</span>
          <span className="story-answer-label">{option.text}</span>
          <span className="story-answer-check" aria-hidden="true">{graded ? (gradedCorrect ? <Check size={17} /> : <X size={17} />) : (selected === option.id && <Check size={17} />)}</span>
        </button>
        );
      })}
    </div>
  );
}
