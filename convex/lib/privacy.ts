/**
 * Privacy, consent and data-lifecycle constants (pure, shared by Convex and
 * the app). Bump a version when its text changes materially: owners re-accept
 * the terms, crews re-acknowledge the recording notice.
 */

export const TERMS_VERSION = "2026-11-15";
export const RECORDING_NOTICE_VERSION = "2026-11-15";

/** Languages the crew page (and so the recording notice) is offered in. */
export type NoticeLanguage = "en" | "es";

/**
 * What a crew member acknowledges before their first recording. The Spanish
 * text says the same thing (same version): change both together, and have a
 * native speaker and a lawyer review the Spanish.
 */
export function recordingNotice(companyName: string, lang: NoticeLanguage = "en"): string[] {
  if (lang === "es") {
    return [
      `${companyName} usa Echo para las notas de voz de la obra. Lo que usted graba (su voz, las fotos y los detalles del trabajo que mencione) se guarda para la oficina de ${companyName}.`,
      "Las grabaciones las transcribe y resume un servicio de inteligencia artificial (IA). La oficina puede escucharlas, editarlas y borrarlas.",
      "Grabe solo lo necesario para el trabajo. Antes de grabar a un cliente o a cualquier otra persona, pídale permiso primero: en algunos estados se requiere el permiso de todos.",
      "No grabe contraseñas, números de tarjetas ni datos personales de salud.",
    ];
  }
  return [
    `${companyName} uses Echo for job-site voice notes. What you record (your voice, any photos, and the job details you mention) is saved for ${companyName}'s office.`,
    "Recordings are transcribed and summarized by an AI service. The office can play them back, edit them, and delete them.",
    "Only record what's needed for the job. Before you record a customer or anyone else, ask them first: some states require everyone's permission.",
    "Don't record passwords, card numbers, or personal health details.",
  ];
}

/**
 * Tables holding a workspace's data, in deletion order. Field access goes
 * first (crew can't add anything mid-deletion); users and the company last.
 */
export const DELETION_ORDER = [
  "teamMembers",
  "invites",
  "pinAttempts",
  "voiceNotePhotos",
  "alerts",
  "customerUpdates",
  "materialOrders",
  "voiceNotes",
  "aiUsage",
  "jobs",
  "leads",
  "users",
] as const;
export type DeletionTable = (typeof DELETION_ORDER)[number];

/** Days between "Delete workspace" and the data actually being removed. */
export const DELETION_GRACE_DAYS = 7;
export const DELETION_GRACE_MS = DELETION_GRACE_DAYS * 24 * 60 * 60 * 1000;

/** The exact phrase an owner types to confirm deleting the workspace. */
export function deletionConfirmationMatches(typed: string, companyName: string): boolean {
  const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
  return norm(typed) !== "" && norm(typed) === norm(companyName);
}
