import React from 'react';
import type { DailyWordsResponse } from '../api/client';
import { DailyWordsCard } from '../components/DailyWordsCard';
import { DailyWordsSection } from '../components/DailyWordsSection';
import { WordHistory } from '../components/WordHistory';
import {
  Box, Callout, CardGrid, ChipGroup, ContinueReadingCard, ErrorMessage, GlossList, NotebookPreview, Page, PageHeader,
  PageSkeleton, Panel, RequestStatus, SectionHeader, SplitLayout, StoryCard, Tabs,
} from '../components/ui';
import type { ApiResourceState } from '../hooks/useApi';
import { useApiResource } from '../hooks/useApi';
import { useSharedNotebook } from '../hooks/useNotebook';
import { dailyWordsPath } from '../presenters/daily-words.presenter';
import { notebookGlossItems } from '../presenters/notebook.presenter';
import { continueReading, storiesAtLevel, storyCardMeta, STORY_LEVEL_FILTERS, type StoryLevelFilter } from '../presenters/stories.presenter';
import { dropQueryParam, viewPaths } from '../routing';
import type { StoryStop } from '../types';
import { StoryReader } from './StoryReader';

export type LibraryTab = 'stories' | 'words' | 'notebook';
const TAB_IDS: readonly LibraryTab[] = ['stories', 'words', 'notebook'];

function isLibraryTab(value: string | null): value is LibraryTab {
  return TAB_IDS.some(tab => tab === value);
}

// Where the Library is: ?tab= picks the tab, ?story= opens the reader.
type LibraryLocation = { tab: LibraryTab; story: string | null };

function readLocation(search: string): LibraryLocation {
  const query = new URLSearchParams(search);
  const tab = query.get('tab');
  return { tab: isLibraryTab(tab) ? tab : 'stories', story: query.get('story') };
}

function libraryQuery({ tab, story }: LibraryLocation): URLSearchParams {
  const query = new URLSearchParams({ tab });
  if (story) query.set('story', story);
  return query;
}

const libraryHref = (location: LibraryLocation) => `${viewPaths.library}?${libraryQuery(location)}`;

type StoriesResponse = { stories: StoryStop[] };

type LibraryProps = {
  token: string | null;
  // Records the tab and open story in the URL, so Back and Forward move
  // between them.
  onLocation: (query: URLSearchParams) => void;
};

