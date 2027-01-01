import React, { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus, X } from "lucide-react";
import { minCheckInYMD } from "../utils/date";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const toYMD = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const parseYMD = (str) => {
  if (!str) return null;
  const parts = String(str).split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
};

const compactPrice = (val) => {
  const n = Number(val) || 0;
  if (n <= 0) return "";
  if (n >= 1000) {
    const k = n / 1000;
    return `₹${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return `₹${n}`;
};

const formatShort = (ymd) => {
  const d = parseYMD(ymd);
  if (!d) return "Add date";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

/**
 * District-style bottom-to-top calendar drawer (white/gold Luxor theme).
 * Reusable across MobileHomeView, MobileAllRoomsView, and MobileVillaDetailView.
 */
export default function MobileCalendarDrawer({
  isOpen,
  onClose,
  checkIn = "",
  checkOut = "",
  onApply,
  priceForDate,
  blockedDates,
  guests,
  showGuests = false,
  maxGuests = 25,
  title = "When would you like to visit?",
}) {
  const today = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);
  const todayStr = useMemo(() => toYMD(today), [today]);

  const initialDate = parseYMD(checkIn) || today;
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [draftIn, setDraftIn] = useState(checkIn || "");
  const [draftOut, setDraftOut] = useState(checkOut || "");
  const [draftGuests, setDraftGuests] = useState(Number(guests) || 2);

  const blockedSet = useMemo(() => {
    if (!blockedDates) return new Set();
    if (blockedDates instanceof Set) return blockedDates;
    return new Set(Array.isArray(blockedDates) ? blockedDates.map(String) : []);
  }, [blockedDates]);

  const cells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    // Convert JS Sun=0..Sat=6 to Mon=0..Sun=6
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    const list = [];
    for (let i = 0; i < startOffset; i += 1) {
      list.push(null);
    }
    const minCheckIn = minCheckInYMD();
    for (let day = 1; day <= daysInMonth; day += 1) {
      const d = new Date(viewYear, viewMonth, day);
      const ymd = toYMD(d);
      const isPast = ymd < minCheckIn;
      const isBlocked = blockedSet.has(ymd);
      const price = typeof priceForDate === "function" ? priceForDate(ymd, d) : 0;
      list.push({
        day,
        ymd,
        date: d,
        disabled: isPast || isBlocked,
        isBlocked,
        price,
      });
    }
    return list;
  }, [viewYear, viewMonth, today, blockedSet, priceForDate]);

  if (!isOpen) return null;

  const canGoPrev =
    viewYear > today.getFullYear() ||
    (viewYear === today.getFullYear() && viewMonth > today.getMonth());

  const handlePrevMonth = () => {
    if (!canGoPrev) return;
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectDay = (cell) => {
    if (!cell || cell.disabled) return;
    if (!draftIn || (draftIn && draftOut)) {
      setDraftIn(cell.ymd);
      setDraftOut("");
      return;
    }
    if (cell.ymd <= draftIn) {
      setDraftIn(cell.ymd);
      setDraftOut("");
      return;
    }
    setDraftOut(cell.ymd);
  };

  const handleClear = () => {
    setDraftIn("");
    setDraftOut("");
  };

  const handleApply = () => {
    if (typeof onApply === "function") {
      onApply({
        checkIn: draftIn,
        checkOut: draftOut,
        guests: draftGuests,
      });
    }
    onClose();
  };

  const nights = (() => {
    const a = parseYMD(draftIn);
    const b = parseYMD(draftOut);
    if (!a || !b || b <= a) return 0;
    return Math.round((b - a) / (1000 * 60 * 60 * 24));
  })();

  return (
    <div
      className="md:hidden fixed inset-0 z-[110] bg-black/50 flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-md max-h-[88vh] bg-[#FAF8F5] rounded-t-[28px] shadow-[0_-16px_48px_rgba(0,0,0,0.18)] border-t border-white/80 flex flex-col overflow-hidden animate-sheet-up"
        style={{ fontFamily: "'Outfit', sans-serif" }}
      >
        {/* Drag handle */}
        <div className="pt-2.5 pb-1 flex justify-center">
          <span className="w-10 h-1 rounded-full bg-[#D8D0C0]" />
        </div>

        {/* Header */}
        <div className="px-5 pt-2 pb-3 flex items-center justify-between border-b border-[#EDE6D8]">
          <h3 className="text-[18px] font-bold tracking-[-0.02em] text-[#1A1A1A]">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close calendar"
            className="w-9 h-9 rounded-full bg-white border border-[#EDE6D8] flex items-center justify-center text-[#1A1A1A] active:scale-95 transition-transform"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="overflow-y-auto px-5 pt-4 pb-3 flex-1">
          {/* Selected range summary pills */}
          <div className="grid grid-cols-2 gap-2.5 mb-4">
            <div className={`rounded-2xl px-3.5 py-2.5 border ${draftIn ? "bg-white border-[#D4AF37]" : "bg-white/60 border-[#ECE6DA]"}`}>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#8C8373]">
                Check-in
              </span>
              <span className="text-[14px] font-bold text-[#1A1A1A]">
                {formatShort(draftIn)}
              </span>
            </div>
            <div className={`rounded-2xl px-3.5 py-2.5 border ${draftOut ? "bg-white border-[#D4AF37]" : "bg-white/60 border-[#ECE6DA]"}`}>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#8C8373]">
                Check-out
              </span>
              <span className="text-[14px] font-bold text-[#1A1A1A]">
                {formatShort(draftOut)}
              </span>
            </div>
          </div>

          {/* Month switcher */}
          <div className="flex items-center justify-center gap-6 mb-4">
            <button
              type="button"
              onClick={handlePrevMonth}
              disabled={!canGoPrev}
              aria-label="Previous month"
              className="w-8 h-8 rounded-full bg-white border border-[#EDE6D8] flex items-center justify-center text-[#1A1A1A] disabled:opacity-35"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-[16px] font-bold text-[#1A1A1A] min-w-[140px] text-center">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Next month"
              className="w-8 h-8 rounded-full bg-white border border-[#EDE6D8] flex items-center justify-center text-[#1A1A1A]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Weekday labels */}
          <div className="grid grid-cols-7 gap-1.5 mb-2 text-center">
            {WEEKDAYS.map((w) => (
              <span
                key={w}
                className="text-[11px] font-semibold text-[#8C8373]"
              >
                {w}
              </span>
            ))}
          </div>

          {/* Rounded-square day tiles with per-night price underneath */}
          <div className="grid grid-cols-7 gap-y-2.5 gap-x-1.5">
            {cells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} />;
              }
              const isStart = draftIn && cell.ymd === draftIn;
              const isEnd = draftOut && cell.ymd === draftOut;
              const inRange =
                draftIn && draftOut && cell.ymd > draftIn && cell.ymd < draftOut;
              const isToday = cell.ymd === todayStr;

              return (
                <button
                  key={cell.ymd}
                  type="button"
                  disabled={cell.disabled}
                  onClick={() => handleSelectDay(cell)}
                  className="flex flex-col items-center gap-0.5 focus:outline-none disabled:cursor-not-allowed"
                >
                  <span
                    className={`w-10 h-10 rounded-xl flex items-center justify-center text-[13px] font-semibold transition-all ${
                      isStart || isEnd
                        ? "bg-gradient-to-br from-[#D4AF37] to-[#A67C16] text-white shadow-[0_4px_12px_rgba(184,138,30,0.38)] scale-[1.03]"
                        : inRange
                        ? "bg-[#D4AF37]/18 text-[#1A1A1A] border border-[#D4AF37]/40"
                        : cell.disabled
                        ? "bg-[#EFEAE0]/60 text-[#B8B0A0] line-through"
                        : isToday
                        ? "bg-white text-[#1A1A1A] border-[1.5px] border-[#B88A1E] shadow-xs"
                        : "bg-white text-[#1A1A1A] border border-[#ECE6DA] shadow-[0_1px_4px_rgba(26,26,26,0.03)] active:scale-95"
                    }`}
                  >
                    {cell.day}
                  </span>
                  {!cell.disabled && cell.price > 0 ? (
                    <span
                      className={`text-[9.5px] font-medium leading-none ${
                        isStart || isEnd ? "text-[#9F7514] font-bold" : "text-[#7A746A]"
                      }`}
                    >
                      {compactPrice(cell.price)}
                    </span>
                  ) : cell.isBlocked ? (
                    <span className="text-[9px] text-red-400 leading-none">
                      Full
                    </span>
                  ) : (
                    <span className="h-[10px]" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Optional guests stepper */}
          {showGuests && (
            <div className="mt-5 rounded-2xl luxor-glass px-4 py-3 flex items-center justify-between">
              <div>
                <p className="text-[13px] font-bold text-[#1A1A1A]">Guests</p>
                <p className="text-[11px] text-[#7A746A]">Adults & children</p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label="Decrease guests"
                  onClick={() => setDraftGuests((g) => Math.max(1, g - 1))}
                  className="w-8 h-8 rounded-full bg-white border border-[#E5DEC9] flex items-center justify-center text-[#1A1A1A]"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="text-[14px] font-bold w-5 text-center text-[#1A1A1A]">
                  {draftGuests}
                </span>
                <button
                  type="button"
                  aria-label="Increase guests"
                  onClick={() => setDraftGuests((g) => Math.min(maxGuests, g + 1))}
                  className="w-8 h-8 rounded-full bg-[#1A1A1A] text-white flex items-center justify-center"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sticky footer */}
        <div className="px-5 py-3.5 bg-white border-t border-[#EDE6D8] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleClear}
            className="text-[13px] font-semibold text-[#6F685B] underline underline-offset-4 px-2 py-2"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="flex-1 max-w-[230px] py-3 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#A67C16] text-white text-[14px] font-bold shadow-[0_8px_20px_rgba(184,138,30,0.35)] active:scale-[0.98] transition-transform"
          >
            {nights > 0
              ? `Apply · ${nights} night${nights === 1 ? "" : "s"}`
              : draftIn
              ? "Select check-out"
              : "Apply dates"}
          </button>
        </div>
      </div>
    </div>
  );
}
