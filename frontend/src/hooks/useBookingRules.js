import { useEffect, useState } from "react";
import API_BASE_URL from "../services/api";

export default function useBookingRules() {
  const [rules, setRules] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadRules() {
      try {
        const response = await fetch(`${API_BASE_URL}/api/booking-rules`, {
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });
        const result = await response.json().catch(() => ({}));

        if (!response.ok || !result.success || !result.data) {
          throw new Error(result.message || "โหลดเงื่อนไขการจองไม่สำเร็จ");
        }

        setRules(result.data);
      } catch (loadError) {
        if (loadError.name !== "AbortError") {
          setError(loadError.message || "โหลดเงื่อนไขการจองไม่สำเร็จ");
        }
      }
    }

    loadRules();
    return () => controller.abort();
  }, []);

  return { rules, error };
}

export function formatDurationMinutes(minutes) {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  const parts = [];

  if (hours > 0) parts.push(`${hours} ชั่วโมง`);
  if (remainingMinutes > 0) parts.push(`${remainingMinutes} นาที`);

  return parts.join(" ");
}

export function formatWeekdays(weekdays) {
  const names = ["จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์"];
  const uniqueWeekdays = [...new Set(weekdays)].sort((a, b) => a - b);

  if (uniqueWeekdays.length === 7) return "ทุกวัน";

  return uniqueWeekdays.map((day) => `วัน${names[day]}`).join("–");
}
