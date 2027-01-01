import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  CalendarDays,
  ChevronRight,
  HelpCircle,
  LogOut,
  MessageSquare,
  Shield,
  Sparkles,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api, friendlyErrorMessage } from "../utils/apiClient";
import Spinner from "../components/Spinner";

const PRIVACY_SECTIONS = [
  {
    title: "Information we collect",
    text: "Name, email, phone number, billing state and booking details you share when creating an account, booking a stay, subscribing to offers or contacting support.",
  },
  {
    title: "How we use it",
    text: "To confirm bookings and send check-in updates, generate GST receipts and invoices, provide concierge support, and share exclusive offers only when you keep offer notifications enabled.",
  },
  {
    title: "Payments & storage",
    text: "Payment details are processed securely by our payment partner and are never stored on our servers. Profile and booking data are stored with access controls on our secure cloud database.",
  },
  {
    title: "Your choices",
    text: "For profile updates or account deletion requests, write to luxorholidayhomestays@gmail.com.",
  },
];

const FAQS = [
  {
    q: "What are the check-in and check-out timings?",
    a: "Standard check-in is 2:00 PM and check-out is 11:00 AM. Early check-in or late check-out is subject to availability.",
  },
  {
    q: "How do cancellations and refunds work?",
    a: "You can submit a cancellation request from My Bookings. Refund eligibility depends on your booking dates and policy.",
  },
  {
    q: "Is a GST invoice provided?",
    a: "Yes. Your GST receipt and invoice are generated automatically after payment and can be downloaded from My Bookings.",
  },
  {
    q: "How do I contact the villa concierge?",
    a: "Use Chat with Us below to reach Booking Support, Payment Support, or Villa Concierge directly on WhatsApp.",
  },
];

function AvatarDisplay({ name }) {
  const initial = (name || "L").trim().charAt(0).toUpperCase();
  return (
    <div className="w-[116px] h-[142px] rounded-[60px] bg-gradient-to-b from-[#F5EFE2] to-[#E6DEC9] flex items-center justify-center shadow-[inset_0_2px_10px_rgba(26,26,26,0.06)] border-2 border-white">
      <span className="font-bold text-[#9F7514] text-4xl">{initial}</span>
    </div>
  );
}

