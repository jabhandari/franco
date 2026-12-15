import React from 'react';
import { Check } from 'lucide-react';
import type { TextbookConceptBlock, TextbookSelfCheckItem } from '../../types';
import { parseRichText } from '../../presenters/rich-text.presenter';

// Textbook lesson sections (Content Redesign, FRA-295), in library v2: the
// lesson player's Learn step and the review studio's lesson card. Authored
// strings may carry **bold** and *italic*; everything else is plain text.
// Notes use `Callout` and pitfalls use `WatchOut`.

export type RichTextProps = { text: string; as?: 'p' | 'span' | 'strong'; key?: React.Key };

export function RichText({ text, as: Tag = 'p' }: RichTextProps) {
  return <Tag className={Tag === 'p' ? 'v2-rich-text' : undefined}>{parseRichText(text).map((segment, index) => {
    if (segment.bold && segment.italic) return <strong key={index}><em>{segment.text}</em></strong>;
    if (segment.bold) return <strong key={index}>{segment.text}</strong>;
    if (segment.italic) return <em key={index}>{segment.text}</em>;
    return <React.Fragment key={index}>{segment.text}</React.Fragment>;
  })}</Tag>;
}

export type LessonObjectivesProps = { items: string[]; key?: React.Key };

/** "By the end of this lesson…" on a tint, one tick per objective. */
export function LessonObjectives({ items }: LessonObjectivesProps) {
  const id = React.useId();
  return <section className="v2-objectives" aria-labelledby={id}>
    <h2 id={id} className="v2-objectives__title">By the end of this lesson, you will be able to:</h2>
    <ul className="v2-objectives__list">{items.map((item, index) => <li key={index}>
      <span className="v2-objectives__tick" aria-hidden="true"><Check size={14} /></span>
      <RichText as="span" text={item} />
    </li>)}</ul>
  </section>;
}

export type ConceptBlocksProps = { blocks: TextbookConceptBlock[]; key?: React.Key };

/** Paragraphs, form tables and lists, in authored order. Tables scroll sideways on narrow screens. */
export function ConceptBlocks({ blocks }: ConceptBlocksProps) {
  return <div className="v2-concepts">{blocks.map((block, index) => {
    if (block.kind === 'paragraph') return <RichText key={index} text={block.text} />;
    if (block.kind === 'list') {
      const items = block.items.map((item, itemIndex) => <li key={itemIndex}><RichText as="span" text={item} /></li>);
      return block.ordered ? <ol key={index} className="v2-concepts__list">{items}</ol> : <ul key={index} className="v2-concepts__list">{items}</ul>;
    }
    return <div key={index} className="v2-concepts__table-wrap" role="region" aria-label={`Table: ${block.columns.join(', ')}`} tabIndex={0}>
      <table className="v2-concepts__table">
        <thead><tr>{block.columns.map((column, columnIndex) => <th key={columnIndex} scope="col"><RichText as="span" text={column} /></th>)}</tr></thead>
        <tbody>{block.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}><RichText as="span" text={cell} /></td>)}</tr>)}</tbody>
      </table>
    </div>;
  })}</div>;
}

export type WorkedExampleProps = { task: string; steps: string[]; result?: string; note?: string; key?: React.Key };

/** A task, then numbered reasoning steps, the finished answer, and an optional takeaway. */
export function WorkedExample({ task, steps, result, note }: WorkedExampleProps) {
  return <div className="v2-worked-example">
    <div className="v2-worked-example__part"><p className="v2-eyebrow">Task</p><RichText text={task} /></div>
    <ol className="v2-worked-example__steps">{steps.map((step, index) => <li key={index}>
      <span className="v2-worked-example__number" aria-hidden="true">{index + 1}</span>
      <RichText as="span" text={step} />
    </li>)}</ol>
    {result && <div className="v2-worked-example__part v2-worked-example__result"><p className="v2-eyebrow">Result</p><RichText text={result} /></div>}
    {note && <div className="v2-worked-example__note"><RichText text={note} /></div>}
  </div>;
}

export type SelfCheckProps = { items: TextbookSelfCheckItem[]; instructions?: string; key?: React.Key };

/**
 * "Check yourself" (FRA-324): numbered questions, each answer folded away
 * until the learner opens it, so they try first and then compare. Nothing is
 * scored; the player's own practice steps do that.
 */
export function SelfCheck({ items, instructions }: SelfCheckProps) {
  return <div className="v2-self-check">
    {instructions && <RichText text={instructions} />}
    <ol className="v2-self-check__list">{items.map((item, index) => <li key={index} className="v2-self-check__item">
      <span className="v2-self-check__number" aria-hidden="true">{index + 1}</span>
      <div className="v2-self-check__body">
        <RichText text={item.prompt} />
        <details className="v2-self-check__answer">
          <summary>Show answer</summary>
          <RichText text={item.answer} />
        </details>
      </div>
    </li>)}</ol>
  </div>;
}
