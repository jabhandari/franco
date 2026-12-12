import React from 'react';
import { apiPost } from '../api/client';
import { useApiResource } from '../hooks/useApi';
import type { ExamReport, ExamReportHistory } from '../types';
import { criterionStatus, remediationUrl, reportScore, reportTarget } from '../presenters/exam-report.presenter';
import { Box, Button, ErrorMessage, InlineLink, Page, PageHeader, PageSkeleton, Panel, SectionHeader, Text } from '../components/ui';

export function ScoreReport({ report }: { report: ExamReport }) {
  return <Box direction="column" gap="lg">
    <Panel><SectionHeader title={`${report.identity} · ${report.targetLevel}`} eyebrow={`Contexte : ${report.variant} · ${new Date(report.createdAt).toLocaleDateString('fr')}`} />
      <Text>{report.disclaimer}</Text><Text variant="muted">Niveau évalué : non établi. Les rubriques ne fournissent pas de conversion calibrée des scores vers un niveau.</Text>
    </Panel>
    {report.sections.map(section => <Panel key={section.key} aria-label={section.label}>
      <SectionHeader title={section.label} meta={reportScore(section)} />
      <Text>{reportTarget(report, section)}</Text>
      {section.status === 'partial' && <Text>Section partiellement corrigée : aucun total calculé.</Text>}
      {!section.criteria.length && <Text>Correction manquante : aucune tâche corrigée disponible.</Text>}
      <Box direction="column" gap="md">{section.criteria.map(criterion => <Panel key={criterion.id} tone="tinted" compact>
        {criterion.taskLabel && <Text variant="note">Tâche : {criterion.taskLabel}</Text>}
        <Text as="h3">{criterion.label} · {reportScore(criterion)}</Text>
        <Text variant="muted">{criterionStatus(criterion)}</Text>
        <Text>{criterion.feedback}</Text>
        {criterion.quote && <Text>Extrait de votre réponse : « {criterion.quote} »</Text>}
        {criterion.rubricVersion && <Text variant="note">Rubrique {criterion.rubricVersion} · calibration : {criterion.calibration === 'pending_human_scoring' ? 'en attente de validation humaine' : 'non établie'}</Text>}
        {criterion.weak && criterion.status === 'graded' && <InlineLink href={remediationUrl(report, section, criterion)}>Travailler ce critère · {section.label}</InlineLink>}
      </Panel>)}</Box>
    </Panel>)}
  </Box>;
}

export function ExamReports({ token }: { token?: string | null }) {
  const [revision, setRevision] = React.useState(0);
  const history = useApiResource<ExamReportHistory>(`/api/me/exam-reports?revision=${revision}`, token);
  const [selected, setSelected] = React.useState<ExamReport | null>(null);
  const [error, setError] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const sessionId = new URLSearchParams(window.location.search).get('session');
  React.useEffect(() => {
    setSelected(null); setError('');
    if (!sessionId || !token) return;
    let active = true;
    setLoading(true);
    apiPost<ExamReport>(`/api/me/exam-reports/${encodeURIComponent(sessionId)}`, {}, token).then(report => {
      if (active) { setSelected(report); setRevision(value => value + 1); }
    }).catch(caught => { if (active) setError(caught instanceof Error ? caught.message : 'Bilan indisponible.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [sessionId, token]);
  return <Page><PageHeader title="Bilans des examens blancs" lede="Comprenez vos résultats et choisissez votre prochaine pratique." />
    <Text variant="note">Les corrections écrites et orales seront ajoutées lorsqu’elles seront disponibles.</Text>
    {(loading || history.loading) && <PageSkeleton label="Chargement des bilans…" layout="list" count={2} />}
    {(error || history.error) && <ErrorMessage message={error || history.error} />}
    {selected && <ScoreReport report={selected} />}
    <Panel><SectionHeader title="Historique des tentatives" />
      <Text variant="muted">Comparez des sujets de même niveau et des rubriques de même version. Une note manquante n’est jamais un zéro.</Text>
      {!history.loading && !history.error && !history.data?.reports.length && <Text>Aucun bilan enregistré.</Text>}
      <Box direction="column" gap="md">{history.data?.reports.map(report => <Box key={report.sessionId}>
        <Button variant="secondary" onClick={() => setSelected(report)}>{report.identity} {report.targetLevel} · {new Date(report.createdAt).toLocaleString('fr')}</Button>
        <Text>{report.sections.map(section => `${section.label} : ${reportScore(section)}`).join(' · ')}</Text>
      </Box>)}</Box>
    </Panel>
  </Page>;
}
