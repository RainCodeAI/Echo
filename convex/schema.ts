import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/**
 * Echo database schema.
 *
 * Multi-tenant from day one: every operational record carries a `companyId`
 * so a workspace's data stays isolated. Indexes match the access patterns the
 * app actually uses (by company, by status, by crew, by lead/job, by upload id).
 *
 * String unions below mirror `types/index.ts`. Keep them in sync.
 */

// --- Reusable validators -----------------------------------------------------

/** Primary trade — shared vocabulary with SiteAssist where practical. */
export const serviceTypeValidator = v.union(
  v.literal("landscaping"),
  v.literal("roofing"),
  v.literal("hvac"),
  v.literal("plumbing"),
  v.literal("electrical"),
  v.literal("painting"),
  v.literal("fence_deck"),
  v.literal("concrete"),
  v.literal("pressure_washing"),
  v.literal("security_camera"),
  v.literal("general_contracting"),
  v.literal("other"),
);

export const userRoleValidator = v.union(
  v.literal("owner"),
  v.literal("member"),
);

export const leadStatusValidator = v.union(
  v.literal("new"),
  v.literal("contacted"),
  v.literal("estimate_sent"),
  v.literal("scheduled"),
  v.literal("completed"),
  v.literal("archived"),
);

export const leadUrgencyValidator = v.union(
  v.literal("low"),
  v.literal("medium"),
  v.literal("high"),
  v.literal("emergency"),
);

export const jobStatusValidator = v.union(
  v.literal("scheduled"),
  v.literal("in_progress"),
  v.literal("completed"),
  v.literal("cancelled"),
);

/**
 * Lifecycle of a voice note as an operational object (owner review path).
 * Independent of AI processing state (`aiStatus`).
 */
export const voiceNoteStatusValidator = v.union(
  v.literal("processing"),
  v.literal("ready"),
  v.literal("reviewed"),
  v.literal("archived"),
  v.literal("failed"),
);

/** AI enrichment lifecycle — note content is already durable when pending. */
export const voiceNoteAiStatusValidator = v.union(
  v.literal("pending"),
  v.literal("processing"),
  v.literal("completed"),
  v.literal("failed"),
);

export const urgencyValidator = leadUrgencyValidator;

export const actionItemPriorityValidator = v.union(
  v.literal("low"),
  v.literal("medium"),
  v.literal("high"),
);

/** Where the transcript text primarily came from. */
export const transcriptSourceValidator = v.union(
  v.literal("client"),
  v.literal("whisper"),
  v.literal("merged"),
  v.literal("manual"),
);

/** One line on the AI-extracted materials list. */
export const materialLineValidator = v.object({
  name: v.string(),
  quantity: v.optional(v.string()),
  unit: v.optional(v.string()),
  notes: v.optional(v.string()),
});

/** One AI-extracted or owner-edited action item. */
/** Who an action item is assigned to: a crew member (PIN) or an office user. */
export const assigneeValidator = v.object({
  kind: v.union(v.literal("member"), v.literal("user")),
  id: v.string(),
});

export const actionItemValidator = v.object({
  title: v.string(),
  /** Free-text "who" from the AI ("Luis", "office"). */
  assigneeHint: v.optional(v.string()),
  /** Resolved assignee (auto-matched from the hint, or set by the owner). */
  assignee: v.optional(assigneeValidator),
  dueHint: v.optional(v.string()),
  priority: v.optional(actionItemPriorityValidator),
  completed: v.optional(v.boolean()),
  /** When it was ticked done (for "completed recently"). */
  completedAt: v.optional(v.number()),
});

/**
 * A suggested change for a linked job (proposal only until owner applies it).
 * `field` is an open string so the model can name job fields without a schema
 * change for every new suggestion type.
 */
export const suggestedJobUpdateValidator = v.object({
  field: v.string(),
  value: v.string(),
  rationale: v.optional(v.string()),
  /** Set when an office user applied it to the linked job (see convex/jobUpdates.ts). */
  appliedAt: v.optional(v.number()),
  appliedBy: v.optional(v.id("users")),
  appliedJobId: v.optional(v.id("jobs")),
  /** JSON of the job field before / after applying — undo needs both. */
  previous: v.optional(v.string()),
  applied: v.optional(v.string()),
  dismissedAt: v.optional(v.number()),
});

// --- Schema ------------------------------------------------------------------

