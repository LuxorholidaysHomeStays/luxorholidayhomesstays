import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { CalendarDays, Compass, Home, User } from "lucide-react";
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
      : pathname === "/" || pathname === "/all-villas"
      ? "explore"
      : pathname.startsWith("/my-bookings") || pathname.startsWith("/booking")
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
      id: "explore",
      label: "Villas",
      icon: Compass,
      onClick: () => navigate("/all-villas"),
    },
    ...(isAuthenticated
      ? [
          {
            id: "bookings",
            label: "Bookings",
            icon: CalendarDays,
            onClick: () => navigate("/my-bookings"),
          },
        ]
      : []),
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
      className="md:hidden fixed bottom-4 left-4 right-4 z-40 rounded-full bg-white/75 backdrop-blur-2xl border border-white/90 shadow-[0_12px_36px_rgba(26,26,26,0.14)] px-2 py-1.5 flex items-center justify-between"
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
            className={`flex items-center justify-center gap-1.5 rounded-full py-2 text-[12px] font-semibold transition-all ${
              isActive
                ? "bg-[#1A1A1A] text-white px-3.5 shadow-[0_4px_14px_rgba(26,26,26,0.22)]"
                : "text-[#5C5549] px-3 hover:text-[#1A1A1A]"
            }`}
          >
            <Icon
              className={`w-[17px] h-[17px] ${
                isActive ? "text-[#D4AF37]" : ""
              } ${isActive && item.id === "saved" ? "fill-[#D4AF37]" : ""}`}
            />
            {isActive && <span>{item.label}</span>}
          </button>
        );
      })}
    </nav>
  );
}
