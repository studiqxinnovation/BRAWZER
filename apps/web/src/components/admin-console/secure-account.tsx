"use client";

import type { TotpSetupResponse } from "@brawzer/contracts";
import { Button } from "@brawzer/ui/components/button";
import { FormMessage } from "@brawzer/ui/components/form-message";
import { KeyRound, Smartphone } from "lucide-react";
import { useState } from "react";
import { RecoveryCodes, SetupPanel } from "@/components/account/two-factor-section";
import { useConfirmedRequest } from "@/components/app-shell/confirm-identity";
import type { ApiResult } from "@/lib/api/client";
import { startTotpSetup } from "@/lib/api/mfa";
import { registrationOptions, verifyRegistration } from "@/lib/api/passkeys";
import { createPasskey, usePasskeysSupported } from "@/lib/passkeys";
import { leaveSignedInArea } from "@/lib/session-channel";

/** A full page load, so the console's server checks see the new factor. */
function openConsole(): void {
  window.location.replace("/admin");
}

/**
 * The step between signing in and the console: a member of staff adds a
 * passkey or an authenticator app to their own account, here, without
 * leaving the console's door.
 */
export function SecureAccount({ sharedComputer }: { sharedComputer: boolean }) {
  const confirmed = useConfirmedRequest();
  const passkeys = usePasskeysSupported();
  const [pending, setPending] = useState<"passkey" | "totp" | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [setup, setSetup] = useState<TotpSetupResponse | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [opening, setOpening] = useState(false);

  function refused(result: Extract<ApiResult<unknown>, { ok: false }>) {
    if (result.status === 401) leaveSignedInArea("expired");
    else if (result.error.code !== "reauthentication_required") setFailure(result.error.message);
  }

  async function addPasskey() {
    setFailure(null);
    setPending("passkey");
    const options = await confirmed(() => registrationOptions());
    if (!options.ok) {
      setPending(null);
      refused(options);
      return;
    }
    const ceremony = await createPasskey(options.data.options);
    if (!ceremony.ok) {
      setPending(null);
      if (!ceremony.cancelled) setFailure(ceremony.message);
      return;
    }
    const saved = await confirmed(() =>
      verifyRegistration({ challengeId: options.data.challengeId, response: ceremony.response }),
    );
    if (saved.ok) {
      setOpening(true);
      openConsole();
      return;
    }
    setPending(null);
    refused(saved);
  }

  async function beginAuthenticator() {
    setFailure(null);
    setPending("totp");
    const result = await confirmed(() => startTotpSetup());
    setPending(null);
    if (result.ok) setSetup(result.data);
    else refused(result);
  }

  if (opening) {
    return (
      <p className="text-callout text-ink-secondary" role="status">
        Passkey saved. Opening the console…
      </p>
    );
  }

  if (codes) {
    return (
      <RecoveryCodes
        compact
        codes={codes}
        onDone={() => {
          setOpening(true);
          openConsole();
        }}
      />
    );
  }

  if (setup) {
    return (
      <SetupPanel
        setup={setup}
        sharedComputer={sharedComputer}
        onCancel={() => {
          setSetup(null);
        }}
        onEnabled={(recoveryCodes) => {
          setSetup(null);
          setCodes(recoveryCodes);
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-callout text-pretty text-ink-secondary">
        The console holds customers’ details, so a password alone doesn’t open it. Add one of these
        to your account. You’ll use it each time you sign in.
      </p>
      {failure && <FormMessage tone="danger">{failure}</FormMessage>}
      <section aria-labelledby="secure-passkey" className="flex flex-col gap-2.5">
        <h2 id="secure-passkey" className="flex items-center gap-2 text-callout font-semibold">
          <KeyRound aria-hidden="true" className="size-4" />
          Passkey
        </h2>
        <p className="text-footnote text-pretty text-ink-secondary">
          Your fingerprint, face, device PIN or a security key. It replaces the password and can’t
          be tricked by a fake sign-in page.
          {sharedComputer &&
            " This is a shared-computer session, so save it on your phone or a security key, never on this computer."}
        </p>
        {passkeys ? (
          <Button
            variant="primary"
            className="self-start"
            loading={pending === "passkey"}
            disabled={pending === "totp"}
            onClick={() => void addPasskey()}
          >
            Add a passkey
          </Button>
        ) : (
          <p className="text-footnote text-ink-secondary">
            This browser can’t create passkeys. Use an authenticator app instead.
          </p>
        )}
      </section>
      <section
        aria-labelledby="secure-authenticator"
        className="flex flex-col gap-2.5 border-t border-line pt-5"
      >
        <h2
          id="secure-authenticator"
          className="flex items-center gap-2 text-callout font-semibold"
        >
          <Smartphone aria-hidden="true" className="size-4" />
          Authenticator app
        </h2>
        <p className="text-footnote text-pretty text-ink-secondary">
          A 6-digit code from an app on your phone, asked for after your password. You also get
          recovery codes in case you lose the phone.
        </p>
        <Button
          variant="secondary"
          className="self-start"
          loading={pending === "totp"}
          disabled={pending === "passkey"}
          onClick={() => void beginAuthenticator()}
        >
          Use an authenticator app
        </Button>
      </section>
    </div>
  );
}