// Library (FRA-264, board 7): stories, words of the day and the notebook
// under one route, one tab each. ?tab= deep-links a tab; ?story= opens a
// story in the reader, which is unchanged.
export function Library({ token, onLocation }: LibraryProps): React.JSX.Element {
  const [location, setLocation] = React.useState<LibraryLocation>(() => readLocation(window.location.search));
  React.useEffect(() => {
    const sync = () => setLocation(readLocation(window.location.search));
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  const stories = useApiResource<StoriesResponse>('/api/me/stories', token);
  const refetchStories = stories.refetch;
  const onProgress = React.useCallback(async () => { refetchStories(); }, [refetchStories]);

  function go(next: LibraryLocation) {
    setLocation(next);
    onLocation(libraryQuery(next));
  }
  const showTab = (tab: LibraryTab) => go({ tab, story: null });
  const openStory = (story: string) => go({ tab: 'stories', story });
  const closeStory = () => {
    dropQueryParam('story');
    setLocation(current => ({ ...current, story: null }));
  };

  if (location.story && token) {
    return (
      <Page>
        <StoryReader key={`${token}:${location.story}`} id={location.story} token={token} onBack={closeStory} onProgress={onProgress} />
      </Page>
    );
  }

  return (
    <Box as="section" direction="column" gap="lg" aria-label="Library">
      <PageHeader variant="v2" title="Library" />
      <Tabs
        variant="v2"
        ariaLabel="Library"
        options={[
          { id: 'stories', label: 'Stories', count: stories.data?.stories.length },
          { id: 'words', label: 'Words of the day' },
          { id: 'notebook', label: 'My notebook' },
        ]}
        value={location.tab}
        onChange={id => { if (isLibraryTab(id)) showTab(id); }}
      >
        {location.tab === 'stories' ? <StoriesTab token={token} stories={stories} onOpen={openStory} onTab={showTab} /> : null}
        {location.tab === 'words' ? <WordsTab token={token} /> : null}
        {location.tab === 'notebook' ? <NotebookTab /> : null}
      </Tabs>
    </Box>
  );
}

type StoriesTabProps = {
  token: string | null;
  stories: ApiResourceState<StoriesResponse>;
  onOpen: (story: string) => void;
  onTab: (tab: LibraryTab) => void;
};

// The resume card, every story with a level filter, and beside them today's
// words and the latest notebook entries.
function StoriesTab({ token, stories, onOpen, onTab }: StoriesTabProps) {
  const [level, setLevel] = React.useState<StoryLevelFilter>('all');
  const words = useApiResource<DailyWordsResponse>(dailyWordsPath(), token);
  const notebook = useSharedNotebook();
  const gridId = React.useId();
  const stops = stories.data?.stories ?? [];
  const resume = continueReading(stops);
  const shown = storiesAtLevel(stops, level);
  const storyAction = (stop: StoryStop) => ({ href: libraryHref({ tab: 'stories', story: stop.id }), onNavigate: () => onOpen(stop.id) });
  const tabAction = (tab: LibraryTab) => ({ href: libraryHref({ tab, story: null }), onNavigate: () => onTab(tab) });

  if (!token) return <Callout tone="neutral" title="Sign in to read">Your reading progress is saved to your account.</Callout>;
  return (
    <Box direction="column" gap="lg">
      <RequestStatus label="Stories" {...stories} onRetry={stories.retry} />
      {stories.loading ? <PageSkeleton label="Loading stories…" layout="cards" count={4} /> : null}
      {stories.data && !stops.length ? (
        <Callout tone="neutral" title="Stories are being prepared">They will appear here when the collection is ready.</Callout>
      ) : null}
      {stops.length ? (
        <>
          {resume ? (
            <ContinueReadingCard
              eyebrow={resume.eyebrow}
              storyId={resume.stop.id}
              level={resume.stop.level}
              title={resume.stop.title}
              titleEn={resume.stop.title_en}
              meta={resume.meta}
              progress={resume.progress}
              action={{ label: resume.action, ...storyAction(resume.stop) }}
            />
          ) : null}
          <SplitLayout
            asideLabel="Words and notebook"
            main={
              <Box as="section" direction="column" gap="md" aria-labelledby={gridId}>
                <Box direction="row" wrap justify="space-between" align="center" gap="sm">
                  <SectionHeader id={gridId} title="All stories" />
                  <ChipGroup label="Filter by level" options={STORY_LEVEL_FILTERS} value={level} onChange={setLevel} />
                </Box>
                {shown.length ? (
                  <CardGrid min="2xs">
                    {shown.map(stop => (
                      <StoryCard
                        key={stop.id}
                        storyId={stop.id}
                        level={stop.level}
                        title={stop.title}
                        titleEn={stop.title_en}
                        meta={storyCardMeta(stop)}
                        done={stop.state === 'completed'}
                        {...storyAction(stop)}
                      />
                    ))}
                  </CardGrid>
                ) : (
                  <Callout tone="neutral" title="No stories at this level yet">Pick another level to keep reading.</Callout>
                )}
              </Box>
            }
            aside={
              <>
                <DailyWordsCard
                  words={words.data ? { ...words.data, link: tabAction('words').href } : null}
                  meta={words.data?.level ?? ''}
                  onNavigate={() => onTab('words')}
                />
                <NotebookPreview
                  items={notebookGlossItems(notebook.entries)}
                  loading={!notebook.loaded}
                  action={{ label: notebook.loaded || notebook.entries.length ? `Open notebook (${notebook.entries.length}) →` : 'Open notebook →', ...tabAction('notebook') }}
                />
              </>
            }
          />
        </>
      ) : null}
    </Box>
  );
}

// Today's five words and their quiz, then the last week's sets. The section
// renders nothing without words, so the tab says why instead of going blank.
function WordsTab({ token }: { token: string | null }) {
  const words = useApiResource<DailyWordsResponse>(dailyWordsPath(), token);
  if (words.error) return <RequestStatus label="Words of the day" {...words} onRetry={words.retry} />;
  if (words.data && !words.data.words.length) {
    return <Callout tone="neutral" title="No words today">There are no words for your level yet. Check back tomorrow.</Callout>;
  }
  return (
    <Box direction="column" gap="md">
      <DailyWordsSection token={token} />
      <WordHistory token={token} />
    </Box>
  );
}

// Every saved word, newest first, with listen and remove. Opening the tab
// syncs, so saves from other devices show up.
function NotebookTab() {
  const notebook = useSharedNotebook();
  const headingId = React.useId();
  const refresh = notebook.refresh;
  React.useEffect(() => { void refresh(); }, [refresh]);
  const items = notebookGlossItems(notebook.entries);
  return (
    <Panel tone="plain" aria-labelledby={headingId}>
      <SectionHeader
        id={headingId}
        title="My notebook"
        meta={items.length ? `${items.length} saved · on every device you sign in on` : undefined}
      />
      {notebook.error ? <ErrorMessage message={notebook.error} /> : null}
      {items.length ? (
        <GlossList items={items} listen onRemove={item => { void notebook.remove(item.id); }} aria-label="Saved words" />
      ) : !notebook.loaded ? (
        <PageSkeleton label="Loading your notebook…" layout="rows" count={4} />
      ) : notebook.error ? null : (
        <Callout tone="neutral" title="Nothing saved yet">
          Turn on &quot;Add to notebook&quot; in the language tools, then select any French in the app to save it here.
        </Callout>
      )}
    </Panel>
  );
}
