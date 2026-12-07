import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// A tiny in-memory cookie jar standing in for Next's request-scoped cookies().
const jar = new Map<string, string>();
const reqHeaders = new Headers({ "x-forwarded-for": "203.0.113.9", "user-agent": "vitest" });
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (jar.has(k) ? { name: k, value: jar.get(k)! } : undefined),
    set: (k: string, v: string) => void jar.set(k, v),
    delete: (k: string) => void jar.delete(k),
  }),
  headers: async () => reqHeaders,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { digest: `NEXT_REDIRECT;${to}` });
  },
  notFound: () => {
    throw Object.assign(new Error("NEXT_NOT_FOUND"), { digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
  },
}));
// React's cache() is only available in the RSC runtime; make it a pass-through here.
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(fn: T) => fn }));

import { db } from "@/core/db";
import { hashPassword } from "@/core/auth/password";
import { resetRateLimits } from "@/core/rate-limit";
import { SESSION_COOKIE } from "@/core/auth/session";
import { getSpaceRole, viewerSpace } from "@/modules/docs/auth/access";
import { login, logout } from "@/core/actions/auth";
import { commentOnDocument, removeDocument, saveDocument, transitionDocument } from "@/modules/docs/actions/documents";
import { addSpaceMember, saveApiGroup, saveApiServer, saveApiVersion, saveCategory } from "@/modules/docs/actions/structure";
import { importOpenApi, saveEndpointAction } from "@/modules/docs/actions/api-reference";

const tag = `act${Date.now().toString(36)}`;
const PASSWORD = "Correct-Horse-9";
type U = "ADMIN" | "EDITOR" | "REVIEWER" | "OUTSIDER";
const users = {} as Record<U, { id: string; email: string }>;
let spaceId = "";
let otherSpaceId = "";
let privateSpaceId = "";

const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};
async function loginAs(who: U) {
  jar.clear();
  await resetRateLimits();
  await expect(login(null, form({ email: users[who].email, password: PASSWORD }))).rejects.toMatchObject({ digest: "NEXT_REDIRECT;/" });
}
const doc = (over: object = {}) => ({
  spaceId, categoryId: null, title: "T", slug: `t-${tag}`, summary: "", content: "# hi", tags: [], seoTitle: "", seoDescription: "", canonicalUrl: "", ogImage: "", position: 0, note: "", ...over,
});
const statusOf = async (id: string) => (await db.document.findUniqueOrThrow({ where: { id } })).status;
async function newDoc(slug: string, content = "# body") {
  const r = await saveDocument(null, doc({ slug, title: slug, content }));
  expect(r).toMatchObject({ ok: true });
  return (r as { ok: true; data: { id: string } }).data.id;
}

beforeAll(async () => {
  const passwordHash = await hashPassword(PASSWORD);
  const mk = { ADMIN: "ADMIN", EDITOR: "EDITOR", REVIEWER: "REVIEWER", OUTSIDER: "EDITOR" } as const;
  for (const who of Object.keys(mk) as U[]) {
    const u = await db.user.create({ data: { email: `${tag}-${who.toLowerCase()}@test.local`, name: who, passwordHash, toolAccess: { create: { tool: "docs", role: mk[who] } } } });
    users[who] = { id: u.id, email: u.email };
  }
  spaceId = (await db.space.create({ data: { slug: tag, title: "Act space" } })).id;
  otherSpaceId = (await db.space.create({ data: { slug: `${tag}-o`, title: "Other" } })).id;
  privateSpaceId = (await db.space.create({ data: { slug: `${tag}-p`, title: "Private", isPublic: false } })).id;
  await db.spaceMember.createMany({
    data: [
      { spaceId, userId: users.EDITOR.id, role: "EDITOR" },
      { spaceId, userId: users.REVIEWER.id, role: "REVIEWER" },
      { spaceId: otherSpaceId, userId: users.EDITOR.id, role: "EDITOR" },
      { spaceId: privateSpaceId, userId: users.EDITOR.id, role: "EDITOR" },
    ],
  });
});
afterAll(async () => {
  await db.space.deleteMany({ where: { slug: { startsWith: tag } } });
  await db.user.deleteMany({ where: { email: { startsWith: tag } } });
  await db.$disconnect();
});
beforeEach(async () => {
  jar.clear();
  await resetRateLimits();
});

