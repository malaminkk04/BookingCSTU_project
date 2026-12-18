
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "../css/homepage.css";
import "../css/Mybooking.css";
import Navbar from "../components/navbar";
import BookingReviewButton from "../components/BookingReviewButton";
import API_BASE_URL from "../services/api";
import useBookingRules from "../hooks/useBookingRules";

// ---------- ฟังก์ชันช่วยเหลือ (Helpers) ----------

function getStoredUser() {
  try {
    return JSON.parse(localStorage.getItem("user") || "null");
  } catch (error) {
    console.error("Unable to read user data:", error);
    return null;
  }
}

function getUserId(user) {
  return user?.user_id ?? user?.id ?? user?.userId ?? null;
}

function getBookingId(booking) {
  return booking?.booking_id ?? booking?.id ?? null;
}

function isAlreadyCheckedIn(booking) {
  return Boolean(
    booking?.checked_in_at ||
      String(booking?.status || "").toLowerCase() === "checked_in"
  );
}

// สูตร Haversine คำนวณระยะทาง (เมตร)
function getDistanceInMeters(lat1, lon1, lat2, lon2) {
  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  const earthRadius = 6371000;

  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) ** 2;

  return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDate(dateValue) {
  if (!dateValue) return "-";

  const value = String(dateValue);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00`)
    : new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatTime(timeValue) {
  if (!timeValue) return "-";

  const value = String(timeValue);
  const match = value.match(/^(\d{1,2}):(\d{2})/);

  if (match) {
    return `${match[1].padStart(2, "0")}:${match[2]}`;
  }

  const date = new Date(value);

  if (!Number.isNaN(date.getTime())) {
    return date.toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  }

  return value;
}

// วันเวลาสิ้นสุดการจอง
function getBookingEnd(booking) {
  const dateValue =
    booking?.booking_date || booking?.date || booking?.bookingDate;
  const timeMatch = String(booking?.end_time || "").match(/^(\d{1,2}):(\d{2})/);

  if (!dateValue || !timeMatch) return null;

  const datePart = String(dateValue).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return null;

  const end = new Date(
    `${datePart}T${timeMatch[1].padStart(2, "0")}:${timeMatch[2]}:00`
  );

  return Number.isNaN(end.getTime()) ? null : end;
}

function parseBackendBangkokTime(value) {
  if (!value) return NaN;

  if (value instanceof Date) {
    return value.getTime();
  }

  const normalized = String(value).trim().replace(" ", "T");
  const hasTimeZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized);

  return Date.parse(
    hasTimeZone ? normalized : `${normalized}+07:00`
  );
}

// แปลงวันที่ Booking ให้ได้ YYYY-MM-DD
function normalizeBookingDate(value) {
  if (!value) return "";

  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }

  const match = String(value).trim().match(/^(\d{4}-\d{2}-\d{2})/);

  return match ? match[1] : "";
}

// ตรวจสอบเวลา Check-in ตามเงื่อนไขจาก backend
function isCheckInWindowOpen(booking, now, graceMinutes) {
  if (!Number.isFinite(graceMinutes)) return false;

  const date = normalizeBookingDate(
    booking?.booking_date || booking?.date || booking?.bookingDate
  );

  const time = String(booking?.start_time || "").trim();

  const match = time.match(/^(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/);

  if (!date || !match) {
    return false;
  }

  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const second = Number(match[3] || 0);

  if (hour > 23 || minute > 59 || second > 59) {
    return false;
  }

  const normalizedTime = `${match[1]}:${match[2]}:${String(second).padStart(2, "0")}`;

  const start = parseBackendBangkokTime(`${date} ${normalizedTime}`);

  if (!Number.isFinite(start) || !Number.isFinite(now)) {
    return false;
  }

  const graceMilliseconds = graceMinutes * 60 * 1000;
  const checkInStart = start - graceMilliseconds;
  const checkInEnd = start + graceMilliseconds;

  return now >= checkInStart && now <= checkInEnd;
}

function isCancelAvailable(booking, now, cancelLimitMinutes) {
  if (!Number.isFinite(cancelLimitMinutes)) return false;

  const date = String(
    booking?.booking_date || booking?.date || booking?.bookingDate || ""
  ).slice(0, 10);

  const time = String(booking?.start_time || "").trim();

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !/^\d{2}:\d{2}(?::\d{2})?$/.test(time)
  ) {
    return false;
  }

  const normalizedTime = time.length === 5 ? `${time}:00` : time;
  const start = parseBackendBangkokTime(`${date} ${normalizedTime}`);

  return Number.isFinite(start) && start - now >= cancelLimitMinutes * 60_000;
}

function formatBackendBangkokTime(value) {
  const timestamp = parseBackendBangkokTime(value);

  if (!Number.isFinite(timestamp)) return String(value || "");

  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Bangkok",
  }).format(new Date(timestamp));
}

// แปลง Booking Status
function getStatus(status) {
  const value = String(status ?? "").trim().toLowerCase();

  switch (value) {
    case "reserved":
      return { label: "จองสำเร็จ / รอเช็กอิน", className: "reserved" };

    case "checked_in":
      return { label: "เช็กอินแล้ว / กำลังใช้งาน", className: "checked_in" };

    case "completed":
      return { label: "ใช้งานเสร็จแล้ว", className: "completed" };

    case "cancelled":
      return { label: "ยกเลิกการจอง", className: "cancelled" };

    case "no_show":
      return { label: "ไม่มาใช้งาน", className: "no_show" };

    default:
      return {
        label: value ? `สถานะการจองไม่รู้จัก: ${value}` : "ไม่พบสถานะการจอง",
        className: "unknown",
      };
  }
}

function getEffectiveStatus(booking, checkedIn) {
  const base = getStatus(booking.status);

  const effective =
    base.className === "reserved" && checkedIn
      ? { label: "เช็กอินแล้ว / กำลังใช้งาน", className: "checked_in" }
      : base;

  return effective;
}

// ---------- Component หลัก ----------

function Mybooking() {
  const navigate = useNavigate();
  const { rules: bookingRules, error: bookingRulesError } = useBookingRules();

  const [user] = useState(() => getStoredUser());
  const [bookings, setBookings] = useState([]);
  const [accountInfo, setAccountInfo] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [toast, setToast] = useState("");

  const [cancellingId, setCancellingId] = useState(null);
  const [checkingInId, setCheckingInId] = useState(null);
  const [checkedInIds, setCheckedInIds] = useState([]);

  // Pop-up ยืนยันและผลการยกเลิกการจอง
  const [cancelConfirmTarget, setCancelConfirmTarget] = useState(null);
  const [cancelSuccessPopup, setCancelSuccessPopup] = useState(false);

  // Pop-up ผลการเช็กอิน
  const [checkInPopup, setCheckInPopup] = useState(null);

  // เวลาปัจจุบันและ Server clock offset
  const [clockOffset, setClockOffset] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  const accountSuspendedUntil = parseBackendBangkokTime(
    accountInfo?.suspended_until
  );

  const isAccountSuspended =
    Number.isFinite(accountSuspendedUntil) &&
    accountSuspendedUntil > now;

  // State รีวิว
  const [reviewTarget, setReviewTarget] = useState(null);
  const [selectedRating, setSelectedRating] = useState(0);
  const [reviewMessage, setReviewMessage] = useState("");
  const [feedbackError, setFeedbackError] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  const userId = getUserId(user);

  const handleSessionExpired = useCallback(() => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setBookings([]);
    setAccountInfo(null);
    setCheckedInIds([]);
    setCancelConfirmTarget(null);
    setCancelSuccessPopup(false);
    navigate("/", { replace: true });
  }, [navigate]);

  // ไม่มีข้อมูลผู้ใช้ -> กลับหน้าล็อกอิน
  useEffect(() => {
    if (!user || userId == null || userId === "") {
      navigate("/", { replace: true });
    }
  }, [user, userId, navigate]);

  // อัปเดตเวลาปัจจุบันทุก 5 วินาที
  useEffect(() => {
    setNow(Date.now() + clockOffset);

    const timer = window.setInterval(
      () => setNow(Date.now() + clockOffset),
      5000
    );

    return () => window.clearInterval(timer);
  }, [clockOffset]);

  // ดึงเวลา Server
  const syncServerClock = useCallback(async () => {
    try {
      const t0 = Date.now();

      const response = await fetch(`${API_BASE_URL}/api/server-time`, {
        cache: "no-store",
      });

      const data = await response.json();
      const t1 = Date.now();

      if (response.ok && Number.isFinite(Number(data.now))) {
        setClockOffset(Number(data.now) + (t1 - t0) / 2 - t1);
      }
    } catch (err) {
      console.error("Unable to sync server time:", err);
    }
  }, []);

  useEffect(() => {
    syncServerClock();

    const timer = window.setInterval(syncServerClock, 5 * 60_000);

    return () => window.clearInterval(timer);
  }, [syncServerClock]);

  // ซ่อน Toast อัตโนมัติ
  useEffect(() => {
    if (!toast) return undefined;

    const timer = window.setTimeout(() => setToast(""), 3500);

    return () => window.clearTimeout(timer);
  }, [toast]);

  // ---------- ดึงรายการจอง ----------

  const fetchBookings = useCallback(async () => {
    if (userId == null || userId === "") {
      setLoading(false);
      setError("กรุณาเข้าสู่ระบบใหม่");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const token = localStorage.getItem("token");

      const response = await fetch(
        `${API_BASE_URL}/api/bookings/${encodeURIComponent(userId)}`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        }
      );

      const data = await response.json().catch(() => ({}));

      if (response.status === 401) {
        handleSessionExpired();
        return;
      }

      if (!response.ok || data.success === false) {
        if (response.status === 403) {
          throw new Error("ไม่มีสิทธิ์ดูรายการจองนี้");
        }

        throw new Error(data.message || "Unable to load your bookings.");
      }

      const bookingList = Array.isArray(data)
        ? data
        : Array.isArray(data.bookings)
          ? data.bookings
          : [];

      setBookings(bookingList);
      setAccountInfo(data.account || null);

      setCheckedInIds((previousIds) => [
        ...new Set([
          ...previousIds,
          ...bookingList
            .filter(isAlreadyCheckedIn)
            .map(getBookingId)
            .filter((id) => id != null)
            .map(String),
        ]),
      ]);
    } catch (err) {
      console.error("Failed to fetch bookings:", err);
      setError(err.message || "Something went wrong while loading your bookings.");
    } finally {
      setLoading(false);
    }
  }, [userId, handleSessionExpired]);

  useEffect(() => {
    if (userId != null && userId !== "") {
      fetchBookings();
    }
  }, [userId, fetchBookings]);

  // ---------- Pop-up Check-in ----------

  const showCheckInPopup = (type, message) => {
    setCheckInPopup({
      type,
      message,
    });
  };

  const closeCheckInPopup = useCallback(() => {
    setCheckInPopup(null);
  }, []);

  // ---------- เช็กอิน ----------

  const handleCheckIn = (booking, effectiveStatus, checkedIn) => {
    const bookingId = getBookingId(booking);

    if (bookingId == null) {
      showCheckInPopup(
        "error",
        "ไม่สามารถตรวจสอบรายการจองได้ กรุณาลองใหม่อีกครั้ง"
      );
      return;
    }

    if (checkedIn) {
      showCheckInPopup(
        "error",
        "คุณได้เช็กอินรายการจองนี้ไปแล้ว"
      );
      return;
    }

    if (effectiveStatus.className !== "reserved") {
      showCheckInPopup(
        "error",
        "รายการจองนี้ไม่สามารถเช็กอินได้ เนื่องจากสถานะการจองไม่ถูกต้อง"
      );
      return;
    }

    if (!bookingRules) {
      showCheckInPopup(
        "error",
        bookingRulesError || "กำลังโหลดเงื่อนไขการเช็กอิน กรุณาลองอีกครั้ง"
      );
      return;
    }

    // ตรวจสอบช่วงเวลาเมื่อกดปุ่ม
    if (
      !isCheckInWindowOpen(
        booking,
        now,
        bookingRules.checkInGraceMinutes
      )
    ) {
      showCheckInPopup(
        "error",
        `ไม่สามารถเช็กอินได้ เนื่องจากไม่อยู่ในช่วงเวลาที่อนุญาต โดยเช็กอินได้ตั้งแต่ ${bookingRules.checkInGraceMinutes} นาทีก่อนเวลาเริ่มจอง ถึง ${bookingRules.checkInGraceMinutes} นาทีหลังเวลาเริ่มจอง`
      );
      return;
    }

    if (!navigator.geolocation) {
      showCheckInPopup(
        "error",
        "อุปกรณ์หรือเบราว์เซอร์ของคุณไม่รองรับการระบุตำแหน่ง กรุณาใช้อุปกรณ์ที่รองรับ GPS"
      );
      return;
    }

    if (!window.isSecureContext) {
      showCheckInPopup(
        "error",
        "ไม่สามารถเช็กอินได้ เนื่องจากเว็บไซต์ไม่ได้อยู่ใน HTTPS หรือ localhost กรุณาเปิดเว็บไซต์ผ่านการเชื่อมต่อที่ปลอดภัย"
      );
      return;
    }

    setCheckingInId(bookingId);
    setError("");
    setNotice("");

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const { latitude, longitude, accuracy } = position.coords;

          const distance = getDistanceInMeters(
            latitude,
            longitude,
            bookingRules.checkInLocation.latitude,
            bookingRules.checkInLocation.longitude
          );

          // อยู่นอกระยะ -> แสดง Pop-up
          if (distance > bookingRules.checkInRadiusMeters) {
            showCheckInPopup(
              "error",
              `ไม่สามารถเช็กอินได้ เนื่องจากคุณไม่ได้อยู่ในระยะที่กำหนด โดยตำแหน่งของคุณอยู่ห่างจากจุดเช็กอินประมาณ ${Math.round(distance)} เมตร กรุณาอยู่ภายในระยะ ${bookingRules.checkInRadiusMeters} เมตร`
            );
            return;
          }

          const token = localStorage.getItem("token");

          const response = await fetch(
            `${API_BASE_URL}/api/bookings/${encodeURIComponent(bookingId)}/check-in`,
            {
              method: "POST",
              headers: {
                Accept: "application/json",
                "Content-Type": "application/json",
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
              },
              body: JSON.stringify({
                latitude,
                longitude,
                accuracy,
              }),
            }
          );

          const data = await response.json().catch(() => ({}));

          if (response.status === 401) {
            handleSessionExpired();
            return;
          }

          if (!response.ok || data.success === false) {
            showCheckInPopup(
              "error",
              data.message || "ไม่สามารถเช็กอินได้ กรุณาลองใหม่อีกครั้ง"
            );
            return;
          }

          // เช็กอินสำเร็จ
          setCheckedInIds((ids) => [
            ...new Set([...ids, String(bookingId)]),
          ]);

          // แสดง Pop-up สำเร็จ
          showCheckInPopup(
            "success",
            data.message || "เช็กอินสำเร็จ คุณสามารถเข้าใช้งานห้องได้แล้ว"
          );

          // อัปเดตรายการจอง
          await fetchBookings();
        } catch (err) {
          console.error("Check-in failed:", err);

          showCheckInPopup(
            "error",
            err.message || "เกิดข้อผิดพลาด ไม่สามารถเช็กอินได้ กรุณาลองใหม่อีกครั้ง"
          );
        } finally {
          // ปลดสถานะปุ่มทุกกรณี
          setCheckingInId(null);
        }
      },
      (err) => {
        setCheckingInId(null);

        const message =
          err.code === 1
            ? "ไม่สามารถเช็กอินได้ เนื่องจากคุณไม่ได้อนุญาตให้เข้าถึงตำแหน่ง กรุณาเปิด Location Permission"
            : err.code === 2
              ? "ไม่สามารถเช็กอินได้ เนื่องจากไม่สามารถระบุตำแหน่ง GPS ของคุณได้ กรุณาลองอีกครั้ง"
              : err.code === 3
                ? "ไม่สามารถเช็กอินได้ เนื่องจากการค้นหาตำแหน่งใช้เวลานานเกินไป กรุณาลองอีกครั้ง"
                : "ไม่สามารถเข้าถึงตำแหน่ง GPS ได้ กรุณาลองอีกครั้ง";

        showCheckInPopup("error", message);
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  };

  // ---------- ยกเลิกการจอง ----------

  // เมื่อกดปุ่ม Cancel booking ให้เปิด Popup ยืนยันก่อน
  const handleCancel = (booking) => {
    const bookingId = getBookingId(booking);

    if (bookingId == null) {
      setError("ไม่สามารถระบุรายการจองที่ต้องการยกเลิกได้");
      return;
    }

    if (cancellingId != null) {
      return;
    }

    setError("");
    setNotice("");
    setCancelConfirmTarget(booking);
  };

  // ปิด Popup ยืนยันการยกเลิก
  const closeCancelConfirmPopup = () => {
    if (cancellingId != null) return;

    setCancelConfirmTarget(null);
  };

  // ยืนยันการยกเลิกและส่งคำขอไปยัง Backend
  const confirmCancelBooking = async () => {
    if (!cancelConfirmTarget || cancellingId != null) {
      return;
    }

    const bookingId = getBookingId(cancelConfirmTarget);

    if (bookingId == null) {
      setCancelConfirmTarget(null);
      setError("ไม่สามารถระบุรายการจองที่ต้องการยกเลิกได้");
      return;
    }

    setCancellingId(bookingId);
    setError("");
    setNotice("");

    try {
      const token = localStorage.getItem("token");

      const response = await fetch(
        `${API_BASE_URL}/api/bookings/${encodeURIComponent(bookingId)}`,
        {
          method: "DELETE",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        }
      );

      const data = await response.json().catch(() => ({}));

      if (response.status === 401) {
        handleSessionExpired();
        return;
      }

      if (!response.ok || data.success === false) {
        throw new Error(data.message || "ไม่สามารถยกเลิกการจองได้");
      }

      // นำรายการจองที่ยกเลิกสำเร็จออกจากรายการทันที
      setBookings((previous) =>
        previous.filter(
          (item) => String(getBookingId(item)) !== String(bookingId)
        )
      );

      // ปิด Popup ยืนยัน
      setCancelConfirmTarget(null);

      // แสดง Popup แจ้งผลสำเร็จ
      setCancelSuccessPopup(true);
    } catch (err) {
      console.error("Failed to cancel booking:", err);

      setCancelConfirmTarget(null);
      setError(err.message || "เกิดข้อผิดพลาด ไม่สามารถยกเลิกการจองได้");
    } finally {
      setCancellingId(null);
    }
  };

  // ปิด Popup ยกเลิกสำเร็จ
  const closeCancelSuccessPopup = () => {
    setCancelSuccessPopup(false);
  };

  // ---------- ป๊อปอัพเขียนรีวิว ----------

  const openReviewModal = (booking) => {
    setFeedbackError("");
    setSelectedRating(0);
    setReviewMessage("");
    setReviewTarget(booking);
  };

  const closeReviewModal = useCallback(() => {
    setReviewTarget(null);
    setFeedbackError("");
  }, []);

  useEffect(() => {
    if (!reviewTarget) return undefined;

    function handleKeyDown(event) {
      if (event.key === "Escape") closeReviewModal();
    }

    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [reviewTarget, closeReviewModal]);

  const handleSubmitReview = async (event) => {
    event.preventDefault();

    if (!reviewTarget) return;

    const message = reviewMessage.trim();

    if (
      !Number.isInteger(selectedRating) ||
      selectedRating < 1 ||
      selectedRating > 5
    ) {
      setFeedbackError("กรุณาเลือกคะแนนระหว่าง 1 ถึง 5 ดาว");
      return;
    }

    if (!message) {
      setFeedbackError("กรุณากรอกความคิดเห็น");
      return;
    }

    const bookingId = getBookingId(reviewTarget);

    setSubmittingReview(true);
    setFeedbackError("");

    try {
      const token = localStorage.getItem("token");

      const response = await fetch(
        `${API_BASE_URL}/api/bookings/${encodeURIComponent(bookingId)}/review`,
        {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            rating: selectedRating,
            comment: message,
          }),
        }
      );

      const data = await response.json().catch(() => ({}));

      if (!response.ok || data.success === false) {
        throw new Error(data.message || "ไม่สามารถส่งความคิดเห็นได้");
      }

      setBookings((current) =>
        current.map((booking) =>
          String(getBookingId(booking)) === String(bookingId)
            ? { ...booking, reviewed: true }
            : booking
        )
      );

      setToast("ขอบคุณสำหรับรีวิวของคุณ");

      closeReviewModal();
    } catch (err) {
      console.error("Failed to submit review:", err);
      setFeedbackError(err.message || "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง");
    } finally {
      setSubmittingReview(false);
    }
  };

  // ---------- เตรียมข้อมูลแสดงผล ----------

  const items = bookings
    .map((booking, index) => {
      const id = getBookingId(booking) ?? index;

      const checkedIn =
        isAlreadyCheckedIn(booking) || checkedInIds.includes(String(id));

      const status = getEffectiveStatus(booking, checkedIn);

      const reviewStatusLoaded =
        booking.reviewed === true ||
        booking.reviewed === false ||
        booking.reviewed === 0 ||
        booking.reviewed === 1;

      const reviewed =
        booking.reviewed === true || booking.reviewed === 1;

      return {
        booking,
        id,
        checkedIn,
        status,
        reviewed,
        reviewStatusLoaded,
        checkInAvailable: isCheckInWindowOpen(
          booking,
          now,
          bookingRules?.checkInGraceMinutes
        ),
        cancelAvailable: isCancelAvailable(
          booking,
          now,
          bookingRules?.cancelLimitMinutes
        ),
      };
    })
    .filter((item) => item.status.className !== "cancelled");

  // รายการปัจจุบัน
  const activeItems = items.filter(
    (item) => !["completed", "no_show"].includes(item.status.className)
  );

  // ประวัติการจอง
  const historyItems = items
    .filter((item) => ["completed", "no_show"].includes(item.status.className))
    .sort(
      (a, b) =>
        (getBookingEnd(b.booking)?.getTime() || 0) -
        (getBookingEnd(a.booking)?.getTime() || 0)
    );

  // ---------- Booking Card ----------

  const renderBookingCard = (item, isHistory) => {
    const {
      booking,
      id,
      checkedIn,
      status,
      reviewed,
      reviewStatusLoaded,
    } = item;

    const roomName =
      booking.room_name || booking.room || booking.roomName || "Room";

    const bookingDate =
      booking.booking_date || booking.date || booking.bookingDate;

    const rawId = getBookingId(booking);

    const canAct = status.className === "reserved";

    return (
      <article className="booking-card" key={id}>
        <div className="booking-card-accent" />

        <div className="booking-card-main">
          <div className="booking-card-top">
            <div className="room-heading">
              <div className="room-icon" aria-hidden="true">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M3 21V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v16" />
                  <path d="M3 14h18M7 14V9h4v5m2 0V9h4v5M2 21h20" />
                </svg>
              </div>

              <div>
                <p className="room-label">RESERVED ROOM</p>
                <h3>{roomName}</h3>
              </div>
            </div>

            <span className={`booking-status status-${status.className}`}>
              <span className="status-dot" />
              {status.label}
            </span>
          </div>

          <div className="booking-details">
            <div className="booking-detail">
              <span className="detail-icon" aria-hidden="true">▦</span>
              <div>
                <span className="detail-label">Date</span>
                <strong>{formatDate(bookingDate)}</strong>
              </div>
            </div>

            <div className="booking-detail">
              <span className="detail-icon" aria-hidden="true">◷</span>
              <div>
                <span className="detail-label">Time</span>
                <strong>
                  {formatTime(booking.start_time)} – {formatTime(booking.end_time)}
                </strong>
              </div>
            </div>
          </div>
        </div>

        <div className="booking-card-actions">
          {/* ก่อนใช้งาน: Check-in + Cancel */}
          {canAct && (
            <>
              <button
                type="button"
                className="checkin-button"
                onClick={() => handleCheckIn(booking, status, checkedIn)}
                disabled={checkingInId === rawId || checkedIn}
                title={
                  checkedIn
                    ? "You have already checked in"
                    : "Click to check-in"
                }
              >
                {checkingInId === rawId ? "Checking in..." : "Check-in"}
              </button>

              <button
                type="button"
                className="cancel-booking-button"
                disabled={cancellingId === rawId}
                onClick={() => handleCancel(booking)}
              >
                {cancellingId === rawId ? "Cancelling..." : "Cancel booking"}
              </button>
            </>
          )}

          {/* ประวัติการจอง: รีวิว */}
          {isHistory && (
            <BookingReviewButton
              status={status.className}
              reviewStatusLoaded={reviewStatusLoaded}
              reviewed={reviewed}
              onReview={() => openReviewModal(booking)}
            />
          )}

          <span className="booking-footer-note">
            {isHistory
              ? status.className === "no_show"
                ? "You did not check in for this reservation."
                : reviewStatusLoaded && reviewed
                  ? "Thank you for your review."
                  : reviewStatusLoaded
                    ? "How was your experience? Share your feedback."
                    : "Review status could not be loaded."
              : status.className === "checked_in"
                ? "You are currently using this room."
                : "Please check in at the venue."}
          </span>
        </div>
      </article>
    );
  };

  // ---------- UI ----------

  return (
    <div className="homepage mybooking-page">
      <Navbar />

      <main className="mybooking-main">
        {/* Hero */}
        <section className="mybooking-hero">
          <div className="mybooking-hero-content">
            <p className="mybooking-eyebrow">YOUR SPACE, YOUR TIME</p>
            <h1>My Booking</h1>
            <p>
              Manage your reservations and keep track of your upcoming room
              bookings.
            </p>
          </div>

          <div className="mybooking-hero-decoration" aria-hidden="true">
            <span className="decoration-circle circle-one" />
            <span className="decoration-circle circle-two" />
            <span className="decoration-circle circle-three" />
          </div>
        </section>

        {/* รายการจองปัจจุบัน */}
        <section className="booking-section">
          <div className="booking-section-heading">
            <div>
              <p className="section-eyebrow">OVERVIEW</p>
              <h2>Your Reservations</h2>
              <p className="section-description">
                View the details and status of your bookings.
              </p>
            </div>

            <button
              type="button"
              className="refresh-button"
              onClick={() => {
                setNotice("");
                fetchBookings();
              }}
              disabled={loading}
            >
              <span aria-hidden="true">↻</span>
              Refresh
            </button>
          </div>

          {!loading && !error && (
            <div className="booking-summary">
              <div className="summary-icon" aria-hidden="true">▣</div>
              <div>
                <span className="summary-label">Active reservations</span>
                <strong>{activeItems.length}</strong>
              </div>
            </div>
          )}

          {notice && (
            <div className="booking-alert success-alert" role="status">
              <span aria-hidden="true">✓</span>
              <span>{notice}</span>
              <button
                type="button"
                aria-label="Dismiss message"
                onClick={() => setNotice("")}
              >
                ×
              </button>
            </div>
          )}

          {bookingRulesError && (
            <div className="booking-alert error-alert" role="alert">
              <span aria-hidden="true">!</span>
              <span>{bookingRulesError}</span>
            </div>
          )}

          {isAccountSuspended && (
            <div className="booking-alert error-alert" role="alert">
              <span aria-hidden="true">!</span>
              <span>
                บัญชีถูกระงับจากการไม่มาเช็กอิน
                ถึง {formatBackendBangkokTime(accountInfo.suspended_until)}
              </span>
            </div>
          )}

          {error && (
            <div className="booking-alert error-alert" role="alert">
              <span aria-hidden="true">!</span>
              <span>{error}</span>
              <button
                type="button"
                className="alert-retry"
                onClick={fetchBookings}
                disabled={loading}
              >
                Try again
              </button>
            </div>
          )}

          {loading ? (
            <div className="booking-state">
              <span className="booking-spinner" />
              <h3>Loading your bookings...</h3>
              <p>Please wait while we retrieve your reservations.</p>
            </div>
          ) : error && bookings.length === 0 ? (
            <div className="booking-state">
              <div className="state-icon error-state-icon">!</div>
              <h3>Unable to load bookings</h3>
              <p>Please check your connection and try again.</p>
              <button
                type="button"
                className="primary-button"
                onClick={fetchBookings}
              >
                Try again
              </button>
            </div>
          ) : activeItems.length === 0 ? (
            <div className="booking-state empty-booking-state">
              <div className="state-icon" aria-hidden="true">▢</div>
              <h3>No active bookings</h3>
              <p>
                You don't have any upcoming reservations. Find a room and make
                a new booking.
              </p>
              <button
                type="button"
                className="primary-button"
                onClick={() => navigate("/homepage")}
              >
                Explore rooms <span aria-hidden="true">→</span>
              </button>
            </div>
          ) : (
            <div className="booking-list">
              {activeItems.map((item) => renderBookingCard(item, false))}
            </div>
          )}
        </section>

        {/* ประวัติการจอง */}
        {!loading && !(error && bookings.length === 0) && (
          <section className="booking-section booking-history-section">
            <div className="booking-section-heading">
              <div>
                <p className="section-eyebrow">HISTORY</p>
                <h2>Booking History</h2>
                <p className="section-description">
                  Completed reservations. Share your experience to help us improve.
                </p>
              </div>
            </div>

            {historyItems.length === 0 ? (
              <div className="booking-state empty-booking-state">
                <div className="state-icon" aria-hidden="true">◷</div>
                <h3>No booking history yet</h3>
                <p>Your completed reservations will appear here.</p>
              </div>
            ) : (
              <div className="booking-list">
                {historyItems.map((item) => renderBookingCard(item, true))}
              </div>
            )}
          </section>
        )}

        <footer className="mybooking-footer">
          <p>ROOM RESERVE</p>
          <span>Make room for what matters.</span>
        </footer>
      </main>

      {/* ---------- Cancel Confirmation Popup ---------- */}
      {cancelConfirmTarget && (
        <div className="rv-backdrop cancel-booking-backdrop">
          <section
            className="rv-modal cancel-booking-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancelBookingTitle"
          >
            <div className="cancel-booking-icon" aria-hidden="true">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 9v4" />
                <path d="M12 17h.01" />
                <path d="M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z" />
              </svg>
            </div>

            <h2 id="cancelBookingTitle">ยืนยันการยกเลิกการจอง</h2>

            <p className="cancel-booking-message">
              คุณต้องการยกเลิกการจองใช่หรือไม่
            </p>

            <div className="cancel-booking-actions">
              <button
                type="button"
                className="cancel-confirm-no"
                onClick={closeCancelConfirmPopup}
                disabled={cancellingId != null}
              >
                ไม่
              </button>

              <button
                type="button"
                className="cancel-confirm-yes"
                onClick={confirmCancelBooking}
                disabled={cancellingId != null}
              >
                {cancellingId != null ? "กำลังยกเลิก..." : "ใช่"}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ---------- Cancel Success Popup ---------- */}
      {cancelSuccessPopup && (
        <div className="rv-backdrop cancel-success-backdrop">
          <section
            className="rv-modal cancel-success-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancelSuccessTitle"
          >
            <button
              type="button"
              className="rv-modal-close"
              aria-label="ปิดหน้าต่าง"
              onClick={closeCancelSuccessPopup}
            >
              ×
            </button>

            <div className="cancel-success-icon" aria-hidden="true">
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

            <h2 id="cancelSuccessTitle">ยกเลิกการจองสำเร็จ</h2>
          </section>
        </div>
      )}

      {/* ---------- Check-in Result Popup ---------- */}
      {checkInPopup && (
        <div
          className="rv-backdrop checkin-popup-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeCheckInPopup();
            }
          }}
        >
          <section
            className="rv-modal checkin-result-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="checkinPopupTitle"
          >
            <button
              type="button"
              className="rv-modal-close"
              aria-label="ปิดหน้าต่าง"
              onClick={closeCheckInPopup}
            >
              ×
            </button>

            <div
              className={`checkin-result-icon ${
                checkInPopup.type === "success" ? "success" : "error"
              }`}
            >
              {checkInPopup.type === "success" ? (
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
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 9v4" />
                  <path d="M12 17h.01" />
                  <circle cx="12" cy="12" r="9" />
                </svg>
              )}
            </div>

            <h2 id="checkinPopupTitle">
              {checkInPopup.type === "success"
                ? "เช็กอินสำเร็จ"
                : "ไม่สามารถเช็กอินได้"}
            </h2>

            <p className="checkin-result-message">
              {checkInPopup.message}
            </p>

            <div className="rv-modal-actions checkin-popup-actions">
              <button
                type="button"
                className="rv-btn rv-btn-primary"
                onClick={closeCheckInPopup}
              >
                ตกลง
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ---------- Review Popup ---------- */}
      {reviewTarget && (
        <div
          className="rv-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeReviewModal();
          }}
        >
          <section
            className="rv-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="feedbackModalTitle"
          >
            <button
              type="button"
              className="rv-modal-close"
              aria-label="ปิดหน้าต่าง"
              onClick={closeReviewModal}
            >
              ×
            </button>

            <p className="rv-eyebrow">YOUR FEEDBACK MATTERS</p>
            <h2 id="feedbackModalTitle">รีวิวห้อง</h2>

            <p className="rv-modal-description">
              ห้อง{" "}
              <strong>
                {reviewTarget.room_name ||
                  reviewTarget.room ||
                  reviewTarget.roomName ||
                  "-"}
              </strong>{" "}
              · แบ่งปันประสบการณ์การใช้ห้อง
            </p>

            <form onSubmit={handleSubmitReview}>
              <fieldset className="rv-rating-field">
                <legend>ให้คะแนนความพึงพอใจ</legend>

                <div
                  className="rv-star-picker"
                  role="radiogroup"
                  aria-label="เลือกคะแนน 1 ถึง 5"
                >
                  {[1, 2, 3, 4, 5].map((rating) => (
                    <button
                      key={rating}
                      type="button"
                      className={rating <= selectedRating ? "selected" : ""}
                      role="radio"
                      aria-checked={selectedRating === rating}
                      aria-label={`${rating} ดาว`}
                      onClick={() => setSelectedRating(rating)}
                    >
                      ★
                    </button>
                  ))}
                </div>

                <span className="rv-field-hint">
                  {selectedRating
                    ? `${selectedRating} จาก 5 ดาว`
                    : "เลือกคะแนน 1–5 ดาว"}
                </span>
              </fieldset>

              <div className="rv-field">
                <label htmlFor="reviewMessage">ความคิดเห็น</label>
                <textarea
                  id="reviewMessage"
                  name="reviewMessage"
                  rows={4}
                  maxLength={1000}
                  placeholder="เล่าประสบการณ์หรือข้อเสนอแนะของคุณ..."
                  required
                  value={reviewMessage}
                  onChange={(event) => setReviewMessage(event.target.value)}
                />
              </div>

              {feedbackError && (
                <p className="rv-form-error" role="alert">
                  {feedbackError}
                </p>
              )}

              <p className="rv-form-note">
                รีวิวนี้ผูกกับรายการจองและบัญชีผู้ใช้ของคุณ
              </p>

              <div className="rv-modal-actions">
                <button
                  type="button"
                  className="rv-btn rv-btn-light"
                  onClick={closeReviewModal}
                  disabled={submittingReview}
                >
                  ยกเลิก
                </button>

                <button
                  type="submit"
                  className="rv-btn rv-btn-primary"
                  disabled={submittingReview}
                >
                  {submittingReview ? "กำลังส่ง..." : "ส่งรีวิว"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Toast หลังส่งรีวิว */}
      {toast && (
        <div className="rv-toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}

export default Mybooking;