function DrawerShell({ open, title, onClose, children }) {
  const dialogRef = useRef(null);
  const closeBtnRef = useRef(null);
  const prevFocusRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    prevFocusRef.current = document.activeElement;
    const focusTimer = setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 0);

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      if (prevFocusRef.current && typeof prevFocusRef.current.focus === "function") {
        prevFocusRef.current.focus();
      }
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-[80]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close drawer"
        onClick={onClose}
        className="absolute inset-0 w-full h-full bg-black/45 backdrop-blur-[2px] cursor-default"
      />
      <div
        className="absolute left-0 right-0 bottom-0 mx-auto w-full md:max-w-lg max-h-[88dvh] bg-[#FAF8F5] rounded-t-[28px] shadow-[0_-16px_48px_rgba(0,0,0,0.22)] border-t border-white/70 flex flex-col overflow-hidden animate-sheet-up"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        <div className="pt-2.5 pb-1 flex justify-center shrink-0">
          <span className="w-10 h-1 rounded-full bg-[#D8D0C0]" />
        </div>
        <div className="px-5 pt-1 pb-3 border-b border-[#EDE6D8] flex items-center justify-between shrink-0 bg-white/80">
          <h3 className="text-[18px] font-bold text-[#1A1A1A]">{title}</h3>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full bg-[#F1ECE1] hover:bg-[#E7E0D0] flex items-center justify-center text-[#1A1A1A] transition active:scale-95"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export default function Profile() {
  const navigate = useNavigate();
  const { logout, clearLoggingOut, userData } = useAuth();

  const seedUser =
    userData && (userData.id || userData._id || userData.email) ? userData : null;

  const [loading, setLoading] = useState(!seedUser);
  const [loadError, setLoadError] = useState("");
  const [profile, setProfile] = useState(seedUser);
  const [bookingsCount, setBookingsCount] = useState(0);
  const [activeDrawer, setActiveDrawer] = useState(null); // 'faq' | 'chat' | 'privacy'

  const loadAll = useCallback(async () => {
    setLoadError("");
    const cachedUser =
      userData && (userData.id || userData._id || userData.email) ? userData : null;

    if (!cachedUser) setLoading(true);

    const bookPromise = api("/api/bookings/my?page=1&pageSize=1&countOnly=1");

    if (cachedUser) {
      setProfile(cachedUser);
      setLoading(false);
    } else {
      try {
        const profRes = await api("/api/users/profile");
        if (profRes?.user) {
          setProfile(profRes.user);
        } else {
          setLoadError("Could not load your profile. Please try again.");
        }
      } catch (err) {
        setLoadError(friendlyErrorMessage(err, "Could not load your profile. Please try again."));
      }
      setLoading(false);
    }

    bookPromise
      .then((bookRes) => {
        if (!bookRes) return;
        const b = bookRes?.bookings || bookRes?.data || [];
        const total = Number(bookRes?.pagination?.total ?? bookRes?.total);
        setBookingsCount(
          Number.isFinite(total) ? total : Array.isArray(b) ? b.length : 0
        );
      })
      .catch(() => {});
  }, [userData]);

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (userData && (userData.id || userData._id || userData.email)) {
      setProfile(userData);
      setLoading(false);
    }
  }, [userData]);

  const handleLogout = async () => {
    await logout?.();
    navigate("/", { replace: true });
    setTimeout(() => clearLoggingOut?.(), 200);
  };

  const openWhatsApp = (topic) => {
    const text = encodeURIComponent(`Hi Luxor team, I need help with ${topic}.`);
    window.open(`https://wa.me/918015924647?text=${text}`, "_blank", "noopener,noreferrer");
  };

  if (loading && !profile) {
    return <Spinner fullHeight />;
  }

  const rowClass =
    "w-full flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#F7F3EA] active:bg-[#F1EBDD] transition text-left";

  return (
    <div
      className="min-h-screen bg-[#FAF8F5] pb-28 md:pb-16 text-[#1A1A1A]"
      style={{ fontFamily: "'Outfit', sans-serif" }}
    >
      {/* Top Bar (Mobile Back Button Only) */}
      <div className="md:hidden sticky top-0 z-30 bg-[#FAF8F5]/90 backdrop-blur-xl border-b border-[#EDE6D8]/80 px-4 h-14 flex items-center justify-between max-w-4xl mx-auto">
        <button
          type="button"
          onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate("/home"))}
          aria-label="Go back"
          className="w-9 h-9 rounded-full bg-white border border-[#EDE6D8] flex items-center justify-center shadow-sm active:scale-95 transition"
        >
          <ArrowLeft className="w-4 h-4 text-[#1A1A1A]" aria-hidden="true" />
        </button>
      </div>

      <div className="max-w-4xl mx-auto px-4 md:px-8 pt-6">
        {loadError && (
          <div className="mb-4 rounded-2xl bg-red-50 border border-red-200 px-4 py-3 flex items-center justify-between gap-3 text-[13px] text-red-700">
            <span>{loadError}</span>
            <button type="button" onClick={loadAll} className="font-bold underline shrink-0">Retry</button>
          </div>
        )}

        {/* Hero Profile Card */}
        <div className="bg-gradient-to-b from-white to-[#F7F2E6] rounded-[30px] border border-[#EDE6D8] shadow-sm py-8 px-5 flex flex-col items-center text-center mb-6">
          <AvatarDisplay name={profile?.name} />

          <h1 className="mt-4 max-w-full break-words text-[24px] md:text-[26px] font-bold tracking-[-0.02em] text-[#1A1A1A]">
            {profile?.name || profile?.email || "Luxor Guest"}
          </h1>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Stays & Bookings */}
          <section aria-labelledby="profile-stays-heading">
            <h2
              id="profile-stays-heading"
              className="text-[13px] font-bold uppercase tracking-wider text-[#5C5549] px-1 mb-2.5"
            >
              Stays &amp; Bookings
            </h2>
            <div className="bg-white rounded-[24px] border border-[#EDE6D8] overflow-hidden divide-y divide-[#F0E9DC]">
              <button
                type="button"
                onClick={() => navigate("/my-bookings")}
                className={rowClass}
              >
                <span className="flex items-center gap-3">
                  <CalendarDays className="w-5 h-5 text-[#B88A1E]" aria-hidden="true" />
                  <span className="text-[15px] font-semibold">My Bookings</span>
                </span>
                <span className="flex items-center gap-1.5 text-[12.5px] text-[#5C5549]">
                  {bookingsCount > 0 && <span>{bookingsCount}</span>}
                  <ChevronRight className="w-4 h-4 text-[#7A746A]" aria-hidden="true" />
                </span>
              </button>
            </div>
          </section>

          {/* Support */}
          <section aria-labelledby="profile-support-heading">
            <h2
              id="profile-support-heading"
              className="text-[13px] font-bold uppercase tracking-wider text-[#5C5549] px-1 mb-2.5"
            >
              Support
            </h2>
            <div className="bg-white rounded-[24px] border border-[#EDE6D8] overflow-hidden divide-y divide-[#F0E9DC]">
              <button
                type="button"
                onClick={() => setActiveDrawer("faq")}
                className={rowClass}
              >
                <span className="flex items-center gap-3">
                  <HelpCircle className="w-5 h-5 text-[#B88A1E]" aria-hidden="true" />
                  <span className="text-[15px] font-semibold">Frequently asked questions</span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#7A746A]" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setActiveDrawer("chat")}
                className={rowClass}
              >
                <span className="flex items-center gap-3">
                  <MessageSquare className="w-5 h-5 text-[#B88A1E]" aria-hidden="true" />
                  <span className="text-[15px] font-semibold">Chat with us</span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#7A746A]" aria-hidden="true" />
              </button>
            </div>
          </section>
        </div>

        {/* More */}
        <section className="mt-5" aria-labelledby="profile-more-heading">
          <h2
            id="profile-more-heading"
            className="text-[13px] font-bold uppercase tracking-wider text-[#5C5549] px-1 mb-2.5"
          >
            More
          </h2>
          <div className="bg-white rounded-[24px] border border-[#EDE6D8] overflow-hidden divide-y divide-[#F0E9DC]">
            {/* Account settings temporarily commented out
            <button
              type="button"
              onClick={() => setActiveDrawer("settings")}
              className={rowClass}
            >
              <span className="flex items-center gap-3">
                <span className="text-[15px] font-semibold">Account settings</span>
              </span>
              <ChevronRight className="w-4 h-4 text-[#7A746A]" />
            </button>
            */}

            <button
              type="button"
              onClick={() => setActiveDrawer("privacy")}
              className={rowClass}
            >
              <span className="flex items-center gap-3">
                <Shield className="w-5 h-5 text-[#B88A1E]" aria-hidden="true" />
                <span className="text-[15px] font-semibold">Privacy Policy</span>
              </span>
              <ChevronRight className="w-4 h-4 text-[#7A746A]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className={rowClass}
            >
              <span className="flex items-center gap-3 text-red-600">
                <LogOut className="w-5 h-5" aria-hidden="true" />
                <span className="text-[15px] font-semibold">Log Out</span>
              </span>
              <ChevronRight className="w-4 h-4 text-red-400" aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>

      {/* FAQ Drawer */}
      <DrawerShell
        open={activeDrawer === "faq"}
        title="Frequently Asked Questions"
        onClose={() => setActiveDrawer(null)}
      >
        <div className="space-y-3">
          {FAQS.map((item) => (
            <div
              key={item.q}
              className="bg-white rounded-2xl border border-[#EDE6D8] p-4"
            >
              <p className="font-bold text-[14px] text-[#1A1A1A] mb-1">
                {item.q}
              </p>
              <p className="text-[13px] text-[#5C5549] leading-relaxed">
                {item.a}
              </p>
            </div>
          ))}
        </div>
      </DrawerShell>

      {/* Chat with Us Drawer */}
      <DrawerShell
        open={activeDrawer === "chat"}
        title="Chat with us"
        onClose={() => setActiveDrawer(null)}
      >
        <div className="grid grid-cols-2 gap-3">
          {[
            { label: "Booking support", topic: "my villa booking", icon: CalendarDays },
            { label: "Payment / Refund", topic: "a payment or refund", icon: Shield },
            { label: "Villa concierge", topic: "villa concierge assistance", icon: Sparkles },
            { label: "Contact form", action: () => navigate("/contact"), icon: MessageSquare },
          ].map((opt) => {
            const Icon = opt.icon;
            return (
              <button
                key={opt.label}
                type="button"
                onClick={() => {
                  setActiveDrawer(null);
                  if (opt.action) opt.action();
                  else openWhatsApp(opt.topic);
                }}
                className="bg-white rounded-2xl border border-[#EDE6D8] p-4 flex flex-col items-start gap-2.5 hover:border-[#D4AF37] active:scale-[0.98] transition text-left"
              >
                <Icon className="w-5 h-5 text-[#B88A1E]" aria-hidden="true" />
                <span className="text-[13.5px] font-bold text-[#1A1A1A]">
                  {opt.label}
                </span>
              </button>
            );
          })}
        </div>
      </DrawerShell>

      {/* Privacy Policy Drawer */}
      <DrawerShell
        open={activeDrawer === "privacy"}
        title="Privacy Policy"
        onClose={() => setActiveDrawer(null)}
      >
        <p className="text-[12px] text-[#5C5549] mb-3">Last updated: December 15, 2026</p>
        <div className="space-y-3">
          {PRIVACY_SECTIONS.map((item) => (
            <div key={item.title} className="bg-white rounded-2xl border border-[#EDE6D8] p-4">
              <p className="font-bold text-[14px] text-[#1A1A1A] mb-1">{item.title}</p>
              <p className="text-[13px] text-[#5C5549] leading-relaxed">{item.text}</p>
            </div>
          ))}
        </div>
      </DrawerShell>
    </div>
  );
}
