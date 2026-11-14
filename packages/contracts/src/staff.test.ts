import { describe, expect, it } from "vitest";
import { needsSecondFactor, staffAccessSchema } from "./staff.ts";

const access = (required: boolean, passkeys: number, authenticator: boolean) =>
  staffAccessSchema.parse({ role: "care", secondFactor: { required, passkeys, authenticator } });

describe("needsSecondFactor", () => {
  it("closes the console to staff with only a password, where one is required", () => {
    expect(needsSecondFactor(access(true, 0, false))).toBe(true);
  });

  it("is satisfied by a passkey or by an authenticator app", () => {
    expect(needsSecondFactor(access(true, 1, false))).toBe(false);
    expect(needsSecondFactor(access(true, 0, true))).toBe(false);
    expect(needsSecondFactor(access(true, 2, true))).toBe(false);
  });

  it("never closes the console where the installation only recommends one", () => {
    expect(needsSecondFactor(access(false, 0, false))).toBe(false);
  });
});

describe("staffAccessSchema", () => {
  it("refuses a role that isn't a staff role", () => {
    const parsed = staffAccessSchema.safeParse({
      role: "customer",
      secondFactor: { required: true, passkeys: 0, authenticator: false },
    });
    expect(parsed.success).toBe(false);
  });
});
