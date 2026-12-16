import { ok } from "@/server/http/respond";
import { route } from "@/server/http/route";
import { enforceRateLimit, RATE_LIMITS } from "@/server/rate-limit";
import { requireStore } from "@/server/store/current-store";
import { signUpload } from "@/server/uploads/cloudinary";

export const POST = route(async (request) => {
  const { brand } = await requireStore(request);
  const upload = signUpload(brand.id);
  await enforceRateLimit(RATE_LIMITS.upload, brand.id);
  return ok(upload);
});
