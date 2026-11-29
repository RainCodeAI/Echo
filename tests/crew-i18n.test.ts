import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CREW_TEXT, detectCrewLang, translateServerMessage } from "../lib/i18n/crew";
import { recordingNotice } from "../convex/lib/privacy";
import { interruptMessage, micErrorMessage, phoneChecks } from "../lib/field-device";

let store: Record<string, string> = {};
beforeEach(() => {
  store = {};
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => void (store[k] = v),
    clear: () => void (store = {}),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("crew text", () => {
  it("Spanish has every key, and none of it is left in English", () => {
    const en = CREW_TEXT.en as Record<string, unknown>;
    const es = CREW_TEXT.es as Record<string, unknown>;
    expect(Object.keys(es).sort()).toEqual(Object.keys(en).sort());
    const sample = (v: unknown) => (typeof v === "function" ? (v as (...a: unknown[]) => string)("Luis", 4) : String(v));
    const same = Object.keys(en).filter((k) => sample(en[k]) === sample(es[k]));
    expect(same).toEqual([]);
  });
});

describe("translateServerMessage", () => {
  // Every message the server (or the offline queue) can show a crew member.
  const SERVER = [
    "Incorrect PIN.",
    "Too many attempts. Try again in 42s.",
    "Company not found.",
    "PIN must be 6 digits.",
    "Session expired or invalid. Re-enter your PIN.",
    "Crew member is inactive or not found. Ask your owner.",
    "Your PIN needs updating. Ask the office for your new PIN, then Re-enter your PIN.",
    "Your PIN was changed. Re-enter your PIN.",
    "Record audio or add a short note before submitting.",
    "Audio upload was not found. Please re-record.",
    "A photo upload was not found. Please re-attach.",
    "Attach at most 6 photos.",
    "Recording is too large (max 25 MB). Record a shorter memo.",
    "A photo is too large (max 10 MB).",
    "Too many uploads from this crew login right now. Try again in 3 min.",
    "No connection — will retry automatically.",
    "Waiting for Luis Garcia to enter their PIN.",
    "The notice was updated. Reload the page to read it.",
  ];
  it("translates each one to Spanish, keeping the numbers and names", () => {
    for (const m of SERVER) {
      const es = translateServerMessage(m, "es");
      expect(es, m).not.toBe(m);
    }
    expect(translateServerMessage("Too many attempts. Try again in 42s.", "es")).toContain("42 s");
    expect(translateServerMessage("Waiting for Luis Garcia to enter their PIN.", "es")).toContain("Luis Garcia");
  });
  it("leaves English alone, and passes unknown messages through", () => {
    expect(translateServerMessage("Incorrect PIN.", "en")).toBe("Incorrect PIN.");
    expect(translateServerMessage("Something new", "es")).toBe("Something new");
  });
});

describe("detectCrewLang", () => {
  it("uses the saved choice first, then the phone's language", () => {
    vi.stubGlobal("navigator", { languages: ["es-MX", "en-US"], language: "es-MX" });
    expect(detectCrewLang()).toBe("es");
    localStorage.setItem("echo-crew-lang", "en");
    expect(detectCrewLang()).toBe("en");
    localStorage.clear();
    vi.stubGlobal("navigator", { languages: ["en-US"], language: "en-US" });
    expect(detectCrewLang()).toBe("en");
  });
});

describe("Spanish recording notice and phone helpers", () => {
  it("the notice says the same four things, with the company name", () => {
    const es = recordingNotice("Acme Roofing", "es");
    expect(es).toHaveLength(recordingNotice("Acme Roofing").length);
    expect(es.join(" ")).toContain("Acme Roofing");
    expect(es.join(" ")).toMatch(/pídale permiso/);
    expect(es.join(" ")).toMatch(/inteligencia artificial/);
  });
  it("mic errors, interruptions and the phone check have Spanish versions", () => {
    const ua = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1";
    expect(micErrorMessage(Object.assign(new Error(), { name: "NotAllowedError" }), ua, true, "es")).toMatch(/Micrófono → Permitir/);
    expect(interruptMessage("hidden", "es")).toMatch(/se bloqueó la pantalla/);
    const rows = phoneChecks(
      { ua, secure: true, online: true, standalone: false, recorderMime: "audio/mp4", hasMediaDevices: true, speech: true, wakeLock: true,
        micPermission: "granted", persisted: false, quotaBytes: 2e9, usageBytes: 1e6, indexedDb: true, queued: 0 },
      "es",
    );
    expect(rows.find((r) => r.label === "Protegido contra borrado")?.detail).toMatch(/pantalla de inicio/);
  });
});
