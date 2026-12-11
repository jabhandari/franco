import React from 'react';
import { BookOpen, Target } from 'lucide-react';
import { levelGuides } from '../components/concepts';
import { formatLevelWithClb } from '../presenters/levels.presenter.js';
import type { PlacementResult } from '../presenters/placement.presenter';
import { Box, Callout, CardGrid, PageHeader, Panel, SectionHeader } from '../components/ui';
import { PlacementQuiz } from '../components/PlacementQuiz';

type PlacementProps = {
  token?: string | null;
  onPlaced?: () => void;
};

// /app/placement: retake the placement quiz (FRA-250 moved the first one
// into onboarding). The result becomes the learner's current level.
export function Placement({ token = null, onPlaced }: PlacementProps) {
  const [result, setResult] = React.useState<PlacementResult | null>(null);
  const guide = result ? levelGuides[result.level] : null;
  return (
    <Box as="section" direction="column" gap="lg" aria-label="Placement">
      <PageHeader
        variant="v2"
        eyebrow={result ? 'Placement complete' : 'Placement'}
        title={result ? `Your level: ${formatLevelWithClb(result.level)}${guide ? ` · ${guide.label}` : ''}` : 'Find your starting level'}
        lede={result
          ? `You got ${result.score} of ${result.total} right. Lessons and sessions now start at ${result.level}.`
          : 'Ten quick questions, A1 to B2. Nothing is graded: your result sets where lessons start.'}
      />
      {result ? (
        guide ? (
          <Panel tone="plain">
            <SectionHeader eyebrow={`${formatLevelWithClb(result.level)} · ${guide.label}`} title={guide.goal} />
            <CardGrid min="md">
              <Callout tone="neutral" icon={Target} title="What to focus on">{guide.focus}</Callout>
              <Callout tone="neutral" icon={BookOpen} title="Reading practice">{guide.read}</Callout>
            </CardGrid>
          </Panel>
        ) : null
      ) : (
        <PlacementQuiz token={token} onPlaced={placed => { setResult(placed); onPlaced?.(); }} />
      )}
    </Box>
  );
}
