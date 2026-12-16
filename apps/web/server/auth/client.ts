import { randomUUID } from "node:crypto";
import { APP_VERSION_HEADER, DEVICE_ID_HEADER } from "@wafferli/shared";
import type { NextRequest } from "next/server";

export interface ClientInfo {
  /** The app gets tokens in the response body; browsers get HttpOnly cookies. */
  isApp: boolean;
  appVersion: string | null;
  deviceId: string;
  /** False when the client sent none and this one was made up for the session. */
  hasDeviceId: boolean;
  userAgent: string | null;
  ip: string;
}

const DEVICE_ID = /^[\w-]{8,64}$/;

/** On Vercel these headers are set by the platform and cannot be forged. */
export function getClientIp(request: NextRequest): string {
  return (
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}

export function getClientInfo(request: NextRequest): ClientInfo {
  const appVersion = request.headers.get(APP_VERSION_HEADER)?.slice(0, 20) ?? null;
  const deviceId = request.headers.get(DEVICE_ID_HEADER);
  const hasDeviceId = deviceId !== null && DEVICE_ID.test(deviceId);
  return {
    isApp: appVersion !== null,
    appVersion,
    deviceId: hasDeviceId ? deviceId : randomUUID(),
    hasDeviceId,
    userAgent: request.headers.get("user-agent")?.slice(0, 300) ?? null,
    ip: getClientIp(request),
  };
}
