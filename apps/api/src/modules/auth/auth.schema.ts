import { z } from "zod";

/**
 * Cookies are the transport for the PWA. Non-browser clients opt in to getting
 * the tokens in the body instead; browsers never should, which is why it is
 * off by default rather than always on.
 */
export const tokenDelivery = z.enum(["cookie", "body"]).default("cookie");

export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters")
  .max(256);

export const registerBodySchema = z.object({
  email: z.string().email(),
  password: passwordSchema,
  region: z.string().length(2).optional(),
  locale: z.string().min(2).max(10).optional(),
  tokenDelivery,
});
export type RegisterBody = z.infer<typeof registerBodySchema>;

export const loginBodySchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  tokenDelivery,
});
export type LoginBody = z.infer<typeof loginBodySchema>;

export const guestBodySchema = z.object({
  email: z.string().trim().email().max(254).optional(),
  region: z.string().length(2).optional(),
  locale: z.string().min(2).max(10).optional(),
  tokenDelivery,
});
export type GuestBody = z.infer<typeof guestBodySchema>;

export const upgradeBodySchema = z.object({
  email: z.string().email(),
  password: passwordSchema,
  tokenDelivery,
});
export type UpgradeBody = z.infer<typeof upgradeBodySchema>;

/** The refresh token normally arrives as a cookie; the body is for the rest. */
export const refreshBodySchema = z.object({
  refreshToken: z.string().min(1).optional(),
  renewalId: z.string().uuid().optional(),
  tokenDelivery,
});
export type RefreshBody = z.infer<typeof refreshBodySchema>;

export interface PublicUser {
  id: string;
  kind: "guest" | "registered";
  email: string | null;
  emailVerified: boolean;
  region: string;
  locale: string;
  createdAt: string;
}

export function toPublicUser(user: {
  id: string;
  kind: "guest" | "registered";
  email: string | null;
  emailVerifiedAt: Date | null;
  region: string;
  locale: string;
  createdAt: Date;
}): PublicUser {
  return {
    id: user.id,
    kind: user.kind,
    email: user.email,
    emailVerified: user.emailVerifiedAt !== null,
    region: user.region,
    locale: user.locale,
    createdAt: user.createdAt.toISOString(),
  };
}
