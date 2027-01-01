import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  CalendarDays,
  Compass,
  Home,
  Info,
  LayoutDashboard,
  LogIn,
  LogOut,
  MessageCircle,
  Phone,
  X,
} from "lucide-react";
import { assets } from "../assets/assets";
import { useAuth } from "../context/AuthContext";

const WHATSAPP_URL =
  "https://wa.me/918015924647?text=Hi%2C%20I%20am%20interested%20in%20booking%20a%20villas.";

/**
 * Compact slide-in mobile sidebar drawer (NOT full-screen).
 * Used by MobileHomeView and MobileAllRoomsView so users have a true app drawer.
 */
export default function MobileSidebarDrawer({ isOpen, onClose }) {
  const navigate = useNavigate();
  const { authToken, userData, logout, clearLoggingOut } = useAuth();
  const isSignedIn = !!authToken;
  const isAdmin =
    isSignedIn && userData && (userData.role === "admin" || userData.isAdmin === true);

  if (!isOpen) return null;

  const links = [
    { label: "Home", path: "/home", icon: Home },
    { label: "All Villas", path: "/", icon: Compass },
    { label: "My Bookings", path: "/my-bookings", icon: CalendarDays },
    { label: "About Us", path: "/about", icon: Info },
    { label: "Contact", path: "/contact", icon: Phone },
  ];

  const handleLogout = async () => {
    onClose();
    try {
      await logout();
    } finally {
      setTimeout(() => clearLoggingOut(), 200);
      navigate("/home");
    }
  };

  return (
    <div
      className="md:hidden fixed inset-0 z-[105] bg-black/40 backdrop-blur-[3px] flex"
      role="dialog"
      aria-modal="true"
      aria-label="Navigation menu"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        className="w-[82vw] max-w-[300px] h-full bg-[#FAF8F5]/95 backdrop-blur-2xl border-r border-white/80 shadow-[12px_0_40px_rgba(0,0,0,0.18)] flex flex-col justify-between p-5 animate-slide-in-left"
        style={{ fontFamily: "'Outfit', sans-serif" }}
      >
        <div>
          {/* Drawer Header */}
          <div className="flex items-center justify-between pb-4 border-b border-[#EAE3D5]">
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate("/home");
              }}
              className="flex items-center gap-2.5 text-left"
            >
              <img
                src={assets.logo}
                alt="Luxor"
                className="w-9 h-9 rounded-full object-contain bg-white border border-[#EDE6D8] p-0.5"
              />
              <div>
                <p className="text-[14px] font-bold text-[#1A1A1A] leading-tight">
                  Luxor Stays
                </p>
                <p className="text-[11px] text-[#9F7514] font-medium">
                  Chennai &amp; Pondicherry
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sidebar"
              className="w-8 h-8 rounded-full bg-white border border-[#EDE6D8] flex items-center justify-center text-[#1A1A1A]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* User Greeting */}
          {isSignedIn && userData && (
            <div className="mt-4 rounded-2xl luxor-glass px-3.5 py-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#D4AF37] to-[#A67C16] text-white text-sm font-bold flex items-center justify-center shrink-0">
                {String(userData.name || userData.email || "G").charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-bold text-[#1A1A1A] truncate">
                  {userData.name || "Guest"}
                </p>
                <p className="text-[11px] text-[#7A746A] truncate">
                  {userData.email || ""}
                </p>
              </div>
            </div>
          )}

          {/* Nav Links */}
          <nav className="mt-5 flex flex-col gap-1.5">
            {links.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === "/"}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-[14px] font-semibold transition-all ${
                      isActive
                        ? "bg-[#1A1A1A] text-white shadow-sm"
                        : "text-[#3F392F] hover:bg-white/80"
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        className={`w-[18px] h-[18px] ${
                          isActive ? "text-[#D4AF37]" : "text-[#8C8373]"
                        }`}
                      />
                      <span>{item.label}</span>
                    </>
                  )}
                </NavLink>
              );
            })}

            {isAdmin && (
              <NavLink
                to="/dashboard"
                onClick={onClose}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-[14px] font-semibold transition-all ${
                    isActive
                      ? "bg-[#1A1A1A] text-white shadow-sm"
                      : "text-[#9F7514] hover:bg-white/80"
                  }`
                }
              >
                <LayoutDashboard className="w-[18px] h-[18px]" />
                <span>Admin Dashboard</span>
              </NavLink>
            )}
          </nav>
        </div>

        {/* Footer actions */}
        <div className="pt-4 border-t border-[#EAE3D5] space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <a
              href="tel:+918015924647"
              className="flex items-center justify-center gap-1.5 py-2.5 rounded-2xl luxor-glass text-[12px] font-semibold text-[#1A1A1A]"
            >
              <Phone className="w-3.5 h-3.5 text-[#B88A1E]" />
              Call Us
            </a>
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-[12px] font-semibold text-emerald-700"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              WhatsApp
            </a>
          </div>

          {isSignedIn ? (
            <button
              type="button"
              onClick={handleLogout}
              className="w-full py-2.5 rounded-2xl bg-red-50 border border-red-200 text-red-600 text-[13px] font-semibold flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              Log out
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate("/sign-in");
              }}
              className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#A67C16] text-white text-[13px] font-bold shadow-[0_6px_16px_rgba(184,138,30,0.3)] flex items-center justify-center gap-2"
            >
              <LogIn className="w-4 h-4" />
              Sign In
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}
