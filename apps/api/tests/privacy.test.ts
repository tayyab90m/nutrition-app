import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app";
import { onboard, registerUser } from "./helpers";

/** PLAN.md §14: export, delete, and a consent trail that survives the delete. */
describe("GDPR export, deletion and the consent log", () => {
  let app: FastifyInstance;

  before(async () => {
    app = await buildApp({ logger: false });
    await app.ready();
  });

  after(async () => {
    await app.close();
  });

  it("exports everything it holds, and nothing it should not", async () => {
    const user = await registerUser(app);
    await onboard(app, user);
    await app.inject({
      method: "POST",
      url: "/v1/plans/generate?tier=medium",
      headers: user.headers,
    });
    await app.inject({
      method: "POST",
      url: "/v1/logs",
      headers: user.headers,
      payload: { name: "Lassi", grams: 250, kcal: 150, proteinG: 7, fatG: 4, carbsG: 20 },
    });
    await app.inject({
      method: "POST",
      url: "/v1/weigh-ins",
      headers: user.headers,
      payload: { weightKg: 81.5, measuredOn: "2026-05-01" },
    });

    const response = await app.inject({
      method: "GET",
      url: "/v1/privacy/export",
      headers: user.headers,
    });

    assert.equal(response.statusCode, 200);
    assert.ok(response.headers["content-disposition"]?.includes("attachment"));
    const body = response.json();
    assert.equal(body.format, "nutrifree.export.v1");
    assert.equal(body.user.id, user.userId);
    assert.ok(body.profile);
    assert.ok(body.targets.length >= 1);
    assert.ok(body.plans.length >= 1);
    assert.equal(body.foodLogs.length, 1);
    assert.equal(body.weighIns.length, 1);
    assert.ok(body.sessions.length >= 1);
    // Token material must never be in an export, hash or not.
    assert.equal(response.body.includes("tokenHash"), false);
    assert.equal(response.body.includes("passwordHash"), false);
  });

  it("logs the export as a consent event", async () => {
    const user = await registerUser(app);
    await app.inject({
      method: "GET",
      url: "/v1/privacy/export",
      headers: user.headers,
    });

    const response = await app.inject({
      method: "GET",
      url: "/v1/privacy/consent",
      headers: user.headers,
    });
    const kinds = (response.json().consents as { kind: string }[]).map((c) => c.kind);
    assert.ok(kinds.includes("data-export"));
  });

  it("records a consent decision, granted or withdrawn", async () => {
    const user = await registerUser(app);

    const granted = await app.inject({
      method: "POST",
      url: "/v1/privacy/consent",
      headers: user.headers,
      payload: { kind: "photo-upload", granted: true },
    });
    const withdrawn = await app.inject({
      method: "POST",
      url: "/v1/privacy/consent",
      headers: user.headers,
      payload: { kind: "photo-upload", granted: false, detail: "changed my mind" },
    });

    assert.equal(granted.statusCode, 201);
    assert.equal(withdrawn.statusCode, 201);
    const listed = await app.inject({
      method: "GET",
      url: "/v1/privacy/consent",
      headers: user.headers,
    });
    const photo = (listed.json().consents as { kind: string; granted: boolean }[])
      .filter((c) => c.kind === "photo-upload");
    assert.equal(photo.length, 2);
  });

  it("refuses to delete an account without the typed confirmation", async () => {
    const user = await registerUser(app);

    const noBody = await app.inject({
      method: "DELETE",
      url: "/v1/privacy/account",
      headers: user.headers,
    });
    const wrongWords = await app.inject({
      method: "DELETE",
      url: "/v1/privacy/account",
      headers: user.headers,
      payload: { confirm: "please delete" },
    });

    assert.equal(noBody.statusCode, 400);
    assert.equal(wrongWords.statusCode, 400);
    assert.notEqual(
      await app.prisma.user.findUnique({ where: { id: user.userId } }),
      null,
    );
  });

  it("deletes the account and everything that hangs off it", async () => {
    const user = await registerUser(app);
    await onboard(app, user);
    await app.inject({
      method: "POST",
      url: "/v1/plans/generate?tier=medium",
      headers: user.headers,
    });
    await app.inject({
      method: "POST",
      url: "/v1/logs",
      headers: user.headers,
      payload: { name: "Kheer", grams: 150, kcal: 220, proteinG: 5, fatG: 7, carbsG: 34 },
    });

    const response = await app.inject({
      method: "DELETE",
      url: "/v1/privacy/account",
      headers: user.headers,
      payload: { confirm: "DELETE MY ACCOUNT" },
    });
    assert.equal(response.statusCode, 200);
    assert.equal(response.json().deleted, true);

    const { userId } = user;
    assert.equal(await app.prisma.user.findUnique({ where: { id: userId } }), null);
    assert.equal(await app.prisma.profile.count({ where: { userId } }), 0);
    assert.equal(await app.prisma.target.count({ where: { userId } }), 0);
    assert.equal(await app.prisma.plan.count({ where: { userId } }), 0);
    assert.equal(await app.prisma.foodLog.count({ where: { userId } }), 0);
    assert.equal(await app.prisma.session.count({ where: { userId } }), 0);
    assert.equal(await app.prisma.credential.count({ where: { userId } }), 0);
  });

  it("keeps the deletion itself on record, with no user attached", async () => {
    const user = await registerUser(app);
    await app.inject({
      method: "DELETE",
      url: "/v1/privacy/account",
      headers: user.headers,
      payload: { confirm: "DELETE MY ACCOUNT" },
    });

    // The consent row survives with a null userId: we can prove a deletion
    // happened without keeping anything that says who it was.
    const orphaned = await app.prisma.consentLog.findMany({
      where: { kind: "account-deletion", userId: null },
    });
    assert.ok(orphaned.length >= 1);
  });

  it("will not let a deleted account sign in or refresh again", async () => {
    const user = await registerUser(app);
    await app.inject({
      method: "DELETE",
      url: "/v1/privacy/account",
      headers: user.headers,
      payload: { confirm: "DELETE MY ACCOUNT" },
    });

    const login = await app.inject({
      method: "POST",
      url: "/v1/auth/login",
      payload: { email: user.email, password: "correct-horse-battery" },
    });
    const refresh = await app.inject({
      method: "POST",
      url: "/v1/auth/refresh",
      payload: { refreshToken: user.refreshToken },
    });

    assert.equal(login.statusCode, 401);
    assert.equal(refresh.statusCode, 401);
  });
});
