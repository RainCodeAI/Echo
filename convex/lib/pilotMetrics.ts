/**
 * Pilot success metrics (pure, tested). `ops:pilotMetrics` gathers the rows;
 * this turns them into weekly numbers per workspace and checks them against
 * the go/no-go targets in docs/REVIEW_AND_ROADMAP.md ("Pilot success
 * metrics"). Counts and durations only: no note content.
 */

/** ≥3 notes per active crew member per week. */
export const TARGET_NOTES_PER_ACTIVE_CREW = 3;
/** Median time from note to owner review under 24h. */
export const TARGET_MEDIAN_REVIEW_HOURS = 24;

const HOUR = 60 * 60 * 1000;
export const WEEK = 7 * 24 * HOUR;

export type MetricNote = {
  createdAt: number;
  teamMemberId?: string;
  reviewedAt?: number;
  /** AI finished (so "owner edited the AI" can be measured). */
  aiCompleted: boolean;
  ownerEdited: boolean;
  jobLinked: boolean;
  urgent: boolean;
  actionItems: number;
  actionItemsDone: number;
};

export type WorkspaceInput = {
  companyId: string;
  name: string;
  /** Active crew members on the roster (can record). */
  rosterCrew: number;
  notes: MetricNote[];
  /** When customer updates were sent / material orders were created. */
  customerUpdatesSentAt: number[];
  materialOrdersAt: number[];
};

export type WeekMetrics = {
  /** Window start/end (ms); week 0 is the most recent 7 days. */
  from: number;
  to: number;
  notes: number;
  activeCrew: number;
  notesPerActiveCrew: number | null;
  reviewed: number;
  /**
   * Median hours from note to review. Notes still waiting count with the
   * time they've waited so far, so unreviewed notes can't hide behind a few
   * fast reviews.
   */
  medianReviewHours: number | null;
  reviewedWithin24h: number;
  /** Older than 24h and still not reviewed. */
  overdueUnreviewed: number;
  aiCompleted: number;
  ownerEdited: number;
  jobLinked: number;
  urgent: number;
  actionItems: number;
  actionItemsDone: number;
  customerUpdatesSent: number;
  materialOrders: number;
};

export type Verdict = "on_track" | "behind" | "no_data";

export type WorkspaceMetrics = {
  companyId: string;
  name: string;
  rosterCrew: number;
  weeks: WeekMetrics[];
  /** Against the latest full week (week 0). */
  targets: {
    notesPerActiveCrew: { value: number | null; target: number; met: boolean | null };
    medianReviewHours: { value: number | null; target: number; met: boolean | null };
  };
  verdict: Verdict;
  /** Week-4 test in the roadmap: has usage held for every week measured? */
  sustained: boolean | null;
};

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function weekMetrics(w: WorkspaceInput, from: number, to: number, now: number): WeekMetrics {
  const notes = w.notes.filter((n) => n.createdAt >= from && n.createdAt < to);
  const crew = new Set(notes.map((n) => n.teamMemberId).filter((id): id is string => !!id));
  const crewNotes = notes.filter((n) => n.teamMemberId).length;
  const reviewHours = notes
    .filter((n) => n.reviewedAt !== undefined)
    .map((n) => Math.max(0, (n.reviewedAt! - n.createdAt) / HOUR));
  const waitingHours = notes
    .filter((n) => n.reviewedAt === undefined)
    .map((n) => Math.max(0, (now - n.createdAt) / HOUR));
  const med = median([...reviewHours, ...waitingHours]);
  const sum = (f: (n: MetricNote) => number) => notes.reduce((a, n) => a + f(n), 0);
  const within = (t: number) => t >= from && t < to;
  return {
    from,
    to,
    notes: notes.length,
    activeCrew: crew.size,
    notesPerActiveCrew: crew.size ? round1(crewNotes / crew.size) : null,
    reviewed: reviewHours.length,
    medianReviewHours: med === null ? null : round1(med),
    reviewedWithin24h: reviewHours.filter((h) => h < 24).length,
    overdueUnreviewed: notes.filter((n) => n.reviewedAt === undefined && now - n.createdAt > 24 * HOUR).length,
    aiCompleted: sum((n) => (n.aiCompleted ? 1 : 0)),
    ownerEdited: sum((n) => (n.aiCompleted && n.ownerEdited ? 1 : 0)),
    jobLinked: sum((n) => (n.jobLinked ? 1 : 0)),
    urgent: sum((n) => (n.urgent ? 1 : 0)),
    actionItems: sum((n) => n.actionItems),
    actionItemsDone: sum((n) => n.actionItemsDone),
    customerUpdatesSent: w.customerUpdatesSentAt.filter(within).length,
    materialOrders: w.materialOrdersAt.filter(within).length,
  };
}

/**
 * Weekly metrics for one workspace: `weeks` rolling 7-day windows ending at
 * `now`, most recent first.
 */
export function workspaceMetrics(w: WorkspaceInput, now: number, weeks = 4): WorkspaceMetrics {
  const rows: WeekMetrics[] = [];
  for (let i = 0; i < weeks; i++) rows.push(weekMetrics(w, now - (i + 1) * WEEK, now - i * WEEK, now));
  const latest = rows[0];

  const perCrew = latest.notesPerActiveCrew;
  const review = latest.medianReviewHours;
  const perCrewMet = perCrew === null ? null : perCrew >= TARGET_NOTES_PER_ACTIVE_CREW;
  const reviewMet = review === null ? null : review < TARGET_MEDIAN_REVIEW_HOURS;

  const verdict: Verdict =
    perCrewMet === null && reviewMet === null ? "no_data" : perCrewMet !== false && reviewMet !== false ? "on_track" : "behind";

  const measured = rows.filter((r) => r.activeCrew > 0);
  const sustained =
    measured.length < 2 ? null : measured.every((r) => (r.notesPerActiveCrew ?? 0) >= TARGET_NOTES_PER_ACTIVE_CREW);

  return {
    companyId: w.companyId,
    name: w.name,
    rosterCrew: w.rosterCrew,
    weeks: rows,
    targets: {
      notesPerActiveCrew: { value: perCrew, target: TARGET_NOTES_PER_ACTIVE_CREW, met: perCrewMet },
      medianReviewHours: { value: review, target: TARGET_MEDIAN_REVIEW_HOURS, met: reviewMet },
    },
    verdict,
    sustained,
  };
}

const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : "–");
const mark = (met: boolean | null) => (met === null ? "" : met ? " ✓" : " ✗");
const hours = (h: number | null) => (h === null ? "–" : h < 1 ? `${Math.round(h * 60)}m` : `${h}h`);

/** One line per workspace for the daily ops email (latest week). */
export function pilotLine(m: WorkspaceMetrics): string {
  const w = m.weeks[0];
  if (w.notes === 0) {
    return `${m.name}: no notes in the last 7 days (${m.rosterCrew} crew on the roster).`;
  }
  return [
    `${m.name}: ${w.notes} notes`,
    `${w.activeCrew}/${m.rosterCrew} crew active (${w.notesPerActiveCrew ?? "–"}/crew${mark(m.targets.notesPerActiveCrew.met)})`,
    `median review ${hours(w.medianReviewHours)}${mark(m.targets.medianReviewHours.met)}` +
      (w.overdueUnreviewed ? `, ${w.overdueUnreviewed} unreviewed >24h` : ""),
    `AI edited ${pct(w.ownerEdited, w.aiCompleted)}`,
    `on a job ${pct(w.jobLinked, w.notes)}`,
  ].join(" · ");
}
