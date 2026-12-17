import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  CalendarDays,
  ChevronDown,
  Compass,
  Heart,
  MapPin,
  Search,
  SlidersHorizontal,
  Star,
  User,
  X,
} from "lucide-react";
import { API_BASE_URL } from "../config/api";
import { useAuth } from "../context/AuthContext";
import { useServerRecovery } from "../context/ServerStatusContext";
import { fetchVillasCached, friendlyErrorMessage } from "../utils/apiClient";
import { fetchAllActiveOffers, lowestOfferAmountForDate } from "../utils/offersApi";
import { villaCoverImage, getAccurateVillaPrice } from "../utils/villaImageUtils";

const CATEGORIES = [
  { id: "all", label: "All stays" },
  { id: "villas", label: "Villas" },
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

export default function MobileHomeView() {
  const navigate = useNavigate();
  const { isAuthenticated, authToken } = useAuth();

  const [villas, setVillas] = useState([]);
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [selectedLocation, setSelectedLocation] = useState("All locations");
  const [showLocationSheet, setShowLocationSheet] = useState(false);
  const [showFilterSheet, setShowFilterSheet] = useState(false);
  const [minGuests, setMinGuests] = useState(0);
  const [sortBy, setSortBy] = useState("recommended");
  const [favIds, setFavIds] = useState(() => new Set());
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [showNotice, setShowNotice] = useState(false);
  const reqSeqRef = useRef(0);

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
      setVillas(Array.isArray(list) ? list : []);
      setOffers(Array.isArray(offerData?.offers) ? offerData.offers : []);
      setError("");
    } catch (err) {
      if (seq !== reqSeqRef.current) return;
      setError(friendlyErrorMessage(err, "Unable to load villas right now."));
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
    if (!isAuthenticated || !authToken) {
      setFavIds(new Set());
      return;
    }
    let cancelled = false;
    fetch(`${API_BASE_URL}/api/users/favorites`, {
      headers: { Authorization: `Bearer ${authToken}` },
      credentials: "include",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const rows = Array.isArray(data.favorites) ? data.favorites : [];
        setFavIds(
          new Set(
            rows
              .map((f) => String(f.villaId || f.villa_id || f.id || ""))
              .filter(Boolean)
          )
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, authToken]);

  const locations = useMemo(() => {
    const set = new Set();
    villas.forEach((v) => {
      const loc = String(v?.location || "").trim();
      if (loc) set.add(loc);
    });
    return ["All locations", ...Array.from(set)];
  }, [villas]);

  const enrichedVillas = useMemo(() => {
    const today = todayIST();
    return villas.map((villa) => {
      const id = String(villa.id || villa._id || "");
      const pricing = getAccurateVillaPrice(villa);
      const basePrice = Number(pricing?.weekday || villa.weekdayPrice || villa.price || 0);
      const rawOffer = lowestOfferAmountForDate(offers, villa.name, today);
      const hasOffer = rawOffer > 0 && (basePrice <= 0 || rawOffer < basePrice);
      const displayPrice = hasOffer ? rawOffer : basePrice;
      const rating = Number(villa.rating) || 4.8;
      const cover = villaCoverImage(villa, { thumb: true }) || villaCoverImage(villa);
      const searchable = `${villa.name || ""} ${villa.location || ""} ${villa.description || ""}`.toLowerCase();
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
  }, [villas, offers]);

  const filteredVillas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = enrichedVillas.filter((v) => {
      if (showSavedOnly && !favIds.has(v._normId)) return false;
      if (
        selectedLocation !== "All locations" &&
        String(v.location || "").trim().toLowerCase() !== selectedLocation.toLowerCase()
      ) {
        return false;
      }
      if (q && !v._searchable.includes(q)) return false;
      if (minGuests > 0 && (Number(v.guests || v.capacity) || 0) < minGuests) return false;
      if (activeCategory === "offers" && !v._hasOffer) return false;
      if (activeCategory === "pool" && !v._searchable.includes("pool")) return false;
      if (
        activeCategory === "beachfront" &&
        !(v._searchable.includes("beach") || v._searchable.includes("sea") || v._searchable.includes("ecr"))
      ) {
        return false;
      }
      if (activeCategory === "groups" && (Number(v.guests || v.capacity) || 0) < 8) return false;
      return true;
    });

    if (sortBy === "price_asc") {
      list = [...list].sort((a, b) => (a._displayPrice || 0) - (b._displayPrice || 0));
    } else if (sortBy === "price_desc") {
      list = [...list].sort((a, b) => (b._displayPrice || 0) - (a._displayPrice || 0));
    } else if (sortBy === "rating") {
      list = [...list].sort((a, b) => b._rating - a._rating);
    }
    return list;
  }, [enrichedVillas, searchQuery, selectedLocation, activeCategory, minGuests, sortBy, showSavedOnly, favIds]);

  const activeOfferCount = useMemo(
    () => enrichedVillas.filter((v) => v._hasOffer).length,
    [enrichedVillas]
  );

  const toggleFavorite = async (e, villa) => {
    e.stopPropagation();
    if (!isAuthenticated || !authToken) {
      navigate("/sign-in", { state: { from: "/home" } });
      return;
    }
    const id = villa._normId;
    const isFav = favIds.has(id);
    setFavIds((prev) => {
      const next = new Set(prev);
      if (isFav) next.delete(id);
      else next.add(id);
      return next;
    });
    try {
      const res = await fetch(`${API_BASE_URL}/api/users/favorites`, {
        method: isFav ? "DELETE" : "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        credentials: "include",
        body: JSON.stringify({ villaId: id }),
      });
      if (!res.ok) throw new Error("Failed");
    } catch {
      setFavIds((prev) => {
        const next = new Set(prev);
        if (isFav) next.add(id);
        else next.delete(id);
        return next;
      });
    }
  };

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

  return (
    <div
      className="md:hidden min-h-screen bg-[#FAF8F5] text-[#1A1A1A] pb-28"
      style={{ fontFamily: "'Outfit', sans-serif" }}
    >
      {/* Top Location Bar + Notification Bell */}
      <div className="px-5 pt-5 pb-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setShowLocationSheet(true)}
          className="text-left min-w-0"
          aria-label="Choose location"
        >
          <span className="block text-[11px] font-medium text-[#7A746A] leading-tight">
            Current location
          </span>
          <span className="mt-0.5 inline-flex items-center gap-1 text-[14px] font-semibold text-[#1A1A1A] max-w-[230px]">
            <MapPin className="w-3.5 h-3.5 text-[#B88A1E] shrink-0" />
            <span className="truncate">
              {selectedLocation === "All locations" ? "Chennai & Pondicherry" : selectedLocation}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-[#1A1A1A] shrink-0" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => setShowNotice((s) => !s)}
          aria-label="Offers and updates"
          className="relative w-11 h-11 rounded-full bg-white border border-[#EDE7DC] shadow-sm flex items-center justify-center active:scale-95 transition-transform shrink-0"
        >
          <Bell className="w-[18px] h-[18px] text-[#1A1A1A]" />
          {activeOfferCount > 0 && (
            <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-[#D4AF37] ring-2 ring-white" />
          )}
        </button>
      </div>

      {showNotice && (
        <div className="mx-5 mb-3 rounded-2xl bg-white border border-[#EDE4CE] px-4 py-3 shadow-sm flex items-center justify-between gap-3">
          <p className="text-xs text-[#4A4336]">
            {activeOfferCount > 0
              ? `${activeOfferCount} villa${activeOfferCount === 1 ? "" : "s"} currently have special offer pricing.`
              : "All villas are updated with live availability and direct rates."}
          </p>
          <button
            type="button"
            onClick={() => {
              setShowNotice(false);
              if (activeOfferCount > 0) setActiveCategory("offers");
            }}
            className="text-xs font-semibold text-[#9F7514] whitespace-nowrap"
          >
            {activeOfferCount > 0 ? "View" : "OK"}
          </button>
        </div>
      )}

      {/* Editorial Headline */}
      <div className="px-5 pt-1 pb-4">
        <h1 className="text-[32px] font-bold leading-[1.08] tracking-[-0.03em] text-[#1A1A1A]">
          Find your next
          <br />
          luxury escape
        </h1>
      </div>

      {/* Pill Search Bar + Golden Filter Button */}
      <div className="px-5 pb-4 flex items-center gap-2.5">
        <label className="relative flex-1 flex items-center bg-white border border-[#ECE6DA] rounded-full h-[50px] pl-4 pr-3 shadow-[0_2px_10px_rgba(26,26,26,0.03)]">
          <Search className="w-[18px] h-[18px] text-[#8E8678] shrink-0 mr-2.5" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search villas, stays, places"
            className="w-full bg-transparent text-[14px] text-[#1A1A1A] placeholder-[#9B9386] outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="p-1 text-[#8E8678]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </label>

        <button
          type="button"
          onClick={() => setShowFilterSheet(true)}
          aria-label="Open filters"
          className="w-[50px] h-[50px] rounded-full bg-gradient-to-br from-[#D4AF37] to-[#A67C16] text-white shadow-[0_6px_16px_rgba(184,138,30,0.35)] flex items-center justify-center active:scale-95 transition-transform shrink-0"
        >
          <SlidersHorizontal className="w-[19px] h-[19px]" />
        </button>
      </div>

      {/* Horizontal Category Pills */}
      <div className="flex gap-2 overflow-x-auto px-5 pb-5 no-scrollbar">
        {CATEGORIES.map((cat) => {
          const active = activeCategory === cat.id && !showSavedOnly;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setShowSavedOnly(false);
                setActiveCategory(cat.id);
              }}
              className={`px-4 py-2 rounded-full text-[13px] font-medium whitespace-nowrap transition-all shrink-0 ${
                active
                  ? "bg-[#1A1A1A] text-white shadow-sm"
                  : "bg-white text-[#4A4336] border border-[#ECE6DA]"
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Section Header */}
      <div className="px-5 pb-3 flex items-baseline justify-between">
        <h2 className="text-[19px] font-bold tracking-[-0.02em] text-[#1A1A1A]">
          {showSavedOnly ? "Saved stays" : "Recommended"}
        </h2>
        <button
          type="button"
          onClick={() => navigate("/")}
          className="text-[13px] font-semibold text-[#A67C16]"
        >
          See all
        </button>
      </div>

      {/* Error State */}
      {error && !loading && (
        <div className="mx-5 rounded-3xl bg-white border border-amber-200 p-5 text-center shadow-sm">
          <p className="text-sm font-medium text-[#1A1A1A] mb-3">{error}</p>
          <button
            type="button"
            onClick={() => loadData(true)}
            className="px-5 py-2.5 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#B88A1E] text-white text-sm font-semibold"
          >
            Try Again
          </button>
        </div>
      )}

      {/* Loading Skeleton Cards */}
      {loading && (
        <div className="flex gap-4 overflow-x-hidden px-5">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="w-[78vw] max-w-[290px] h-[340px] rounded-[28px] bg-[#ECE6DA] animate-pulse shrink-0"
            />
          ))}
        </div>
      )}

      {/* Horizontal Snap-Scroll Recommended Cards */}
      {!loading && !error && filteredVillas.length === 0 && (
        <div className="mx-5 rounded-3xl bg-white border border-[#ECE6DA] p-6 text-center">
          <p className="text-sm font-semibold text-[#1A1A1A] mb-1">
            {showSavedOnly ? "No saved villas yet" : "No villas match your filters"}
          </p>
          <p className="text-xs text-[#7A746A] mb-4">
            {showSavedOnly
              ? "Tap the heart on any villa to save it here."
              : "Try clearing your search or choosing another category."}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setActiveCategory("all");
              setSelectedLocation("All locations");
              setMinGuests(0);
              setShowSavedOnly(false);
            }}
            className="px-5 py-2 rounded-full bg-[#1A1A1A] text-white text-xs font-semibold"
          >
            Reset filters
          </button>
        </div>
      )}

      {!loading && !error && filteredVillas.length > 0 && (
        <>
          <div className="flex gap-4 overflow-x-auto snap-x snap-mandatory px-5 pb-2 no-scrollbar">
            {filteredVillas.map((villa) => {
              const isFav = favIds.has(villa._normId);
              return (
                <div
                  key={villa._normId}
                  role="button"
                  tabIndex={0}
                  onClick={() => openVilla(villa)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openVilla(villa);
                    }
                  }}
                  className="relative w-[78vw] max-w-[292px] h-[340px] rounded-[28px] overflow-hidden shrink-0 snap-start bg-[#1A1A1A] shadow-[0_14px_30px_rgba(26,26,26,0.12)] active:scale-[0.985] transition-transform cursor-pointer"
                >
                  {villa._cover ? (
                    <img
                      src={villa._cover}
                      alt={villa.name || "Luxury Villa"}
                      loading="lazy"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : (
                    <div className="absolute inset-0 bg-gradient-to-br from-[#D4AF37]/40 to-[#1A1A1A]" />
                  )}

                  {/* Top-left Frosted Badge */}
                  <div className="absolute top-3.5 left-3.5 px-3 py-1.5 rounded-full bg-white/90 backdrop-blur-md text-[11px] font-semibold text-[#1A1A1A] shadow-sm">
                    {villa._hasOffer ? "Special offer" : "Verified luxury stay"}
                  </div>

                  {/* Top-right Heart Button */}
                  <button
                    type="button"
                    aria-label={isFav ? "Remove from favorites" : "Save to favorites"}
                    onClick={(e) => toggleFavorite(e, villa)}
                    className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-white/90 backdrop-blur-md flex items-center justify-center shadow-sm active:scale-90 transition-transform"
                  >
                    <Heart
                      className={`w-[17px] h-[17px] ${
                        isFav ? "fill-red-500 text-red-500" : "text-[#1A1A1A]"
                      }`}
                    />
                  </button>

                  {/* Bottom Gradient Scrim + Card Info */}
                  <div className="absolute inset-x-0 bottom-0 pt-20 pb-4 px-4 bg-gradient-to-t from-black/85 via-black/45 to-transparent text-white">
                    <h3 className="text-[19px] font-bold leading-tight tracking-[-0.015em] truncate">
                      {villa.name || "Luxury Villa"}
                    </h3>
                    <p className="mt-1 flex items-center gap-1 text-[12px] text-white/85 truncate">
                      <MapPin className="w-3.5 h-3.5 text-[#E5C76B] shrink-0" />
                      <span className="truncate">{villa.location || "Chennai"}</span>
                    </p>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <div className="flex items-baseline gap-1.5 min-w-0">
                        {villa._hasOffer && villa._basePrice > 0 && (
                          <span className="text-[11px] text-white/65 line-through">
                            {formatINR(villa._basePrice)}
                          </span>
                        )}
                        <span className="text-[16px] font-bold text-white">
                          {formatINR(villa._displayPrice)}
                        </span>
                        {villa._displayPrice > 0 && (
                          <span className="text-[11px] text-white/80">/night</span>
                        )}
                      </div>

                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/25 backdrop-blur-md text-[11px] font-semibold text-white shrink-0">
                        <Star className="w-3 h-3 fill-[#F3D267] text-[#F3D267]" />
                        {villa._rating.toFixed(1)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Secondary Compact List */}
          {filteredVillas.length > 1 && (
            <div className="px-5 pt-6">
              <div className="flex items-baseline justify-between mb-3">
                <h2 className="text-[17px] font-bold tracking-[-0.02em] text-[#1A1A1A]">
                  Popular nearby
                </h2>
                <span className="text-[12px] text-[#7A746A]">
                  {filteredVillas.length} stays
                </span>
              </div>
              <div className="space-y-3">
                {filteredVillas.slice(0, 6).map((villa) => (
                  <button
                    key={`list-${villa._normId}`}
                    type="button"
                    onClick={() => openVilla(villa)}
                    className="w-full flex items-center gap-3.5 p-2.5 rounded-[22px] bg-white border border-[#ECE6DA] shadow-[0_2px_10px_rgba(26,26,26,0.03)] text-left active:scale-[0.99] transition-transform"
                  >
                    <img
                      src={villa._cover}
                      alt={villa.name || "Luxury Villa"}
                      loading="lazy"
                      className="w-[74px] h-[74px] rounded-[16px] object-cover shrink-0 bg-[#ECE6DA]"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-bold text-[#1A1A1A] truncate">
                        {villa.name}
                      </p>
                      <p className="text-[11px] text-[#7A746A] truncate mt-0.5">
                        {villa.location || "Chennai"}
                      </p>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <span className="text-[13px] font-bold text-[#9F7514]">
                          {formatINR(villa._displayPrice)}
                          {villa._displayPrice > 0 && (
                            <span className="text-[11px] font-normal text-[#7A746A]"> /night</span>
                          )}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1A1A1A]">
                          <Star className="w-3 h-3 fill-[#D4AF37] text-[#D4AF37]" />
                          {villa._rating.toFixed(1)}
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Location Sheet */}
      {showLocationSheet && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end"
          onClick={() => setShowLocationSheet(false)}
        >
          <div
            className="w-full bg-white rounded-t-[28px] p-5 pb-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[17px] font-bold text-[#1A1A1A]">Select location</h3>
              <button
                type="button"
                onClick={() => setShowLocationSheet(false)}
                aria-label="Close location sheet"
                className="p-1.5 rounded-full bg-[#FAF8F5]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 max-h-[50vh] overflow-y-auto">
              {locations.map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => {
                    setSelectedLocation(loc);
                    setShowLocationSheet(false);
                  }}
                  className={`w-full text-left px-4 py-3 rounded-2xl text-sm font-medium flex items-center justify-between ${
                    selectedLocation === loc
                      ? "bg-[#1A1A1A] text-white"
                      : "bg-[#FAF8F5] text-[#1A1A1A]"
                  }`}
                >
                  <span>{loc}</span>
                  {selectedLocation === loc && (
                    <span className="w-2 h-2 rounded-full bg-[#D4AF37]" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Filter Bottom Sheet */}
      {showFilterSheet && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end"
          onClick={() => setShowFilterSheet(false)}
        >
          <div
            className="w-full bg-white rounded-t-[28px] p-5 pb-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-[17px] font-bold text-[#1A1A1A]">Filter &amp; sort</h3>
              <button
                type="button"
                onClick={() => setShowFilterSheet(false)}
                aria-label="Close filters"
                className="p-1.5 rounded-full bg-[#FAF8F5]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mb-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#7A746A] mb-2">
                Sort by
              </p>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: "recommended", label: "Recommended" },
                  { id: "rating", label: "Top rated" },
                  { id: "price_asc", label: "Price: Low–High" },
                  { id: "price_desc", label: "Price: High–Low" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSortBy(opt.id)}
                    className={`py-2.5 px-3 rounded-xl text-xs font-semibold border ${
                      sortBy === opt.id
                        ? "bg-[#1A1A1A] text-white border-[#1A1A1A]"
                        : "bg-[#FAF8F5] text-[#1A1A1A] border-[#ECE6DA]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mb-6">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#7A746A] mb-2">
                Minimum guests
              </p>
              <div className="flex items-center justify-between bg-[#FAF8F5] border border-[#ECE6DA] rounded-2xl px-4 py-3">
                <span className="text-sm font-medium text-[#1A1A1A]">
                  {minGuests === 0 ? "Any" : `${minGuests}+ guests`}
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setMinGuests((g) => Math.max(0, g - 2))}
                    className="w-8 h-8 rounded-full bg-white border border-[#ECE6DA] text-lg leading-none flex items-center justify-center"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    onClick={() => setMinGuests((g) => Math.min(20, g + 2))}
                    className="w-8 h-8 rounded-full bg-[#B88A1E] text-white text-lg leading-none flex items-center justify-center"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setMinGuests(0);
                  setSortBy("recommended");
                  setSelectedLocation("All locations");
                  setActiveCategory("all");
                  setShowSavedOnly(false);
                }}
                className="flex-1 py-3 rounded-full border border-[#ECE6DA] text-sm font-semibold text-[#1A1A1A]"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setShowFilterSheet(false)}
                className="flex-[1.6] py-3 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#A67C16] text-white text-sm font-semibold shadow-sm"
              >
                Show {filteredVillas.length} stay{filteredVillas.length === 1 ? "" : "s"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Rounded-Full Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-4 left-4 right-4 z-40 rounded-full bg-[#1A1A1A] px-2 py-2 shadow-[0_14px_34px_rgba(0,0,0,0.28)] flex items-center justify-between"
      >
        <button
          type="button"
          onClick={() => setShowSavedOnly(false)}
          className={`flex items-center gap-1.5 rounded-full px-4 py-2.5 text-[13px] font-semibold transition-all ${
            !showSavedOnly
              ? "bg-white text-[#1A1A1A]"
              : "text-white/75 px-3.5"
          }`}
        >
          <Compass className={`w-[18px] h-[18px] ${!showSavedOnly ? "text-[#B88A1E]" : ""}`} />
          {!showSavedOnly && <span>Explore</span>}
        </button>

        <button
          type="button"
          aria-label="Saved villas"
          onClick={() => setShowSavedOnly(true)}
          className={`flex items-center gap-1.5 rounded-full py-2.5 text-[13px] font-semibold transition-all ${
            showSavedOnly
              ? "bg-white text-[#1A1A1A] px-4"
              : "text-white/75 px-4"
          }`}
        >
          <Heart className={`w-[18px] h-[18px] ${showSavedOnly ? "fill-[#B88A1E] text-[#B88A1E]" : ""}`} />
          {showSavedOnly && <span>Saved</span>}
        </button>

        <button
          type="button"
          aria-label="My bookings"
          onClick={() => navigate("/my-bookings")}
          className="px-4 py-2.5 rounded-full text-white/75 hover:text-white transition-colors"
        >
          <CalendarDays className="w-[18px] h-[18px]" />
        </button>

        <button
          type="button"
          aria-label={isAuthenticated ? "Account" : "Sign in"}
          onClick={() => navigate(isAuthenticated ? "/my-bookings" : "/sign-in")}
          className="px-4 py-2.5 rounded-full text-white/75 hover:text-white transition-colors"
        >
          <User className="w-[18px] h-[18px]" />
        </button>
      </nav>
    </div>
  );
}
