import { expect, type Page, test } from "@playwright/test";
import { wcagViolations } from "./accessibility";
import { makeAdministrator } from "./database";
import { createConfirmedAccount, signIn, uniqueEmail } from "./mailbox";
import { totp } from "./totp";

const PASSWORD = "copper-meadow-signal";
// Passkeys need a domain name, never an IP address, so that test browses localhost.
const SITE = "http://localhost:3100";

async function founder(page: Page, base: string, label: string): Promise<string> {
  const email = uniqueEmail(label);
  await createConfirmedAccount(page.request, base, email, PASSWORD);
  await makeAdministrator(email);
  return email;
}

test.describe("securing a staff account", () => {
  test.skip(({ isMobile }) => isMobile, "The console is a desk tool; one run covers it.");

  test("staff add an authenticator app at the console's door, and the console opens", async ({
    page,
    baseURL,
  }) => {
    const base = baseURL ?? "";
    const email = await founder(page, base, "secure-totp");
    await signIn(page.context(), base, email, PASSWORD);

    await page.goto("/admin/secure");
    await expect(page.getByRole("heading", { name: "Secure your account" })).toBeVisible();
    await expect(page.getByText(email)).toBeVisible();
    await expect(page.getByRole("button", { name: "Add a passkey" })).toBeVisible();
    expect(await wcagViolations(page)).toEqual([]);

    await page.getByRole("button", { name: "Use an authenticator app" }).click();
    const key = page.getByTestId("totp-key");
    await expect(key).toBeVisible();
    const secret = ((await key.textContent()) ?? "").replace(/\s/g, "");
    await page.getByLabel("Authentication code").fill(totp(secret));
    await page.getByRole("button", { name: "Turn on" }).click();

    // Recovery codes are shown once, here, before the console opens.
    await expect(page.getByRole("list", { name: "Recovery codes" })).toBeVisible();
    expect(await wcagViolations(page)).toEqual([]);
    await page.getByRole("button", { name: "I’ve saved my codes" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { level: 1, name: "Company overview" })).toBeVisible();

    // Nothing left to set up: the step sends them straight on.
    await page.goto("/admin/secure");
    await expect(page).toHaveURL(/\/admin$/);

    const access = await page.request.get("/api/v1/console/access");
    expect(access.status()).toBe(200);
    expect(await access.json()).toMatchObject({
      role: "admin",
      secondFactor: { passkeys: 0, authenticator: true },
    });
  });

  test("staff add a passkey at the console's door, and the console opens", async ({ page }) => {
    const email = await founder(page, SITE, "secure-passkey");
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("WebAuthn.enable");
    await cdp.send("WebAuthn.addVirtualAuthenticator", {
      options: {
        protocol: "ctap2",
        transport: "usb",
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    });
    await signIn(page.context(), SITE, email, PASSWORD);

    await page.goto(`${SITE}/admin/secure`);
    // Signed in without "keep me signed in": the passkey belongs on a phone or a key.
    await expect(page.getByText(/save it on your phone or a security key/)).toBeVisible();
    await page.getByRole("button", { name: "Add a passkey" }).click();
    await expect(page).toHaveURL(/\/admin$/, { timeout: 15_000 });
    await expect(page.getByRole("heading", { level: 1, name: "Company overview" })).toBeVisible();

    const access = await page.request.get(`${SITE}/api/v1/console/access`);
    expect(await access.json()).toMatchObject({
      secondFactor: { passkeys: 1, authenticator: false },
    });
  });

  test("the staff card names who is signed in, and signing out returns to the console's door", async ({
    page,
    baseURL,
  }) => {
    const base = baseURL ?? "";
    const email = await founder(page, base, "secure-leave");
    await signIn(page.context(), base, email, PASSWORD);

    await page.goto("/admin");
    // One wordmark and one badge, not the name twice.
    const brand = page.locator(".adm-brand");
    await expect(brand).toHaveText(/^\s*Brawzer\s*Admin\s*$/);

    await page.getByRole("button", { name: /^Signed in as / }).click();
    const account = page.getByRole("dialog").filter({ hasText: email });
    await expect(account).toBeVisible();
    await expect(account.getByText(email)).toBeVisible();
    await expect(account.getByText("Founder", { exact: true })).toBeVisible();
    await expect(account.getByRole("link", { name: "Account and sign-in" })).toHaveAttribute(
      "href",
      "/app/account",
    );
    expect(await wcagViolations(page)).toEqual([]);

    await account.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/admin\/sign-in\?signed_out=1$/);
    await expect(page.getByText("You’ve left the console.")).toBeVisible();

    // Signed out, the step is closed too.
    await page.goto("/admin/secure");
    await expect(page).toHaveURL(/\/admin\/sign-in\?/);
  });

  test("a customer never sees the step", async ({ page, baseURL }) => {
    const email = uniqueEmail("secure-plain");
    await createConfirmedAccount(page.request, baseURL ?? "", email, PASSWORD);
    await signIn(page.context(), baseURL ?? "", email, PASSWORD);
    await page.goto("/admin/secure");
    await expect(page.getByRole("heading", { name: "This page doesn’t exist." })).toBeVisible();
    const access = await page.request.get("/api/v1/console/access");
    expect(access.status()).toBe(403);
  });
});
