import { needsSecondFactor, staffAccessSchema, totpSetupResponseSchema } from "@brawzer/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHarness, type Harness } from "./support/harness.js";
import { totp } from "./support/totp.js";

let h: Harness;

beforeAll(async () => {
  // As production has it: staff without a second factor are turned away.
  h = await createHarness({ ipPrefix: "100.88.0", env: { STAFF_SECOND_FACTOR: "required" } });
});

afterAll(async () => {
  await h.close();
});

describe("the console's door, where staff need a second factor", () => {
  it("says what is missing, stays shut until it is added, then opens", async () => {
    const founder = h.browser();
    const email = h.uniqueEmail("founder");
    await h.signUp(founder, email);
    await h.database.pool.query("update users set role = 'admin' where email = $1", [email]);

    // The door answers a member of staff who has nothing yet …
    const before = await founder.get("/console/access");
    expect(before.statusCode, before.body).toBe(200);
    const closed = staffAccessSchema.parse(before.json());
    expect(closed).toEqual({
      role: "admin",
      secondFactor: { required: true, passkeys: 0, authenticator: false },
    });
    expect(needsSecondFactor(closed)).toBe(true);

    // … while every page behind it refuses, and says why.
    const refused = await founder.get("/console/overview");
    expect(refused.statusCode).toBe(403);
    expect(h.errorOf(refused).details).toEqual(["second_factor_required"]);

    // An authenticator app that was started but never confirmed doesn't count.
    const setup = totpSetupResponseSchema.parse(
      (await founder.post("/auth/mfa/totp/setup")).json(),
    );
    expect(
      needsSecondFactor(staffAccessSchema.parse((await founder.get("/console/access")).json())),
    ).toBe(true);

    // Confirmed, the console opens.
    const confirmed = await founder.post("/auth/mfa/totp/confirm", { code: totp(setup.secret) });
    expect(confirmed.statusCode, confirmed.body).toBe(200);
    const open = staffAccessSchema.parse((await founder.get("/console/access")).json());
    expect(open.secondFactor).toEqual({ required: true, passkeys: 0, authenticator: true });
    expect(needsSecondFactor(open)).toBe(false);
    const overview = await founder.get("/console/overview");
    expect(overview.statusCode, overview.body).toBe(200);
  });

  it("tells a customer nothing", async () => {
    const customer = h.browser();
    await h.signUp(customer, h.uniqueEmail("customer"));
    expect((await customer.get("/console/access")).statusCode).toBe(403);
    expect((await h.browser().get("/console/access")).statusCode).toBe(401);
  });
});
