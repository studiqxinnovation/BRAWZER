import { describe, expect, it } from "vitest";
import { signInPathFor } from "./session-channel";

describe("signInPathFor", () => {
  it("sends customers to the customer sign-in", () => {
    expect(signInPathFor("user")).toBe("/sign-in?signed_out=1");
    expect(signInPathFor("user", "/app/drive")).toBe("/sign-in?signed_out=1");
    expect(signInPathFor("expired", "/app/drive")).toBe("/sign-in?expired=1&next=%2Fapp%2Fdrive");
  });

  it("sends staff who leave the console back to the console's own door", () => {
    expect(signInPathFor("user", "/admin")).toBe("/admin/sign-in?signed_out=1");
    expect(signInPathFor("user", "/admin/customers")).toBe("/admin/sign-in?signed_out=1");
    expect(signInPathFor("expired", "/admin/team")).toBe(
      "/admin/sign-in?expired=1&next=%2Fadmin%2Fteam",
    );
  });

  it("keeps every reason on the console's door", () => {
    for (const reason of ["idle", "deleted", "wiped", "switch"] as const) {
      expect(signInPathFor(reason, "/admin/audit")).toMatch(/^\/admin\/sign-in\?/);
      expect(signInPathFor(reason, "/app")).toMatch(/^\/sign-in\?/);
    }
  });

  it("doesn't mistake a customer page that merely starts with the word for the console", () => {
    expect(signInPathFor("user", "/administrator")).toBe("/sign-in?signed_out=1");
  });
});
