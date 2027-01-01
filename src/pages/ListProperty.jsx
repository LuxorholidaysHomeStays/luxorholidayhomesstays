import React from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  MessageCircle,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

const highlights = [
  { icon: Sparkles, title: "Quick signup", text: "List your villa in a few simple steps." },
  { icon: ShieldCheck, title: "Verified guests", text: "Host with confidence for every stay." },
  { icon: MessageCircle, title: "Live support", text: "Our team is here whenever you need help." },
];

export default function ListProperty() {
  const navigate = useNavigate();

  return (
    <div
      className="min-h-screen bg-[#FAF8F5] text-[#1A1A1A] relative overflow-x-clip px-5 pt-6 pb-28 md:pb-16"
      style={{ fontFamily: "'Outfit', sans-serif" }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 right-0 h-80 bg-gradient-to-b from-[#F5E7C1]/60 via-[#FAF4E6]/30 to-transparent"
      />

      <div className="relative z-10 mx-auto w-full max-w-md md:max-w-xl">
        <div className="flex items-center justify-between mb-6">
          <button
            type="button"
            onClick={() => navigate("/home")}
            aria-label="Back to Home"
            className="w-10 h-10 rounded-full luxor-glass-strong flex items-center justify-center active:scale-95 transition-transform"
          >
            <ArrowLeft className="w-4 h-4 text-[#1A1A1A]" />
          </button>
          <button
            type="button"
            onClick={() => navigate("/home")}
            className="text-[12.5px] font-semibold text-[#9F7514]"
          >
            Luxor Stays
          </button>
        </div>

        <div className="luxor-glass-strong rounded-[32px] p-6 sm:p-8 text-center">
          <div className="mx-auto w-16 h-16 rounded-[22px] bg-gradient-to-br from-[#F7E8BF] to-[#D4AF37]/35 border border-[#D4AF37]/40 flex items-center justify-center mb-5">
            <Building2 className="w-7 h-7 text-[#9F7514]" />
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1A1A1A] text-white text-[11px] font-bold tracking-[0.12em] uppercase px-3.5 py-1.5">
            <Sparkles className="w-3 h-3 text-[#F5DE93]" />
            Coming Soon
          </span>

          <h1 className="mt-4 text-[30px] sm:text-[36px] font-bold leading-[1.12] tracking-[-0.03em]">
            List Your Property
          </h1>
          <p className="mt-3 text-[14.5px] leading-relaxed text-[#5C5548]">
            We&apos;re preparing a simple, transparent way for villa owners to list
            their property with Luxor Holiday Home Stays. This page is on its way —
            our team is here to help you in the meantime.
          </p>

          <div className="mt-6 space-y-2.5 text-left">
            {highlights.map(({ icon: Icon, title, text }) => (
              <div
                key={title}
                className="flex items-center gap-3 rounded-2xl bg-white/75 border border-[#EDE4D2] px-4 py-3"
              >
                <div className="w-9 h-9 rounded-full bg-[#F7E8BF]/70 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-[#9F7514]" />
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-bold text-[#1A1A1A]">{title}</p>
                  <p className="text-[11.5px] text-[#7A746A] leading-snug">{text}</p>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => navigate("/home")}
            className="mt-7 w-full inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#A67C16] text-white text-[15px] font-bold py-3.5 shadow-[0_10px_24px_rgba(184,138,30,0.28)] active:scale-[0.98] transition-transform"
          >
            Back to Home
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => navigate("/contact")}
            className="mt-3 w-full rounded-full border border-[#E5DAC3] bg-white/70 text-[#4A4336] text-[13.5px] font-semibold py-3 hover:bg-white transition-colors"
          >
            Talk to our team
          </button>
        </div>
      </div>
    </div>
  );
}
