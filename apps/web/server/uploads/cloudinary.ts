import { randomUUID } from "node:crypto";
import { IMAGE_FORMATS, IMAGE_MAX_BYTES, type SignedUpload } from "@wafferli/shared";
import { v2 as cloudinary } from "cloudinary";
import { ApiError } from "@/server/http/api-error";

function getConfig() {
  const {
    CLOUDINARY_CLOUD_NAME: cloudName,
    CLOUDINARY_API_KEY: apiKey,
    CLOUDINARY_API_SECRET: apiSecret,
  } = process.env;
  if (!cloudName || !apiKey || !apiSecret) throw new ApiError("UPLOADS_NOT_CONFIGURED");
  return { cloudName, apiKey, apiSecret };
}

const folderOf = (brandId: string) => `wafferli/stores/${brandId}`;

/**
 * Permission to upload one image into the store's folder, straight from the
 * browser. Cloudinary refuses it when any signed field is changed, and after an
 * hour. It cannot overwrite, so an approved image never changes afterwards.
 */
export function signUpload(brandId: string): SignedUpload {
  const { cloudName, apiKey, apiSecret } = getConfig();
  const signed = {
    allowed_formats: IMAGE_FORMATS.join(","),
    overwrite: "false",
    public_id: `${folderOf(brandId)}/${randomUUID()}`,
    timestamp: String(Math.floor(Date.now() / 1000)),
    transformation: "c_limit,h_1600,w_1600",
  };
  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    fields: {
      ...signed,
      api_key: apiKey,
      signature: cloudinary.utils.api_sign_request(signed, apiSecret),
    },
    maxBytes: IMAGE_MAX_BYTES,
  };
}

/** Accepts only images that this store uploaded to our own account. */
export function assertOwnImage(url: string, brandId: string): void {
  const { cloudName } = getConfig();
  const prefix = `https://res.cloudinary.com/${cloudName}/image/upload/`;
  const path = url.startsWith(prefix) ? url.slice(prefix.length) : "";
  const [version, ...rest] = path.split("/");
  const [folder, file] = [rest.slice(0, -1).join("/"), rest.at(-1) ?? ""];
  const valid =
    /^v\d+$/.test(version ?? "") &&
    folder === folderOf(brandId) &&
    /^[0-9a-f-]{36}\.(jpe?g|png|webp)$/.test(file);
  if (!valid) throw new ApiError("INVALID_IMAGE");
}
