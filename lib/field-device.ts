/**
 * Real-phone helpers for the crew page: mic error messages people can act
 * on, in-app browser detection, the screen wake lock, and the phone check.
 * Pure where possible (tested in tests/field-device.test.ts).
 */

import type { CrewLang } from "@/lib/i18n/crew";

/** Apps whose built-in browser often can't use the microphone. */
const IN_APP: [RegExp, string][] = [
  [/FBAN|FBAV|FB_IAB/, "Facebook"],
  [/Instagram/, "Instagram"],
  [/Messenger/i, "Messenger"],
  [/WhatsApp/i, "WhatsApp"],
  [/Snapchat/i, "Snapchat"],
  [/LinkedInApp/i, "LinkedIn"],
  [/\bLine\//, "LINE"],
  [/TikTok|BytedanceWebview|musical_ly/i, "TikTok"],
  [/GSA\//, "the Google app"],
];

/** Name of the app whose built-in browser this is, or null. */
export function inAppBrowser(ua: string): string | null {
  for (const [re, name] of IN_APP) if (re.test(ua)) return name;
  return null;
}

export function isIos(ua: string): boolean {
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && /Mobile/.test(ua));
}

export function isAndroid(ua: string): boolean {
  return /Android/.test(ua);
}

/** What to open the link in, said the way crews would recognise it. */
export function preferredBrowser(ua: string, lang: CrewLang = "en"): string {
  return isIos(ua) ? "Safari" : isAndroid(ua) ? "Chrome" : lang === "es" ? "el navegador del teléfono" : "your phone's browser";
}

/**
 * Turn a getUserMedia / MediaRecorder failure into a message that says what
 * to do on this phone.
 */
export function micErrorMessage(err: unknown, ua: string, secure = true, lang: CrewLang = "en"): string {
  const name = err && typeof err === "object" && "name" in err ? String((err as { name: unknown }).name) : "";
  const app = inAppBrowser(ua);
  const browser = preferredBrowser(ua, lang);
  const es = lang === "es";
  if (!secure) {
    return es
      ? "Para grabar se necesita un enlace seguro (https://). Pida el enlace del equipo a la oficina."
      : "Recording needs a secure (https://) link. Ask the office for the crew link.";
  }
  if (app) {
    return es
      ? `El navegador integrado de ${app} no puede usar el micrófono. Abra esta página en ${browser}: toque ••• o el botón de compartir y luego "Abrir en ${browser}".`
      : `${app}'s built-in browser can't use the microphone. Open this page in ${browser}: tap ••• or the share button, then "Open in ${browser}".`;
  }
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
      if (isIos(ua)) {
        return es
          ? "El micrófono está bloqueado. Toque \"aA\" en la barra de direcciones → Configuración del sitio web → Micrófono → Permitir, y vuelva a intentarlo. Si no aparece: Configuración → Safari → Micrófono → Permitir."
          : "Microphone is blocked. Tap \"aA\" in the address bar → Website Settings → Microphone → Allow, then try again. If that's not there: Settings → Safari → Microphone → Allow.";
      }
      if (isAndroid(ua)) {
        return es
          ? "El micrófono está bloqueado. Toque el icono a la izquierda de la dirección → Permisos → Micrófono → Permitir, y vuelva a intentarlo."
          : "Microphone is blocked. Tap the icon left of the address bar → Permissions → Microphone → Allow, then try again.";
      }
      return es
        ? "El micrófono está bloqueado. Permítalo para este sitio en la configuración del navegador y vuelva a intentarlo."
        : "Microphone is blocked. Allow it for this site in the browser's settings, then try again.";
    case "NotFoundError":
    case "OverconstrainedError":
      return es
        ? "No se encontró un micrófono. Si hay audífonos o un carro conectados por Bluetooth, desconéctelos y vuelva a intentarlo."
        : "No microphone found. If headphones or a car is connected over Bluetooth, disconnect and try again.";
    case "NotReadableError":
    case "AbortError":
      return es
        ? "El micrófono está ocupado. Cierre otras apps que lo estén usando (llamadas, notas de voz, cámara) y vuelva a intentarlo."
        : "The microphone is busy. Close other apps using it (calls, voice memos, camera) and try again.";
    case "NotSupportedError":
    case "TypeError":
      return es
        ? `Este navegador no puede grabar audio. Abra el enlace en ${browser} o escriba la nota.`
        : `This browser can't record audio. Open the link in ${browser}, or type the note instead.`;
    default:
      return es
        ? "No se pudo encender el micrófono. Vuelva a intentarlo o escriba la nota."
        : "Couldn't start the microphone. Try again, or type the note instead.";
  }
}

