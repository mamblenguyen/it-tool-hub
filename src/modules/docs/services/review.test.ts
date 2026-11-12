import { describe, expect, it } from "vitest";
import { availableActions, resolveTransition, REVIEW_ACTIONS, type ReviewAction } from "@/modules/docs/services/review";
import type { DocStatus } from "@/generated/prisma/client";
import type { Role } from "@/modules/docs/auth/permissions";

const STATUSES: DocStatus[] = ["DRAFT", "IN_REVIEW", "CHANGES_REQUESTED", "APPROVED", "PUBLISHED", "ARCHIVED"];
const ok = (a: ReviewAction, s: DocStatus, r: Role) => {
  try {
    resolveTransition(a, s, r);
    return true;
  } catch {
    return false;
  }
};

describe("review state machine", () => {
  it("allows exactly the intended path for each role", () => {
    expect(resolveTransition("submit", "DRAFT", "EDITOR").rule.to).toBe("IN_REVIEW");
    expect(resolveTransition("submit", "CHANGES_REQUESTED", "EDITOR").rule.to).toBe("IN_REVIEW");
    expect(resolveTransition("approve", "IN_REVIEW", "REVIEWER").rule.to).toBe("APPROVED");
    expect(resolveTransition("request_changes", "IN_REVIEW", "REVIEWER").rule.to).toBe("CHANGES_REQUESTED");
    expect(resolveTransition("publish", "APPROVED", "EDITOR").rule.to).toBe("PUBLISHED");
    expect(resolveTransition("unpublish", "PUBLISHED", "EDITOR").rule.to).toBe("DRAFT");
  });

  it("an editor can never approve, a reviewer can never write or publish", () => {
    for (const s of STATUSES) {
      expect(ok("approve", s, "EDITOR")).toBe(false);
      expect(ok("request_changes", s, "EDITOR")).toBe(false);
      for (const a of ["submit", "withdraw", "publish", "unpublish", "archive", "unarchive"] as const) expect(ok(a, s, "REVIEWER")).toBe(false);
    }
  });

  it("publishing needs approval; only administrators may bypass, and only from pre-approval states", () => {
    for (const s of ["DRAFT", "IN_REVIEW", "CHANGES_REQUESTED"] as const) {
      expect(ok("publish", s, "EDITOR")).toBe(false);
      expect(resolveTransition("publish", s, "ADMIN").bypass).toBe(true);
    }
    expect(resolveTransition("publish", "APPROVED", "ADMIN").bypass).toBe(false);
    expect(ok("publish", "ARCHIVED", "ADMIN")).toBe(false);
    expect(ok("publish", "PUBLISHED", "ADMIN")).toBe(false);
  });

  it("archived documents can only be restored", () => {
    for (const a of REVIEW_ACTIONS) expect(ok(a, "ARCHIVED", "ADMIN")).toBe(a === "unarchive");
  });

  it("offers the UI only actions the server would accept", () => {
    expect(availableActions("IN_REVIEW", "REVIEWER").sort()).toEqual(["approve", "request_changes"]);
    expect(availableActions("DRAFT", "EDITOR").sort()).toEqual(["archive", "submit"]);
    expect(availableActions("DRAFT", null)).toEqual([]);
    for (const s of STATUSES) for (const r of ["ADMIN", "EDITOR", "REVIEWER"] as const) for (const a of availableActions(s, r)) expect(ok(a, s, r)).toBe(true);
  });
});
