const DAY_MINUTES = 24 * 60;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

export type BrandStatus =
  "PENDING" | "ACTIVE" | "INACTIVE" | "SUSPENDED" | "CLOSED" | "UNDER_REVIEW";

export interface DayHours {
  /** 0 = Sunday ... 6 = Saturday, as in Date.getDay() */
  weekday: number;
  /** "HH:mm", Damascus time */
  opensAt: string;
  /** "HH:mm". At or before opensAt means it closes on the next day. */
  closesAt: string;
  isClosed: boolean;
}

const damascusClock = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Damascus",
  hourCycle: "h23",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
});

/** `day` counts calendar days in Damascus, so days can be compared and subtracted. */
function toDamascus(date: Date): { day: number; minutes: number } {
  const parts = Object.fromEntries(
    damascusClock.formatToParts(date).map((part) => [part.type, Number(part.value)]),
  ) as Record<"year" | "month" | "day" | "hour" | "minute", number>;
  return {
    day: Date.UTC(parts.year, parts.month - 1, parts.day) / (DAY_MINUTES * 60 * 1000),
    minutes: parts.hour * 60 + parts.minute,
  };
}

function parseTime(time: string): number {
  const match = TIME.exec(time);
  if (!match) throw new RangeError(`Invalid time "${time}", expected HH:mm`);
  return Number(match[1]) * 60 + Number(match[2]);
}

// 1970-01-01 was a Thursday.
const weekdayOf = (day: number): number => (((day + 4) % 7) + 7) % 7;

/**
 * The day whose shift covers `date`, or null when closed. At 01:00 on Tuesday
 * with Monday hours 11:00-02:00, that is Monday.
 */
function findShiftDay(hours: readonly DayHours[], date: Date): number | null {
  const { day, minutes } = toDamascus(date);
  for (const shiftDay of [day, day - 1]) {
    const minutesIntoShiftDay = minutes + (day - shiftDay) * DAY_MINUTES;
    const covers = hours.some((entry) => {
      if (entry.isClosed || entry.weekday !== weekdayOf(shiftDay)) return false;
      const opens = parseTime(entry.opensAt);
      let closes = parseTime(entry.closesAt);
      if (closes <= opens) closes += DAY_MINUTES;
      return minutesIntoShiftDay >= opens && minutesIntoShiftDay < closes;
    });
    if (covers) return shiftDay;
  }
  return null;
}

export function isWithinOpenHours(hours: readonly DayHours[], now: Date): boolean {
  return findShiftDay(hours, now) !== null;
}

/** Minutes since 1970-01-01 00:00 on a clock in Damascus. */
const opensOn = (day: number, entry: DayHours) => day * DAY_MINUTES + parseTime(entry.opensAt);
const worksOn = (hours: readonly DayHours[], day: number) =>
  hours.filter((entry) => !entry.isClosed && entry.weekday === weekdayOf(day));

/**
 * When the shift that runs now ends, as "HH:mm". Null when the store is closed
 * now, and when the next shift starts at that very minute (open day and night).
 */
export function closingTime(hours: readonly DayHours[], now: Date): string | null {
  const shiftDay = findShiftDay(hours, now);
  const shift = shiftDay === null ? undefined : worksOn(hours, shiftDay)[0];
  if (shiftDay === null || !shift) return null;
  const closes = parseTime(shift.closesAt);
  const nextDay = closes <= parseTime(shift.opensAt) ? shiftDay + 1 : shiftDay;
  const goesOn = worksOn(hours, nextDay).some(({ opensAt }) => parseTime(opensAt) === closes);
  return goesOn && nextDay !== shiftDay ? null : shift.closesAt;
}

/** The first shift that starts after now, within a week. `daysAhead` is 0 for today. */
export function nextOpening(
  hours: readonly DayHours[],
  now: Date,
): { weekday: number; opensAt: string; daysAhead: number } | null {
  const { day, minutes } = toDamascus(now);
  for (let daysAhead = 0; daysAhead <= 7; daysAhead++) {
    const next = worksOn(hours, day + daysAhead)
      .filter((entry) => opensOn(day + daysAhead, entry) > day * DAY_MINUTES + minutes)
      .sort((a, b) => parseTime(a.opensAt) - parseTime(b.opensAt))[0];
    if (next) return { weekday: next.weekday, opensAt: next.opensAt, daysAhead };
  }
  return null;
}

/** Why a store takes orders or not. Only OPEN takes orders. */
export type OpenState = "OPEN" | "CLOSED_MANUALLY" | "OUTSIDE_HOURS" | "STORE_INACTIVE";

export interface OpenStateInput {
  brandStatus: BrandStatus;
  hours: readonly DayHours[];
  manualClosedAt: Date | null;
  now: Date;
}

/**
 * `manualClosedAt` is when the owner switched the store off (null = not off).
 * The switch resets by itself when the next day's shift starts. Closing after
 * midnight, during a shift that started yesterday, belongs to yesterday.
 */
