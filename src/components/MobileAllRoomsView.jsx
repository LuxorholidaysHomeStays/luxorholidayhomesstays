import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { CalendarDays, ChevronDown, Search, Star, X } from "lucide-react";
import { useServerRecovery } from "../context/ServerStatusContext";
import { api, fetchVillasCached, friendlyErrorMessage, getCachedVillas } from "../utils/apiClient";
import { fetchAllActiveOffers, getCachedActiveOffers, lowestOfferAmountForDate } from "../utils/offersApi";
import { villaCoverImage, getAccurateVillaPrice, getVillaImage } from "../utils/villaImageUtils";
import MobileCalendarDrawer from "./MobileCalendarDrawer";

const CATEGORIES = [
  { id: "all", label: "All stays" },
  { id: "offers", label: "Offers" },
  { id: "pool", label: "Private pool" },
  { id: "beachfront", label: "Beachfront" },
  { id: "groups", label: "Groups" },
];

const formatINR = (amount) => {
  const num = Number(amount) || 0;
  return num > 0 ? `₹${num.toLocaleString("en-IN")}` : "Price on request";
};

const todayIST = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

const shortDateLabel = (ymd) => {
  if (!ymd) return "";
  const [y, m, d] = String(ymd).split("-").map(Number);
  if (!y || !m || !d) return "";
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
};

/**
 * Mobile-only All Villas view (md:hidden):
 * Clean header (no menu icon, no filter button, "X stays in Chennai"),
 * restored Dates & guests / Offers / All stays chip row + search bar,
 * and dynamic 2-column District-style poster card grid connected to the backend.
 */
export default function MobileAllRoomsView() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialVillas = useMemo(() => getCachedVillas(), []);
  const initialOffers = useMemo(() => getCachedActiveOffers(), []);
  const [villas, setVillas] = useState(() => initialVillas || []);
  const [offers, setOffers] = useState(() => initialOffers || []);
  const [loading, setLoading] = useState(() => !initialVillas || initialVillas.length === 0);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [selectedLocation, setSelectedLocation] = useState(() => {
    const loc = (searchParams.get("location") || searchParams.get("destination") || "").trim();
    if (/pondicherry|puducherry/i.test(loc)) return "Pondicherry";
    if (/chennai/i.test(loc)) return "Chennai";
    return "All";
  });
  const [checkIn, setCheckIn] = useState(() => searchParams.get("checkIn") || "");
  const [checkOut, setCheckOut] = useState(() => searchParams.get("checkOut") || "");
  const [minGuests, setMinGuests] = useState(() => {
    const g = Number(searchParams.get("guests"));
    return Number.isInteger(g) && g > 0 ? g : 0;
  });
  const [unavailableIds, setUnavailableIds] = useState(() => new Set());
  const [showCalendar, setShowCalendar] = useState(false);
  const reqSeqRef = useRef(0);

