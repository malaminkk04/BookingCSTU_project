const { BOOKING_QUOTA_STATUSES } = require("./booking-status");

const OPEN_TIME = "08:00";
const CLOSE_TIME = "16:00";
const BOOKING_QUOTA_LIMIT_MINUTES = 20 * 60;
const MIN_BOOKING_MINUTES = 30;
const MAX_BOOKING_MINUTES = 120;
const BOOKING_INTERVAL_MINUTES = 30;
const TIME_SLOT_INTERVAL_MINUTES = 15;
const MAX_ADVANCE_MONTHS = 1;
const CANCEL_LIMIT_MINUTES = 30;
const CHECK_IN_GRACE_MINUTES = 15;
const NO_SHOWS_BEFORE_SUSPENSION = 2;
const SUSPENSION_DAYS = 14;
const CHECKIN_LOCATION = Object.freeze({
  latitude: 14.0735763,
  longitude: 100.606303
});
const CHECKIN_RADIUS_METERS = 500;

const BOOKING_RULES = Object.freeze({
  openTime: OPEN_TIME,
  closeTime: CLOSE_TIME,
  quotaMinutes: BOOKING_QUOTA_LIMIT_MINUTES,
  minBookingMinutes: MIN_BOOKING_MINUTES,
  maxBookingMinutes: MAX_BOOKING_MINUTES,
  bookingIntervalMinutes: BOOKING_INTERVAL_MINUTES,
  timeSlotIntervalMinutes: TIME_SLOT_INTERVAL_MINUTES,
  maxAdvanceMonths: MAX_ADVANCE_MONTHS,
  cancelLimitMinutes: CANCEL_LIMIT_MINUTES,
  checkInGraceMinutes: CHECK_IN_GRACE_MINUTES,
  noShowsBeforeSuspension: NO_SHOWS_BEFORE_SUSPENSION,
  suspensionDays: SUSPENSION_DAYS,
  checkInLocation: CHECKIN_LOCATION,
  checkInRadiusMeters: CHECKIN_RADIUS_METERS,
  allowedWeekdays: Object.freeze([1, 2, 3, 4, 5])
});

function normalizeDate(value) {
  if (value instanceof Date) {
    return [
      value.getFullYear(),
      String(value.getMonth() + 1).padStart(2, "0"),
      String(value.getDate()).padStart(2, "0")
    ].join("-");
  }

  return String(value || "").trim().slice(0, 10);
}

function normalizeTime(value) {
  const time = String(value || "").trim();
  return /^\d{2}:\d{2}$/.test(time) ? `${time}:00` : time;
}

function isValidDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

function getMinutes(time) {
  const match = normalizeTime(time).match(/^(\d{2}):(\d{2}):(\d{2})$/);
  if (!match) return NaN;
  const [, hourText, minuteText, secondText] = match;
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  if (hour > 23 || minute > 59 || second > 59) return NaN;
  return hour * 60 + minute + second / 60;
}

function formatDurationMinutes(minutes) {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  const parts = [];

  if (hours > 0) parts.push(`${hours} ชั่วโมง`);
  if (remainingMinutes > 0) parts.push(`${remainingMinutes} นาที`);

  return parts.join(" ");
}

function addMonthsClamped(dateString, months = MAX_ADVANCE_MONTHS) {
  const [year, month, day] = dateString.split("-").map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)
  ).getUTCDate();
  return [
    target.getUTCFullYear(),
    String(target.getUTCMonth() + 1).padStart(2, "0"),
    String(Math.min(day, lastDay)).padStart(2, "0")
  ].join("-");
}

