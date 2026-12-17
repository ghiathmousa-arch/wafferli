/** Everything the panels show as text: money, dates and counts, worded as in the design. */

const TIME_ZONE = "Asia/Damascus";
const number = new Intl.NumberFormat("en-US");

export const formatNumber = (value: number) => number.format(value);
/** 55000 → "55,000 ل.س" */
export const formatMoney = (value: number) => `${number.format(value)} ل.س`;
/** Two zeros were removed from the lira, and many customers still count in the old one. */
export const formatOldMoney = (value: number) => `${number.format(value * 100)} ليرة قديمة`;

/** 500 → 400 is 20. Rounded down, so that a store never promises more than it gives. */
export const discountPercent = (before: number, after: number) =>
  before > 0 ? Math.floor(((before - after) / before) * 100) : 0;

interface Noun {
  one: string;
  two: string;
  /** 3 to 10 */
  few: string;
  /** 0, 11 and more */
  many: string;
}
export const NOUNS = {
  offer: { one: "عرض واحد", two: "عرضين", few: "عروض", many: "عرض" },
  store: { one: "محل واحد", two: "محلين", few: "محلات", many: "محل" },
  area: { one: "منطقة وحدة", two: "منطقتين", few: "مناطق", many: "منطقة" },
  group: { one: "مجموعة وحدة", two: "مجموعتين", few: "مجموعات", many: "مجموعة" },
  option: { one: "خيار واحد", two: "خيارين", few: "خيارات", many: "خيار" },
  item: { one: "بند واحد", two: "بندين", few: "بنود", many: "بند" },
  minute: { one: "دقيقة", two: "دقيقتين", few: "دقايق", many: "دقيقة" },
  hour: { one: "ساعة", two: "ساعتين", few: "ساعات", many: "ساعة" },
  day: { one: "يوم", two: "يومين", few: "أيام", many: "يوم" },
  week: { one: "أسبوع", two: "أسبوعين", few: "أسابيع", many: "أسبوع" },
  month: { one: "شهر", two: "شهرين", few: "شهور", many: "شهر" },
} as const satisfies Record<string, Noun>;

/** count(2, "offer") → "عرضين"; count(5, "offer") → "5 عروض" */
export function count(value: number, noun: keyof typeof NOUNS): string {
  const { one, two, few, many } = NOUNS[noun];
  if (value === 1) return one;
  if (value === 2) return two;
  const lastTwo = value % 100;
  return `${number.format(value)} ${lastTwo >= 3 && lastTwo <= 10 ? few : many}`;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** The largest unit that fits: "3 ساعات", "أسبوع". */
export function formatDuration(ms: number): string {
  if (ms < HOUR) return count(Math.max(1, Math.floor(ms / MINUTE)), "minute");
  if (ms < DAY) return count(Math.floor(ms / HOUR), "hour");
  const days = Math.floor(ms / DAY);
  if (days < 7) return count(days, "day");
  if (days < 30) return count(Math.floor(days / 7), "week");
  return count(Math.floor(days / 30), "month");
}

export const formatLeft = (until: string | Date, now: number) =>
  `باقي ${formatDuration(new Date(until).getTime() - now)}`;
export function formatAgo(since: string | Date, now: number): string {
  const passed = now - new Date(since).getTime();
  return passed < MINUTE ? "هلأ" : `من ${formatDuration(passed)}`;
}

const MONTHS =
  "كانون التاني|شباط|آذار|نيسان|أيار|حزيران|تموز|آب|أيلول|تشرين الأول|تشرين التاني|كانون الأول".split(
    "|",
  );
/** Index = Date.getDay(), as in the database. */
export const WEEKDAYS = "الأحد|الاتنين|التلاتا|الأربعاء|الخميس|الجمعة|السبت".split("|");
/** A week starts on Saturday here. */
export const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5] as const;

const clock = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
});
/** The date as a clock in Damascus shows it, whatever the device is set to. */
export function inDamascus(date: string | Date) {
  const parts = Object.fromEntries(
    clock.formatToParts(new Date(date)).map(({ type, value }) => [type, Number(value)]),
  ) as Record<"year" | "month" | "day" | "hour" | "minute", number>;
  const { year, month, day, hour, minute } = parts;
  return {
    year,
    month,
    day,
    hour,
    minute,
    weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay(),
  };
}

/** "16 كانون الأول", with the year only when it is another one. */
export function formatDate(date: string | Date, now?: number): string {
  const { year, month, day } = inDamascus(date);
  const otherYear = now !== undefined && inDamascus(new Date(now)).year !== year;
  return `${day} ${MONTHS[month - 1]}${otherYear ? ` ${year}` : ""}`;
}
export const formatDay = (date: string | Date) =>
  `${WEEKDAYS[inDamascus(date).weekday]} ${formatDate(date)}`;

const pad = (value: number) => String(value).padStart(2, "0");
/** "14:30" → "2:30 م" */
export function formatTime(time: string): string {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  return `${hour % 12 || 12}:${pad(minute)} ${hour < 12 ? "ص" : "م"}`;
}
export function formatClock(date: string | Date): string {
  const { hour, minute } = inDamascus(date);
  return formatTime(`${pad(hour)}:${pad(minute)}`);
}

/** "23:00" → "11 بالليل", for sentences such as "بيسكّر الساعة 11 بالليل". */
export function spokenTime(time: string): string {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  const part =
    hour < 4
      ? "بالليل"
      : hour < 12
        ? "الصبح"
        : hour < 16
          ? "الضهر"
          : hour < 20
            ? "المسا"
            : "بالليل";
  return `${hour % 12 || 12}${minute ? `:${pad(minute)}` : ""} ${part}`;
}

/** For <input type="datetime-local">, in Damascus time. */
export function toLocalInput(date: string | Date): string {
  const { year, month, day, hour, minute } = inDamascus(date);
  return `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}`;
}
/** The moment when a clock in Damascus shows this, also around a change of the offset. */
export function fromLocalInput(text: string): Date {
  const wanted = Date.parse(`${text}Z`);
  const shown = (at: number) => Date.parse(`${toLocalInput(new Date(at))}Z`);
  const guess = wanted - (shown(wanted) - wanted);
  return new Date(guess + (wanted - shown(guess)));
}

/** "0944555210" → "0944 555 210" */
export const formatPhone = (phone: string) =>
  phone.length === 10 ? `${phone.slice(0, 4)} ${phone.slice(4, 7)} ${phone.slice(7)}` : phone;
