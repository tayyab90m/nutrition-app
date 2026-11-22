import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { FastifyInstance } from "fastify";
import { hashToken, randomToken } from "../src/utils/hash";
import { buildApp } from "../src/app";
import { PASSWORD, createGuest, login, registerUser, uniqueEmail } from "./helpers";

describe("auth", () => {
  let app: FastifyInstance;

  before(async () => {
    app = await buildApp({ logger: false });
    await app.ready();
  });

  after(async () => {
    await app.close();
  });

  it("creates a guest with no credentials at all", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/v1/auth/guest",
      payload: {},
    });

    assert.equal(response.statusCode, 201);
    const body = response.json();
    assert.equal(body.user.kind, "guest");
    assert.equal(body.user.email, null);
    // Cookies are the transport; nothing leaks into the body unless asked.
    assert.equal(body.accessToken, undefined);
    assert.equal(body.refreshToken, undefined);
    const cookies = response.cookies.map((cookie) => cookie.name);
    assert.ok(cookies.includes("nf_at"));
    assert.ok(cookies.includes("nf_rt"));
  });

  it("opens the original saved state in a new browser using a single-use email code", async () => {
    const email = uniqueEmail("recovery");
    const enrolled = await app.inject({ method: "POST", url: "/v1/auth/email", payload: { email } });
    assert.equal(enrolled.statusCode, 201);
    const { user, sessionId } = enrolled.json();
    const state = { answers: { name: "Saved name" } };
    await app.prisma.accountState.create({ data: { userId: user.id, revision: 1, state } });

    const code = randomToken(9);
    const now = new Date();
    await app.prisma.emailRecoveryLink.create({
      data: {
        userId: user.id, email, tokenHash: hashToken(`${email}:${code}`),
        requestedAt: now, expiresAt: new Date(now.getTime() + 60_000),
      },
    });
    const url = "/v1/auth/recovery/confirm";
    const wrong = await app.inject({ method: "POST", url, payload: { email, code: randomToken(9) } });
    assert.equal(wrong.statusCode, 401);
    const confirmed = await app.inject({ method: "POST", url, payload: { email, code } });
    assert.equal(confirmed.statusCode, 200);
    assert.notEqual(confirmed.json().sessionId, sessionId);
    const access = confirmed.cookies.find((cookie) => cookie.name === "nf_at");
    assert.ok(access);
    const saved = await app.inject({ method: "GET", url: "/v1/sync", cookies: { nf_at: access.value } });
    assert.equal(saved.statusCode, 200);
    assert.deepEqual(saved.json(), { userId: user.id, revision: 1, state });
    const replay = await app.inject({ method: "POST", url, payload: { email, code } });
    assert.equal(replay.statusCode, 401);
  });

  it("sets httpOnly, SameSite auth cookies", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/v1/auth/guest",
      payload: {},
    });
    const access = response.cookies.find((cookie) => cookie.name === "nf_at");

    assert.ok(access);
    assert.equal(access.httpOnly, true);
    assert.equal(access.sameSite, "Lax");
    assert.equal(access.path, "/");
  });

  it("registers, rejects a duplicate email, and logs in", async () => {
    const email = uniqueEmail("dup");
    const first = await app.inject({
      method: "POST",
      url: "/v1/auth/register",
      payload: { email, password: PASSWORD, tokenDelivery: "body" },
    });
    assert.equal(first.statusCode, 201);
    assert.equal(first.json().user.kind, "registered");

    const second = await app.inject({
      method: "POST",
      url: "/v1/auth/register",
      payload: { email, password: PASSWORD },
    });
    assert.equal(second.statusCode, 409);

    const signedIn = await login(app, email);
    assert.ok(signedIn.accessToken);
  });

  it("stores passwords as argon2id and never returns the hash", async () => {
    const user = await registerUser(app);
    const credential = await app.prisma.credential.findUniqueOrThrow({
      where: { userId: user.userId },
    });

    assert.equal(credential.algo, "argon2id");
    assert.ok(credential.passwordHash.startsWith("$argon2id$"));

    const me = await app.inject({
      method: "GET",
      url: "/v1/auth/me",
      headers: user.headers,
    });
    assert.equal(me.statusCode, 200);
    assert.equal(me.body.includes(PASSWORD), false);
    assert.equal(me.body.includes("passwordHash"), false);
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    const user = await registerUser(app);

    const wrongPassword = await app.inject({
      method: "POST",
      url: "/v1/auth/login",
      payload: { email: user.email, password: "not-the-password" },
    });
    const unknownEmail = await app.inject({
      method: "POST",
      url: "/v1/auth/login",
      payload: { email: uniqueEmail("nobody"), password: PASSWORD },
    });

    assert.equal(wrongPassword.statusCode, 401);
    assert.equal(unknownEmail.statusCode, 401);
    assert.equal(
      wrongPassword.json().error.message,
      unknownEmail.json().error.message,
    );
  });

  it("rejects a request with no token", async () => {
    const response = await app.inject({ method: "GET", url: "/v1/auth/me" });
    assert.equal(response.statusCode, 401);
  });

  it("rejects an access token signed with the refresh secret", async () => {
    const user = await registerUser(app);
    const response = await app.inject({
      method: "GET",
      url: "/v1/auth/me",
      headers: { authorization: `Bearer ${user.refreshToken}` },
    });

    assert.equal(response.statusCode, 401);
  });

  it("ends only the device that logged out", async () => {
    const user = await registerUser(app);
    const phone = await login(app, user.email);
    const desktop = await login(app, user.email);

    const loggedOut = await app.inject({
      method: "POST",
      url: "/v1/auth/logout",
      headers: phone.headers,
    });
    assert.equal(loggedOut.statusCode, 200);

    const phoneAfter = await app.inject({
      method: "GET",
      url: "/v1/auth/me",
      headers: phone.headers,
    });
    const desktopAfter = await app.inject({
      method: "GET",
      url: "/v1/auth/me",
      headers: desktop.headers,
    });

    assert.equal(phoneAfter.statusCode, 401);
    assert.equal(desktopAfter.statusCode, 200);
  });

  it("lists live sessions and can end one by id", async () => {
    const user = await registerUser(app);
    const second = await login(app, user.email);

    const listed = await app.inject({
      method: "GET",
      url: "/v1/auth/sessions",
      headers: second.headers,
    });
    assert.equal(listed.statusCode, 200);
    const sessions = listed.json().sessions as { id: string; current: boolean }[];
    assert.ok(sessions.length >= 2);
    assert.equal(sessions.filter((s) => s.current).length, 1);

    const other = sessions.find((s) => !s.current)!;
    const revoked = await app.inject({
      method: "DELETE",
      url: `/v1/auth/sessions/${other.id}`,
      headers: second.headers,
    });
    assert.equal(revoked.statusCode, 200);

    const stillMine = await app.inject({
      method: "GET",
      url: "/v1/auth/me",
      headers: second.headers,
    });
    assert.equal(stillMine.statusCode, 200);
  });

  it("will not let one user end another user's session", async () => {
    const alice = await registerUser(app);
    const bob = await registerUser(app);

    const response = await app.inject({
      method: "DELETE",
      url: `/v1/auth/sessions/${bob.sessionId}`,
      headers: alice.headers,
    });

    assert.equal(response.statusCode, 404);
    const bobStillIn = await app.inject({
      method: "GET",
      url: "/v1/auth/me",
      headers: bob.headers,
    });
    assert.equal(bobStillIn.statusCode, 200);
  });

  it("upgrades a guest into an account without losing their data", async () => {
    const guest = await createGuest(app);

    // Give the guest something to lose.
    await app.inject({
      method: "PUT",
      url: "/v1/profile",
      headers: guest.headers,
      payload: {
        heightCm: 168,
        weightKg: 61,
        age: 27,
        sex: "female",
        activity: "light",
        goal: "shape",
      },
    });
    const logged = await app.inject({
      method: "POST",
      url: "/v1/logs",
      headers: guest.headers,
      payload: { name: "Daal", grams: 200, kcal: 230, proteinG: 14, fatG: 5, carbsG: 32 },
    });
    assert.equal(logged.statusCode, 201);

    const email = uniqueEmail("upgraded");
    const upgraded = await app.inject({
      method: "POST",
      url: "/v1/auth/upgrade",
      headers: guest.headers,
      payload: { email, password: PASSWORD, tokenDelivery: "body" },
    });

    assert.equal(upgraded.statusCode, 200);
    const body = upgraded.json();
    // The same row, now with sign-in details: nothing was copied anywhere.
    assert.equal(body.user.id, guest.userId);
    assert.equal(body.user.kind, "registered");
    assert.equal(body.user.email, email);

    const signedIn = await login(app, email);
    assert.equal(signedIn.userId, guest.userId);

    const profile = await app.inject({
      method: "GET",
      url: "/v1/profile",
      headers: signedIn.headers,
    });
    assert.equal(profile.statusCode, 200);
    assert.equal(profile.json().profile.weightKg, 61);

    const logs = await app.inject({
      method: "GET",
      url: "/v1/logs",
      headers: signedIn.headers,
    });
    assert.equal(logs.json().logs.length, 1);
    assert.equal(logs.json().logs[0].name, "Daal");
  });

  it("refuses to upgrade onto an email that already exists", async () => {
    const existing = await registerUser(app);
    const guest = await createGuest(app);

    const response = await app.inject({
      method: "POST",
      url: "/v1/auth/upgrade",
      headers: guest.headers,
      payload: { email: existing.email, password: PASSWORD },
    });

    assert.equal(response.statusCode, 409);
  });
});