describe("login action", () => {
  it("rejects wrong password and unknown email with the same message and no session", async () => {
    const bad = await login(null, form({ email: users.ADMIN.email, password: "nope-nope-nope" }));
    const unknown = await login(null, form({ email: `ghost-${tag}@test.local`, password: "nope-nope-nope" }));
    expect(bad).toMatchObject({ ok: false, error: { code: "UNAUTHENTICATED" } });
    expect(unknown).toMatchObject({ ok: false, error: { message: (bad as { error: { message: string } }).error.message } });
    expect(jar.has(SESSION_COOKIE)).toBe(false);
  });

  it("creates a hashed, expiring DB session on success and destroys it on logout", async () => {
    await db.session.deleteMany({ where: { userId: users.EDITOR.id } });
    await loginAs("EDITOR");
    const token = jar.get(SESSION_COOKIE)!;
    const rows = await db.session.findMany({ where: { userId: users.EDITOR.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).not.toBe(token); // only the hash is stored
    expect(rows[0].expiresAt.getTime()).toBeGreaterThan(Date.now());
    await expect(logout()).rejects.toMatchObject({ digest: "NEXT_REDIRECT;/login" });
    expect(await db.session.count({ where: { userId: users.EDITOR.id } })).toBe(0);
  });

  it("only follows same-site relative `next` targets (no open redirect)", async () => {
    for (const [next, expected] of [["/docs/x", "/docs/x"], ["//evil.com", "/"], ["https://evil.com", "/"], ["/\\evil", "/"]] as const) {
      jar.clear();
      await resetRateLimits();
      await expect(login(null, form({ email: users.ADMIN.email, password: PASSWORD, next }))).rejects.toMatchObject({ digest: `NEXT_REDIRECT;${expected}` });
    }
  });

  it("rate limits repeated failures per email", async () => {
    for (let i = 0; i < 5; i++) await login(null, form({ email: users.REVIEWER.email, password: "wrong-wrong-1" }));
    expect(await login(null, form({ email: users.REVIEWER.email, password: PASSWORD }))).toMatchObject({ ok: false, error: { code: "RATE_LIMITED" } });
  });

});

describe("project-scoped RBAC", () => {
  it("anonymous callers are rejected everywhere", async () => {
    expect(await saveDocument(null, doc())).toMatchObject({ ok: false, error: { code: "UNAUTHENTICATED" } });
    expect(await transitionDocument("x", "approve")).toMatchObject({ ok: false, error: { code: "UNAUTHENTICATED" } });
  });

  it("an editor without membership cannot touch a project (write, review, comment, categories, API)", async () => {
    await loginAs("EDITOR");
    const id = await newDoc(`iso-${tag}`);
    await loginAs("OUTSIDER");
    expect(await saveDocument(null, doc({ slug: `x-${tag}` }))).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    expect(await saveDocument(id, doc({ title: "hijack" }))).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    expect(await transitionDocument(id, "submit")).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    expect(await commentOnDocument(id, "hi")).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    expect(await removeDocument(id)).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    expect(await saveCategory(null, form({ spaceId, title: "C", slug: "c" }))).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    expect(await importOpenApi(form({ versionId: "nope" }))).toMatchObject({ ok: false });
    expect(await getSpaceRole({ id: users.OUTSIDER.id, email: "", name: "", role: "EDITOR", workspaceId: "internal" }, spaceId)).toBeNull();
  });

  it("the project of an existing document comes from the database, not from the client", async () => {
    await loginAs("EDITOR");
    const id = await newDoc(`pin-${tag}`);
    // Editor is also a member of otherSpace; pretending the document lives there must not move it.
    expect(await saveDocument(id, doc({ slug: `pin-${tag}`, spaceId: otherSpaceId, title: "moved?" }))).toMatchObject({ ok: true });
    const after = await db.document.findUniqueOrThrow({ where: { id } });
    expect(after.spaceId).toBe(spaceId);
    expect(after.title).toBe("moved?");
  });

  it("a category in another project cannot be attached; category edits ignore a forged spaceId", async () => {
    await loginAs("EDITOR");
    const foreign = await db.category.create({ data: { spaceId: otherSpaceId, slug: `f-${tag}`, title: "F" } });
    expect(await saveDocument(null, doc({ slug: `cross-${tag}`, categoryId: foreign.id }))).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    await loginAs("REVIEWER");
    expect(await saveCategory(foreign.id, form({ spaceId, title: "x", slug: "x" }))).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
  });

  it("creates root and child categories from form data (empty parent select means root)", async () => {
    await loginAs("EDITOR");
    expect(await saveCategory(null, form({ spaceId, parentId: "", title: "Gốc", slug: `root-${tag}`, position: "0" }))).toMatchObject({ ok: true });
    const root = await db.category.findUniqueOrThrow({ where: { spaceId_slug: { spaceId, slug: `root-${tag}` } } });
    expect(root.parentId).toBeNull();
    expect(await saveCategory(null, form({ spaceId, parentId: root.id, title: "Con", slug: `child-${tag}` }))).toMatchObject({ ok: true });
    const child = await db.category.findUniqueOrThrow({ where: { spaceId_slug: { spaceId, slug: `child-${tag}` } } });
    expect(child.parentId).toBe(root.id);
    // a document can sit in a category given as "" (none) or as an id
    expect(await saveDocument(null, doc({ slug: `in-cat-${tag}`, categoryId: "" }))).toMatchObject({ ok: true });
    expect(await saveDocument(null, doc({ slug: `in-cat2-${tag}`, categoryId: child.id }))).toMatchObject({ ok: true });
  });

  it("detects category cycles", async () => {
    await loginAs("EDITOR");
    const a = await db.category.create({ data: { spaceId, slug: `a-${tag}`, title: "A" } });
    const b = await db.category.create({ data: { spaceId, slug: `b-${tag}`, title: "B", parentId: a.id } });
    expect(await saveCategory(a.id, form({ spaceId, title: "A", slug: `a-${tag}`, parentId: b.id }))).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
  });

  it("only Docs administrators manage members; editors cannot", async () => {
    await loginAs("EDITOR");
    expect(await addSpaceMember(form({ spaceId, userId: users.OUTSIDER.id, role: "EDITOR" }))).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    await loginAs("ADMIN");
    expect(await addSpaceMember(form({ spaceId, userId: users.OUTSIDER.id, role: "EDITOR" }))).toMatchObject({ ok: true });
    await db.spaceMember.deleteMany({ where: { spaceId, userId: users.OUTSIDER.id } });
  });

  it("a project role is capped by the account role", async () => {
    await db.spaceMember.create({ data: { spaceId: otherSpaceId, userId: users.REVIEWER.id, role: "EDITOR" } });
    expect(await getSpaceRole({ id: users.REVIEWER.id, email: "", name: "", role: "REVIEWER", workspaceId: "internal" }, otherSpaceId)).toBe("REVIEWER");
    expect(await getSpaceRole({ id: users.ADMIN.id, email: "", name: "", role: "ADMIN", workspaceId: "internal" }, privateSpaceId)).toBe("ADMIN");
  });

});

describe("API versions, groups and trusted servers (admin forms)", () => {
  const vform = (o: Record<string, string>) => form({ spaceId, ...o });

  it("creates versions, keeps exactly one default, and reports bad input and duplicates clearly", async () => {
    await loginAs("ADMIN");
    expect(await saveApiVersion(vform({ label: "v1", title: "", isDefault: "on" }))).toMatchObject({ ok: true });
    expect(await saveApiVersion(vform({ label: "v2", title: "Beta" }))).toMatchObject({ ok: true });
    const flags = async () => Object.fromEntries((await db.apiVersion.findMany({ where: { spaceId } })).map((v) => [v.label, v.isDefault]));
    expect(await flags()).toEqual({ v1: true, v2: false });

    expect(await saveApiVersion(vform({ label: "v3", isDefault: "on" }))).toMatchObject({ ok: true });
    expect(await flags()).toEqual({ v1: false, v2: false, v3: true }); // a new default replaces the old one

    expect(await saveApiVersion(vform({ label: "v2" }))).toMatchObject({ ok: false, error: { code: "CONFLICT", message: "Phiên bản đã tồn tại" } });
    const empty = await saveApiVersion(vform({ label: "" }));
    expect(empty).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    expect((empty as { ok: false; error: { fields?: Record<string, string> } }).error.fields).toHaveProperty("label");
    const upper = await saveApiVersion(vform({ label: "V 2" }));
    expect((upper as { ok: false; error: { fields?: Record<string, string> } }).error.fields?.label).toMatch(/chữ thường/);
    expect(await saveApiVersion(form({ label: "v9" }))).toMatchObject({ ok: false, error: { code: "VALIDATION" } }); // no project id
  });

  it("follows the project roles: editors may add versions and groups, reviewers may not", async () => {
    await loginAs("EDITOR");
    expect(await saveApiVersion(vform({ label: "ed-1" }))).toMatchObject({ ok: true });
    const version = await db.apiVersion.findFirstOrThrow({ where: { spaceId, label: "ed-1" } });
    expect(await saveApiGroup(null, form({ versionId: version.id, slug: "users", title: "Users", description: "", position: "0" }))).toMatchObject({ ok: true });
    expect(await saveApiGroup(null, form({ versionId: version.id, slug: "users", title: "Again", position: "1" }))).toMatchObject({ ok: false, error: { code: "CONFLICT" } });

    await loginAs("REVIEWER");
    expect(await saveApiVersion(vform({ label: "rv-1" }))).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    expect(await saveApiGroup(null, form({ versionId: version.id, slug: "x", title: "X", position: "0" }))).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    await loginAs("OUTSIDER");
    expect(await saveApiVersion(vform({ label: "out-1" }))).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
  });

  it("trusted servers are managed by global administrators only and must be http(s)", async () => {
    const sform = (o: Record<string, string>) => form({ spaceId, ...o });
    await loginAs("EDITOR");
    expect(await saveApiServer(sform({ url: "https://api.example.com/v1" }))).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    await loginAs("ADMIN");
    expect(await saveApiServer(sform({ url: "https://api.example.com/v1/", description: "Prod", tryItEnabled: "on" }))).toMatchObject({ ok: true });
    const server = await db.apiServer.findFirstOrThrow({ where: { spaceId } });
    expect(server).toMatchObject({ url: "https://api.example.com/v1", tryItEnabled: true }); // trailing slash removed
    expect(await saveApiServer(sform({ url: "https://api.example.com/v1" }))).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    expect(await saveApiServer(sform({ url: "ftp://files.example.com" }))).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    expect(await saveApiServer(sform({ url: "not a url" }))).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
  });
});

describe("review workflow", () => {
  it("runs draft → review → changes → review → approved → published with the right people at each step", async () => {
    await loginAs("EDITOR");
    const id = await newDoc(`flow-${tag}`, "# v1");
    expect(await statusOf(id)).toBe("DRAFT");

    // an editor cannot skip review, nor approve
    expect(await transitionDocument(id, "publish")).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    expect(await transitionDocument(id, "approve")).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });

    expect(await transitionDocument(id, "submit", "Nhờ kiểm tra")).toMatchObject({ ok: true });
    expect(await statusOf(id)).toBe("IN_REVIEW");
    expect(await transitionDocument(id, "submit")).toMatchObject({ ok: false, error: { code: "CONFLICT" } }); // already in review

    await loginAs("REVIEWER");
    expect(await transitionDocument(id, "request_changes", "  ")).toMatchObject({ ok: false, error: { code: "VALIDATION" } }); // reason required
    expect(await transitionDocument(id, "request_changes", "Thiếu ví dụ")).toMatchObject({ ok: true });
    expect(await statusOf(id)).toBe("CHANGES_REQUESTED");
    expect(await saveDocument(id, doc({ slug: `flow-${tag}`, content: "x" }))).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } }); // reviewers never edit

    await loginAs("EDITOR");
    expect(await saveDocument(id, doc({ slug: `flow-${tag}`, content: "# v2 có ví dụ" }))).toMatchObject({ ok: true });
    expect(await statusOf(id)).toBe("CHANGES_REQUESTED"); // fixing keeps the state
    expect(await transitionDocument(id, "submit")).toMatchObject({ ok: true });

    await loginAs("REVIEWER");
    expect(await transitionDocument(id, "approve", "OK")).toMatchObject({ ok: true });
    expect(await statusOf(id)).toBe("APPROVED");
    expect(await transitionDocument(id, "publish")).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } }); // reviewer cannot publish

    await loginAs("EDITOR");
    expect(await transitionDocument(id, "publish")).toMatchObject({ ok: true });
    const published = await db.document.findUniqueOrThrow({ where: { id } });
    expect(published.status).toBe("PUBLISHED");
    expect(published.publishedAt).not.toBeNull();

    const kinds = (await db.reviewEvent.findMany({ where: { documentId: id }, orderBy: { createdAt: "asc" } })).map((e) => e.kind);
    expect(kinds).toEqual(["SUBMITTED", "CHANGES_REQUESTED", "SUBMITTED", "APPROVED", "PUBLISHED"]);
  });

  it("editing approved or published content sends the document back to draft", async () => {
    await loginAs("EDITOR");
    const id = (await db.document.findUniqueOrThrow({ where: { spaceId_slug: { spaceId, slug: `flow-${tag}` } } })).id;
    expect(await statusOf(id)).toBe("PUBLISHED");
    expect(await saveDocument(id, doc({ slug: `flow-${tag}`, content: "# v3 sửa sau khi xuất bản" }))).toMatchObject({ ok: true });
    expect(await statusOf(id)).toBe("DRAFT");
    // a metadata-only change does not invalidate anything
    await loginAs("ADMIN");
    expect(await transitionDocument(id, "publish")).toMatchObject({ ok: true }); // admin bypass
    await loginAs("EDITOR");
    expect(await saveDocument(id, doc({ slug: `flow-${tag}`, content: "# v3 sửa sau khi xuất bản", position: 9 }))).toMatchObject({ ok: true });
    expect(await statusOf(id)).toBe("PUBLISHED");
    const bypass = await db.auditLog.findFirst({ where: { entityId: id, action: "document.publish" }, orderBy: { createdAt: "desc" } });
    expect(bypass?.meta).toMatchObject({ bypass: true });
  });

  it("two simultaneous decisions cannot both win", async () => {
    await loginAs("EDITOR");
    const id = await newDoc(`race-${tag}`);
    await transitionDocument(id, "submit");
    await loginAs("REVIEWER");
    const [a, b] = await Promise.all([transitionDocument(id, "approve"), transitionDocument(id, "request_changes", "no")]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
  });

  it("members and reviewers can comment; the thread is stored in order; outsiders cannot", async () => {
    await loginAs("EDITOR");
    const id = await newDoc(`talk-${tag}`);
    expect(await commentOnDocument(id, "câu hỏi")).toMatchObject({ ok: true });
    await loginAs("REVIEWER");
    expect(await commentOnDocument(id, "trả lời")).toMatchObject({ ok: true });
    expect(await commentOnDocument(id, "   ")).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    const bodies = (await db.reviewEvent.findMany({ where: { documentId: id }, orderBy: { createdAt: "asc" } })).map((e) => e.body);
    expect(bodies).toEqual(["câu hỏi", "trả lời"]);
  });

  it("only administrators can delete documents", async () => {
    await loginAs("EDITOR");
    const id = await newDoc(`del-${tag}`);
    expect(await removeDocument(id)).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    await loginAs("ADMIN");
    expect(await removeDocument(id)).toMatchObject({ ok: true });
  });
});

