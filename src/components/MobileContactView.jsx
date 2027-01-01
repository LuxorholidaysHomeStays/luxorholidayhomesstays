import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  Send,
} from "lucide-react";
import { API_BASE_URL } from "../config/api";
import { friendlyErrorMessage } from "../utils/apiClient";
import MobileSidebarDrawer from "./MobileSidebarDrawer";

const WHATSAPP_URL =
  "https://wa.me/918015924647?text=Hi%2C%20I%20am%20interested%20in%20booking%20a%20Luxor%20villa.";

export default function MobileContactView() {
  const navigate = useNavigate();
  const [showSidebar, setShowSidebar] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!name.trim() || !email.trim() || !message.trim()) {
      setError("Please fill in your name, email, and message.");
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        email: email.trim(),
        subject: subject.trim() || "Villa Inquiry",
        message: message.trim(),
        phone: phone.trim() ? `+91 ${phone.trim()}` : "",
      };
      const res = await fetch(`${API_BASE_URL}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || data.message || "Could not send message.");
      }
      setSent(true);
      setName("");
      setEmail("");
      setPhone("");
      setSubject("");
      setMessage("");
    } catch (err) {
      setError(friendlyErrorMessage(err, "Unable to send your message right now."));
    } finally {
      setSubmitting(false);
    }
  };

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
              Contact Us
            </h1>
            <p className="text-[11.5px] text-[#70685A]">
              Concierge &amp; booking help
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
        {/* Quick Contact Tiles */}
        <div className="grid grid-cols-3 gap-2.5">
          <a
            href="tel:+918015924647"
            className="luxor-glass-strong rounded-2xl p-3 flex flex-col items-center gap-1.5 text-center active:scale-95 transition-transform"
          >
            <span className="w-9 h-9 rounded-full bg-gradient-to-br from-[#F7E8BF] to-[#D4AF37]/35 flex items-center justify-center">
              <Phone className="w-4 h-4 text-[#9A7113]" />
            </span>
            <span className="text-[11.5px] font-bold text-[#1A1A1A]">Call</span>
          </a>

          <a
            href={WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="luxor-glass-strong rounded-2xl p-3 flex flex-col items-center gap-1.5 text-center active:scale-95 transition-transform"
          >
            <span className="w-9 h-9 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center">
              <MessageCircle className="w-4 h-4 text-emerald-700" />
            </span>
            <span className="text-[11.5px] font-bold text-[#1A1A1A]">WhatsApp</span>
          </a>

          <a
            href="mailto:luxorholidayhomestays@gmail.com"
            className="luxor-glass-strong rounded-2xl p-3 flex flex-col items-center gap-1.5 text-center active:scale-95 transition-transform"
          >
            <span className="w-9 h-9 rounded-full bg-[#1A1A1A] flex items-center justify-center">
              <Mail className="w-4 h-4 text-[#D4AF37]" />
            </span>
            <span className="text-[11.5px] font-bold text-[#1A1A1A]">Email</span>
          </a>
        </div>

        {/* Contact Info Strip */}
        <div className="luxor-glass rounded-[22px] p-4 space-y-2 text-[12.5px] text-[#5C5549]">
          <div className="flex items-center gap-2.5">
            <Phone className="w-4 h-4 text-[#B88A1E] shrink-0" />
            <span className="font-semibold text-[#1A1A1A]">+91 80159 24647</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Mail className="w-4 h-4 text-[#B88A1E] shrink-0" />
            <span className="truncate font-medium text-[#1A1A1A]">
              luxorholidayhomestays@gmail.com
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <MapPin className="w-4 h-4 text-[#B88A1E] shrink-0" />
            <span>East Coast Road (ECR), Chennai &amp; Pondicherry</span>
          </div>
        </div>

        {/* Inquiry Form Card */}
        <div className="luxor-glass-strong rounded-[26px] p-5">
          <h2 className="text-[18px] font-bold text-[#1A1A1A] tracking-[-0.02em]">
            Send us a message
          </h2>
          <p className="text-[12px] text-[#7A746A] mt-0.5 mb-4">
            We typically reply within a few hours.
          </p>

          {sent ? (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
              <p className="text-[14px] font-bold text-emerald-800">
                Message received!
              </p>
              <p className="text-[12px] text-emerald-700">
                Our team will get back to you shortly.
              </p>
              <button
                type="button"
                onClick={() => setSent(false)}
                className="mt-2 px-4 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-semibold"
              >
                Send another
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-[12px] text-red-600">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-[11.5px] font-semibold text-[#6F685B] mb-1">
                  Your name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                  required
                  className="w-full h-11 rounded-xl bg-white/85 border border-[#E5DEC9] px-3.5 text-[13.5px] outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div>
                <label className="block text-[11.5px] font-semibold text-[#6F685B] mb-1">
                  Email address
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                  className="w-full h-11 rounded-xl bg-white/85 border border-[#E5DEC9] px-3.5 text-[13.5px] outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div>
                <label className="block text-[11.5px] font-semibold text-[#6F685B] mb-1">
                  Phone (optional)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full h-11 rounded-xl bg-white/85 border border-[#E5DEC9] px-3.5 text-[13.5px] outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div>
                <label className="block text-[11.5px] font-semibold text-[#6F685B] mb-1">
                  Subject
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Booking inquiry, dates, group stay..."
                  className="w-full h-11 rounded-xl bg-white/85 border border-[#E5DEC9] px-3.5 text-[13.5px] outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div>
                <label className="block text-[11.5px] font-semibold text-[#6F685B] mb-1">
                  Message
                </label>
                <textarea
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tell us about your preferred villa, dates, and guest count..."
                  required
                  className="w-full rounded-xl bg-white/85 border border-[#E5DEC9] p-3.5 text-[13.5px] outline-none focus:border-[#D4AF37] resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#A67C16] text-white text-[14px] font-bold shadow-[0_8px_20px_rgba(184,138,30,0.32)] flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.98] transition-transform"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? "Sending…" : "Send Message"}</span>
              </button>
            </form>
          )}
        </div>
      </div>

      <MobileSidebarDrawer
        isOpen={showSidebar}
        onClose={() => setShowSidebar(false)}
      />
    </div>
  );
}
