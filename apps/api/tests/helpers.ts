import type { FastifyInstance } from "fastify";
import type { ProfileBody } from "../src/modules/profile/profile.schema";

/** A profile good enough to compute real targets from. */
export const SAMPLE_PROFILE: ProfileBody = {
  heightCm: 175,
  weightKg: 82,
  age: 31,
  sex: "male",
  activity: "moderate",
  goal: "lose",
  region: "PK",
  dailyBudget: 700,
};

export interface Identity {
  userId: string;
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  /** Header set that authenticates as this identity, bearer-style. */
  headers: Record<string, string>;
}

let counter = 0;

export function uniqueEmail(prefix = "user"): string {
  counter += 1;
  return `${prefix}-${Date.now()}-${counter}@nutrifree.test`;
}

export const PASSWORD = "correct-horse-battery";

function identityFrom(body: {
  user: { id: string };
  accessToken: string;
  refreshToken: string;
  sessionId: string;
}): Identity {
  return {
    userId: body.user.id,
    accessToken: body.accessToken,
    refreshToken: body.refreshToken,
    sessionId: body.sessionId,
    headers: { authorization: `Bearer ${body.accessToken}` },
  };
}

/** Register a fresh account and return everything needed to act as it. */
export async function registerUser(
  app: FastifyInstance,
  email = uniqueEmail(),
): Promise<Identity & { email: string }> {
  const response = await app.inject({
    method: "POST",
    url: "/v1/auth/register",
    payload: { email, password: PASSWORD, tokenDelivery: "body" },
  });
  if (response.statusCode !== 201) {
    throw new Error(`register failed: ${response.statusCode} ${response.body}`);
  }
  return { ...identityFrom(response.json()), email };
}

export async function createGuest(app: FastifyInstance): Promise<Identity> {
  const response = await app.inject({
    method: "POST",
    url: "/v1/auth/guest",
    payload: { tokenDelivery: "body" },
  });
  if (response.statusCode !== 201) {
    throw new Error(`guest failed: ${response.statusCode} ${response.body}`);
  }
  return identityFrom(response.json());
}

export async function login(
  app: FastifyInstance,
  email: string,
  password = PASSWORD,
): Promise<Identity> {
  const response = await app.inject({
    method: "POST",
    url: "/v1/auth/login",
    payload: { email, password, tokenDelivery: "body" },
  });
  if (response.statusCode !== 200) {
    throw new Error(`login failed: ${response.statusCode} ${response.body}`);
  }
  return identityFrom(response.json());
}

export async function putProfile(
  app: FastifyInstance,
  identity: Identity,
  profile: Partial<ProfileBody> = {},
) {
  const response = await app.inject({
    method: "PUT",
    url: "/v1/profile",
    headers: identity.headers,
    payload: { ...SAMPLE_PROFILE, ...profile },
  });
  if (response.statusCode !== 200) {
    throw new Error(`profile failed: ${response.statusCode} ${response.body}`);
  }
  return response.json();
}

/** Profile + computed target, the usual starting point for the domain tests. */
export async function onboard(
  app: FastifyInstance,
  identity: Identity,
  profile: Partial<ProfileBody> = {},
) {
  await putProfile(app, identity, profile);
  const response = await app.inject({
    method: "POST",
    url: "/v1/targets/compute",
    headers: identity.headers,
  });
  if (response.statusCode !== 200) {
    throw new Error(`compute failed: ${response.statusCode} ${response.body}`);
  }
  return response.json();
}
