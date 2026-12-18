import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import "../css/homepage.css";
import Navbar from "../components/navbar";
import API_BASE_URL, { getApiAssetUrl } from "../services/api";
import RoomImage from "../components/RoomImage";
import useBookingRules, {
  formatDurationMinutes,
  formatWeekdays,
} from "../hooks/useBookingRules";

const STORAGE_USER_KEY = "user";
const STORAGE_TOKEN_KEY = "token";

function localISODate(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function getBangkokDateTime() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());

  const values = {};

  parts.forEach((part) => {
    if (part.type !== "literal") {
      values[part.type] = part.value;
    }
  });

  return `${values.year}-${values.month}-${values.day} ${values.hour}:${values.minute}:${values.second}`;
}

function getBangkokDate() {
  return getBangkokDateTime().slice(0, 10);
}

function isAccountSuspended(suspendedValue) {
  if (!suspendedValue) return false;

  let dateValue;

  if (suspendedValue instanceof Date) {
    dateValue = suspendedValue;
  } else {
    const dateString = String(suspendedValue)
      .trim()
      .replace(" ", "T");

    const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(dateString);

    dateValue = new Date(
      hasTimezone ? dateString : `${dateString}+07:00`
    );
  }

  return (
    !Number.isNaN(dateValue.getTime()) &&
    dateValue.getTime() > Date.now()
  );
}

function getMaxBookingDate(maxAdvanceMonths) {
  const today = getBangkokDate();
  const [year, month, day] = today.split("-").map(Number);

  const targetMonth = new Date(
    Date.UTC(year, month - 1 + maxAdvanceMonths, 1)
  );

  const lastDayOfTargetMonth = new Date(
    Date.UTC(
      targetMonth.getUTCFullYear(),
      targetMonth.getUTCMonth() + 1,
      0
    )
  ).getUTCDate();

  return [
    targetMonth.getUTCFullYear(),
    String(targetMonth.getUTCMonth() + 1).padStart(2, "0"),
    String(Math.min(day, lastDayOfTargetMonth)).padStart(2, "0"),
  ].join("-");
}

function formatMonthKey(year, month) {
  return `${year}-${String(month).padStart(2, "0")}`;
}

function getMonthKeyForOffset(monthKey, offset) {
  const [year, month] = monthKey.split("-").map(Number);

  const date = new Date(Date.UTC(year, month - 1 + offset, 1));

  return formatMonthKey(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1
  );
}

