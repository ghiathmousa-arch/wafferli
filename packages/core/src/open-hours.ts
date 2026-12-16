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