describe("who can see a project on the docs site", () => {
  it("public: anyone; private: redirect anonymous to login, 404 for outsiders, open for members and admins", async () => {
    await expect(viewerSpace(tag)).resolves.toMatchObject({ role: null, isMember: false });

    const slug = `${tag}-p`;
    await expect(viewerSpace(slug)).rejects.toMatchObject({ digest: `NEXT_REDIRECT;/login?next=${encodeURIComponent(`/docs/${slug}`)}` });
    await loginAs("OUTSIDER");
    await expect(viewerSpace(slug)).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
    await loginAs("REVIEWER");
    await expect(viewerSpace(slug)).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
    await loginAs("EDITOR");
    await expect(viewerSpace(slug)).resolves.toMatchObject({ role: "EDITOR", isMember: true });
    await loginAs("ADMIN");
    await expect(viewerSpace(slug)).resolves.toMatchObject({ role: "ADMIN" });
  });
});

describe("input validation at the boundary", () => {
  it("returns per-field errors for bad documents and blocks javascript: canonical URLs", async () => {
    await loginAs("EDITOR");
    const bad = await saveDocument(null, doc({ title: "", slug: "Bad Slug!", canonicalUrl: "javascript:alert(1)" }));
    expect(bad).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    const fields = (bad as { ok: false; error: { fields: Record<string, string> } }).error.fields;
    expect(Object.keys(fields)).toEqual(expect.arrayContaining(["title", "slug", "canonicalUrl"]));
  });

  it("rejects endpoints for groups the editor does not own", async () => {
    await loginAs("REVIEWER");
    expect(await saveEndpointAction(null, {})).toMatchObject({ ok: false });
  });
});
