import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app";
import { login, registerUser } from "./helpers";

describe("refresh token rotation and reuse detection", () => {
  let app: FastifyInstance;

  before(async () => {
    app = await buildApp({ logger: false });
    await app.ready();
  });

  after(async () => {
    await app.close();
  });

  async function refresh(token: string) {
    return app.inject({
      method: "POST",
      url: "/v1/auth/refresh",
      payload: { refreshToken: token, tokenDelivery: "body" },
    });
  }

  it("rotates the pair and keeps the session id", async () => {
    const user = await registerUser(app);
    const response = await refresh(user.refreshToken);

    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.notEqual(body.refreshToken, user.refreshToken);
    assert.equal(body.sessionId, user.sessionId);
    assert.equal(body.user.id, user.userId);
  });

  it("rejects a rotated token and revokes the whole session family", async () => {
    const user = await registerUser(app);

    const first = await refresh(user.refreshToken);
    assert.equal(first.statusCode, 200);
    const rotated = first.json().refreshToken as string;

    // The replay: the original token, already exchanged.
    const replay = await refresh(user.refreshToken);
    assert.equal(replay.statusCode, 401);
    assert.equal(replay.json().error.code, "refresh-token-reused");

    // The session is gone, so the token handed out by the honest refresh is
    // dead too — we cannot tell the thief from the victim, so neither wins.
    const afterReplay = await refresh(rotated);
    assert.equal(afterReplay.statusCode, 401);

    const session = await app.prisma.session.findUniqueOrThrow({
      where: { id: user.sessionId },
    });
    assert.notEqual(session.revokedAt, null);
    assert.equal(session.revokedReason, "reuse-detected");
  });

  it("keeps a replay on one device from touching the other", async () => {
    const user = await registerUser(app);
    const phone = await login(app, user.email);
    const desktop = await login(app, user.email);

    const rotated = await refresh(phone.refreshToken);
    assert.equal(rotated.statusCode, 200);
    const replay = await refresh(phone.refreshToken);
    assert.equal(replay.statusCode, 401);

    // Two devices refreshing at the same time is the whole point of a
    // per-session token family.
    const desktopRefresh = await refresh(desktop.refreshToken);
    assert.equal(desktopRefresh.statusCode, 200);

    const stillIn = await app.inject({
      method: "GET",
      url: "/v1/auth/me",
      headers: { authorization: `Bearer ${desktopRefresh.json().accessToken}` },
    });
    assert.equal(stillIn.statusCode, 200);
  });

  it("refreshes two devices independently, over and over", async () => {
    const user = await registerUser(app);
    const phone = await login(app, user.email);
    const desktop = await login(app, user.email);

    let phoneToken = phone.refreshToken;
    let desktopToken = desktop.refreshToken;

    for (let round = 0; round < 3; round += 1) {
      const a = await refresh(phoneToken);
      const b = await refresh(desktopToken);
      assert.equal(a.statusCode, 200, `phone round ${round}`);
      assert.equal(b.statusCode, 200, `desktop round ${round}`);
      phoneToken = a.json().refreshToken;
      desktopToken = b.json().refreshToken;
      assert.equal(a.json().sessionId, phone.sessionId);
      assert.equal(b.json().sessionId, desktop.sessionId);
    }
  });

  it("rejects a refresh token that was never issued", async () => {
    const response = await refresh("not.a.token");
    assert.equal(response.statusCode, 401);
  });

  it("rejects a refresh after the session was logged out", async () => {
    const user = await registerUser(app);
    await app.inject({
      method: "POST",
      url: "/v1/auth/logout",
      headers: user.headers,
    });

    const response = await refresh(user.refreshToken);
    assert.equal(response.statusCode, 401);
  });

  it("never stores the raw refresh token", async () => {
    const user = await registerUser(app);
    const rows = await app.prisma.refreshToken.findMany({
      where: { sessionId: user.sessionId },
    });

    assert.equal(rows.length, 1);
    assert.notEqual(rows[0]!.tokenHash, user.refreshToken);
    // SHA-256, hex.
    assert.match(rows[0]!.tokenHash, /^[0-9a-f]{64}$/);
  });
});