/** Why a recording ended early, in the crew's words. */
export type InterruptReason = "hidden" | "ended" | "error" | "max";

export function interruptMessage(reason: InterruptReason, lang: CrewLang = "en"): string {
  if (lang === "es") {
    const rest = "Lo grabado se conserva abajo: envíelo y luego grabe otra nota con el resto.";
    switch (reason) {
      case "hidden":
        return `La grabación se detuvo porque se bloqueó la pantalla o cambió de app. ${rest}`;
      case "ended":
        return `La grabación se detuvo: una llamada u otra app tomó el micrófono. ${rest}`;
      case "error":
        return `La grabación se detuvo por un error del micrófono. ${rest}`;
      case "max":
        return "Las grabaciones se detienen a los 10 minutos. Envíe esta y grabe otra para agregar más.";
    }
  }
  switch (reason) {
    case "hidden":
      return "Recording stopped because the screen locked or you switched apps. What was recorded is kept below: submit it, then record another for the rest.";
    case "ended":
      return "Recording stopped: a call or another app took the microphone. What was recorded is kept below: submit it, then record another for the rest.";
    case "error":
      return "Recording stopped because of a microphone error. What was recorded is kept below: submit it, then record another for the rest.";
    case "max":
      return "Recordings stop at 10 minutes. Submit this one and record another to add more.";
  }
}

/** Minimal Screen Wake Lock wrapper: keeps the screen on while recording. */
type WakeLockSentinelLike = { release: () => Promise<void>; released?: boolean };

export async function acquireWakeLock(): Promise<WakeLockSentinelLike | null> {
  try {
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<WakeLockSentinelLike> } }).wakeLock;
    return wl ? await wl.request("screen") : null;
  } catch {
    return null; // low battery mode, unsupported, not visible
  }
}

export type PhoneCheck = {
  label: string;
  ok: boolean | null; // null = unknown / not applicable
  detail: string;
};

type CheckEnv = {
  ua: string;
  secure: boolean;
  online: boolean;
  standalone: boolean;
  recorderMime: string | undefined;
  hasMediaDevices: boolean;
  speech: boolean;
  wakeLock: boolean;
  micPermission: string | null; // "granted" | "denied" | "prompt" | null
  persisted: boolean | null;
  quotaBytes: number | null;
  usageBytes: number | null;
  indexedDb: boolean;
  queued: number;
};

const mb = (n: number) => `${Math.round(n / (1024 * 1024))} MB`;

