# سجل الشغل

سطر بنهاية كل جلسة: التاريخ · الوكيل · شو انعمل · شو باقي.

- 2026-12-16 · Claude · حطّينا TECH-PLAN وEXECUTION-PLAN وقواعد الوكلاء بـ AGENTS.md · باقي: المرحلة 0 كلها
- 2026-12-16 · Claude · **ROOT READY** · 0.2 + 0.3 للجذر و`apps/web` و`packages/*`: monorepo بـ pnpm 12.29 + Turborepo، والمكتبات كلها، وshadcn مع RTL، وPrisma 7.10.1 بـ schema فاضي بلا migrate. نجحوا محلياً: `pnpm install` و`turbo build` و`typecheck` و`lint`، و`localhost:3000` رجّع 200. `pnpm test` بيمرق بس ما في اختبارات لسا · باقي: `apps/mobile`، والحسابات (0.1)، والتجارب (0.4)
  - `nodeLinker: hoisted` بـ `pnpm-workspace.yaml` مو بـ `.npmrc`: pnpm 12 ما عاد يقرا هالإعداد من `.npmrc`، وتوثيق Expo بيحطّه بنفس المكان.
  - نسخ مثبّتة عن قصد: TypeScript 6.0 (typescript-eslint ما بيدعم 7)، ESLint 9 (إضافات eslint-config-next ما بتدعم 10)، Prisma 7.10.1 (`latest` صار 8 RC)، React 19.3.0 (النسخة بمثال توثيق Expo، حتى ما يصير في نسختين).
  - `minimumReleaseAgeExclude` بـ `pnpm-workspace.yaml` ضافه pnpm لأن Next 16.5.2 كان عمره أقل من يوم. بينمسح بعد 2026-12-16 19:00 UTC.
  - `typescript-eslint` و`@types/node` مضافين للجذر فوق قائمة 0.3 (لازمين لفحص `packages/*`). و`apps/web/AGENTS.md` بيولّده `next dev` لحاله.
- 2026-12-17 · Claude (أ) · 1.2 على فرع `feat/1.2-core` بلا commit: الفاتورة والتوصيل، فحص السلة وشروط الطلب، انتقالات الحالة، الولاء، الموثوقية، الدوام، تطبيع العربي · 122 اختبار ناجح، ومعهم typecheck وlint لـ `packages/core` · باقي: CI أخضر، و`pnpm lint/typecheck/test` للمشروع كله (ما اشتغلوا لأن تنزيل `apps/mobile` ما خلص)، و3 طلبات مفتوحة بـ REQUESTS.md
  - تفسيرات لنقاط مو محسومة بالخطة: الحد الأدنى بينحسب على المجموع الفرعي قبل الخصم · HANDED_OVER مو طلب مفتوح · إلغاء الزبون مسؤوليته CUSTOMER · NOT_RECEIVED ما بيرجّع مكافأة الولاء · طلب المكافأة نفسه ما بينعدّ للمكافأة الجاية · الحظر الدائم بيُقترح من تاني تكرار خلال 30 يوم · weekday: 0 = الأحد
- 2026-12-17 · Claude (ب) · 0.2 + 0.3 لـ `apps/mobile` بلا commit: Expo SDK 58 + Expo Router، وNativeWind 4.2.7، وRTL إجباري، وخط Noto Sans Arabic، وQueryClient، و3 تبويبات فاضية، واستيراد `@wafferli/shared` · نجحوا: typecheck وlint و`expo export` لأندرويد، و`pnpm --filter mobile start` عطى الـ bundle على عنوان الشبكة · باقي: **التجربة بـ Expo Go على موبايل غياث**، والإشعارات (بدها development build)
  - SDK 58 مو 59: الـ 59 لسا beta. NativeWind 4 مو 5: الـ 5 لسا RC، فالموبايل على Tailwind 3 والويب على Tailwind 4.
  - `forcesRTL` بـ `app.json` بيشتغل بالـ APK بس. Expo Go بيتجاهله، فحطّينا كمان `direction: "rtl"` على جذر التطبيق.
  - expo-doctor: 19 من 20. الباقي تحديثات patch (expo 58.1.4، expo-router 58.1.1، worklets 0.13.3) عمرها يوم أو يومين، مأجّلة.
- 2026-12-17 · Claude · 0.2-mobile-brand: خط Cairo بدل Noto (موبايل وويب)، وألوان وزوايا ومقاسات خط `design-tokens.json` بـ Tailwind الموبايل وبمتغيرات shadcn، وخلفية الأيقونة والـ splash صارت `#5B21B6` · نجحوا: فحص المشروع كله و`expo export` · باقي: التجربة على الموبايل. الوضع الداكن بالويب لسا رمادي لأن التصميم فاتح بس
- 2026-12-17 · Claude · 1.1: الـ schema كامل (33 جدول)، وأول migration، وseed (8 تصنيفات، 18 منطقة، أدمن، محلين، 10 عروض، 3 زباين) · اشتغلت `migrate deploy` والـ seed مرتين وفحص التطابق على PostgreSQL 18 مؤقت بهالجهاز (بورت 54329، مو القاعدة المثبتة) · باقي: Neon
  - **انتبه:** `pg_trgm` بيتجاهل العربي بلا أي خطأ إذا `LC_CTYPE` تبع القاعدة `C`. الـ seed بينبّه إذا صار هيك، فلازم ننتبه عليه أول مرة على Neon.
  - زيادات عن جدول TECH-PLAN: `User.mustChangePassword`، و`Order.loyaltyRewardType` (مكافأة التوصيل المجاني خصمها 0، فبدونه ما منعرف إنها انستعملت)، و`ErrorLog.requestId`، و`Brand.nameNormalized`. ومسؤولية `SYSTEM` صارت `PLATFORM` حسب قرار غياث.
  - `packages/db` بيستعمل محوّل Neon، وعلى `localhost` محوّل `pg` العادي لأن تبع Neon ما بيحكي مع PostgreSQL محلي.
