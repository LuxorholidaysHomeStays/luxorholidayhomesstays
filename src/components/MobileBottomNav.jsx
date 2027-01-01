import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { CalendarDays, Home, User } from "lucide-react";
import { useAuth } from "../context/AuthContext";

/**
 * Floating frosted-glass pill bottom navigation bar (md:hidden).
 * District-style glass effect in Luxor's light/gold theme.
 */
export default function MobileBottomNav({ activeTab }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { isAuthenticated } = useAuth();

  const resolvedTab =
    activeTab ||
    (pathname === "/home"
      ? "home"
      : pathname === "/my-bookings" || pathname.startsWith("/booking")
      ? "bookings"
      : pathname.startsWith("/sign-in") || pathname.startsWith("/profile")
      ? "profile"
      : "home");

  const items = [
    {
      id: "home",
      label: "Home",
      icon: Home,
      onClick: () => navigate("/home"),
    },
    {
      id: "bookings",
      label: "Bookings",
      icon: CalendarDays,
      onClick: () => navigate("/my-bookings"),
    },
    {
      id: "profile",
      label: "Account",
      icon: User,
      onClick: () => navigate(isAuthenticated ? "/profile" : "/sign-in"),
    },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-4 left-1/2 -translate-x-1/2 z-40 rounded-full bg-[#3A2F2A]/75 backdrop-blur-2xl border border-white/25 shadow-[0_12px_32px_rgba(0,0,0,0.28)] px-1.5 py-1 flex items-center gap-1"
      style={{ fontFamily: "'Outfit', sans-serif" }}
    >
      {items.map((item) => {
        const Icon = item.icon;
        const isActive = resolvedTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            aria-label={item.label}
            aria-current={isActive ? "page" : undefined}
            onClick={item.onClick}
            className={`flex items-center justify-center gap-1.5 rounded-full py-1.5 text-[12px] font-semibold transition-all whitespace-nowrap ${
              isActive
                ? "bg-[#161412]/90 text-white px-4 border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_4px_12px_rgba(0,0,0,0.3)]"
                : "text-white/75 px-3.5 hover:text-white"
            }`}
          >
            <Icon
              className={`w-[16px] h-[16px] ${
                isActive ? "text-[#D4AF37]" : ""
              }`}
            />
            {isActive && <span>{item.label}</span>}
          </button>
        );
      })}
    </nav>
  );
}
