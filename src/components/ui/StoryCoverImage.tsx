import type { CefrLevel } from '../../types';
import { StoryCover } from './StoryCard';

export type StoryCoverImageProps = {
  // Keys the illustration: `public/stories/<id>.webp`.
  storyId: string;
  level: CefrLevel;
  // The French title, set on the cover.
  title: string;
};

// A story's illustration for the reader header (FRA-282): the shared story
// cover at 16:10. Decorative: the page heading names the story.
export function StoryCoverImage({ storyId, level, title }: StoryCoverImageProps) {
  return (
    <span className="v2-story-art" aria-hidden="true">
      <StoryCover level={level} title={title} size="art" artId={storyId} />
    </span>
  );
}
