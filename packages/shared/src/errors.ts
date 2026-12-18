/**
 * Every error the API can return. Codes are part of the API contract: never
 * rename one, because older app versions still depend on it.
 */
export const ERRORS = {
  // Request
  VALIDATION_ERROR: { status: 400, message: "في معلومات ناقصة أو غلط" },
  INVALID_JSON: { status: 400, message: "الطلب مو مفهوم" },
  IDEMPOTENCY_KEY_REQUIRED: { status: 400, message: "الطلب ناقص، جرّب مرة تانية" },
  NOT_FOUND: { status: 404, message: "ما لقينا يلي عم تدوّر عليه" },
  CONFLICT: { status: 409, message: "تغيّر شي من وقت ما فتحت الصفحة، حدّثها وجرّب مرة تانية" },
  RATE_LIMITED: { status: 429, message: "حاولت كتير، استنى شوي وجرّب مرة تانية" },
  APP_UPDATE_REQUIRED: { status: 426, message: "لازم تحدّث التطبيق حتى تكمّل" },
  ORIGIN_NOT_ALLOWED: { status: 403, message: "الطلب مو مسموح من هالموقع" },
  INTERNAL_ERROR: { status: 500, message: "صار خطأ عنا، جرّب مرة تانية" },
  SERVICE_UNAVAILABLE: { status: 503, message: "الخدمة مو متاحة هلأ، جرّب بعد شوي" },

  // Accounts
  UNAUTHENTICATED: { status: 401, message: "سجّل دخولك أول" },
  INVALID_CREDENTIALS: { status: 401, message: "الرقم أو كلمة السر غلط" },
  SESSION_EXPIRED: { status: 401, message: "انتهت جلستك، سجّل دخولك من جديد" },
  CSRF_FAILED: { status: 403, message: "حدّث الصفحة وجرّب مرة تانية" },
  FORBIDDEN: { status: 403, message: "ما عندك صلاحية لهالشي" },
  ACCOUNT_BANNED: { status: 403, message: "حسابك موقوف، تواصل معنا" },
  PASSWORD_CHANGE_REQUIRED: { status: 403, message: "لازم تغيّر كلمة السر أول" },
  // 400, not 401: the session is fine, so the app must not try to refresh it.
  WRONG_PASSWORD: { status: 400, message: "كلمة السر الحالية غلط" },
  PHONE_TAKEN: { status: 409, message: "هالرقم مسجّل من قبل" },
  INVITE_INVALID: { status: 400, message: "رابط الدعوة غلط أو انتهت مدته" },
  TOO_MANY_ADDRESSES: { status: 409, message: "وصلت للحد الأعلى للعناوين، احذف عنوان قديم أول" },

  // Administration
  NAME_TAKEN: { status: 409, message: "هالاسم موجود من قبل" },
  IN_USE: { status: 409, message: "ما بينحذف لأنو مستعمل" },

  // Stores
  STORE_NOT_SET_UP: { status: 409, message: "كمّل معلومات محلك أول" },
  STORE_ALREADY_EXISTS: { status: 409, message: "عندك محل مسجّل من قبل" },
  STORE_NOT_EDITABLE: { status: 409, message: "ما فيك تعدّل هالمعلومات هلأ، تواصل معنا" },
  UPLOADS_NOT_CONFIGURED: { status: 503, message: "رفع الصور مو جاهز لسا" },
  INVALID_IMAGE: { status: 400, message: "الصورة لازم تنرفع من وفرلي" },
  SETUP_INCOMPLETE: { status: 409, message: "في خطوات ناقصة قبل ما تبعت الطلب" },

  // Cart
  CART_EMPTY: { status: 400, message: "سلتك فاضية" },
  CART_MIXED_STORES: { status: 400, message: "كل طلب لازم يكون من محل واحد" },
  OFFER_UNAVAILABLE: { status: 409, message: "العرض مو متاح" },
  OFFER_EXPIRED: { status: 409, message: "العرض خلص وقته" },
  OFFER_SOLD_OUT: { status: 409, message: "العرض نفد" },
  OPTION_INVALID: { status: 400, message: "في خيار مو متاح بهالعرض" },
  OPTION_TOO_FEW: { status: 400, message: "في خيارات لازم تختارها" },
  OPTION_TOO_MANY: { status: 400, message: "اخترت خيارات أكتر من المسموح" },

  // Placing an order
  CUSTOMER_BANNED: { status: 403, message: "ما فيك تطلب هلأ، تواصل معنا" },
  STORE_CLOSED: { status: 409, message: "المحل مسكّر هلأ" },
  TOO_MANY_OPEN_ORDERS: { status: 409, message: "عندك طلب لسا ما خلص" },
  BELOW_MIN_ORDER: { status: 400, message: "طلبك أقل من الحد الأدنى للمحل" },
  TOTAL_CHANGED: { status: 409, message: "تغيّر السعر، راجع الفاتورة وأكّد من جديد" },
  DELIVERY_NOT_AVAILABLE: { status: 409, message: "المحل ما بيوصّل، الاستلام من المحل بس" },
  DELIVERY_PAUSED: { status: 409, message: "التوصيل موقّف هلأ" },
  AREA_NOT_COVERED: { status: 409, message: "المحل ما بيوصّل لمنطقتك" },
  ADDRESS_REQUIRED: { status: 400, message: "اختار عنوان التوصيل" },

  // Order status
  TRANSITION_NOT_ALLOWED: { status: 409, message: "ما فيك تغيّر حالة الطلب هيك" },
  ACTOR_NOT_ALLOWED: { status: 403, message: "ما عندك صلاحية تغيّر هالطلب" },
  ORDER_STATUS_CHANGED: { status: 409, message: "حالة الطلب تغيّرت، حدّث الصفحة" },
  REASON_REQUIRED: { status: 400, message: "لازم تختار السبب" },
  RESPONSIBILITY_REQUIRED: { status: 400, message: "لازم تحدّد المسؤول" },
} as const satisfies Record<string, { status: number; message: string }>;

export type ErrorCode = keyof typeof ERRORS;

export function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === "string" && Object.hasOwn(ERRORS, value);
}
