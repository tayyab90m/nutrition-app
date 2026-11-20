import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { FastifyInstance } from "fastify";
import { env } from "../src/config/env";
import { hashToken } from "../src/utils/hash";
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

  it("recovers the same account on a new device using an expiring, single-use link", async (test) => {
    const email = uniqueEmail("recovery");
    const previous = { RESEND_API_KEY: env.RESEND_API_KEY, RECOVERY_FROM_EMAIL: env.RECOVERY_FROM_EMAIL };
    Object.assign(env, { RESEND_API_KEY: "fake-test-key", RECOVERY_FROM_EMAIL: "plans@nutrifree.test" });
    test.after(() => { Object.assign(env, previous); });

    let token: string | null = null;
    const mail = test.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
      assert.equal(url, "https://api.resend.com/emails");
      const body = JSON.parse(String(init.body));
      assert.deepEqual(body.to, [email]);
      token = new URL(body.text.split("\n").find((line: string) => line.startsWith("http"))!).hash.split("=")[1] ?? null;
      return new Response("{}", { status: 200 });
    });
    const enrolled = await app.inject({ method: "POST", url: "/v1/auth/email", payload: { email } });
    assert.equal(enrolled.statusCode, 201);
    const userId = enrolled.json().user.id;
    const request = (address: string) => app.inject({ method: "POST", url: "/v1/auth/recovery/request", payload: { email: address } });
    const verify = (value: string | null) => app.inject({ method: "POST", url: "/v1/auth/recovery/verify", payload: { token: value } });

    assert.equal((await request(email.toUpperCase())).statusCode, 202);
    assert.equal((await request(email)).statusCode, 202);
    assert.equal((await request(uniqueEmail("unknown"))).statusCode, 202);
    assert.equal(mail.mock.callCount(), 1);
    assert.ok(token);
    const record = await app.prisma.emailRecoveryLink.findUniqueOrThrow({ where: { userId } });
    assert.equal(record.tokenHash, hashToken(token));
    await app.prisma.emailRecoveryLink.update({ where: { userId }, data: { expiresAt: new Date(0), requestedAt: new Date(0) } });
    assert.equal((await verify(token)).statusCode, 401);
    assert.equal((await request(email)).statusCode, 202);

    const [first, second] = await Promise.all([verify(token), verify(token)]);
    const recovered = first.statusCode === 200 ? first : second;
    assert.deepEqual([first.statusCode, second.statusCode].sort(), [200, 401]);
    assert.equal(recovered.json().user.id, userId);
    assert.equal(recovered.json().user.emailVerified, true);
    assert.ok(recovered.cookies.some((cookie) => cookie.name === "nf_at" && cookie.httpOnly));
    assert.equal(await app.prisma.session.count({ where: { userId, revokedAt: null } }), 1);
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
