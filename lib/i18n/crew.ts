"use client";

/**
 * Crew-page text in English and Spanish. Owner screens stay English.
 *
 * `es` must have every key `en` has (the type enforces it). Spanish uses the
 * formal "usted" throughout: it's a workplace app and the recording notice is
 * a consent notice. Have a native speaker review changes.
 */

import { createContext, createElement, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type CrewLang = "en" | "es";
export const CREW_LANGS: { code: CrewLang; label: string }[] = [
  { code: "en", label: "English" },
  { code: "es", label: "Español" },
];

const en = {
  // Page / PIN
  companyNotFoundTitle: "Company not found",
  companyNotFoundBody:
    "This field entry link is invalid or the workspace was removed. Ask your owner for a fresh link from the Echo dashboard (Crew).",
  enterPin: (n: number) => `Enter your ${n}-digit crew PIN to record a field note.`,
  lockedFor: (s: number) => `Locked for ${s}s after failed attempts.`,
  checkingPin: "Checking PIN…",
  continue: "Continue",
  tooManyWait: "Too many attempts. Wait before trying again.",
  tooManyWaitMinute: "Too many attempts. Wait 1 minute, then try again.",
  incorrectPin: "Incorrect PIN — try again.",
  somethingWrong: "Something went wrong. Please try again.",
  clear: "Clear",
  backspace: "Backspace",
  pinProgress: (n: number, of: number) => `PIN length ${n} of ${of}`,
  language: "Language",

  // Recording notice
  noticeTitle: (first: string) => `Before your first note, ${first}`,
  noticeUnderstand: "I understand",
  noticeSaveFailed: "Couldn't save that. Check your signal and try again.",
  notYouSwitch: (name: string) => `Not ${name}? Switch user`,

  // Recorder
  hi: (name: string) => `Hi, ${name}`,
  recordIntro: "Record a voice note from the job site.",
  startRecording: "Start recording",
  stopRecording: "Stop recording",
  record: "Record",
  reRecord: "Re-record",
  listening: "Listening… tap to stop",
  reviewBelow: "Review below, then submit",
  tapGreen: "Tap the green button and speak",
  restoredDraft: "Restored your unsent recording. Review it, then submit.",
  cutOff:
    "This recording was cut off when the phone closed the page. What was saved is below: submit it, then record another for the rest.",
  transcript: "Transcript",
  liveSpeechUnavailable: "Live speech unavailable — type or rely on audio",
  transcriptPlaceholder: "What you say will appear here…",
  audioAttached: (kb: number) => `Audio attached (${kb} KB`,
  photos: "Photos",
  addPhoto: "Add",
  attachedPhoto: (i: number) => `Attached photo ${i}`,
  removePhoto: (i: number) => `Remove photo ${i}`,
  photoTooLarge: (mb: number) => `A photo is too large (max ${mb} MB).`,
  maxPhotos: (n: number) => `You can attach at most ${n} photos.`,
  flagUrgent: "Flag as urgent",
  flagUrgentHelp: "Surfaces this note for the owner right away.",
  submitNote: "Submit note",
  saving: "Saving…",
  noAudio: "No audio was captured. Check nothing else is using the microphone, then record again.",
  recordOrType: "Record something or type a short note before submitting.",
  recordingTooLarge: (mb: number) => `Recording is too large (max ${mb} MB). Re-record a shorter memo.`,
  couldntSaveOnPhone: "Couldn't save the note on this phone. Your draft is still here — try again.",
  selectedJob: "Selected job",

  // Done screen
  doneFailed: "Couldn't send this note",
  doneSent: (name: string) => `Sent, ${name}`,
  doneSaved: "Saved on this phone",
  doneSentBody: (company: string) => `Your field note is on ${company}'s dashboard. AI structuring will enrich it next.`,
  doneSavedBody:
    "It will send to the office automatically when you have signal — even if you close this page and come back later.",
  jobLabel: (title: string) => `Job: ${title}`,
  recordAnother: "Record another",
  switchUser: "Switch user",

  // Job picker
  whichJob: "Which job?",
  noJob: "No job / not sure",
  today: "Today",
  otherJobs: "Other open jobs",
  jobsCached: "Showing the job list saved on this phone (offline).",

  // Queue
  queueCount: (n: number) => `${n} ${n === 1 ? "note" : "notes"} saved on this phone, not sent yet`,
  queueWaitingPin: (name: string) => `Waiting for ${name} to enter their PIN (Switch user → PIN)`,
  queueRejected: "The server rejected this note.",
  queueSending: "Sending…",
  queueNoSignal: "No signal — will send automatically",
  queueWaiting: "Waiting to send",
  sendNow: "Send now",
  discard: "Discard this note",
  discardConfirm: "Discard this note? It hasn't reached the office and can't be recovered.",
  notSavedOnPhone:
    "This browser can't store notes offline (private browsing?). Keep this page open until your notes finish sending.",
};

export type CrewText = typeof en;

const es: CrewText = {
  companyNotFoundTitle: "No se encontró la empresa",
  companyNotFoundBody:
    "Este enlace no es válido o se eliminó el espacio de trabajo. Pida a la oficina un enlace nuevo desde el panel de Echo (Equipo).",
  enterPin: (n) => `Ingrese su PIN de ${n} dígitos para grabar una nota de campo.`,
  lockedFor: (s) => `Bloqueado por ${s} s después de varios intentos fallidos.`,
  checkingPin: "Verificando el PIN…",
  continue: "Continuar",
  tooManyWait: "Demasiados intentos. Espere antes de volver a intentarlo.",
  tooManyWaitMinute: "Demasiados intentos. Espere 1 minuto y vuelva a intentarlo.",
  incorrectPin: "PIN incorrecto. Inténtelo de nuevo.",
  somethingWrong: "Algo salió mal. Inténtelo de nuevo.",
  clear: "Borrar",
  backspace: "Borrar el último dígito",
  pinProgress: (n, of) => `PIN: ${n} de ${of} dígitos`,
  language: "Idioma",

  noticeTitle: (first) => `Antes de su primera nota, ${first}`,
  noticeUnderstand: "Entiendo",
  noticeSaveFailed: "No se pudo guardar. Revise la señal e inténtelo de nuevo.",
  notYouSwitch: (name) => `¿No es ${name}? Cambiar de usuario`,

  hi: (name) => `Hola, ${name}`,
  recordIntro: "Grabe una nota de voz desde la obra.",
  startRecording: "Empezar a grabar",
  stopRecording: "Detener la grabación",
  record: "Grabar",
  reRecord: "Volver a grabar",
  listening: "Escuchando… toque para detener",
  reviewBelow: "Revise abajo y luego envíe",
  tapGreen: "Toque el botón verde y hable",
  restoredDraft: "Se recuperó su grabación sin enviar. Revísela y luego envíela.",
  cutOff:
    "Esta grabación se cortó cuando el teléfono cerró la página. Lo que se guardó está abajo: envíelo y luego grabe otra nota con el resto.",
  transcript: "Transcripción",
  liveSpeechUnavailable: "No hay transcripción en vivo: escriba o use el audio",
  transcriptPlaceholder: "Lo que diga aparecerá aquí…",
  audioAttached: (kb) => `Audio adjunto (${kb} KB`,
  photos: "Fotos",
  addPhoto: "Agregar",
  attachedPhoto: (i) => `Foto adjunta ${i}`,
  removePhoto: (i) => `Quitar la foto ${i}`,
  photoTooLarge: (mb) => `Una foto es demasiado grande (máx. ${mb} MB).`,
  maxPhotos: (n) => `Puede adjuntar como máximo ${n} fotos.`,
  flagUrgent: "Marcar como urgente",
  flagUrgentHelp: "Avisa al dueño de inmediato.",
  submitNote: "Enviar nota",
  saving: "Guardando…",
  noAudio: "No se grabó audio. Revise que ninguna otra app esté usando el micrófono y vuelva a grabar.",
  recordOrType: "Grabe algo o escriba una nota corta antes de enviar.",
  recordingTooLarge: (mb) => `La grabación es demasiado grande (máx. ${mb} MB). Grabe una nota más corta.`,
  couldntSaveOnPhone: "No se pudo guardar la nota en este teléfono. Su borrador sigue aquí: inténtelo de nuevo.",
  selectedJob: "Trabajo seleccionado",

  doneFailed: "No se pudo enviar esta nota",
  doneSent: (name) => `Enviada, ${name}`,
  doneSaved: "Guardada en este teléfono",
  doneSentBody: (company) => `Su nota de campo ya está en el panel de ${company}. Enseguida la IA la va a organizar.`,
  doneSavedBody:
    "Se enviará a la oficina automáticamente cuando tenga señal, aunque cierre esta página y vuelva más tarde.",
  jobLabel: (title) => `Trabajo: ${title}`,
  recordAnother: "Grabar otra",
  switchUser: "Cambiar de usuario",

  whichJob: "¿Qué trabajo?",
  noJob: "Ningún trabajo / no estoy seguro",
  today: "Hoy",
  otherJobs: "Otros trabajos abiertos",
  jobsCached: "Mostrando la lista de trabajos guardada en este teléfono (sin conexión).",

  queueCount: (n) => (n === 1 ? "1 nota guardada en este teléfono, sin enviar" : `${n} notas guardadas en este teléfono, sin enviar`),
  queueWaitingPin: (name) => `Esperando a que ${name} ingrese su PIN (Cambiar de usuario → PIN)`,
  queueRejected: "El servidor rechazó esta nota.",
  queueSending: "Enviando…",
  queueNoSignal: "Sin señal: se enviará automáticamente",
  queueWaiting: "Esperando para enviar",
  sendNow: "Enviar ahora",
  discard: "Descartar esta nota",
  discardConfirm: "¿Descartar esta nota? No ha llegado a la oficina y no se puede recuperar.",
  notSavedOnPhone:
    "Este navegador no puede guardar notas sin conexión (¿navegación privada?). Deje esta página abierta hasta que se envíen sus notas.",
};

export const CREW_TEXT: Record<CrewLang, CrewText> = { en, es };

/**
 * Messages that come from the server (or the offline queue) in English,
 * shown in the crew's language. Unknown messages pass through unchanged.
 */
const SERVER_ES: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^Incorrect PIN\.?$/, () => "PIN incorrecto."],
  [/^Too many attempts\. Try again in (\d+)s\.$/, (m) => `Demasiados intentos. Inténtelo de nuevo en ${m[1]} s.`],
  [/^Company not found\.$/, () => "No se encontró la empresa."],
  [/^PIN must be (\d+) digits\.$/, (m) => `El PIN debe tener ${m[1]} dígitos.`],
  [/^Session expired or invalid\. Re-enter your PIN\.$/, () => "La sesión venció. Vuelva a ingresar su PIN."],
  [/^Crew member is inactive or not found\. Ask your owner\.$/, () => "Este miembro del equipo no está activo. Consulte con la oficina."],
  [
    /^Your PIN needs updating\./,
    () => "Su PIN necesita actualizarse. Pida su PIN nuevo a la oficina y vuelva a ingresarlo.",
  ],
  [/^Your PIN was changed\. Re-enter your PIN\.$/, () => "Su PIN cambió. Vuelva a ingresarlo."],
  [/^Record audio or add a short note before submitting\.$/, () => "Grabe audio o escriba una nota corta antes de enviar."],
  [/^Audio upload was not found\. Please re-record\.$/, () => "No se encontró el audio subido. Vuelva a grabar."],
  [/^A photo upload was not found\. Please re-attach\.$/, () => "No se encontró una foto subida. Vuelva a adjuntarla."],
  [/^Attach at most (\d+) photos\.$/, (m) => `Adjunte como máximo ${m[1]} fotos.`],
  [/^Recording is too large \(max (\d+) MB\)\./, (m) => `La grabación es demasiado grande (máx. ${m[1]} MB). Grabe una nota más corta.`],
  [/^A photo is too large \(max (\d+) MB\)\.$/, (m) => `Una foto es demasiado grande (máx. ${m[1]} MB).`],
  [
    /^Too many uploads from this crew login right now\. Try again in (\d+) min\.$/,
    (m) => `Demasiadas subidas desde este acceso. Inténtelo de nuevo en ${m[1]} min.`,
  ],
  [/^No connection — will retry automatically\.$/, () => "Sin conexión: se reintentará automáticamente."],
  [/^Waiting for (.+) to enter their PIN\.$/, (m) => `Esperando a que ${m[1]} ingrese su PIN.`],
  [/^The notice was updated\. Reload the page to read it\.$/, () => "El aviso cambió. Recargue la página para leerlo."],
];

