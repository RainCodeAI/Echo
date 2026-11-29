"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Loader2 } from "lucide-react";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PinKeypad } from "@/components/entry/pin-keypad";
import {
  FieldRecorder,
  type VerifiedFieldMember,
} from "@/components/entry/field-recorder";
import {
  FieldQueueProvider,
  useFieldQueue,
} from "@/components/entry/field-queue-provider";
import { PhoneCheck } from "@/components/entry/phone-check";
import { FieldQueueStatus } from "@/components/entry/field-queue-status";
import { RecordingNotice } from "@/components/entry/recording-notice";
import { CrewLangProvider, translateServerMessage, useCrewLang } from "@/lib/i18n/crew";
import { LanguageToggle } from "@/components/entry/language-toggle";
import {
  clearActiveSession,
  loadActiveSession,
  saveSession,
} from "@/lib/offline/session";

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 60_000;

type FieldEntryGateProps = {
  companyId: Id<"companies">;
  companyName: string;
  /** Digits in this company's crew PINs (4 or 6). */
  pinLength?: number;
};

export function FieldEntryGate(props: FieldEntryGateProps) {
  return (
    <CrewLangProvider>
      <FieldQueueProvider companyId={props.companyId}>
        <FieldEntryGateInner {...props} />
      </FieldQueueProvider>
    </CrewLangProvider>
  );
}

function FieldEntryGateInner({ companyId, companyName, pinLength = 4 }: FieldEntryGateProps) {
  const verifyPin = useMutation(api.teamMembers.verifyPin);
  const { runner } = useFieldQueue();
  const { lang, t } = useCrewLang();

  // Resume the worker who was recording before a reload (12h shift session).
  // Safe as a lazy initializer: this component only renders client-side,
  // after the company query resolves.
  const [member, setMember] = useState<VerifiedFieldMember | null>(() => {
    const stored = loadActiveSession(companyId);
    return stored
      ? {
          id: stored.id as Id<"teamMembers">,
          name: stored.name,
          verificationToken: stored.verificationToken,
        }
      : null;
  });
  // Set right after a PIN check; for a resumed session, ask the server.
  const [justVerifiedNeedsNotice, setJustVerifiedNeedsNotice] = useState<boolean | null>(null);
  const noticeStatus = useQuery(
    api.teamMembers.noticeStatus,
    member && justVerifiedNeedsNotice === null
      ? { companyId, teamMemberId: member.id, verificationToken: member.verificationToken }
      : "skip",
  );
  // Offline or unknown: don't block recording (never lose a memo).
  const needsNotice = justVerifiedNeedsNotice ?? noticeStatus?.needsNotice ?? false;
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinPending, setPinPending] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const isLocked = lockedUntil !== null && lockedUntil > now;
  const remainingSeconds = lockedUntil
    ? Math.max(0, Math.ceil((lockedUntil - now) / 1000))
    : 0;

  useEffect(() => {
    if (!lockedUntil) return;
    const interval = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (lockedUntil <= t) {
        setLockedUntil(null);
        setFailedAttempts(0);
        setPinError(null);
      }
    }, 500);
    return () => window.clearInterval(interval);
  }, [lockedUntil]);

  // Auto-submit when 4 digits entered.
  useEffect(() => {
    if (pin.length !== pinLength || pinPending || isLocked || member) return;
    void handleVerify();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional on pin complete
  }, [pin]);

  async function handleVerify() {
    if (isLocked) {
      setPinError(t.tooManyWait);
      return;
    }
    if (pin.length !== pinLength) return;

    setPinPending(true);
    setPinError(null);

    try {
      const result = await verifyPin({ companyId, pin });
      if (!result.ok) {
        const nextFails = failedAttempts + 1;
        setFailedAttempts(nextFails);
        setPin("");
        if (nextFails >= MAX_FAILED_ATTEMPTS) {
          setLockedUntil(Date.now() + LOCKOUT_MS);
          setPinError(t.tooManyWaitMinute);
        } else {
          setPinError(result.error ? translateServerMessage(result.error, lang) : t.incorrectPin);
        }
        return;
      }

      const verified = {
        id: result.member.id,
        name: result.member.name,
        verificationToken: result.verificationToken,
      };
      saveSession(companyId, verified);
      setJustVerifiedNeedsNotice(result.needsNotice);
      setMember(verified);
      // This member's notes that were waiting for a PIN can go now.
      void runner.run({ force: true });
      setPin("");
      setFailedAttempts(0);
      setLockedUntil(null);
      setPinError(null);
    } catch {
      setPin("");
      setPinError(t.somethingWrong);
    } finally {
      setPinPending(false);
    }
  }

  function handleDigit(digit: string) {
    if (isLocked || pinPending) return;
    setPinError(null);
    setPin((current) => (current.length >= pinLength ? current : `${current}${digit}`));
  }

  const switchUser = () => {
    clearActiveSession(companyId);
    setMember(null);
    setJustVerifiedNeedsNotice(null);
    setPin("");
    setPinError(null);
  };

  if (member && needsNotice) {
    return (
      <Card className="border-none shadow-lg">
        <CardContent className="px-5 py-8 sm:px-8">
          <RecordingNotice
            companyId={companyId}
            companyName={companyName}
            member={member}
            onAcknowledged={() => setJustVerifiedNeedsNotice(false)}
            onSwitchUser={switchUser}
          />
        </CardContent>
      </Card>
    );
  }

  if (member) {
    return (
      <Card className="border-none shadow-lg">
        <CardContent className="px-5 py-8 sm:px-8">
          <FieldRecorder
            companyId={companyId}
            companyName={companyName}
            member={member}
            onSwitchUser={switchUser}
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-none shadow-lg">
      <CardHeader className="space-y-3 text-center">
        <LanguageToggle />
        <CardTitle className="text-2xl">{companyName}</CardTitle>
        <CardDescription>{t.enterPin(pinLength)}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <FieldQueueStatus />
        {isLocked ? (
          <p className="rounded-md bg-amber-50 px-3 py-2 text-center text-sm text-amber-900">
            {t.lockedFor(remainingSeconds)}
          </p>
        ) : null}

        <PinKeypad
          pin={pin}
          length={pinLength}
          disabled={pinPending || isLocked}
          onDigit={handleDigit}
          onClear={() => {
            setPin("");
            setPinError(null);
          }}
          onBackspace={() => {
            setPinError(null);
            setPin((c) => c.slice(0, -1));
          }}
        />

        {pinPending ? (
          <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t.checkingPin}
          </div>
        ) : null}

        {pinError ? (
          <p className="text-center text-sm text-destructive">{pinError}</p>
        ) : null}

        {pin.length === pinLength && !pinPending ? (
          <Button
            type="button"
            className="w-full"
            disabled={isLocked}
            onClick={() => void handleVerify()}
          >
            {t.continue}
          </Button>
        ) : null}

        <PhoneCheck />
      </CardContent>
    </Card>
  );
}
