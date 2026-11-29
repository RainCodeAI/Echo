"use client";

import { CREW_LANGS, useCrewLang } from "@/lib/i18n/crew";

/** English / Español switch, remembered on this phone. */
export function LanguageToggle() {
  const { lang, setLang, t } = useCrewLang();
  return (
    <div className="flex justify-center" role="group" aria-label={t.language} data-testid="crew-language">
      <div className="inline-flex rounded-full border bg-background p-0.5 text-xs">
        {CREW_LANGS.map((l) => (
          <button
            key={l.code}
            type="button"
            lang={l.code}
            aria-pressed={lang === l.code}
            onClick={() => setLang(l.code)}
            className={`rounded-full px-3 py-1 font-medium transition ${
              lang === l.code ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {l.label}
          </button>
        ))}
      </div>
    </div>
  );
}
