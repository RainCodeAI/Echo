// @vitest-environment edge-runtime
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { internal } from "../../convex/_generated/api";
import { makeTest } from "./setup";

const NOW = Date.UTC(2026, 10, 29, 12);
const H = 3600_000;
const DAY = 24 * H;
const ENV = { RESEND_API_KEY: "re_test", ALERT_FROM_EMAIL: "Echo <ops@echo.app>", OPS_EMAIL: "me@raincode.test" };
let sent: { subject: string; text: string; html: string }[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  Object.assign(process.env, ENV);
  sent = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_u: string, init: RequestInit) => {
      sent.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ id: "em_1" }), { status: 200 });
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  for (const k of Object.keys(ENV)) delete process.env[k];
});

async function seed() {
  const t = makeTest();
  const ids = await t.run(async (ctx) => {
    const a = await ctx.db.insert("companies", { name: "Acme Roofing", createdAt: NOW - 60 * DAY });
    const quiet = await ctx.db.insert("companies", { name: "Quiet Co", createdAt: NOW - 60 * DAY });
    const gone = await ctx.db.insert("companies", { name: "Leaving Co", createdAt: 0, deletionRequestedAt: NOW, deletionScheduledFor: NOW + 7 * DAY });
    const owner = await ctx.db.insert("users", { clerkUserId: "o", companyId: a, name: "Dana", email: "d@a.com", role: "owner", createdAt: 0 });
    const lead = await ctx.db.insert("leads", {
      companyId: a, customerName: "Maria", phone: "555", serviceType: "roofing", description: "d", status: "new", urgency: "low", createdBy: owner, createdAt: 0, updatedAt: 0,
    });
    const job = await ctx.db.insert("jobs", { companyId: a, leadId: lead, title: "Ramirez reroof", status: "in_progress", createdBy: owner, createdAt: 0, updatedAt: 0 });
    const crew = [];
    for (const name of ["Luis", "Ana", "Sam"]) {
      crew.push(await ctx.db.insert("teamMembers", { companyId: a, name, pinHash: "x", isActive: true, createdAt: 0 }));
    }
    await ctx.db.insert("teamMembers", { companyId: a, name: "Former", pinHash: "x", isActive: false, createdAt: 0 });
    await ctx.db.insert("teamMembers", { companyId: quiet, name: "Joe", pinHash: "x", isActive: true, createdAt: 0 });

    const note = (companyId: typeof a, over: Record<string, unknown>) =>
      ctx.db.insert("voiceNotes", {
        companyId, status: "ready", rawTranscript: "secret transcript text", recordedAt: NOW, aiStatus: "completed",
        createdAt: NOW - 2 * DAY, updatedAt: NOW, ...over,
      });
    // Luis: 4 notes reviewed after 2h, one corrected by the owner, all on the job.
    for (let i = 0; i < 4; i++) {
      await note(a, {
        teamMemberId: crew[0], jobId: job, status: "reviewed", reviewedAt: NOW - 2 * DAY + 2 * H,
        ownerEditedFields: i === 0 ? ["summary"] : undefined,
        actionItems: [{ title: "Order OSB", completed: i < 2 }],
      });
    }
    // Ana: 2 notes, one still waiting (48h).
    await note(a, { teamMemberId: crew[1], status: "reviewed", reviewedAt: NOW - 2 * DAY + H, urgency: "high" });
    await note(a, { teamMemberId: crew[1], workerFlaggedUrgent: true });
    // Not counted: a sample note, an old note, notes of the workspace being deleted.
    await note(a, { teamMemberId: crew[0], isSample: true });
    await note(a, { teamMemberId: crew[2], createdAt: NOW - 40 * DAY });
    await note(gone, {});
    await ctx.db.insert("customerUpdates", {
      companyId: a, jobId: job, noteId: (await ctx.db.query("voiceNotes").first())!._id, sourceNoteIds: [], status: "sent",
      sentAt: NOW - DAY, createdBy: owner, createdAt: NOW - 8 * DAY, updatedAt: NOW,
    });
    await ctx.db.insert("materialOrders", { companyId: a, jobId: job, lines: [], covers: [], createdBy: owner, createdAt: NOW - DAY });
    return { a, quiet, gone };
  });
  return { t, ...ids };
}

describe("ops:pilotMetrics", () => {
  it("measures each workspace's latest week against the targets", async () => {
    const { t, a, quiet, gone } = await seed();
    const all = await t.query(internal.ops.pilotMetrics, {});
    expect(all.map((m) => m.companyId)).toEqual([a, quiet]); // the workspace being deleted is left out
    const acme = all[0];
    expect(acme.rosterCrew).toBe(3);
    expect(acme.weeks).toHaveLength(4);
    expect(acme.weeks[0]).toMatchObject({
      notes: 6, activeCrew: 2, notesPerActiveCrew: 3, reviewed: 5, overdueUnreviewed: 1, medianReviewHours: 2,
      aiCompleted: 6, ownerEdited: 1, jobLinked: 4, urgent: 2, actionItems: 4, actionItemsDone: 2, customerUpdatesSent: 1, materialOrders: 1,
    });
    expect(acme.verdict).toBe("on_track");
    expect(all[1]).toMatchObject({ name: "Quiet Co", verdict: "no_data", rosterCrew: 1 });
    expect(JSON.stringify(all)).not.toContain("secret transcript");
    expect(all.some((m) => m.companyId === gone)).toBe(false);
  });

  it("one workspace, more weeks", async () => {
    const { t, a } = await seed();
    const [acme] = await t.query(internal.ops.pilotMetrics, { companyId: a, weeks: 8 });
    expect(acme.weeks).toHaveLength(8);
    expect(acme.weeks[5].notes).toBe(1); // the 40-day-old note
  });
});

describe("daily ops email", () => {
  it("includes a pilot section with one line per workspace", async () => {
    const { t } = await seed();
    await t.action(internal.ops.sendDailyReport, {});
    expect(sent).toHaveLength(1);
    expect(sent[0].text).toContain("Pilot metrics, last 7 days");
    expect(sent[0].text).toContain("- Acme Roofing: 6 notes · 2/3 crew active (3/crew ✓) · median review 2h ✓, 1 unreviewed >24h");
    expect(sent[0].text).toContain("- Quiet Co: no notes in the last 7 days (1 crew on the roster).");
    expect(sent[0].text).not.toContain("Leaving Co:");
    expect(sent[0].html).toContain("Pilot metrics, last 7 days");
  });
});