export default defineSchema({
  /** A trades business / workspace. The tenant boundary. */
  companies: defineTable({
    name: v.string(),
    primaryTrade: v.optional(serviceTypeValidator),
    phone: v.optional(v.string()),
    email: v.optional(v.string()),
    timezone: v.optional(v.string()),
    /** Where urgent-note alerts are emailed (falls back to the owner's email). */
    notificationEmail: v.optional(v.string()),
    /** Mobile number (E.164) for urgent-note SMS alerts. */
    alertPhone: v.optional(v.string()),
    /** Master switch for urgent alerts. Opt-in: off until the owner enables it. */
    notificationsEnabled: v.optional(v.boolean()),
    /** Daily digest email (opt-in), sent at `digestHour` in `timezone`. */
    digestEnabled: v.optional(v.boolean()),
    digestHour: v.optional(v.number()),
    /** Local date ("YYYY-MM-DD") of the last digest claimed: one per day. */
    lastDigestDateKey: v.optional(v.string()),
    lastDigestAt: v.optional(v.number()),
    /** "sent" | "quiet" | "failed: …" | "not_configured" | "no_recipient" */
    lastDigestStatus: v.optional(v.string()),
    /** Terms of Service + Privacy Policy acceptance (see convex/lib/privacy.ts). */
    termsVersion: v.optional(v.string()),
    termsAcceptedAt: v.optional(v.number()),
    termsAcceptedBy: v.optional(v.id("users")),
    /** Crew PIN length (4 default, or 6). Members with a shorter PIN can't sign in until reset. */
    pinLength: v.optional(v.number()),
    /** Getting-started checklist: crew link shared / poster printed; checklist hidden. */
    onboardingSharedAt: v.optional(v.number()),
    onboardingDismissedAt: v.optional(v.number()),
    /**
     * Monthly AI budget in USD for this company (ops-only override of
     * AI_MONTHLY_BUDGET_USD; 0 pauses AI for this company).
     */
    aiMonthlyBudgetUsd: v.optional(v.number()),
    /**
     * Set when the owner deletes the workspace. Access stops at once; the data
     * is removed in batches from `deletionScheduledFor` (a grace period during
     * which the owner can cancel). Rows without `deletionScheduledFor` were
     * requested before the grace period existed and purge straight away.
     */
    deletionRequestedAt: v.optional(v.number()),
    deletionRequestedBy: v.optional(v.id("users")),
    deletionScheduledFor: v.optional(v.number()),
    deletionJobId: v.optional(v.id("_scheduled_functions")),
    /** Set by the first purge batch; cancelling is impossible after this. */
    deletionStartedAt: v.optional(v.number()),
    /** Alert/digest settings before deletion, restored if it's cancelled. */
    deletionRestore: v.optional(
      v.object({ notificationsEnabled: v.optional(v.boolean()), digestEnabled: v.optional(v.boolean()) }),
    ),
    createdAt: v.number(),
    updatedAt: v.optional(v.number()),
  }).index("by_digest_enabled", ["digestEnabled"]),

  /** A person who signs in with Clerk (owners / office). Linked via `clerkUserId`. */
  users: defineTable({
    clerkUserId: v.string(),
    companyId: v.id("companies"),
    name: v.string(),
    email: v.string(),
    role: userRoleValidator,
    /** Optional display label for crew filters (e.g. "Crew A", "Foreman"). */
    crewLabel: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_clerk_id", ["clerkUserId"])
    .index("by_company", ["companyId"]),

  /**
   * Field workers — no Clerk account. Authenticate on `/entry/[companyId]` with
   * a 4-digit PIN (Relay-style). PIN is stored as a hash, never plaintext.
   */
  teamMembers: defineTable({
    companyId: v.id("companies"),
    name: v.string(),
    role: v.optional(v.string()),
    /** SHA-256 hex of `${companyId}:${pin}` (see `convex/lib/pin.ts`). */
    pinHash: v.string(),
    /** Digits in this member's PIN (absent = 4). */
    pinLength: v.optional(v.number()),
    /** When the PIN was last reset: field sessions issued before this are refused. */
    pinChangedAt: v.optional(v.number()),
    isActive: v.boolean(),
    /** Recording notice acknowledged on the field page (version + when). */
    noticeVersion: v.optional(v.string()),
    noticeAcceptedAt: v.optional(v.number()),
    /** Language the recording notice was shown in when accepted. */
    noticeLanguage: v.optional(v.union(v.literal("en"), v.literal("es"))),
    createdAt: v.number(),
    updatedAt: v.optional(v.number()),
  })
    .index("by_company", ["companyId"])
    .index("by_company_and_active", ["companyId", "isActive"]),

  /**
   * Lightweight lead — link target for field notes and future SiteAssist sync.
   * Not a full CRM surface in Echo MVP.
   */
  leads: defineTable({
    companyId: v.id("companies"),
    customerName: v.string(),
    phone: v.optional(v.string()),
    email: v.optional(v.string()),
    address: v.optional(v.string()),
    serviceType: serviceTypeValidator,
    description: v.string(),
    status: leadStatusValidator,
    urgency: leadUrgencyValidator,
    createdBy: v.id("users"),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_company", ["companyId"])
    .index("by_company_and_status", ["companyId", "status"])
    .index("by_company_and_created", ["companyId", "createdAt"])
    .searchIndex("search_customer", {
      searchField: "customerName",
      filterFields: ["companyId", "status"],
    }),

  /**
   * Lightweight job — scheduled/active work a note can attach to.
   * `leadId` optional when the job did not originate from a lead in Echo.
   */
  jobs: defineTable({
    companyId: v.id("companies"),
    leadId: v.optional(v.id("leads")),
    title: v.string(),
    status: jobStatusValidator,
    scheduledFor: v.optional(v.number()),
    address: v.optional(v.string()),
    notes: v.optional(v.string()),
    createdBy: v.id("users"),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_company", ["companyId"])
    .index("by_company_and_status", ["companyId", "status"])
    .index("by_company_and_created", ["companyId", "createdAt"])
    .index("by_lead", ["leadId"])
    .searchIndex("search_title", {
      searchField: "title",
      filterFields: ["companyId", "status"],
    }),

  /**
   * Core field capture object: raw voice/transcript + AI structured fields.
   *
   * Persistence order: raw capture is always written first (`aiStatus: pending`).
   * AI enrichment is best-effort and never the sole home of the memo.
   */
  voiceNotes: defineTable({
    companyId: v.id("companies"),
    /**
     * Who captured the note. Field workers set `teamMemberId` (PIN entry).
     * Owners/office may set `recordedBy` when capturing from the dashboard.
     * At least one should be present.
     */
    recordedBy: v.optional(v.id("users")),
    teamMemberId: v.optional(v.id("teamMembers")),

    /** Optional links — set at capture or during owner review. */
    leadId: v.optional(v.id("leads")),
    jobId: v.optional(v.id("jobs")),

    /** Operational lifecycle (review path). */
    status: voiceNoteStatusValidator,

    // --- Raw capture -------------------------------------------------------
    /**
     * Best available transcript. May be empty briefly if only audio was sent
     * and server transcription has not completed yet.
     */
    rawTranscript: v.string(),
    transcriptSource: v.optional(transcriptSourceValidator),
    /**
     * What the phone's live speech recognition produced (plus any typed
     * edits by the worker). Kept separately once server transcription
     * replaces `rawTranscript`, so typed corrections are never lost.
     */
    deviceTranscript: v.optional(v.string()),
    /** Convex file storage id for the audio blob. */
    audioStorageId: v.optional(v.id("_storage")),
    audioMimeType: v.optional(v.string()),
    audioDurationMs: v.optional(v.number()),
    /**
     * Client-generated idempotency key for offline retries / double-submit.
     * Unique enough within a company; lookups use `by_client_upload_id`.
     */
    clientUploadId: v.optional(v.string()),
    /** Example note created from the getting-started checklist (not real field data). */
    isSample: v.optional(v.boolean()),
    /** Worker tapped "urgent" at capture time (before AI). */
    workerFlaggedUrgent: v.optional(v.boolean()),
    /** Optional free-text crew tag if not using user.crewLabel alone. */
    crewTag: v.optional(v.string()),
    /** When the recording finished on device (may differ from createdAt). */
    recordedAt: v.number(),

    // --- AI structured output (nullable until completed) -------------------
    aiStatus: voiceNoteAiStatusValidator,
    aiTitle: v.optional(v.string()),
    aiSummary: v.optional(v.string()),
    materials: v.optional(v.array(materialLineValidator)),
    actionItems: v.optional(v.array(actionItemValidator)),
    urgency: v.optional(urgencyValidator),
    siteAddress: v.optional(v.string()),
    timelineNotes: v.optional(v.string()),
    suggestedJobUpdates: v.optional(v.array(suggestedJobUpdateValidator)),
    tags: v.optional(v.array(v.string())),
    aiConfidence: v.optional(v.number()),
    aiProcessedAt: v.optional(v.number()),
    aiGenerationAttempts: v.optional(v.number()),
    /** When the current AI run was queued/started — used to detect stuck runs. */
    aiStartedAt: v.optional(v.number()),
    aiErrorMessage: v.optional(v.string()),

    /** Set once when this note's urgent alert was claimed (one alert per note). */
    urgentAlertAt: v.optional(v.number()),

    // --- Owner review ------------------------------------------------------
    ownerNote: v.optional(v.string()),
    /**
     * AI fields the owner corrected by hand. AI re-runs never overwrite these
     * (see convex/lib/noteEdits.ts). Values: OWNER_EDITABLE_FIELDS.
     */
    ownerEditedFields: v.optional(
      v.array(
        v.union(
          v.literal("title"),
          v.literal("summary"),
          v.literal("materials"),
          v.literal("actionItems"),
          v.literal("urgency"),
          v.literal("siteAddress"),
          v.literal("timelineNotes"),
          v.literal("tags"),
        ),
      ),
    ),
    reviewedBy: v.optional(v.id("users")),
    reviewedAt: v.optional(v.number()),

    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_company", ["companyId"])
    .index("by_company_and_created", ["companyId", "createdAt"])
    .index("by_company_and_status", ["companyId", "status"])
    .index("by_company_and_ai_status", ["companyId", "aiStatus"])
    .index("by_company_and_recorded_by", ["companyId", "recordedBy"])
    .index("by_company_and_team_member", ["companyId", "teamMemberId"])
    .index("by_company_and_recorded_at", ["companyId", "recordedAt"])
    .index("by_lead", ["leadId"])
    .index("by_job", ["jobId"])
    .index("by_client_upload_id", ["companyId", "clientUploadId"])
    // Reference lookup for the orphaned-upload cleanup (convex/storageCleanup.ts).
    .index("by_audio_storage", ["audioStorageId"])
    .searchIndex("search_transcript", {
      searchField: "rawTranscript",
      filterFields: ["companyId", "status"],
    })
    .searchIndex("search_summary", {
      searchField: "aiSummary",
      filterFields: ["companyId", "status"],
    })
    .searchIndex("search_ai_title", {
      searchField: "aiTitle",
      filterFields: ["companyId", "status"],
    }),

  /**
   * Pending/settled invites for office (Clerk) users to join an existing
   * company. A brand-new Clerk user whose verified email matches a `pending`
   * invite is provisioned into that company as `member` (see `users.store`)
   * instead of getting a fresh personal workspace.
   */
  invites: defineTable({
    companyId: v.id("companies"),
    /** Normalized (lowercased/trimmed) email — matches on sign-in. */
    email: v.string(),
    role: userRoleValidator,
    status: v.union(
      v.literal("pending"),
      v.literal("accepted"),
      v.literal("revoked"),
    ),
    invitedBy: v.id("users"),
    createdAt: v.number(),
    acceptedAt: v.optional(v.number()),
    acceptedByUserId: v.optional(v.id("users")),
  })
    .index("by_company", ["companyId"])
    .index("by_email_and_status", ["email", "status"]),

  /**
   * Server-side PIN brute-force throttle for public `/entry/[companyId]`.
   * One row per company; the client lockout is bypassable so this is the
   * authoritative limit. Tradeoff: a determined attacker can throttle a whole
   * company's crew (DoS) — acceptable for MVP; per-IP limiting is future work.
   */
  pinAttempts: defineTable({
    companyId: v.id("companies"),
    /** Failed attempts in the current rolling window. */
    failedCount: v.number(),
    /** Start of the current counting window. */
    windowStartedAt: v.number(),
    /** When set and in the future, verifyPin is locked out. */
    lockedUntil: v.optional(v.number()),
    /** Lockouts since the last successful PIN — drives escalating lock length. */
    consecutiveLockouts: v.optional(v.number()),
    updatedAt: v.number(),
  }).index("by_company", ["companyId"]),

  /**
   * Photos attached to a voice note (binaries in Convex file storage).
   *
   * NOTE: every table that references `_storage` must be checked by the
   * orphaned-upload cleanup (convex/storageCleanup.ts), or its files will be
   * deleted after 24h. Today: voiceNotes.audioStorageId, voiceNotePhotos.storageId.
   */
  voiceNotePhotos: defineTable({
    companyId: v.id("companies"),
    voiceNoteId: v.id("voiceNotes"),
    storageId: v.id("_storage"),
    mimeType: v.optional(v.string()),
    caption: v.optional(v.string()),
    /** Client sort order within the note. */
    sortOrder: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_note", ["voiceNoteId"])
    .index("by_company", ["companyId"])
    // Reference lookup for the orphaned-upload cleanup (convex/storageCleanup.ts).
    .index("by_storage", ["storageId"]),

  /**
   * Delivery log for urgent-note alerts (one row per channel per attempt).
   * Recipients are stored masked. `noteId` is absent for settings test alerts.
   */
  /**
   * A materials order the office marked as placed for a job (see
   * convex/lib/orderList.ts). `covers` lists the note material lines it
   * included, so they drop off the job's "to order" list.
   */
  materialOrders: defineTable({
    companyId: v.id("companies"),
    jobId: v.id("jobs"),
    /** Snapshot of what was ordered, for the order history. */
    lines: v.array(v.object({ key: v.string(), name: v.string(), quantity: v.string() })),
    /** sourceKey()s: `${noteId}#${lineKey}`. */
    covers: v.array(v.string()),
    createdBy: v.id("users"),
    createdAt: v.number(),
  }).index("by_company_and_job", ["companyId", "jobId"]),

  /**
   * AI-drafted progress update for a job's customer (see
   * convex/lib/customerUpdate.ts). The owner edits and sends it from their
   * own phone/email; Echo only records that it was sent.
   */
  customerUpdates: defineTable({
    companyId: v.id("companies"),
    jobId: v.id("jobs"),
    /** The note the owner started from. */
    noteId: v.id("voiceNotes"),
    /** Every note the draft was written from. */
    sourceNoteIds: v.array(v.id("voiceNotes")),
    status: v.union(
      v.literal("generating"),
      v.literal("draft"),
      v.literal("failed"),
      v.literal("sent"),
      v.literal("discarded"),
    ),
    text: v.optional(v.string()),
    emailSubject: v.optional(v.string()),
    emailBody: v.optional(v.string()),
    error: v.optional(v.string()),
    sentVia: v.optional(v.union(v.literal("text"), v.literal("email"), v.literal("other"))),
    sentAt: v.optional(v.number()),
    sentBy: v.optional(v.id("users")),
    createdBy: v.id("users"),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_company_and_job", ["companyId", "jobId"])
    .index("by_company_and_created", ["companyId", "createdAt"]),

  /** Estimated AI spend per company per UTC month (see convex/lib/aiUsage.ts). */
  aiUsage: defineTable({
    companyId: v.id("companies"),
    /** "YYYY-MM" (UTC). */
    month: v.string(),
    costMicros: v.number(),
    transcribeCalls: v.number(),
    structureCalls: v.number(),
    customerUpdateCalls: v.number(),
    audioSeconds: v.number(),
    inputTokens: v.number(),
    outputTokens: v.number(),
    /** Notes whose AI was skipped because the budget was used up. */
    skippedNotes: v.number(),
    updatedAt: v.number(),
  }).index("by_company_and_month", ["companyId", "month"]),

  alerts: defineTable({
    companyId: v.id("companies"),
    noteId: v.optional(v.id("voiceNotes")),
    channel: v.union(v.literal("email"), v.literal("sms")),
    recipient: v.string(),
    status: v.union(
      v.literal("sent"),
      v.literal("failed"),
      v.literal("not_configured"),
      v.literal("skipped"),
    ),
    detail: v.optional(v.string()),
    providerId: v.optional(v.string()),
    isTest: v.optional(v.boolean()),
    createdAt: v.number(),
  })
    .index("by_company_and_created", ["companyId", "createdAt"])
    .index("by_note", ["noteId"]),

  /**
   * Field upload-URL rate limit, one row per crew member (rolling window).
   * Stops a leaked or scripted field session from minting unlimited uploads.
   */
  fieldUploadQuota: defineTable({
    teamMemberId: v.id("teamMembers"),
    windowStartedAt: v.number(),
    count: v.number(),
  }).index("by_member", ["teamMemberId"]),
});