export function translateServerMessage(message: string, lang: CrewLang): string {
  if (lang === "en") return message;
  const text = message.trim();
  for (const [re, fn] of SERVER_ES) {
    const m = text.match(re);
    if (m) return fn(m);
  }
  return message;
}

// --- Choosing and remembering the language ----------------------------------

const STORAGE_KEY = "echo-crew-lang";

/** The phone's saved choice, else Spanish if the phone is set to Spanish. */
export function detectCrewLang(): CrewLang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "en" || saved === "es") return saved;
  } catch {
    /* storage blocked */
  }
  const langs = typeof navigator !== "undefined" ? (navigator.languages ?? [navigator.language]) : [];
  return langs.some((l) => /^es\b/i.test(l ?? "")) ? "es" : "en";
}

type Ctx = { lang: CrewLang; setLang: (l: CrewLang) => void; t: CrewText };
const CrewLangContext = createContext<Ctx | null>(null);

export function CrewLangProvider({ children }: { children: ReactNode }) {
  // Only rendered client-side (after the company query), so reading storage
  // in the initializer is safe.
  const [lang, setLangState] = useState<CrewLang>(() => detectCrewLang());
  const setLang = useCallback((l: CrewLang) => {
    setLangState(l);
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {
      /* storage blocked: choice lasts for this page */
    }
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return createElement(CrewLangContext.Provider, { value: { lang, setLang, t: CREW_TEXT[lang] } }, children);
}

/** Current crew language and text. Falls back to English outside the provider. */
export function useCrewLang(): Ctx {
  return useContext(CrewLangContext) ?? { lang: "en", setLang: () => {}, t: en };
}