function WeekdayDatePicker({
  id,
  label,
  value,
  minDate,
  maxDate,
  rules,
  disabled = false,
  onChange,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(minDate.slice(0, 7));
  const [placement, setPlacement] = useState("below");

  const containerRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;

    function handlePointerDown(event) {
      if (!containerRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const [year, month] = visibleMonth.split("-").map(Number);

  const monthStart = new Date(Date.UTC(year, month - 1, 1));

  const daysInMonth = new Date(
    Date.UTC(year, month, 0)
  ).getUTCDate();

  const firstWeekday = monthStart.getUTCDay();

  const weekCount = Math.ceil(
    (firstWeekday + daysInMonth) / 7
  );

  const monthLabel = new Intl.DateTimeFormat(
    "th-TH-u-ca-gregory",
    {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }
  ).format(monthStart);

  const dateLabel = value
    ? new Intl.DateTimeFormat("th-TH-u-ca-gregory", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${value}T00:00:00Z`))
    : "เลือกวันที่";

  const canGoToPreviousMonth =
    visibleMonth > minDate.slice(0, 7);

  const canGoToNextMonth =
    visibleMonth < maxDate.slice(0, 7);

  function toggleCalendar() {
    if (!isOpen) {
      setVisibleMonth((value || minDate).slice(0, 7));

      const bounds = triggerRef.current?.getBoundingClientRect();

      const hasRoomBelow =
        bounds && window.innerHeight - bounds.bottom >= 360;

      const hasRoomAbove = bounds && bounds.top >= 360;

      setPlacement(
        !hasRoomBelow && hasRoomAbove ? "above" : "below"
      );
    }

    setIsOpen(!isOpen);
  }

  return (
    <div className="weekday-date-picker" ref={containerRef}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className="date-picker-trigger"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={`${id}Calendar`}
        onClick={toggleCalendar}
      >
        <span>{dateLabel}</span>

        <span className="date-picker-trigger-icon" aria-hidden="true">
          ▦
        </span>
      </button>

      {isOpen && (
        <div
          id={`${id}Calendar`}
          className={`weekday-date-picker-popover placement-${placement}`}
          role="dialog"
          aria-label={label}
        >
          <div className="weekday-date-picker-heading">
            <button
              type="button"
              aria-label="เดือนก่อนหน้า"
              disabled={!canGoToPreviousMonth}
              onClick={() =>
                setVisibleMonth((current) =>
                  getMonthKeyForOffset(current, -1)
                )
              }
            >
              ‹
            </button>

            <strong>{monthLabel}</strong>

            <button
              type="button"
              aria-label="เดือนถัดไป"
              disabled={!canGoToNextMonth}
              onClick={() =>
                setVisibleMonth((current) =>
                  getMonthKeyForOffset(current, 1)
                )
              }
            >
              ›
            </button>
          </div>

          <table className="weekday-date-picker-calendar">
            <thead>
              <tr>
                {["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"].map(
                  (day) => (
                    <th key={day} scope="col">
                      {day}
                    </th>
                  )
                )}
              </tr>
            </thead>

            <tbody>
              {Array.from({ length: weekCount }, (_, weekIndex) => (
                <tr key={weekIndex}>
                  {Array.from({ length: 7 }, (_, dayIndex) => {
                    const day =
                      weekIndex * 7 + dayIndex - firstWeekday + 1;

                    if (day < 1 || day > daysInMonth) {
                      return <td key={dayIndex} />;
                    }

                    const date = `${visibleMonth}-${String(day).padStart(
                      2,
                      "0"
                    )}`;

                    const isDisabled =
                      date < minDate ||
                      date > maxDate ||
                      !rules.allowedWeekdays.includes(
                        new Date(`${date}T00:00:00Z`).getUTCDay()
                      );

                    return (
                      <td key={dayIndex}>
                        <button
                          type="button"
                          className={
                            date === value ? "selected-date" : undefined
                          }
                          aria-label={new Intl.DateTimeFormat(
                            "th-TH-u-ca-gregory",
                            {
                              day: "numeric",
                              month: "long",
                              year: "numeric",
                              timeZone: "UTC",
                            }
                          ).format(new Date(`${date}T00:00:00Z`))}
                          aria-pressed={date === value}
                          disabled={isDisabled}
                          onClick={() => {
                            onChange(date);
                            setIsOpen(false);
                          }}
                        >
                          {day}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function roomName(room) {
  return (
    room.room_name ??
    room.name ??
    room.roomName ??
    "ไม่ระบุชื่อห้อง"
  );
}

function roomFloor(room) {
  const raw =
    room.floor ??
    room.floor_number ??
    room.floorNumber ??
    room.building_floor;

  if (raw === undefined || raw === null || raw === "") {
    return "";
  }

  const match = String(raw).match(/[123]/);

  return match ? match[0] : String(raw);
}

function roomCapacity(room) {
  return (
    room.capacity ??
    room.room_capacity ??
    room.people_capacity ??
    "ไม่ระบุ"
  );
}

function roomDescription(room) {
  const value =
    room.description ??
    room.facilities ??
    room.equipment ??
    room.detail;

  return Array.isArray(value)
    ? value.join(", ")
    : value || "ไม่มีรายละเอียดเพิ่มเติม";
}

function thaiDate(value) {
  if (!value) return "เลือกวันที่ต้องการจอง";

  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) {
    return "เลือกวันที่ต้องการจอง";
  }

  return new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function timeToMinutes(value) {
  const [hours, minutes] = String(value)
    .slice(0, 5)
    .split(":")
    .map(Number);

  return hours * 60 + minutes;
}

function makeBookingTimes(rules) {
  const openingMinutes = timeToMinutes(rules.openTime);
  const closingMinutes = timeToMinutes(rules.closeTime);
  const slots = [];

  for (
    let value = openingMinutes;
    value <= closingMinutes;
    value += rules.timeSlotIntervalMinutes
  ) {
    slots.push(
      `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(
        value % 60
      ).padStart(2, "0")}`
    );
  }

  return slots;
}

function getAvailableStartTimes(date, rules) {
  if (!rules) return [];

  const now = getBangkokDateTime();
  const today = now.slice(0, 10);

  if (
    !date ||
    date < today ||
    date > getMaxBookingDate(rules.maxAdvanceMonths) ||
    !rules.allowedWeekdays.includes(
      new Date(`${date}T00:00:00Z`).getUTCDay()
    )
  ) {
    return [];
  }

  const closingMinutes = timeToMinutes(rules.closeTime);

  return makeBookingTimes(rules).filter((time) => {
    const minutes = timeToMinutes(time);

    if (minutes >= closingMinutes) return false;

    if (date === today) {
      return `${date} ${time}:00` > now;
    }

    return true;
  });
}

function getAvailableEndTimes(date, startTime, rules) {
  if (!rules) return [];

  const startMinutes = timeToMinutes(startTime);
  const now = getBangkokDateTime();
  const today = now.slice(0, 10);
  const closingMinutes = timeToMinutes(rules.closeTime);

  return makeBookingTimes(rules).filter((time) => {
    const endMinutes = timeToMinutes(time);
    const duration = endMinutes - startMinutes;

    if (
      duration < rules.minBookingMinutes ||
      duration > rules.maxBookingMinutes ||
      duration % rules.bookingIntervalMinutes !== 0
    ) {
      return false;
    }

    if (endMinutes > closingMinutes) {
      return false;
    }

    if (date === today && `${date} ${time}:00` <= now) {
      return false;
    }

    return true;
  });
}

function getTimelineSegment(booking, rules) {
  const openMinutes = timeToMinutes(rules.openTime);
  const closeMinutes = timeToMinutes(rules.closeTime);

  const startMinutes = timeToMinutes(
    booking.start_time || rules.openTime
  );

  const endMinutes = timeToMinutes(
    booking.end_time || rules.openTime
  );

  const start = Math.max(
    openMinutes,
    Math.min(startMinutes, closeMinutes)
  );

  const end = Math.max(
    start,
    Math.min(endMinutes, closeMinutes)
  );

  return {
    left: `${
      ((start - openMinutes) / (closeMinutes - openMinutes)) * 100
    }%`,
    width: `${
      ((end - start) / (closeMinutes - openMinutes)) * 100
    }%`,
  };
}

function Homepage() {
  const navigate = useNavigate();
  const { rules: bookingRules, error: bookingRulesError } = useBookingRules();

  const [user, setUser] = useState(null);
  const [showSuspensionPopup, setShowSuspensionPopup] = useState(false);
  const [rooms, setRooms] = useState([]);
  const [bookingQuota, setBookingQuota] = useState(null);
  const [refreshRooms, setRefreshRooms] = useState(0);

  const [roomStatus, setRoomStatus] = useState({
    message: "กำลังโหลดข้อมูลห้อง...",
    type: "info",
  });

  const [floor, setFloor] = useState("all");
  const [dateFilter, setDateFilter] = useState(getBangkokDate());
  const [search, setSearch] = useState("");

  const [selectedRoom, setSelectedRoom] = useState(null);
  const [bookingDate, setBookingDate] = useState(getBangkokDate());
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [purpose, setPurpose] = useState("");
  const [bookingError, setBookingError] = useState("");
  const [saving, setSaving] = useState(false);
  const [showBookingSuccess, setShowBookingSuccess] = useState(false);
  const [clockTick, setClockTick] = useState(0);
  const suspensionMessage = bookingRules
    ? `บัญชีของคุณถูกระงับการจองชั่วคราว ${bookingRules.suspensionDays} วัน เนื่องจากไม่มาใช้งานเกิน ${bookingRules.noShowsBeforeSuspension} ครั้ง`
    : "บัญชีของคุณถูกระงับการจองชั่วคราว";

  const expireSession = useCallback(() => {
    localStorage.removeItem(STORAGE_USER_KEY);
    localStorage.removeItem(STORAGE_TOKEN_KEY);
    setUser(null);
    setRooms([]);
    navigate("/", { replace: true });
  }, [navigate]);

  useEffect(() => {
    const timer = setInterval(() => {
      setClockTick((value) => value + 1);
    }, 15000);

    return () => clearInterval(timer);
  }, []);

  const availableStartTimes = useMemo(
    () => getAvailableStartTimes(bookingDate, bookingRules),
    [bookingDate, bookingRules, clockTick]
  );

  const availableEndTimes = useMemo(
    () => getAvailableEndTimes(bookingDate, startTime, bookingRules),
    [bookingDate, startTime, bookingRules, clockTick]
  );

  // ตรวจสอบข้อมูลผู้ใช้จาก Local Storage
  useEffect(() => {
    try {
      const storedUser = JSON.parse(
        localStorage.getItem(STORAGE_USER_KEY)
      );

      if (!storedUser) {
        setUser(null);
        return;
      }

      setUser(storedUser);

      if (isAccountSuspended(storedUser.suspended_until)) {
        setShowSuspensionPopup(true);
      }
    } catch (error) {
      console.error("Unable to read stored user:", error);

      localStorage.removeItem(STORAGE_USER_KEY);
      localStorage.removeItem(STORAGE_TOKEN_KEY);

      navigate("/", { replace: true });
    }
  }, [navigate]);

  // โหลดข้อมูลห้อง
  useEffect(() => {
    if (!user) return undefined;

    if (!user.user_id) {
      setRooms([]);
      setRoomStatus({
        message: "ไม่พบรหัสผู้ใช้ กรุณาออกจากระบบแล้วเข้าสู่ระบบใหม่",
        type: "error",
      });

      return undefined;
    }

    const controller = new AbortController();
    const token = localStorage.getItem(STORAGE_TOKEN_KEY);
    const date = dateFilter || getBangkokDate();

    const headers = {
      Accept: "application/json",
    };

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    fetch(
      `${API_BASE_URL}/api/rooms?date=${encodeURIComponent(date)}`,
      {
        method: "GET",
        headers,
        signal: controller.signal,
      }
    )
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          const error = new Error(
            data.message ||
              data.error ||
              `โหลดข้อมูลห้องไม่สำเร็จ (HTTP ${response.status})`
          );

          error.status = response.status;
          throw error;
        }

        return data;
      })
      .then((data) => {
        const loadedRooms = Array.isArray(data)
          ? data
          : Array.isArray(data.rooms)
            ? data.rooms
            : [];

        setRooms(loadedRooms);

        setRoomStatus(
          loadedRooms.length > 0
            ? {
                message:
                  "เลือกวันที่และตรวจสอบรายละเอียดก่อนทำการจอง",
                type: "info",
              }
            : {
                message:
                  "ไม่พบข้อมูลห้องที่แสดงได้ กรุณาตรวจสอบข้อมูลใน rooms.sql และฐานข้อมูล",
                type: "empty",
              }
        );
      })
      .catch((error) => {
        if (error.name === "AbortError") return;

        if (error.status === 401) {
          expireSession();
          return;
        }

        console.error("Unable to load rooms:", error);
        setRooms([]);

        setRoomStatus({
          message: error.message || "ไม่สามารถโหลดข้อมูลห้องได้",
          type: "error",
        });
      });

    return () => controller.abort();
  }, [user, dateFilter, refreshRooms, expireSession]);

  // โหลดโควตาการจอง
  useEffect(() => {
    if (!user?.user_id) {
      setBookingQuota(null);
      return undefined;
    }

    const controller = new AbortController();
    const token = localStorage.getItem(STORAGE_TOKEN_KEY);
    const quotaDate = selectedRoom ? bookingDate : dateFilter;

    const headers = {
      Accept: "application/json",
    };

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    fetch(
      `${API_BASE_URL}/api/bookings/quota?date=${encodeURIComponent(
        quotaDate
      )}`,
      {
        method: "GET",
        headers,
        signal: controller.signal,
      }
    )
      .then(async (response) => {
        const result = await response.json().catch(() => ({}));

        if (!response.ok) {
          const error = new Error(
            result.message || "โหลดโควตาไม่สำเร็จ"
          );

          error.status = response.status;
          throw error;
        }

        return result;
      })
      .then((result) => setBookingQuota(result.quota || null))
      .catch((error) => {
        if (error.name === "AbortError") return;

        if (error.status === 401) {
          expireSession();
          return;
        }

        setBookingQuota(null);
      });

    return () => controller.abort();
  }, [
    user,
    dateFilter,
    bookingDate,
    selectedRoom,
    refreshRooms,
    expireSession,
  ]);

  // ตรวจสอบและปรับเวลาเมื่อเปลี่ยนวันที่หรือเวลา
  useEffect(() => {
    if (!selectedRoom) return;

    if (availableStartTimes.length === 0) {
      setBookingError(
        "ไม่มีเวลาเหลือให้จองในวันที่เลือก กรุณาเลือกวันอื่น"
      );
      return;
    }

    const validStart = availableStartTimes.includes(startTime)
      ? startTime
      : availableStartTimes[0];

    if (validStart !== startTime) {
      setStartTime(validStart);
    }

    const endOptions = getAvailableEndTimes(
      bookingDate,
      validStart,
      bookingRules
    );

    const validEnd = endOptions.includes(endTime)
      ? endTime
      : endOptions[0];

    if (validEnd && validEnd !== endTime) {
      setEndTime(validEnd);
    }

    if (validEnd) {
      setBookingError("");
    }
  }, [
    selectedRoom,
    bookingDate,
    bookingRules,
    availableStartTimes,
    startTime,
    endTime,
    clockTick,
  ]);

  // ค้นหาและกรองห้อง
  const filteredRooms = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("th-TH");

    return rooms.filter(
      (room) =>
        (floor === "all" || roomFloor(room) === floor) &&
        roomName(room).toLocaleLowerCase("th-TH").includes(query)
    );
  }, [rooms, floor, search]);

  // แบ่งกลุ่มห้องตามชั้น
  const groupedRooms = useMemo(() => {
    const grouped = new Map();

    filteredRooms.forEach((room) => {
      const key = roomFloor(room) || "อื่น ๆ";

      if (!grouped.has(key)) {
        grouped.set(key, []);
      }

      grouped.get(key).push(room);
    });

    return [...grouped.entries()].sort(([a], [b]) => {
      if (a === "อื่น ๆ") return 1;
      if (b === "อื่น ๆ") return -1;

      return Number(a) - Number(b);
    });
  }, [filteredRooms]);

  // เปิดหน้าต่างจอง
  function openBooking(room) {
    if (!bookingRules) return;

    const date = dateFilter || getBangkokDate();
    const starts = getAvailableStartTimes(date, bookingRules);
    const start = starts[0] || "";
    const ends = start
      ? getAvailableEndTimes(date, start, bookingRules)
      : [];
    const end = ends[0] || "";

    setSelectedRoom(room);
    setBookingDate(date);
    setStartTime(start);
    setEndTime(end);
    setPurpose("");

    setBookingError(
      starts.length === 0
        ? "ไม่มีเวลาเหลือให้จองในวันที่เลือก กรุณาเลือกวันอื่น"
        : ""
    );
  }

  // ปิดหน้าต่างจอง
  function closeBooking() {
    setSelectedRoom(null);
    setBookingError("");
  }

  // ปิด Popup จองสำเร็จ
  function closeBookingSuccess() {
    setShowBookingSuccess(false);
  }

  // ปิด Popup ระงับบัญชี
  function closeSuspensionModal() {
    setShowSuspensionPopup(false);
  }

  // เปลี่ยนวันที่จอง
  function handleBookingDateChange(value) {
    setBookingDate(value);

    if (!bookingRules) {
      setBookingError(
        bookingRulesError || "กำลังโหลดเงื่อนไขการจอง กรุณาลองอีกครั้ง"
      );
      return;
    }

    if (!value) {
      setBookingError("กรุณาเลือกวันที่จอง");
      return;
    }

    if (value < getBangkokDate()) {
      setBookingError("ไม่สามารถจองวันที่ผ่านมาแล้วได้");
      return;
    }

    if (value > getMaxBookingDate(bookingRules.maxAdvanceMonths)) {
      setBookingError(
        `สามารถจองล่วงหน้าได้ไม่เกิน ${bookingRules.maxAdvanceMonths} เดือน`
      );
      return;
    }

    const starts = getAvailableStartTimes(value, bookingRules);

    if (starts.length === 0) {
      setBookingError(
        "ไม่มีเวลาเหลือให้จองในวันที่เลือก กรุณาเลือกวันอื่น"
      );
      return;
    }

    const start = starts[0];
    const ends = getAvailableEndTimes(value, start, bookingRules);

    setStartTime(start);
    setEndTime(ends[0] || "");
    setBookingError("");
  }

  // เปลี่ยนเวลาเริ่มต้น
  function updateStartTime(value) {
    setStartTime(value);

    const ends = getAvailableEndTimes(bookingDate, value, bookingRules);
    const nextEnd = ends.includes(endTime) ? endTime : ends[0];

    setEndTime(nextEnd || "");
    setBookingError("");
  }

  // เปลี่ยนเวลาสิ้นสุด
  function updateEndTime(value) {
    setEndTime(value);
    setBookingError("");
  }

  // ส่งคำขอจองห้อง
  async function submitBooking(event) {
    event.preventDefault();

    if (saving) return;

    if (!bookingRules) {
      setBookingError(
        bookingRulesError || "กำลังโหลดเงื่อนไขการจอง กรุณาลองอีกครั้ง"
      );
      return;
    }

    if (!user?.user_id || !selectedRoom) {
      setBookingError(
        "ไม่พบรหัสผู้ใช้ กรุณาเข้าสู่ระบบใหม่อีกครั้ง"
      );
      return;
    }

    // ตรวจสอบสถานะระงับก่อนส่งคำขอจอง
    if (isAccountSuspended(user.suspended_until)) {
      setShowSuspensionPopup(true);
      return;
    }

    if (!bookingDate || bookingDate < getBangkokDate()) {
      setBookingError("ไม่สามารถจองวันที่ผ่านมาแล้วได้");
      return;
    }

    if (bookingDate > getMaxBookingDate(bookingRules.maxAdvanceMonths)) {
      setBookingError(
        `สามารถจองล่วงหน้าได้ไม่เกิน ${bookingRules.maxAdvanceMonths} เดือน`
      );
      return;
    }

    if (!startTime || !endTime) {
      setBookingError("กรุณาเลือกเวลาเริ่มต้นและเวลาสิ้นสุด");
      return;
    }

    const now = getBangkokDateTime();
    const requestedStart = `${bookingDate} ${startTime}:00`;

    if (requestedStart <= now) {
      setBookingError(
        "เวลาเริ่มต้นผ่านไปแล้ว กรุณาเลือกเวลาใหม่"
      );
      return;
    }

    const start = timeToMinutes(startTime);
    const end = timeToMinutes(endTime);
    const duration = end - start;

    if (
      start < timeToMinutes(bookingRules.openTime) ||
      end > timeToMinutes(bookingRules.closeTime)
    ) {
      setBookingError(
        `สามารถจองได้เฉพาะเวลา ${bookingRules.openTime}–${bookingRules.closeTime} น.`
      );
      return;
    }

    if (
      duration < bookingRules.minBookingMinutes ||
      duration > bookingRules.maxBookingMinutes ||
      duration % bookingRules.bookingIntervalMinutes !== 0
    ) {
      setBookingError(
        `ระยะเวลาจองต้องอยู่ระหว่าง ${formatDurationMinutes(bookingRules.minBookingMinutes)}–${formatDurationMinutes(bookingRules.maxBookingMinutes)} โดยเพิ่มครั้งละ ${formatDurationMinutes(bookingRules.bookingIntervalMinutes)}`
      );
      return;
    }

    setSaving(true);
    setBookingError("");

    try {
      const headers = {
        "Content-Type": "application/json",
      };

      const token = localStorage.getItem(STORAGE_TOKEN_KEY);

      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const response = await fetch(`${API_BASE_URL}/api/bookings`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          room: roomName(selectedRoom),
          date: bookingDate,
          start_time: startTime,
          end_time: endTime,
          purpose: purpose.trim(),
        }),
      });

      const result = await response.json().catch(() => ({}));

      if (response.status === 401) {
        const error = new Error(
          result.message || "กรุณาเข้าสู่ระบบใหม่"
        );

        error.status = response.status;
        throw error;
      }

      if (
        response.status === 403 &&
        result.code === "ACCOUNT_SUSPENDED"
      ) {
        setShowSuspensionPopup(true);
        return;
      }

      if (!response.ok) {
        throw new Error(
          result.message ||
            result.error ||
            "จองห้องไม่สำเร็จ กรุณาลองใหม่"
        );
      }

      if (result.quota) {
        setBookingQuota(result.quota);
      }

      setDateFilter(bookingDate);
      setRefreshRooms((value) => value + 1);

      // ปิดหน้าต่างกรอกข้อมูลการจอง
      closeBooking();

      // แสดง Popup จองสำเร็จ
      setShowBookingSuccess(true);
    } catch (error) {
      if (error.status === 401) {
        expireSession();
        return;
      }

      console.error("Booking error:", error);

      setBookingError(
        error.message || "เกิดข้อผิดพลาดในการจอง กรุณาลองใหม่"
      );
    } finally {
      setSaving(false);
    }
  }

  // กรณีกำลังตรวจสอบ Login
  if (!user) {
    return (
      <div className="booking-app">
        <Navbar />

        <main className="page-content">
          <p>กำลังตรวจสอบการเข้าสู่ระบบ...</p>
        </main>
      </div>
    );
  }

  return (
    <div className="booking-app">
      <Navbar />

      <main className="page-content">
        {/* ส่วนหัว */}
        <section className="page-heading">
          <div>
            <p className="eyebrow">THAMMASAT UNIVERSITY</p>

            <h1>จองห้อง</h1>

            <p className="page-subtitle">
              อาคารบรรยายเรียนรวม 2 | มหาวิทยาลัยธรรมศาสตร์ ศูนย์รังสิต
            </p>
          </div>

          <div className="heading-mark" aria-hidden="true">
            BOOK
            <br />
            YOUR
            <br />
            ROOM
          </div>
        </section>

        {/* ตัวกรองห้อง */}
        <section className="filter-panel" aria-label="ค้นหาและกรองห้อง">
          <div className="filter-field">
            <label htmlFor="floorFilter">ชั้น</label>

            <select
              id="floorFilter"
              value={floor}
              onChange={(event) => setFloor(event.target.value)}
            >
              <option value="all">ทั้งหมด</option>
              <option value="1">ชั้น 1</option>
              <option value="2">ชั้น 2</option>
              <option value="3">ชั้น 3</option>
            </select>
          </div>

          <div className="filter-field date-filter-field">
            <label htmlFor="bookingDateFilter">วันที่ต้องการจอง</label>

            <WeekdayDatePicker
              id="bookingDateFilter"
              label="เลือกวันที่ต้องการจอง"
              value={dateFilter}
              minDate={getBangkokDate()}
              maxDate={
                bookingRules
                  ? getMaxBookingDate(bookingRules.maxAdvanceMonths)
                  : getBangkokDate()
              }
              rules={bookingRules}
              disabled={!bookingRules}
              onChange={setDateFilter}
            />
          </div>

          <div className="filter-field search-field">
            <label htmlFor="roomSearch">ค้นหาห้อง</label>

            <input
              id="roomSearch"
              type="search"
              placeholder="พิมพ์ชื่อห้อง..."
              autoComplete="off"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <button
            type="button"
            id="clearFiltersButton"
            className="button button-light clear-button"
            onClick={() => {
              setFloor("all");
              setDateFilter(getBangkokDate());
              setSearch("");
            }}
          >
            ล้างตัวกรอง
          </button>
        </section>

        {/* จำนวนห้อง */}
        <div className="results-heading">
          <div>
            <h2>ห้องทั้งหมด</h2>

            <p id="roomCount" className="muted-text">
              พบ {filteredRooms.length} ห้อง
            </p>
          </div>
        </div>

        {/* สถานะโหลดข้อมูล */}
        <div
          id="statusMessage"
          className={`status-message status-${roomStatus.type}`}
          role="status"
          aria-live="polite"
        >
          {roomStatus.message}
        </div>
        {bookingRulesError && (
          <p className="error-message" role="alert">
            {bookingRulesError}
          </p>
        )}

        {/* รายการห้อง */}
        <div id="roomList" className="room-list">
          {groupedRooms.map(([floorNumber, floorRooms]) => (
            <section className="floor-section" key={floorNumber}>
              <div className="floor-heading">
                <h3>
                  {floorNumber === "อื่น ๆ"
                    ? "ห้องอื่น ๆ"
                    : `ชั้น ${floorNumber}`}
                </h3>
              </div>

              <div className="room-grid">
                {floorRooms.map((room) => (
                  <article
                    className="room-card"
                    key={
                      room.room_id ||
                      room.id ||
                      room.room_code ||
                      roomName(room)
                    }
                  >
                    <RoomImage
                      src={getApiAssetUrl(room.image_url)}
                      alt={`รูปภาพ ${roomName(room)}`}
                      className="room-card-image"
                    />

                    <div className="room-card-top">
                      <span className="room-floor-tag">
                        {floorNumber === "อื่น ๆ"
                          ? "ไม่ระบุชั้น"
                          : `ชั้น ${floorNumber}`}
                      </span>
                    </div>

                    <h4 className="room-name">{roomName(room)}</h4>

                    <p className="room-capacity">
                      รองรับ {roomCapacity(room)} คน
                    </p>

                    <p className="room-description">
                      {roomDescription(room)}
                    </p>

                    {/* Timeline */}
                    <div className="room-hours">
                      <div className="room-hours-heading">
                        <span>เวลาให้บริการ</span>
                        <strong>
                          {bookingRules
                            ? `${bookingRules.openTime}–${bookingRules.closeTime} น.`
                            : "กำลังโหลด..."}
                        </strong>
                      </div>

                      <div
                        className="room-timeline"
                        role="img"
                        aria-label={`${
                          room.bookings?.length || 0
                        } ช่วงเวลาที่ถูกจอง วันที่ ${thaiDate(dateFilter)}`}
                      >
                        {(room.bookings || []).map((booking, index) => (
                          <span
                            key={`${booking.start_time}-${booking.end_time}-${index}`}
                            className="room-timeline-booked"
                            style={
                              bookingRules
                                ? getTimelineSegment(booking, bookingRules)
                                : undefined
                            }
                            title={`ถูกจอง ${booking.start_time}–${booking.end_time}`}
                          />
                        ))}
                      </div>

                      <div
                        className="room-timeline-labels"
                        aria-hidden="true"
                      >
                        {bookingRules &&
                          Array.from(
                            {
                              length:
                                timeToMinutes(bookingRules.closeTime) / 60 -
                                Math.ceil(
                                  timeToMinutes(bookingRules.openTime) / 60
                                ) +
                                1,
                            },
                            (_, index) =>
                              String(
                                Math.ceil(
                                  timeToMinutes(bookingRules.openTime) / 60
                                ) + index
                              ).padStart(2, "0")
                          ).map((hour) => (
                          <span key={hour}>{hour}:00</span>
                          ))}
                      </div>

                      <div className="room-timeline-legend">
                        <span className="room-timeline-legend-dot" />
                        ช่วงเวลาที่ถูกจอง
                      </div>
                    </div>

                    {/* ปุ่มจอง */}
                    <button
                      type="button"
                      className="button button-primary button-full book-room-button"
                      disabled={!bookingRules}
                      onClick={() => openBooking(room)}
                    >
                      จองห้องนี้ <span aria-hidden="true">→</span>
                    </button>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>

        {/* Footer */}
        <footer className="site-footer">
          <p>BOOKING CSTU ROOM · Thammasat University</p>
        </footer>
      </main>

      {/* Popup ระงับบัญชี */}
      {showSuspensionPopup && (
        <div className="suspension-modal-backdrop">
          <section
            className="suspension-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="suspensionModalTitle"
          >
            <button
              type="button"
              className="suspension-modal-close"
              aria-label="ปิดหน้าต่างแจ้งเตือน"
              onClick={closeSuspensionModal}
            >
              ×
            </button>

            <div className="suspension-modal-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M12 3L2.8 20h18.4L12 3z" />
                <path d="M12 9v5" />
                <circle cx="12" cy="17" r="0.7" />
              </svg>
            </div>

            <h2 id="suspensionModalTitle">
              บัญชีถูกระงับการจอง
            </h2>

            <p>{suspensionMessage}</p>

            <div className="suspension-modal-status">
              <span>สถานะบัญชี</span>
              <strong>ระงับการจองชั่วคราว</strong>
            </div>
          </section>
        </div>
      )}

      {/* Popup จองห้องสำเร็จ */}
      {showBookingSuccess && (
        <div
          className="booking-success-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeBookingSuccess();
            }
          }}
        >
          <section
            className="booking-success-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="bookingSuccessTitle"
          >
            <button
              type="button"
              className="booking-success-close"
              aria-label="ปิดหน้าต่าง"
              onClick={closeBookingSuccess}
            >
              ×
            </button>

            <div className="booking-success-icon">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 12l4 4L19 6" />
              </svg>
            </div>

            <h2 id="bookingSuccessTitle">
              จองห้องสำเร็จ
            </h2>

            <p>บันทึกการจองของคุณเรียบร้อยแล้ว</p>
          </section>
        </div>
      )}

      {/* Modal รายละเอียดการจอง */}
      {selectedRoom && (
        <div
          id="bookingModal"
          className="modal-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeBooking();
            }
          }}
        >
          <section
            className="booking-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="bookingModalTitle"
          >
            <button
              type="button"
              id="closeBookingModal"
              className="modal-close"
              aria-label="ปิดหน้าต่าง"
              onClick={closeBooking}
            >
              ×
            </button>

            <p className="eyebrow">BOOKING DETAILS</p>

            <h2 id="bookingModalTitle">จองห้อง</h2>

            <p id="selectedRoomName" className="selected-room-name">
              {roomName(selectedRoom)}
            </p>

            <form id="bookingForm" onSubmit={submitBooking}>
              {/* ชื่อผู้จอง */}
              <div className="form-field">
                <label htmlFor="bookingUserName">ชื่อผู้จอง</label>

                <input
                  id="bookingUserName"
                  type="text"
                  value={
                    user.displayname_th ||
                    user.displayname_en ||
                    user.name ||
                    ""
                  }
                  readOnly
                />
              </div>

              {/* Username */}
              <div className="form-field">
                <label htmlFor="bookingUsername">Username</label>

                <input
                  id="bookingUsername"
                  type="text"
                  value={
                    user.username ||
                    user.tu_id ||
                    user.user_id ||
                    ""
                  }
                  readOnly
                />
              </div>

              {/* วันที่จอง */}
              <div className="form-field">
                <label htmlFor="bookingDate">วันที่จอง</label>

                <WeekdayDatePicker
                  id="bookingDate"
                  label="เลือกวันที่จอง"
                  value={bookingDate}
                  minDate={getBangkokDate()}
                  maxDate={
                    bookingRules
                      ? getMaxBookingDate(bookingRules.maxAdvanceMonths)
                      : getBangkokDate()
                  }
                  rules={bookingRules}
                  disabled={!bookingRules}
                  onChange={handleBookingDateChange}
                />
              </div>

              {/* เวลา */}
              <div className="form-row time-select-row">
                {/* เวลาเริ่มต้น */}
                <div className="form-field time-select-group">
                  <label>เวลาเริ่มต้น</label>

                  <div className="time-select-pair">
                    <div className="time-select-control">
                      <label htmlFor="startHour">ชั่วโมง</label>

                      <select
                        id="startHour"
                        value={startTime ? startTime.slice(0, 2) : ""}
                        onChange={(event) => {
                          const hour = event.target.value;

                          const nextTime = availableStartTimes.find(
                            (time) => time.slice(0, 2) === hour
                          );

                          if (nextTime) {
                            updateStartTime(nextTime);
                          }
                        }}
                        required
                        disabled={availableStartTimes.length === 0}
                      >
                        {[
                          ...new Set(
                            availableStartTimes.map((time) =>
                              time.slice(0, 2)
                            )
                          ),
                        ].map((hour) => (
                          <option key={hour} value={hour}>
                            {hour}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="time-select-control">
                      <label htmlFor="startMinute">นาที</label>

                      <select
                        id="startMinute"
                        value={startTime ? startTime.slice(3, 5) : ""}
                        onChange={(event) =>
                          updateStartTime(
                            `${startTime.slice(0, 2)}:${event.target.value}`
                          )
                        }
                        required
                        disabled={availableStartTimes.length === 0}
                      >
                        {availableStartTimes
                          .filter(
                            (time) =>
                              time.slice(0, 2) ===
                              (startTime
                                ? startTime.slice(0, 2)
                                : "")
                          )
                          .map((time) => time.slice(3, 5))
                          .map((minute) => (
                            <option key={minute} value={minute}>
                              {minute}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* เวลาสิ้นสุด */}
                <div className="form-field time-select-group">
                  <label>เวลาสิ้นสุด</label>

                  <div className="time-select-pair">
                    <div className="time-select-control">
                      <label htmlFor="endHour">ชั่วโมง</label>

                      <select
                        id="endHour"
                        value={endTime ? endTime.slice(0, 2) : ""}
                        onChange={(event) => {
                          const hour = event.target.value;

                          const nextTime = availableEndTimes.find(
                            (time) => time.slice(0, 2) === hour
                          );

                          if (nextTime) {
                            updateEndTime(nextTime);
                          }
                        }}
                        required
                        disabled={availableEndTimes.length === 0}
                      >
                        {[
                          ...new Set(
                            availableEndTimes.map((time) =>
                              time.slice(0, 2)
                            )
                          ),
                        ].map((hour) => (
                          <option key={hour} value={hour}>
                            {hour}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="time-select-control">
                      <label htmlFor="endMinute">นาที</label>

                      <select
                        id="endMinute"
                        value={endTime ? endTime.slice(3, 5) : ""}
                        onChange={(event) =>
                          updateEndTime(
                            `${endTime.slice(0, 2)}:${event.target.value}`
                          )
                        }
                        required
                        disabled={availableEndTimes.length === 0}
                      >
                        {availableEndTimes
                          .filter(
                            (time) =>
                              time.slice(0, 2) ===
                              (endTime
                                ? endTime.slice(0, 2)
                                : "")
                          )
                          .map((time) => time.slice(3, 5))
                          .map((minute) => (
                            <option key={minute} value={minute}>
                              {minute}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* วัตถุประสงค์ */}
              <div className="form-field">
                <label htmlFor="bookingPurpose">
                  วัตถุประสงค์ (ถ้ามี)
                </label>

                <textarea
                  id="bookingPurpose"
                  name="purpose"
                  rows="3"
                  maxLength="500"
                  placeholder="ระบุวัตถุประสงค์การใช้ห้อง"
                  value={purpose}
                  onChange={(event) => setPurpose(event.target.value)}
                />
              </div>

              {/* ข้อกำหนด */}
              <p className="form-note">
                {bookingRules
                  ? `เปิดให้บริการ${formatWeekdays(bookingRules.allowedWeekdays)} เวลา ${bookingRules.openTime}–${bookingRules.closeTime} น. โดยสามารถจองได้รอบละ ${formatDurationMinutes(bookingRules.minBookingMinutes)}–${formatDurationMinutes(bookingRules.maxBookingMinutes)}`
                  : bookingRulesError || "กำลังโหลดเงื่อนไขการจอง..."}
              </p>

              {/* โควตา */}
              {bookingQuota &&
                bookingQuota.month === bookingDate.slice(0, 7) && (
                  <p className="form-note" aria-live="polite">
                    โควตาเดือน {bookingQuota.month}: ใช้ไป{" "}
                    {bookingQuota.used_minutes / 60} /{" "}
                    {bookingQuota.limit_minutes / 60} ชั่วโมง
                    (คงเหลือ{" "}
                    {bookingQuota.remaining_minutes / 60} ชั่วโมง)
                  </p>
                )}

              {/* ตรวจสอบโควตาที่เหลือ */}
              {bookingQuota &&
                bookingQuota.month === bookingDate.slice(0, 7) &&
                startTime &&
                endTime &&
                timeToMinutes(endTime) - timeToMinutes(startTime) >
                  bookingQuota.remaining_minutes && (
                  <p className="form-error" role="alert">
                    โควตาเดือนนี้คงเหลือไม่เพียงพอสำหรับช่วงเวลาที่เลือก
                  </p>
                )}

              {/* ข้อความแจ้งเตือน */}
              {bookingError && (
                <p id="bookingError" className="form-error" role="alert">
                  {bookingError}
                </p>
              )}

              {/* ปุ่ม */}
              <div className="modal-actions">
                <button
                  type="button"
                  id="cancelBookingButton"
                  className="button button-light"
                  onClick={closeBooking}
                >
                  ยกเลิก
                </button>

                <button
                  type="submit"
                  id="submitBookingButton"
                  className="button button-primary"
                  disabled={
                    saving ||
                    availableStartTimes.length === 0 ||
                    !startTime ||
                    !endTime
                  }
                >
                  {saving ? "กำลังบันทึก..." : "ยืนยันการจอง"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

export default Homepage;