import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Award,
  ChevronRight,
  HeartHandshake,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  ShieldCheck,
  Sparkles,
  Star,
} from "lucide-react";
import { assets } from "../assets/assets";
import MobileSidebarDrawer from "./MobileSidebarDrawer";

const WHATSAPP_URL =
  "https://wa.me/918015924647?text=Hi%2C%20I%20would%20like%20to%20know%20more%20about%20Luxor%20Holiday%20Home%20Stays.";

const HIGHLIGHTS = [
  {
    icon: ShieldCheck,
    title: "Verified Luxury Stays",
    desc: "Every villa is personally inspected for cleanliness, privacy, and comfort before every check-in.",
  },
  {
    icon: HeartHandshake,
    title: "Dedicated Concierge",
    desc: "From early inquiries to check-out, our local team supports your stay on call and WhatsApp.",
  },
  {
    icon: Sparkles,
    title: "Curated Experiences",
    desc: "Private pools, coastal escapes, and spacious stays tailored for families, friends, and celebrations.",
  },
];

export default function MobileAboutView() {
  const navigate = useNavigate();
  const [showSidebar, setShowSidebar] = useState(false);

  return (
    <div
      className="md:hidden min-h-screen bg-[#FAF8F5] text-[#1A1A1A] pb-28 relative overflow-x-clip"
      style={{ fontFamily: "'Outfit', sans-serif" }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 right-0 h-72 bg-gradient-to-b from-[#F5E7C1]/55 via-[#FAF4E6]/25 to-transparent"
      />

      {/* Sticky Glass Header */}
      <header className="sticky top-0 z-30 bg-[#FAF8F5]/80 backdrop-blur-xl border-b border-white/75 px-4 py-3 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowSidebar(true)}
            aria-label="Open menu drawer"
            className="w-10 h-10 rounded-full luxor-glass flex items-center justify-center shrink-0 active:scale-95 transition-transform"
          >
            <Menu className="w-[18px] h-[18px] text-[#1A1A1A]" />
          </button>
          <div>
            <h1 className="text-[17px] font-bold tracking-[-0.02em] leading-tight">
              About Luxor
            </h1>
            <p className="text-[11.5px] text-[#70685A]">
              Our story &amp; hospitality
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate("/all-villas")}
          className="px-3.5 py-2 rounded-full luxor-glass text-[12px] font-semibold text-[#9F7514] active:scale-95 transition-transform"
        >
          Villas
        </button>
      </header>

      <div className="px-4 pt-4 space-y-4 relative z-10">
        {/* Hero Glass Card */}
        <div className="luxor-glass-strong rounded-[28px] p-5 text-center border border-[#D4AF37]/30">
          <div className="w-16 h-16 rounded-full bg-white border border-[#EDE6D8] shadow-sm mx-auto flex items-center justify-center p-2 mb-3">
            <img
              src={assets.logo}
              alt="Luxor Holiday Home Stays"
              className="w-full h-full object-contain"
            />
          </div>
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#D4AF37]/15 text-[#9F7514] text-[11px] font-bold mb-2">
            <Award className="w-3.5 h-3.5" />
            Premium Private Villas
          </span>
          <h2 className="text-[24px] font-bold tracking-[-0.025em] leading-[1.15] text-[#1A1A1A]">
            Crafting unforgettable coastal getaways
          </h2>
          <p className="mt-2 text-[13px] text-[#5C5549] leading-relaxed">
            Luxor Holiday Home Stays brings together handpicked luxury villas
            across Chennai and Pondicherry — designed for privacy, comfort, and
            effortless celebrations.
          </p>
        </div>

        {/* Quick Stats Row */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="luxor-glass rounded-2xl p-3 text-center">
            <p className="text-[19px] font-bold text-[#9F7514]">ECR</p>
            <p className="text-[10.5px] font-medium text-[#70685A] mt-0.5">
              Prime Locations
            </p>
          </div>
          <div className="luxor-glass rounded-2xl p-3 text-center">
            <p className="text-[19px] font-bold text-[#1A1A1A] inline-flex items-center gap-0.5">
              4.8
              <Star className="w-3.5 h-3.5 fill-[#D4AF37] text-[#D4AF37]" />
            </p>
            <p className="text-[10.5px] font-medium text-[#70685A] mt-0.5">
              Guest Rating
            </p>
          </div>
          <div className="luxor-glass rounded-2xl p-3 text-center">
            <p className="text-[19px] font-bold text-[#1A1A1A]">24/7</p>
            <p className="text-[10.5px] font-medium text-[#70685A] mt-0.5">
              Host Support
            </p>
          </div>
        </div>

        {/* Mission Card */}
        <div className="luxor-glass-strong rounded-[24px] p-5 space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#9F7514]">
            Our Mission
          </p>
          <h3 className="text-[18px] font-bold text-[#1A1A1A] leading-snug">
            Thoughtful hospitality in every private space
          </h3>
          <p className="text-[13px] text-[#5C5549] leading-relaxed">
            We believe a great holiday starts with a home that feels welcoming,
            spotless, and truly yours. Every Luxor property combines boutique
            resort comforts with transparent direct pricing and fast booking.
          </p>
        </div>

        {/* Why Guests Choose Luxor */}
        <div className="space-y-2.5">
          <h3 className="text-[16px] font-bold text-[#1A1A1A] px-1">
            Why guests choose us
          </h3>
          {HIGHLIGHTS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="luxor-glass rounded-[22px] p-4 flex items-start gap-3"
              >
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#F7E8BF] to-[#D4AF37]/30 border border-[#D4AF37]/35 flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5 text-[#9A7113]" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-[14.5px] font-bold text-[#1A1A1A]">
                    {item.title}
                  </h4>
                  <p className="text-[12.5px] text-[#5C5549] leading-snug mt-0.5">
                    {item.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Locations & Quick Actions */}
        <div className="luxor-glass-strong rounded-[24px] p-4 space-y-3">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[#1A1A1A]">
            <MapPin className="w-4 h-4 text-[#B88A1E]" />
            <span>Serving Chennai (ECR) &amp; Pondicherry</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <a
              href="tel:+918015924647"
              className="py-2.5 rounded-2xl luxor-glass text-[12.5px] font-semibold text-[#1A1A1A] flex items-center justify-center gap-1.5"
            >
              <Phone className="w-3.5 h-3.5 text-[#B88A1E]" />
              Call Host
            </a>
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-[12.5px] font-semibold text-emerald-700 flex items-center justify-center gap-1.5"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              WhatsApp
            </a>
          </div>

          <button
            type="button"
            onClick={() => navigate("/all-villas")}
            className="w-full py-3 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#A67C16] text-white text-[13.5px] font-bold shadow-[0_8px_20px_rgba(184,138,30,0.3)] flex items-center justify-center gap-1"
          >
            <span>Explore Our Villas</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <MobileSidebarDrawer
        isOpen={showSidebar}
        onClose={() => setShowSidebar(false)}
      />
    </div>
  );
}
