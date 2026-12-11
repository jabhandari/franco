// FRA-273 presenter: the content review studio. Pure functions only: no JSX,
// no hooks, no DOM. Turns review-queue payloads into the lines the review
// components show (AI reports, history notes, fix values).
import type { FixDiffValue, ReviewFinding } from '../types';

export type AiReview = { stage: number; verdict: 'approve' | 'reject'; model: string; findings: ReviewFinding[] };
export type AuditEntry = { version: string; reviewer: string; note: string; action: string; override_note?: string | null; overridden_reviews: AiReview[]; created_at: string };
export type ReviewLines = { id: string; title: string; meta?: string; lines: string[] };
export type ReportLines = { id: string; title: string; lines: string[]; empty: string };

export const ACTION_LABELS: Readonly<Record<string, string>> = { publish: 'Published', force_publish: 'Force published', return: 'Returned for revision', resubmit: 'Resubmitted', fix_proposed: 'Fix proposed', fix_accepted: 'Fix accepted', fix_rejected: 'Fix rejected' };

/** "Issue: reason", one per finding. */
export function findingLines(findings: readonly ReviewFinding[]): string[] {
  return findings.map(finding => `${finding.issue}: ${finding.reason}`);
}

/** Both AI reviewers, in order, whether or not they have reported yet. */
export function aiReports(reviews: readonly AiReview[]): ReportLines[] {
  return [1, 2].map(stage => {
    const review = reviews.find(item => item.stage === stage);
    return {
      id: `${stage}`,
      title: `AI reviewer ${stage} · ${review ? review.verdict : 'Waiting'}`,
      lines: review ? findingLines(review.findings) : [],
      empty: review ? 'No issues reported.' : 'No review yet.',
    };
  });
}

/** One history entry: action and reviewer, when and which version, then the note, override reason and the AI verdicts it overrode. */
export function auditNote(audit: AuditEntry, index: number): ReviewLines {
  const lines = [audit.note];
  if (audit.override_note) lines.push(`Override reason: ${audit.override_note}`);
  for (const review of audit.overridden_reviews ?? []) {
    lines.push(`${audit.action === 'force_publish' ? 'Overridden AI' : 'AI at return'} ${review.stage}: ${review.verdict}`, ...findingLines(review.findings));
  }
  return {
    id: `${index}`,
    title: `${ACTION_LABELS[audit.action] ?? audit.action} · ${audit.reviewer}`,
    meta: `${new Date(audit.created_at).toLocaleString()} · version ${audit.version.slice(0, 18)}`,
    lines: lines.filter(Boolean),
  };
}

/** A fix's field value as text: strings as they are, anything else as indented JSON. */
export function diffValue(value: FixDiffValue): string {
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}