export function getOpenState(input: OpenStateInput): OpenState {
  if (input.brandStatus !== "ACTIVE") return "STORE_INACTIVE";
  const shiftDay = findShiftDay(input.hours, input.now);
  if (shiftDay === null) return "OUTSIDE_HOURS";
  if (input.manualClosedAt === null) return "OPEN";

  const closedDay =
    findShiftDay(input.hours, input.manualClosedAt) ?? toDamascus(input.manualClosedAt).day;
  return shiftDay > closedDay ? "OPEN" : "CLOSED_MANUALLY";
}

/** Is the store taking orders right now? */
export function isAcceptingOrders(input: OpenStateInput): boolean {
  return getOpenState(input) === "OPEN";
}

/**
 * Start and end of the calendar day in Damascus that contains `now`, as
 * instants. Damascus keeps one offset all year, so a day is always 24 hours.
 */
export function damascusDay(now: Date): { start: Date; end: Date } {
  const { day, minutes } = toDamascus(now);
  const wallClock = day * DAY_MINUTES * 60_000 + minutes * 60_000;
  const offset = wallClock - Math.floor(now.getTime() / 60_000) * 60_000;
  const start = new Date(day * DAY_MINUTES * 60_000 - offset);
  return { start, end: new Date(start.getTime() + DAY_MINUTES * 60_000) };
}

/** Index = weekday, as in BranchHours. */
export const WEEKDAY_NAMES = [
  "الأحد",
  "الاتنين",
  "التلاتا",
  "الأربعاء",
  "الخميس",
  "الجمعة",
  "السبت",
] as const;

/**
 * "10:00" → "10", "10:30" → "10:30", "23:00" → "11 بالليل". Morning hours have
 * no suffix, as people say them; the rest of the day says which part it is.
 */
export function spokenTime(time: string): string {
  const total = parseTime(time);
  const hour = Math.floor(total / 60);
  const minute = total % 60;
  const clock = `${hour % 12 || 12}${minute ? `:${String(minute).padStart(2, "0")}` : ""}`;
  if (hour >= 5 && hour < 12) return clock;
  if (hour >= 12 && hour < 15) return `${clock} الضهر`;
  if (hour >= 15 && hour < 18) return `${clock} العصر`;
  if (hour >= 18 && hour < 21) return `${clock} المسا`;
  return `${clock} بالليل`;
}

export interface OpenStatus {
  state: OpenState;
  /** Takes orders right now. */
  isOpen: boolean;
  /** "مفتوح" or "مغلق" */
  label: string;
  /** Only when closed: "بيفتح الساعة 10", "بيفتح بكرا الساعة 10", "بيفتح الخميس الساعة 10". */
  opensHint: string | null;
  /** "HH:mm" of the shift that runs now; null when closed or open day and night. */
  closesAt: string | null;
  /** "HH:mm" of the next shift that will really open; null when open or unknown. */
  opensAt: string | null;
}

/**
 * The next shift start after `now` at which the store will really be open. A
 * store switched off by hand skips its other shifts of the same day.
 */
function nextRealOpening(
  input: OpenStateInput,
): { weekday: number; opensAt: string; daysAhead: number } | null {
  const today = toDamascus(input.now).day;
  let from = input.now;
  for (let tries = 0; tries < 16; tries++) {
    const next = nextOpening(input.hours, from);
    if (!next) return null;
    const { day, minutes } = toDamascus(from);
    const startDay = day + next.daysAhead;
    const deltaMinutes = (startDay - day) * DAY_MINUTES + parseTime(next.opensAt) - minutes;
    const startsAt = new Date((Math.floor(from.getTime() / 60_000) + deltaMinutes) * 60_000);
    if (getOpenState({ ...input, now: startsAt }) === "OPEN") {
      return { ...next, daysAhead: startDay - today };
    }
    from = startsAt;
  }
  return null;
}

/** What a customer reads next to a store: "مفتوح", or "مغلق" with when it opens. */
export function openStatus(input: OpenStateInput): OpenStatus {
  const state = getOpenState(input);
  if (state === "OPEN") {
    return {
      state,
      isOpen: true,
      label: "مفتوح",
      opensHint: null,
      closesAt: closingTime(input.hours, input.now),
      opensAt: null,
    };
  }
  const closed = { state, isOpen: false, label: "مغلق", closesAt: null };
  if (state === "STORE_INACTIVE") return { ...closed, opensHint: null, opensAt: null };

  const next = nextRealOpening(input);
  if (!next) return { ...closed, opensHint: null, opensAt: null };
  const when =
    next.daysAhead === 0
      ? ""
      : next.daysAhead === 1
        ? "بكرا "
        : `${WEEKDAY_NAMES[next.weekday] ?? ""} `;
  return {
    ...closed,
    opensHint: `بيفتح ${when}الساعة ${spokenTime(next.opensAt)}`,
    opensAt: next.opensAt,
  };
}