- 2026-12-17 · Claude · 1.3: مخططات Zod للمصادقة والطلبات، وشكل الرد الموحّد، و38 كود خطأ برسائل عربية، وقوائم الأسباب المؤقتة، وغلاف المسارات مع `ErrorLog` ورقم تتبّع، و`GET /api/v1/health` · 43 اختبار بـ `shared` و17 بـ `web`، وجرّبنا `/health` على `next start` بلا قاعدة ومع قاعدة ومع قاعدة واقفة · باقي: خطأ متعمّد على preview
  - `.env.local` واحد بجذر المشروع، وبيقراه Next وPrisma. والسجلات بتخفي كلمات السر والتوكنات وجزء من أرقام الموبايل.
- 2026-12-17 · Claude · 1.4 + 1.5: تسجيل ودخول وتجديد وخروج للأدوار التلاتة، وArgon2id، وتوكنات مع تدوير وكشف إعادة الاستعمال، وكوكيز + CSRF للويب وBearer للتطبيق، وحرّاس الدور والملكية، وتحديد المحاولات (Upstash أو ذاكرة)، وقفل الأدمن بعد 3 محاولات، و426 للنسخ القديمة · 65 اختبار بـ `web`: منهم 10 تكامل على PostgreSQL مؤقت، وواحد بيثبت إنو زبون ما بيقرا طلب غيره. وجرّبنا الدخول بالأدوار التلاتة على `next start` · باقي: Vercel وNeon وUpstash
  - `GET /me/orders/:id` انعمل من هلأ لأنو اختبار الملكية بدّه مسار حقيقي. باقي مسارات الطلبات بالمرحلة 4.
  - اختبارات التكامل بتشتغل بس إذا `TEST_DATABASE_URL` موجود (قاعدة عليها migrations وseed)، وإلا بتنقفز.
  - ما انعمل: مسار تغيير كلمة السر، وحماية صفحات `/admin` و`/store` بـ `proxy.ts` (ما في صفحات دخول لسا).
- 2026-12-17 · Claude · CI: `.github/workflows/ci.yml` (تنزيل، lint، typecheck، migrations مع فحص التطابق وseed على PostgreSQL 18، test، build) · جرّبنا نفس الأوامر على نسخة نظيفة بهالجهاز وكلها نجحت، بس الـ workflow نفسه ما اشتغل على GitHub لسا · باقي: أول push
- 2026-12-17 · Claude · 1.6: عميل الـ API بالموبايل (مهلة 15 ثانية، وتجديد واحد مشترك عند 401، و426 بيفتح شاشة تحديث مؤقتة)، والتوكنات بـ `expo-secure-store`، ودخول وتسجيل وخروج (منطق بلا شاشات) · 24 اختبار، و`expo export` ناجح، وشغّلنا العميل نفسه ضد `next start` مع PostgreSQL مؤقت · باقي: Expo Go على الموبايل، وdevelopment build على preview
  - شاشة التجربة صارت تبيّن "الاتصال بالسيرفر" من `/health`.
  - `.gitattributes`: ملفات الـ migration دايماً بنهايات أسطر LF، لأن Prisma بيحفظ بصمة الملف.
- 2026-12-17 · Claude · كتبنا `docs/MORNING-REPORT.md`، وكل الفروع مدموجة بـ `dev` · باقي: مراجعة غياث
- 2026-12-17 · Claude · قرارات غياث على 1.4 و1.5: مهلة 30 ثانية لتوكن التجديد، وحدود صارمة للرقم والجهاز ومرخية للـ IP، وقفل الأدمن حسب الحساب + الـ IP، و`POST /auth/change-password`، والتأكيد التلقائي بعد ساعتين، وتحديث `TECH-PLAN.md` مع سجل تعديلات · 72 اختبار بـ `web` · باقي: السيرفر
  - أي قاعدة انعمل إلها seed قبل اليوم لسا فيها 24 ساعة بجدول `Setting`، لأن الـ seed ما بيدعس على قيم موجودة.
- 2026-12-17 · Claude · 1.5 (تقوية الحماية): `proxy.ts` بيحمي صفحات `/admin` و`/store` حسب الدور، وهيدرات الأمان (CSP بـ nonce للوحتين، وHSTS، وX-Frame-Options، وReferrer-Policy، وPermissions-Policy)، والـ API بيرفض أي موقع تاني، وملف Dependabot · 91 اختبار بـ `web`، وجرّبنا الهيدرات والتحويلات على `next start` وبمتصفح Edge بصفحة مؤقتة انمسحت · باقي: السيرفر، وصفحات الدخول نفسها
  - صفحات اللوحتين لازم تكون dynamic حتى توصلها الـ nonce. وتوكن الدخول صار يحمل الدور للـ proxy بس؛ الـ API لسا بيقراه من القاعدة.
