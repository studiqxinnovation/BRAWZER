import { isStaffRole, needsSecondFactor, staffRoleNames } from "@brawzer/contracts";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SecureAccount } from "@/components/admin-console/secure-account";
import { Vault } from "@/components/admin-console/vault";
import { ConfirmIdentityProvider } from "@/components/app-shell/confirm-identity";
import { SignOutButton } from "@/components/app-shell/sign-out-button";
import { staffSignInAgain } from "@/lib/server-api";
import { getSession } from "@/lib/session";
import { getStaffAccess } from "@/lib/staff-access";

export const metadata: Metadata = {
  title: "Secure your staff account",
  description: "Add a passkey or an authenticator app before the admin console opens.",
  robots: { index: false, follow: false },
};

const RULES = [
  "One passkey or one authenticator app is enough.",
  "It belongs to your account: you can add more, or replace it, under Account.",
  "Recovery codes are shown once. Keep them somewhere of your own.",
];

/**
 * Between the console's sign-in and the console: staff whose account has no
 * passkey and no authenticator app add one here. The console's API refuses
 * them until they do, so this is the way in, not a detour.
 */
export default async function AdminSecurePage() {
  const session = await getSession();
  if (session.kind === "signed-out") staffSignInAgain("/admin");
  if (session.kind !== "ok") notFound();
  const { account } = session.data;
  if (!isStaffRole(account.role)) notFound();
  const access = await getStaffAccess();
  if (access.kind === "signed-out") staffSignInAgain("/admin");
  if (access.kind !== "ok") {
    return (
      <Vault
        title="Admin console"
        subtitle="Can’t check your account right now"
        notice={
          <div className="vault-notice danger" role="alert">
            <div>
              <b>Brawzer didn’t answer</b>
              The console couldn’t confirm how your account signs in. Nothing was changed. Try again
              in a moment.
            </div>
          </div>
        }
        links={
          <>
            <Link href="/admin/secure">Try again</Link>
            <SignOutButton />
          </>
        }
      >
        <p className="vault-mono vault-dim">Waiting for the server</p>
      </Vault>
    );
  }
  const { secondFactor } = access.data;
  if (secondFactor.passkeys > 0 || secondFactor.authenticator) redirect("/admin");
  const required = needsSecondFactor(access.data);
  return (
    <Vault
      title="Secure your account"
      subtitle="One more step before the console opens"
      notice={
        <div className="vault-notice" role="note">
          <div>
            <b>{required ? "Needed for staff" : "Recommended for staff"}</b>
            Signed in as {account.email} · {staffRoleNames[account.role]}.{" "}
            {required
              ? "Staff accounts need a passkey or an authenticator app before they can use the console."
              : "A passkey or an authenticator app keeps a stolen password from opening the console."}
          </div>
        </div>
      }
      rules={RULES}
      links={
        <>
          {!required && <Link href="/admin">Not now</Link>}
          <Link href="/app">Back to Brawzer</Link>
          <SignOutButton />
        </>
      }
    >
      <ConfirmIdentityProvider>
        <SecureAccount sharedComputer={!session.data.session.persistent} />
      </ConfirmIdentityProvider>
    </Vault>
  );
}
