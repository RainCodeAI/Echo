import { describe, expect, it } from "vitest";
import { median, pilotLine, workspaceMetrics, WEEK, type MetricNote, type WorkspaceInput } from "../convex/lib/pilotMetrics";

const NOW = Date.UTC(2026, 10, 29, 12);
const H = 3600_000;

const note = (over: Partial<MetricNote> = {}): MetricNote => ({
  createdAt: NOW - 2 * 24 * H, teamMemberId: "m1", reviewedAt: NOW - 2 * 24 * H + 3 * H, aiCompleted: true, ownerEdited: false,
  jobLinked: true, urgent: false, actionItems: 2, actionItemsDone: 1, ...over,
});
const ws = (notes: MetricNote[], over: Partial<WorkspaceInput> = {}): WorkspaceInput => ({
  companyId: "c1", name: "Acme Roofing", rosterCrew: 3, notes, customerUpdatesSentAt: [], materialOrdersAt: [], ...over,
});

describe("median", () => {
  it("odd, even, empty", () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});

describe("workspaceMetrics", () => {
  it("a healthy week: on track, with the follow-through counted", () => {
    const notes = [
      ...Array.from({ length: 4 }, () => note({ teamMemberId: "m1" })),
      ...Array.from({ length: 3 }, () => note({ teamMemberId: "m2", ownerEdited: true, jobLinked: false })),
    ];
    const m = workspaceMetrics(ws(notes, { customerUpdatesSentAt: [NOW - H], materialOrdersAt: [NOW - 2 * H, NOW - 9 * 24 * H] }), NOW);
    const w = m.weeks[0];
    expect(m.weeks).toHaveLength(4);
    expect(w).toMatchObject({
      notes: 7, activeCrew: 2, notesPerActiveCrew: 3.5, reviewed: 7, medianReviewHours: 3, reviewedWithin24h: 7, overdueUnreviewed: 0,
      aiCompleted: 7, ownerEdited: 3, jobLinked: 4, actionItems: 14, actionItemsDone: 7, customerUpdatesSent: 1, materialOrders: 1,
    });
    expect(m.weeks[1].materialOrders).toBe(1);
    expect(m.targets.notesPerActiveCrew).toEqual({ value: 3.5, target: 3, met: true });
    expect(m.targets.medianReviewHours).toEqual({ value: 3, target: 24, met: true });
    expect(m.verdict).toBe("on_track");
  });

  it("unreviewed notes count with the time they've waited, so a backlog fails the target", () => {
    const notes = [
      note({ reviewedAt: NOW - 2 * 24 * H + H }), // reviewed after 1h
      note({ reviewedAt: undefined }), // waiting 48h
      note({ reviewedAt: undefined }), // waiting 48h
    ];
    const m = workspaceMetrics(ws(notes), NOW);
    expect(m.weeks[0]).toMatchObject({ reviewed: 1, overdueUnreviewed: 2, medianReviewHours: 48 });
    expect(m.targets.medianReviewHours.met).toBe(false);
    expect(m.verdict).toBe("behind");
  });

  it("too few notes per active crew member is behind", () => {
    const m = workspaceMetrics(ws([note({ teamMemberId: "m1" }), note({ teamMemberId: "m2" })]), NOW);
    expect(m.targets.notesPerActiveCrew).toMatchObject({ value: 1, met: false });
    expect(m.verdict).toBe("behind");
  });

  it("office-recorded notes count as notes but not toward crew activity", () => {
    const m = workspaceMetrics(ws([note({ teamMemberId: undefined }), note({ teamMemberId: undefined })]), NOW);
    expect(m.weeks[0]).toMatchObject({ notes: 2, activeCrew: 0, notesPerActiveCrew: null });
    expect(m.targets.notesPerActiveCrew.met).toBeNull();
  });

  it("no notes: no data", () => {
    const m = workspaceMetrics(ws([]), NOW);
    expect(m.verdict).toBe("no_data");
    expect(m.sustained).toBeNull();
  });

  it("sustained: every measured week meets the crew target; empty early weeks don't count against it", () => {
    const week = (i: number, perCrew: number) =>
      Array.from({ length: perCrew }, () => note({ createdAt: NOW - i * WEEK - 24 * H, reviewedAt: NOW - i * WEEK - 23 * H }));
    expect(workspaceMetrics(ws([...week(0, 3), ...week(1, 4)]), NOW).sustained).toBe(true);
    expect(workspaceMetrics(ws([...week(0, 3), ...week(1, 2), ...week(2, 5)]), NOW).sustained).toBe(false);
    expect(workspaceMetrics(ws(week(0, 5)), NOW).sustained).toBeNull(); // one week isn't a trend
  });
});

describe("pilotLine", () => {
  it("summarises the latest week with target marks", () => {
    const m = workspaceMetrics(ws([note(), note(), note({ ownerEdited: true, jobLinked: false })]), NOW);
    expect(pilotLine(m)).toBe("Acme Roofing: 3 notes · 1/3 crew active (3/crew ✓) · median review 3h ✓ · AI edited 33% · on a job 67%");
  });
  it("flags a review backlog and quiet workspaces", () => {
    const m = workspaceMetrics(ws([note({ reviewedAt: undefined })]), NOW);
    expect(pilotLine(m)).toContain("median review 48h ✗, 1 unreviewed >24h");
    expect(pilotLine(workspaceMetrics(ws([]), NOW))).toBe("Acme Roofing: no notes in the last 7 days (3 crew on the roster).");
  });
});
