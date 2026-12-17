import type { SignedUpload } from "@wafferli/shared";
import { api } from "@/lib/api/client";
import { ApiRequestError, clientError } from "@/lib/api/errors";

const MAX_SIDE = 1600;
const TARGET_MB = 0.3;
const UPLOAD_TIMEOUT_MS = 60_000;

const imageError = (message: string) => new ApiRequestError("INVALID_IMAGE", message, 0);

/** Smaller before it is sent, which saves the store's mobile data. */
export async function compressImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) throw imageError("اختار صورة، مو ملف تاني");
  // Only loaded when somebody picks a picture.
  const { default: compress } = await import("browser-image-compression");
  try {
    return await compress(file, {
      maxWidthOrHeight: MAX_SIDE,
      maxSizeMB: TARGET_MB,
      // Its worker loads a script from a CDN, which the panels' CSP blocks.
      useWebWorker: false,
      // WebP keeps the transparent background that many logos have.
      fileType: file.type === "image/jpeg" ? "image/jpeg" : "image/webp",
    });
  } catch {
    throw imageError("ما قدرنا نفتح هالصورة، جرّب صورة تانية");
  }
}

/** Sends a compressed image straight to Cloudinary and returns its address. */
export async function uploadImage(file: File): Promise<string> {
  const { uploadUrl, fields, maxBytes } = await api<SignedUpload>("/store/uploads/sign", {
    method: "POST",
  });
  if (file.size > maxBytes) throw imageError("الصورة كبيرة كتير، جرّب صورة أصغر");

  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.append(name, value);
  body.append("file", file);

  const timeout = AbortSignal.timeout(UPLOAD_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(uploadUrl, { method: "POST", body, signal: timeout });
  } catch {
    throw clientError(timeout.aborted ? "TIMEOUT" : "NETWORK_ERROR");
  }
  const answer = (await response.json().catch(() => null)) as { secure_url?: unknown } | null;
  if (!response.ok || typeof answer?.secure_url !== "string") {
    throw imageError("ما انرفعت الصورة، جرّب مرة تانية");
  }
  return answer.secure_url;
}
