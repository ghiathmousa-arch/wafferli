import { z } from "zod";
import { firstNameSchema, passwordSchema, phoneSchema } from "./fields";

export const ROLES = ["CUSTOMER", "STORE_OWNER", "ADMIN", "COURIER"] as const;
export type UserRole = (typeof ROLES)[number];

/** Request headers shared by the API and the app. */
export const APP_VERSION_HEADER = "X-App-Version";
export const DEVICE_ID_HEADER = "X-Device-Id";
export const CSRF_HEADER = "X-CSRF-Token";
export const REQUEST_ID_HEADER = "X-Request-Id";
/** Readable by the panels' JavaScript, which copies it into CSRF_HEADER. */
export const CSRF_COOKIE = "wf_csrf";

/**
 * Without an invite this creates a customer. With one it creates a store owner.
 * Admin accounts are never created through the API.
 */
export const registerSchema = z.object({
  firstName: firstNameSchema,
  phone: phoneSchema,
  password: passwordSchema,
  inviteToken: z.string().min(20).max(200).optional(),
});

/** What an invite link says before anybody signs up with it. */
export const inviteTokenSchema = z.object({ token: z.string().min(20).max(200) });
export interface InviteDetails {
  storeName: string | null;
  phone: string | null;
  expiresAt: string;
}

export const loginSchema = z.object({
  phone: phoneSchema,
  // No minimum here: a short password is simply wrong, not a hint about the rules.
  password: z.string().min(1, "اكتب كلمة السر").max(128),
});

export const changePasswordSchema = z
  .object({ currentPassword: loginSchema.shape.password, newPassword: passwordSchema })
  .refine(({ currentPassword, newPassword }) => currentPassword !== newPassword, {
    path: ["newPassword"],
    error: "اختار كلمة سر جديدة غير القديمة",
  });

/** The app sends its refresh token in the body; the panels use a cookie instead. */
export const refreshSchema = z.object({ refreshToken: z.string().min(20).max(200).optional() });
export const logoutSchema = refreshSchema;

export type RegisterInput = z.input<typeof registerSchema>;
export type ChangePasswordInput = z.input<typeof changePasswordSchema>;
export type LoginInput = z.input<typeof loginSchema>;

export interface AuthUser {
  id: string;
  firstName: string;
  phone: string;
  role: UserRole;
  mustChangePassword: boolean;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

/** `tokens` is present for the app only; the panels get HttpOnly cookies. */
export interface AuthResult {
  user: AuthUser;
  tokens?: AuthTokens;
}