/** The rows of the crew page's "Phone check" (pure, tested). */
export function phoneChecks(e: CheckEnv, lang: CrewLang = "en"): PhoneCheck[] {
  const es = lang === "es";
  const L = (en: string, sp: string) => (es ? sp : en);
  const app = inAppBrowser(e.ua);
  const browser = preferredBrowser(e.ua, lang);
  const rows: PhoneCheck[] = [];
  rows.push({
    label: L("Browser", "Navegador"),
    ok: app ? false : true,
    detail: app
      ? L(`${app} in-app browser: open the link in ${browser}.`, `Navegador integrado de ${app}: abra el enlace en ${browser}.`)
      : isIos(e.ua)
        ? "Safari / iOS"
        : isAndroid(e.ua)
          ? "Android"
          : L("Desktop or other", "Computadora u otro"),
  });
  rows.push({
    label: L("Secure link", "Enlace seguro"),
    ok: e.secure,
    detail: e.secure ? "https" : L("Not https: recording won't work.", "No es https: no se podrá grabar."),
  });
  rows.push({
    label: L("Microphone", "Micrófono"),
    ok: !e.hasMediaDevices ? false : e.micPermission === "denied" ? false : e.micPermission === "granted" ? true : null,
    detail: !e.hasMediaDevices
      ? L("This browser can't record.", "Este navegador no puede grabar.")
      : e.micPermission === "denied"
        ? L("Blocked: allow it in the browser's site settings.", "Bloqueado: permítalo en la configuración del sitio del navegador.")
        : e.micPermission === "granted"
          ? L("Allowed.", "Permitido.")
          : L("Will ask the first time you record.", "Se le pedirá permiso la primera vez que grabe."),
  });
  rows.push({
    label: L("Audio format", "Formato de audio"),
    ok: e.recorderMime ? true : e.hasMediaDevices ? null : false,
    detail: e.recorderMime ?? L("Browser default", "El del navegador"),
  });
  rows.push({
    label: L("Live transcript", "Transcripción en vivo"),
    ok: e.speech ? true : null,
    detail: e.speech
      ? L("Available.", "Disponible.")
      : L(
          "Not on this browser. Audio still records and the office transcribes it.",
          "No en este navegador. El audio se graba igual y la oficina lo transcribe.",
        ),
  });
  rows.push({
    label: L("Keep screen on", "Pantalla encendida"),
    ok: e.wakeLock ? true : null,
    detail: e.wakeLock
      ? L("Screen stays on while recording.", "La pantalla se mantiene encendida mientras graba.")
      : L(
          "Not supported: keep tapping the screen during long recordings so it doesn't lock.",
          "No disponible: toque la pantalla de vez en cuando en grabaciones largas para que no se bloquee.",
        ),
  });
  rows.push({
    label: L("Saving on this phone", "Guardar en este teléfono"),
    ok: e.indexedDb,
    detail: e.indexedDb
      ? L("Available.", "Disponible.")
      : L(
          "Not available (private mode?): notes can't wait for signal.",
          "No disponible (¿modo privado?): las notas no pueden esperar a que haya señal.",
        ),
  });
  rows.push({
    label: L("Protected from cleanup", "Protegido contra borrado"),
    ok: e.persisted,
    detail:
      e.persisted === true
        ? L("Yes.", "Sí.")
        : e.persisted === false
          ? isIos(e.ua) && !e.standalone
            ? L(
                "Safari may clear saved notes after 7 days without opening Echo. Add Echo to the Home Screen to be safe.",
                "Safari puede borrar las notas guardadas si no abre Echo en 7 días. Agregue Echo a la pantalla de inicio para evitarlo.",
              )
            : L(
                "The browser may clear saved notes if the phone runs low on space.",
                "El navegador puede borrar las notas guardadas si el teléfono se queda sin espacio.",
              )
          : L("Unknown.", "Desconocido."),
  });
  if (e.quotaBytes !== null && e.usageBytes !== null) {
    const free = e.quotaBytes - e.usageBytes;
    rows.push({
      label: L("Space for recordings", "Espacio para grabaciones"),
      ok: free > 50 * 1024 * 1024,
      detail: L(
        `${mb(Math.max(free, 0))} free for Echo (${mb(e.usageBytes)} used).`,
        `${mb(Math.max(free, 0))} libres para Echo (${mb(e.usageBytes)} usados).`,
      ),
    });
  }
  rows.push({
    label: L("Signal", "Señal"),
    ok: e.online,
    detail: e.online
      ? L("Online.", "Con conexión.")
      : L("Offline: notes will wait on this phone.", "Sin conexión: las notas esperarán en este teléfono."),
  });
  rows.push({
    label: L("Waiting to send", "Por enviar"),
    ok: e.queued === 0 ? true : null,
    detail:
      e.queued === 0
        ? L("Nothing waiting.", "Nada pendiente.")
        : es
          ? `${e.queued} nota${e.queued === 1 ? "" : "s"} por enviar.`
          : `${e.queued} note${e.queued === 1 ? "" : "s"} waiting.`,
  });
  rows.push({
    label: L("Home Screen app", "App en la pantalla de inicio"),
    ok: e.standalone ? true : null,
    detail: e.standalone
      ? L("Opened from the Home Screen.", "Abierta desde la pantalla de inicio.")
      : L(
          "Opened in the browser. Adding to the Home Screen is optional but recommended.",
          "Abierta en el navegador. Agregarla a la pantalla de inicio es opcional, pero recomendable.",
        ),
  });
  return rows;
}

/** Gather the live values for `phoneChecks` (browser only). */
export async function gatherPhoneCheck(queued: number): Promise<CheckEnv> {
  const nav = navigator as Navigator & { standalone?: boolean };
  let micPermission: string | null = null;
  try {
    const status = await navigator.permissions?.query({ name: "microphone" as PermissionName });
    micPermission = status?.state ?? null;
  } catch {
    /* Safari < 16 / Firefox */
  }
  let persisted: boolean | null = null;
  let quotaBytes: number | null = null;
  let usageBytes: number | null = null;
  try {
    persisted = (await navigator.storage?.persisted?.()) ?? null;
    const est = await navigator.storage?.estimate?.();
    quotaBytes = est?.quota ?? null;
    usageBytes = est?.usage ?? null;
  } catch {
    /* unsupported */
  }
  const { pickRecorderMimeType, getSpeechRecognitionConstructor } = await import("@/lib/speech");
  return {
    ua: navigator.userAgent,
    secure: window.isSecureContext,
    online: navigator.onLine,
    standalone: window.matchMedia?.("(display-mode: standalone)").matches || nav.standalone === true,
    recorderMime: pickRecorderMimeType(),
    hasMediaDevices: !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined",
    speech: !!getSpeechRecognitionConstructor(),
    wakeLock: "wakeLock" in navigator,
    micPermission,
    persisted,
    quotaBytes,
    usageBytes,
    indexedDb: typeof indexedDB !== "undefined",
    queued,
  };
}
