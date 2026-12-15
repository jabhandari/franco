import React from 'react';
import { Award, MapPin } from 'lucide-react';
import type { CurriculumTextbook } from '../types';
import { Box, Callout, ConceptBlocks, LessonObjectives, ListeningScript, RichText, SectionHeader, SelfCheck, WatchOut, WorkedExample } from './ui';

// A lesson's textbook block (Content Redesign, FRA-293), laid out once for
// the lesson player and the review studio, so reviewers approve exactly what
// learners will read.

function TeachingSection({ title, children }: { title: string; children: React.ReactNode }) {
  const id = React.useId();
  return <Box as="section" direction="column" gap="sm" aria-labelledby={id}>
    <SectionHeader id={id} title={title} />
    {children}
  </Box>;
}

// Objectives, the big picture, the rules, a worked example, `examples` (the
// lesson's French examples), the main pitfall, then the TEF Canada and
// Canadian notes, then the optional self-check (answers folded away).
export function TextbookTeaching({ textbook, examples }: { textbook: CurriculumTextbook; examples?: React.ReactNode }) {
  return <>
    <LessonObjectives items={textbook.objectives} />
    <TeachingSection title="The big picture"><RichText text={textbook.big_picture} /></TeachingSection>
    <TeachingSection title="Core concepts"><ConceptBlocks blocks={textbook.core_concepts} /></TeachingSection>
    <TeachingSection title="Worked example"><WorkedExample task={textbook.worked_example.task} steps={textbook.worked_example.steps} result={textbook.worked_example.result} note={textbook.worked_example.note} /></TeachingSection>
    {examples}
    <WatchOut title="Common pitfall" why={<RichText as="span" text={textbook.pitfalls.headline} />} points={textbook.pitfalls.points.map((point, index) => <RichText key={index} as="span" text={point} />)} />
    <Callout tone="info" icon={Award} title="TEF Canada link"><RichText as="span" text={textbook.tef_link} /></Callout>
    <Callout tone="neutral" icon={MapPin} title="Canadian note"><RichText as="span" text={textbook.canadian_note} /></Callout>
    {textbook.self_check && <TeachingSection title="Check yourself"><SelfCheck items={textbook.self_check.items} instructions={textbook.self_check.instructions} /></TeachingSection>}
  </>;
}

// The listening script under a Listen heading. The review studio opens the
// transcript so it can be read.
export function TextbookListening({ textbook, transcriptOpen = false }: { textbook: CurriculumTextbook; transcriptOpen?: boolean }) {
  return <TeachingSection title="Listen"><ListeningScript lines={textbook.listening_script.lines} transcriptOpen={transcriptOpen} /></TeachingSection>;
}