function validateBookingDateTime(date, startTime, endTime, now) {
  const bookingDate = normalizeDate(date);
  const start = normalizeTime(startTime);
  const end = normalizeTime(endTime);
  if (!isValidDate(bookingDate)) throw new Error("วันที่จองไม่ถูกต้อง");

  const today = normalizeDate(now);
  const maxBookingDate = addMonthsClamped(today, BOOKING_RULES.maxAdvanceMonths);
  if (bookingDate < today || bookingDate > maxBookingDate) {
    throw new Error(`สามารถจองล่วงหน้าได้ไม่เกิน ${BOOKING_RULES.maxAdvanceMonths} เดือน`);
  }
  const weekday = new Date(`${bookingDate}T00:00:00Z`).getUTCDay();
  if (!BOOKING_RULES.allowedWeekdays.includes(weekday)) {
    throw new Error("ไม่สามารถจองในวันที่เลือกได้");
  }

  const startMinutes = getMinutes(start);
  const endMinutes = getMinutes(end);
  if (!Number.isFinite(startMinutes) || !Number.isFinite(endMinutes)) {
    throw new Error("รูปแบบเวลาไม่ถูกต้อง");
  }
  if (
    startMinutes < getMinutes(OPEN_TIME) ||
    endMinutes > getMinutes(CLOSE_TIME) ||
    endMinutes <= startMinutes
  ) {
    throw new Error(`เวลาให้บริการคือ ${OPEN_TIME}–${CLOSE_TIME} น.`);
  }

  const duration = endMinutes - startMinutes;
  if (
    duration < MIN_BOOKING_MINUTES ||
    duration > MAX_BOOKING_MINUTES ||
    duration % BOOKING_INTERVAL_MINUTES !== 0
  ) {
    throw new Error(
      `ระยะเวลาจองต้องอยู่ระหว่าง ${formatDurationMinutes(MIN_BOOKING_MINUTES)}–${formatDurationMinutes(MAX_BOOKING_MINUTES)} โดยเพิ่มครั้งละ ${formatDurationMinutes(BOOKING_INTERVAL_MINUTES)}`
    );
  }

  const nowDateTime = String(now || "").trim();
  const requestedStart = `${bookingDate} ${start}`;
  if (requestedStart <= nowDateTime) {
    throw new Error("ไม่สามารถจองวันที่หรือเวลาที่ผ่านมาแล้วได้");
  }

  return { date: bookingDate, startTime: start, endTime: end, duration };
}

function getMonthDateBounds(date) {
  const bookingDate = normalizeDate(date);
  const monthStart = `${bookingDate.slice(0, 7)}-01`;
  const [year, month] = bookingDate.slice(0, 7).split("-").map(Number);
  const nextMonth = month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, "0")}`;
  return { monthStart, nextMonthStart: `${nextMonth}-01` };
}

function summarizeBookingQuota(usedMinutes, requestedMinutes = 0) {
  const used = Math.max(0, Number(usedMinutes) || 0);
  const requested = Math.max(0, Number(requestedMinutes) || 0);
  const total = used + requested;
  return {
    limit_minutes: BOOKING_QUOTA_LIMIT_MINUTES,
    used_minutes: total,
    remaining_minutes: Math.max(0, BOOKING_QUOTA_LIMIT_MINUTES - total),
    exceeded: total > BOOKING_QUOTA_LIMIT_MINUTES
  };
}

function calculateMonthlyUsageMinutes(bookings, month) {
  return bookings.reduce((total, booking) => {
    const date = normalizeDate(booking.booking_date || booking.date);
    const status = String(booking.status || "");
    if (
      date.slice(0, 7) !== month ||
      !BOOKING_QUOTA_STATUSES.includes(status)
    ) {
      return total;
    }

    const start = getMinutes(booking.start_time);
    const end = getMinutes(booking.end_time);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
      return total;
    }
    return total + end - start;
  }, 0);
}

module.exports = {
  BOOKING_QUOTA_STATUSES,
  BOOKING_RULES,
  OPEN_TIME,
  CLOSE_TIME,
  BOOKING_QUOTA_LIMIT_MINUTES,
  MIN_BOOKING_MINUTES,
  MAX_BOOKING_MINUTES,
  BOOKING_INTERVAL_MINUTES,
  TIME_SLOT_INTERVAL_MINUTES,
  MAX_ADVANCE_MONTHS,
  CANCEL_LIMIT_MINUTES,
  CHECK_IN_GRACE_MINUTES,
  NO_SHOWS_BEFORE_SUSPENSION,
  SUSPENSION_DAYS,
  CHECKIN_LOCATION,
  CHECKIN_RADIUS_METERS,
  normalizeDate,
  normalizeTime,
  isValidDate,
  getMinutes,
  formatDurationMinutes,
  addMonthsClamped,
  addOneMonthClamped: (dateString) => addMonthsClamped(dateString, 1),
  validateBookingDateTime,
  getMonthDateBounds,
  summarizeBookingQuota,
  calculateMonthlyUsageMinutes
};
