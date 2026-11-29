"use client";

import { Delete } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useCrewLang } from "@/lib/i18n/crew";

const KEYPAD_ROWS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  ["clear", "0", "backspace"],
] as const;

type PinKeypadProps = {
  pin: string;
  /** Digits in a PIN for this company (4 or 6). */
  length?: number;
  disabled?: boolean;
  onDigit: (digit: string) => void;
  onClear: () => void;
  onBackspace: () => void;
};

export function PinKeypad({
  pin,
  length = 4,
  disabled,
  onDigit,
  onClear,
  onBackspace,
}: PinKeypadProps) {
  const { t } = useCrewLang();
  return (
    <div className="space-y-5">
      <div className="flex justify-center gap-3">
        {Array.from({ length }).map((_, i) => (
          <span
            key={i}
            className={cn(
              "flex h-3.5 w-3.5 rounded-full border-2 transition-colors",
              i < pin.length
                ? "border-primary bg-primary"
                : "border-muted-foreground/40 bg-transparent",
            )}
            aria-hidden
          />
        ))}
      </div>
      <span className="sr-only">{t.pinProgress(pin.length, length)}</span>

      <div className="mx-auto grid w-full max-w-[280px] gap-3">
        {KEYPAD_ROWS.map((row) => (
          <div key={row.join("-")} className="grid grid-cols-3 gap-3">
            {row.map((key) => {
              if (key === "clear") {
                return (
                  <Button
                    key={key}
                    type="button"
                    variant="ghost"
                    className="h-14 text-sm font-medium"
                    disabled={disabled || pin.length === 0}
                    onClick={onClear}
                  >
                    {t.clear}
                  </Button>
                );
              }
              if (key === "backspace") {
                return (
                  <Button
                    key={key}
                    type="button"
                    variant="ghost"
                    className="h-14"
                    disabled={disabled || pin.length === 0}
                    onClick={onBackspace}
                    aria-label={t.backspace}
                  >
                    <Delete className="h-5 w-5" />
                  </Button>
                );
              }
              return (
                <Button
                  key={key}
                  type="button"
                  variant="outline"
                  className="h-14 text-xl font-semibold tabular-nums"
                  disabled={disabled || pin.length >= length}
                  onClick={() => onDigit(key)}
                >
                  {key}
                </Button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