const sameListSignature = (prev, next, getKey) => {
  if (prev === next) return true;
  if (!Array.isArray(prev) || !Array.isArray(next) || prev.length !== next.length) return false;
  for (let i = 0; i < prev.length; i++) {
    if (getKey(prev[i]) !== getKey(next[i])) return false;
  }
  return true;
};
const villaSig = (v) => `${v?.id || v?._id || ""}:${v?.updatedAt || v?.updated_at || ""}:${v?.price ?? ""}:${v?.name || ""}:${v?.isActive ?? v?.is_active ?? ""}`;
const offerSig = (o) => `${o?.id || o?._id || ""}:${o?.updatedAt || o?.updated_at || ""}:${o?.offerAmount ?? o?.offer_amount ?? o?.discountAmount ?? ""}:${o?.isActive ?? o?.is_active ?? ""}`;
  const loadData = async (force = false) => {
    const seq = ++reqSeqRef.current;
    if (villas.length === 0) setLoading(true);
    try {
      const [villaData, offerData] = await Promise.all([
        fetchVillasCached(force),
        fetchAllActiveOffers(force ? { force: true } : undefined),
      ]);
      if (seq !== reqSeqRef.current) return;
      const list = Array.isArray(villaData)
        ? villaData
        : villaData?.villas || villaData?.data || [];
      const nextVillas = Array.isArray(list) ? list : [];
      const nextOffers = Array.isArray(offerData?.offers) ? offerData.offers : [];
      setVillas((prev) => (sameListSignature(prev, nextVillas, villaSig) ? prev : nextVillas));
      setOffers((prev) => (sameListSignature(prev, nextOffers, offerSig) ? prev : nextOffers));
      setError("");
    } catch (err) {
      if (seq !== reqSeqRef.current) return;
      setError(friendlyErrorMessage(err, "Could not load villas right now."));
    } finally {
      if (seq === reqSeqRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    loadData(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useServerRecovery(() => {
    loadData(true);
  });

  useEffect(() => {
    if (!checkIn || !checkOut || checkOut <= checkIn) {
      setUnavailableIds(new Set());
      return;
    }
    let cancelled = false;
    api(`/api/bookings/search?checkIn=${encodeURIComponent(checkIn)}&checkOut=${encodeURIComponent(checkOut)}`, { auth: false })
      .then((res) => {
        if (cancelled || !res) return;
        const ids = [...(res.unavailableVillaIds || []), ...(res.lockedVillaIds || [])].map(String);
        setUnavailableIds(new Set(ids));
      })
      .catch(() => {
        if (!cancelled) setUnavailableIds(new Set());
      });
    return () => {
      cancelled = true;
    };
  }, [checkIn, checkOut]);

  const enrichedVillas = useMemo(() => {
    const dateKey = checkIn || todayIST();
    return villas.map((villa) => {
      const id = String(villa.id || villa._id || "");
      const pricing = getAccurateVillaPrice(villa);
      const basePrice = Number(pricing?.weekday || villa.weekdayPrice || villa.price || 0);
      const rawOffer = lowestOfferAmountForDate(offers, villa.name, dateKey);
      const hasOffer = rawOffer > 0 && (basePrice <= 0 || rawOffer < basePrice);
      const displayPrice = hasOffer ? rawOffer : basePrice;
      const rating = Number(villa.rating) || 4.8;
      const cover = villaCoverImage(villa, { thumb: true }) || villaCoverImage(villa);
      const amenityList = [
        ...(Array.isArray(villa.amenities) ? villa.amenities : []),
        ...(Array.isArray(villa.facilities) ? villa.facilities.map((f) => f?.name || f) : []),
      ]
        .filter(Boolean)
        .join(" ");
      const searchable = `${villa.name || ""} ${villa.location || ""} ${villa.description || ""} ${amenityList}`.toLowerCase();
      return {
        ...villa,
        _normId: id,
        _basePrice: basePrice,
        _offerPrice: hasOffer ? rawOffer : 0,
        _displayPrice: displayPrice,
        _hasOffer: hasOffer,
        _rating: rating,
        _cover: cover,
        _searchable: searchable,
      };
    });
  }, [villas, offers, checkIn]);

  const filteredVillas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedVillas.filter((v) => {
      if (unavailableIds.size > 0 && unavailableIds.has(v._normId)) return false;
      if (selectedLocation !== "All" && !(v.location || "").toLowerCase().includes(selectedLocation.toLowerCase())) return false;
      if (q && !v._searchable.includes(q)) return false;
      if (minGuests > 0 && (Number(v.guests || v.capacity) || 0) < minGuests) return false;
      if (activeCategory === "offers" && !v._hasOffer) return false;
      if (activeCategory === "pool" && !v._searchable.includes("pool")) return false;
      if (
        activeCategory === "beachfront" &&
        !(
          v._searchable.includes("beach") ||
          v._searchable.includes("sea") ||
          v._searchable.includes("ecr")
        )
      ) {
        return false;
      }
      if (activeCategory === "groups" && (Number(v.guests || v.capacity) || 0) < 8) return false;
      return true;
    });
  }, [enrichedVillas, searchQuery, activeCategory, minGuests, selectedLocation, unavailableIds]);

  const openVilla = (villa) => {
    navigate(`/villa/${villa._normId}`, {
      state: {
        villa: {
          ...villa,
          id: villa._normId,
          _id: villa._normId,
          weekdayPrice: villa._basePrice,
          price: villa._basePrice,
        },
      },
    });
  };

  const dateChipLabel = (() => {
    const guestSuffix = minGuests > 0 ? ` · ${minGuests}+` : "";
    if (checkIn && checkOut) {
      return `${shortDateLabel(checkIn)} – ${shortDateLabel(checkOut)}${guestSuffix}`;
    }
    if (checkIn) return `From ${shortDateLabel(checkIn)}${guestSuffix}`;
    if (minGuests > 0) return `Dates · ${minGuests}+ guests`;
    return "Dates & guests";
  })();

  const stayCount = filteredVillas.length;
  const locationSubtitle =
    selectedLocation === "All" ? "Chennai & Pondicherry" : selectedLocation;

  return (
    <div
      className="md:hidden min-h-screen bg-[#FAF8F5] text-[#1A1A1A] pb-28 relative overflow-x-clip"
      style={{ fontFamily: "'Outfit', sans-serif" }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 right-0 h-72 bg-gradient-to-b from-[#F5E7C1]/50 via-[#FAF4E6]/25 to-transparent"
      />

      {/* Clean Header (no menu icon, no right filter button) + restored chip row */}
      <header className="sticky top-0 z-30 bg-[#FAF8F5]/85 backdrop-blur-xl border-b border-white/75">
        <div className="px-4 pt-4 pb-2.5 flex items-end justify-between gap-2">
          <div>
            <h1 className="text-[20px] font-bold tracking-[-0.025em] leading-tight text-[#1A1A1A]">
              All Villas
            </h1>
            <p className="text-[12.5px] font-medium text-[#70685A] mt-0.5">
              {loading
                ? `Loading stays in ${locationSubtitle}…`
                : `${stayCount} ${stayCount === 1 ? "stay" : "stays"} in ${locationSubtitle}`}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {["All", "Chennai", "Pondicherry"].map((loc) => (
              <button
                key={loc}
                type="button"
                onClick={() => setSelectedLocation(loc)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                  selectedLocation === loc
                    ? "bg-[#1A1A1A] text-white"
                    : "bg-white/80 text-[#5C5549] border border-[#E8E0D0]"
                }`}
              >
                {loc}
              </button>
            ))}
          </div>
        </div>

        {/* Restored Dates & guests / Offers / All stays chip row */}
        <div className="flex items-center gap-2 overflow-x-auto px-4 pb-3 no-scrollbar">
          <button
            type="button"
            onClick={() => setShowCalendar(true)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12.5px] font-semibold whitespace-nowrap shrink-0 active:scale-95 transition-transform ${
              checkIn || minGuests > 0
                ? "bg-[#1A1A1A] text-white border border-[#1A1A1A]"
                : "bg-white/80 backdrop-blur-lg border border-[#D4AF37]/50 text-[#1A1A1A]"
            }`}
          >
            <CalendarDays
              className={`w-3.5 h-3.5 ${
                checkIn || minGuests > 0 ? "text-[#D4AF37]" : "text-[#B88A1E]"
              }`}
            />
            <span>{dateChipLabel}</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-70" />
          </button>

          {CATEGORIES.map((cat) => {
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`px-3.5 py-2 rounded-full text-[12.5px] font-semibold whitespace-nowrap shrink-0 transition-all ${
                  active
                    ? "bg-gradient-to-r from-[#D4AF37] to-[#B88A1E] text-white shadow-[0_4px_12px_rgba(184,138,30,0.28)]"
                    : "luxor-glass text-[#3F392F]"
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Restored Search Bar */}
      <div className="px-3.5 pt-3 pb-1 relative z-10">
        <label className="flex items-center luxor-glass rounded-full h-11 px-4 w-full">
          <Search className="w-4 h-4 text-[#8E8678] shrink-0 mr-2.5" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search villa name, location, amenities..."
            className="w-full bg-transparent text-[13.5px] text-[#1A1A1A] placeholder-[#948C7E] outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="p-1 text-[#8E8678]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </label>
      </div>

      <div className="px-3.5 pt-3 relative z-10">
        {/* Error State */}
        {error && !loading && (
          <div className="rounded-3xl luxor-glass-strong p-4 text-center mb-3">
            <p className="text-sm font-medium text-[#1A1A1A] mb-2">{error}</p>
            <button
              type="button"
              onClick={() => loadData(true)}
              className="px-5 py-2 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#B88A1E] text-white text-xs font-semibold"
            >
              Retry
            </button>
          </div>
        )}

        {/* 2-Column Loading Skeleton Grid */}
        {loading && (
          <div className="grid grid-cols-2 gap-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="rounded-[20px] overflow-hidden bg-white border border-[#EDE6D8]"
              >
                <div className="aspect-[4/5] bg-[#ECE6DA] animate-pulse" />
                <div className="p-3 space-y-2">
                  <div className="h-4 w-3/4 rounded bg-[#ECE6DA] animate-pulse" />
                  <div className="h-3 w-1/2 rounded bg-[#ECE6DA] animate-pulse" />
                  <div className="h-3.5 w-2/3 rounded bg-[#ECE6DA] animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Empty State */}
        {!loading && (!error || villas.length > 0) && filteredVillas.length === 0 && (
          <div className="rounded-3xl luxor-glass p-6 text-center mt-4">
            <p className="text-sm font-semibold text-[#1A1A1A] mb-1">
              {villas.length === 0 ? "No villas available right now" : "No villas match your filters"}
            </p>
            <p className="text-xs text-[#7A746A] mb-4">
              {villas.length === 0 ? "Please check back soon." : "Try clearing your search or choosing another filter."}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setActiveCategory("all");
                setSelectedLocation("All");
                setCheckIn("");
                setCheckOut("");
                setMinGuests(0);
              }}
              className="px-5 py-2 rounded-full bg-[#1A1A1A] text-white text-xs font-semibold"
            >
              Clear filters
            </button>
          </div>
        )}

        {/* Dynamic 2-Column Poster Card Grid */}
        {!loading && filteredVillas.length > 0 && (
          <div className="grid grid-cols-2 gap-3">
            {filteredVillas.map((villa) => {
              const bedrooms = villa.bedrooms || villa.rooms || "";
              const capacity = villa.guests || villa.capacity || "";
              const metaLine =
                [
                  bedrooms ? `${bedrooms} BHK` : "",
                  capacity ? `Up to ${capacity}` : "",
                ]
                  .filter(Boolean)
                  .join(" | ") || villa.location || "Chennai";

              return (
                <div
                  key={villa._normId}
                  role="button"
                  tabIndex={0}
                  aria-label={`${villa.name || "Luxury Villa"}, ${metaLine}, ${formatINR(villa._displayPrice)} per night`}
                  onClick={() => openVilla(villa)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openVilla(villa);
                    }
                  }}
                  className="luxor-glass-strong rounded-[20px] overflow-hidden border border-[#EDE6D8] flex flex-col active:scale-[0.98] transition-transform cursor-pointer"
                >
                  <div className="relative aspect-[4/5] w-full bg-[#ECE6DA] overflow-hidden">
                    {villa._cover ? (
                      <img
                        src={villa._cover}
                        alt={villa.name || "Luxury Villa"}
                        loading="lazy"
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          const fullUrl = villaCoverImage(villa);
                          if (!e.target.dataset.fbkFull && fullUrl && e.target.src !== fullUrl) {
                            e.target.dataset.fbkFull = "1";
                            e.target.src = fullUrl;
                            return;
                          }
                          if (e.target.dataset.fbk) return;
                          e.target.dataset.fbk = "1";
                          e.target.src = getVillaImage(villa.name) || "/placeholder.svg";
                        }}
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#D4AF37]/35 to-[#1A1A1A]" />
                    )}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/45 to-transparent" />
                    <span className="absolute top-2 left-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-600/95 text-white text-[10px] font-bold shadow-sm">
                      {villa._rating.toFixed(1)}
                      <Star className="w-2.5 h-2.5 fill-white" />
                    </span>
                    {villa._hasOffer && (
                      <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-gradient-to-r from-[#D4AF37] to-[#A67C16] text-white text-[9.5px] font-bold shadow-sm">
                        Offer
                      </span>
                    )}
                  </div>

                  <div className="p-2.5 flex-1 flex flex-col justify-between gap-2 bg-white/80">
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="min-w-0 flex-1">
                        <h2 className="text-[14px] font-bold text-[#1A1A1A] leading-tight line-clamp-2">
                          {villa.name}
                        </h2>
                        <p className="text-[11px] text-[#70685A] truncate mt-1">
                          {metaLine}
                        </p>
                      </div>
                    </div>

                    <div className="text-[12px] font-bold leading-none pt-0.5 flex items-baseline gap-1 flex-wrap">
                      {villa._hasOffer && villa._basePrice > 0 ? (
                        <>
                          <span className="line-through text-[#9B9384] text-[10.5px] font-medium">
                            {formatINR(villa._basePrice)}
                          </span>
                          <span className="text-emerald-700 font-extrabold">
                            {formatINR(villa._displayPrice)}
                          </span>
                        </>
                      ) : (
                        <span className="text-[#9F7514]">{formatINR(villa._displayPrice)}</span>
                      )}
                      <span className="text-[10px] font-medium text-[#7A746A]">
                        /night
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom-to-Top Calendar Drawer */}
      <MobileCalendarDrawer
        isOpen={showCalendar}
        onClose={() => setShowCalendar(false)}
        checkIn={checkIn}
        checkOut={checkOut}
        guests={minGuests || 2}
        showGuests
        onApply={({ checkIn: ci, checkOut: co, guests: g }) => {
          setCheckIn(ci);
          setCheckOut(co);
          setMinGuests(g > 2 ? g : 0);
        }}
      />
    </div>
  );
}
