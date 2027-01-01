import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  Bookmark,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Compass,
  Heart,
  Flame,
  MapPin,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Search,
  Share2,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Star,
  Tag,
  User,
  X,
} from "lucide-react";
import { API_BASE_URL } from "../config/api";
import { toast } from "../utils/toast";
import { useAuth } from "../context/AuthContext";
import { useServerRecovery } from "../context/ServerStatusContext";
import { fetchVillasCached, friendlyErrorMessage, getCachedVillas, api } from "../utils/apiClient";
import { fetchAllActiveOffers, getCachedActiveOffers, lowestOfferAmountForDate } from "../utils/offersApi";
import { villaCoverImage, getAccurateVillaPrice } from "../utils/villaImageUtils";
import MobileBottomNav from "./MobileBottomNav";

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

  const initialVillas = useMemo(() => getCachedVillas(), []);
  const initialOffers = useMemo(() => getCachedActiveOffers(), []);
  const [villas, setVillas] = useState(() => initialVillas || []);
  const [offers, setOffers] = useState(() => initialOffers || []);
  const [loading, setLoading] = useState(() => !initialVillas || initialVillas.length === 0);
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
  const [galleryFilter, setGalleryFilter] = useState("all");
  const [lightboxItem, setLightboxItem] = useState(null);
  const [activeReel, setActiveReel] = useState(null);
  const [activeReelIndex, setActiveReelIndex] = useState(0);
  const [reelFullscreen, setReelFullscreen] = useState(false);
  const [reelMuted, setReelMuted] = useState(false);
  const [reelPaused, setReelPaused] = useState(false);
  const [reelProgress, setReelProgress] = useState(0);
  const [reelTime, setReelTime] = useState({ current: 0, duration: 0 });
  const [reelScrubbing, setReelScrubbing] = useState(false);
  const reelScrollerRef = useRef(null);
  const reelVideoRefs = useRef([]);
  const reelBarRef = useRef(null);
  const reqSeqRef = useRef(0);

  // Snap horizontal reel scroller to the selected video on open or fullscreen toggle
  useEffect(() => {
    if (!activeReel || !reelScrollerRef.current) return;
    const scroller = reelScrollerRef.current;
    const slide = scroller.children?.[activeReelIndex];
    if (slide) {
      const targetLeft = slide.offsetLeft - (scroller.clientWidth - slide.offsetWidth) / 2;
      scroller.scrollTo({ left: Math.max(0, targetLeft), behavior: "auto" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(activeReel), reelFullscreen]);

  // Play only the active reel video and pause all off-screen slides so audio never overlaps
  useEffect(() => {
    setReelPaused(false);
    setReelProgress(0);
    setReelTime({ current: 0, duration: 0 });
    if (!activeReel) {
      reelVideoRefs.current.forEach((v) => {
        if (v) v.pause();
      });
      return;
    }
    reelVideoRefs.current.forEach((v, idx) => {
      if (!v) return;
      if (idx === activeReelIndex) {
        v.muted = reelMuted;
        v.play().catch(() => {});
      } else {
        v.pause();
        v.muted = true;
      }
    });
  }, [activeReel, activeReelIndex]);

  useEffect(() => {
    const activeEl = reelVideoRefs.current[activeReelIndex];
    if (activeEl) {
      activeEl.muted = reelMuted;
    }
  }, [reelMuted, activeReelIndex]);

  // Smooth 60fps golden progress bar tracking for the active reel
  useEffect(() => {
    if (!activeReel || reelPaused || reelScrubbing) return;
    let rafId = 0;
    const tick = () => {
      const v = reelVideoRefs.current[activeReelIndex];
      if (v && Number.isFinite(v.duration) && v.duration > 0) {
        setReelProgress((v.currentTime / v.duration) * 100);
        setReelTime({ current: v.currentTime, duration: v.duration });
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [activeReel, activeReelIndex, reelPaused, reelScrubbing]);

  const toggleActiveReelPlay = () => {
    const v = reelVideoRefs.current[activeReelIndex];
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      setReelPaused(false);
    } else {
      v.pause();
      setReelPaused(true);
    }
  };

  const seekActiveReelByClientX = (clientX) => {
    const bar = reelBarRef.current;
    const v = reelVideoRefs.current[activeReelIndex];
    if (!bar || !v || !Number.isFinite(v.duration) || v.duration <= 0) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(rect.width, 1)));
    v.currentTime = ratio * v.duration;
    setReelProgress(ratio * 100);
    setReelTime({ current: v.currentTime, duration: v.duration });
  };

  const formatReelTime = (secs) => {
    const s = Math.max(0, Math.floor(Number(secs) || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${String(rem).padStart(2, "0")}`;
  };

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
    api("/api/users/favorites")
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
        _discountPct: hasOffer && basePrice > 0 ? Math.round(((basePrice - rawOffer) / basePrice) * 100) : 0,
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

  // Mixed villa photo gallery for 2-row horizontal scrolling (no tall vertical stack)
  const galleryItems = useMemo(() => {
    const perVilla = enrichedVillas.map((v) => {
      const imgs = Array.isArray(v.images) ? v.images.filter(Boolean) : [];
      const fallback = v._cover ? [v._cover] : [];
      const list = imgs.length > 0 ? imgs.slice(0, 6) : fallback;
      return list.map((url, idx) => ({
        key: `${v._normId}-${idx}`,
        url,
        villaId: v._normId,
        villaName: v.name || "Luxury Villa",
        location: v.location || "Chennai",
        villa: v,
      }));
    });
    // Interleave across villas so photos appear mixed as users scroll horizontally
    const mixed = [];
    const maxLen = perVilla.reduce((m, arr) => Math.max(m, arr.length), 0);
    for (let i = 0; i < maxLen; i += 1) {
      for (const arr of perVilla) {
        if (arr[i]) mixed.push(arr[i]);
      }
    }
    return mixed;
  }, [enrichedVillas]);

  const galleryFilterOptions = useMemo(() => {
    const names = Array.from(new Set(enrichedVillas.map((v) => v.name).filter(Boolean)));
    return [{ id: "all", label: "All photos" }, ...names.map((n) => ({ id: n, label: n }))];
  }, [enrichedVillas]);

  const filteredGallery = useMemo(() => {
    if (galleryFilter === "all") return galleryItems;
    return galleryItems.filter((item) => item.villaName === galleryFilter);
  }, [galleryItems, galleryFilter]);

  const activeOfferCount = useMemo(
    () => enrichedVillas.filter((v) => v._hasOffer).length,
    [enrichedVillas]
  );

  // 4 villa tour reel cards mapped to their dedicated walkthrough videos
  const reelItems = useMemo(() => {
    const REEL_SPECS = [
      {
        match: "villa opul",
        videoUrl: "https://midudhdephhmknfbibno.supabase.co/storage/v1/object/public/villa-reels/villa-opul.mp4",
        viewedLabel: "1.4k+ viewed",
      },
      {
        match: "rooftop",
        videoUrl: "https://midudhdephhmknfbibno.supabase.co/storage/v1/object/public/villa-reels/rooftop-villa.mp4",
        viewedLabel: "2.1k+ viewed",
      },
      {
        match: "empire",
        videoUrl: "https://midudhdephhmknfbibno.supabase.co/storage/v1/object/public/villa-reels/empire-villa.mp4",
        viewedLabel: "1.8k+ viewed",
      },
      {
        match: "east coast",
        videoUrl: "https://midudhdephhmknfbibno.supabase.co/storage/v1/object/public/villa-reels/east-coast-villa.mp4",
        viewedLabel: "3.2k+ viewed",
      },
    ];
    if (!enrichedVillas.length) return [];
    const out = [];
    for (let i = 0; i < REEL_SPECS.length; i += 1) {
      const spec = REEL_SPECS[i];
      const v =
        enrichedVillas.find((x) => (x.name || "").toLowerCase().includes(spec.match)) ||
        enrichedVillas[i % enrichedVillas.length];
      out.push({
        key: `reel-${v._normId}-${i}`,
        videoUrl: spec.videoUrl,
        viewedLabel: spec.viewedLabel,
        villa: v,
      });
    }
    return out;
  }, [enrichedVillas]);

  // Event/celebration categories with horizontal scroll cards
  const eventCategories = useMemo(() => {
    return [
      { title: "Wedding Celebrations", image: "/celebrations/wedding.jpg" },
      { title: "Receptions", image: "/celebrations/reception.jpg" },
      { title: "Birthday Events", image: "/celebrations/birthday.jpg" },
      { title: "Friends Meetup", image: "/celebrations/friends.jpg" },
    ];
  }, []);

  const listPropertyImage = eventCategories[0]?.image || enrichedVillas[0]?._cover || "";

  const toggleFavorite = async (e, villa) => {
    e.stopPropagation();
    if (!isAuthenticated || !authToken) {
      toast.info("Please log in to save this villa to your favorites.");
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
      if (isFav) {
        await api(`/api/users/favorites/${encodeURIComponent(id)}`, { method: "DELETE" });
      } else {
        await api("/api/users/favorites", {
          method: "POST",
          body: {
            villaId: id,
            villaName: villa.name,
            villaLocation: villa.location,
            villaPrice: villa._displayPrice || villa.price,
            villaImage: villa._cover,
          },
        });
      }
    } catch (err) {
      setFavIds((prev) => {
        const next = new Set(prev);
        if (isFav) next.add(id);
        else next.delete(id);
        return next;
      });
      toast.error(friendlyErrorMessage(err, "Could not update favorites."));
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
              {selectedLocation === "All locations" ? "Chennai" : selectedLocation}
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
        <h1 className="whitespace-nowrap text-[clamp(17px,6.7vw,26px)] font-bold leading-[1.12] tracking-[-0.03em] text-[#1A1A1A]">
          Find your next luxury escape
        </h1>
      </div>

      {/* Full-Width Pill Search Bar */}
      <div className="px-5 pb-4">
        <label className="relative w-full flex items-center bg-white border border-[#ECE6DA] rounded-full h-[50px] pl-4 pr-3 shadow-[0_2px_10px_rgba(26,26,26,0.03)]">
          <Search className="w-[18px] h-[18px] text-[#8E8678] shrink-0 mr-2.5" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search villas, stays, places"
            className="w-full bg-transparent text-[14px] text-[#1A1A1A] placeholder-[#9B9386] outline-none"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="p-1 text-[#8E8678]"
            >
              <X className="w-4 h-4" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setShowFilterSheet(true)}
            aria-label="Filter and sort villas"
            className="p-1.5 rounded-full bg-[#F5F1E8] text-[#4A4336] hover:bg-[#EDE4CE] transition-colors"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </label>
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

      {/* Section Header (screenshot style) */}
      <div className="px-5 pb-3 flex items-baseline justify-between">
        <h2 className="text-[20px] font-bold tracking-[-0.025em] text-[#1A1A1A]">
          {showSavedOnly ? "Saved stays" : "Curated with care"}
        </h2>
        <button
          type="button"
          onClick={() => navigate("/all-villas")}
          className="text-[12.5px] font-semibold text-[#A67C16]"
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
          {/* Curated with care cards (screenshot design) */}
          <div className="flex gap-4 overflow-x-auto snap-x snap-mandatory px-5 pb-7 no-scrollbar">
            {filteredVillas.map((villa) => {
              const isFav = favIds.has(villa._normId);
              return (
                <div
                  key={villa._normId}
                  className="relative w-[78vw] max-w-[300px] shrink-0 snap-start pb-3"
                >
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => openVilla(villa)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openVilla(villa);
                      }
                    }}
                    className="relative h-[330px] rounded-[28px] overflow-hidden luxor-glass-strong cursor-pointer active:scale-[0.985] transition-transform"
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

                    {/* Frosted glass bottom overlay (District style) */}
                    <div className="absolute inset-x-0 bottom-0 pt-16 pb-7 px-4 bg-gradient-to-t from-black/75 via-black/45 to-transparent text-center text-white">
                      <h3 className="text-[20px] font-bold tracking-[-0.02em] leading-snug line-clamp-1">
                        {villa.name}
                      </h3>
                      <p className="mt-0.5 text-[12px] text-white/85 flex items-center justify-center gap-1.5">
                        <span className="truncate max-w-[160px]">
                          {villa.location || "Chennai"}
                        </span>
                        <span>•</span>
                        {villa._hasOffer && villa._basePrice > 0 ? (
                          <span className="inline-flex items-baseline gap-1">
                            <span className="line-through text-white/60 text-[11px]">
                              {formatINR(villa._basePrice)}
                            </span>
                            <span className="text-green-300 font-semibold">
                              {formatINR(villa._displayPrice)}
                            </span>
                          </span>
                        ) : (
                          <span>{formatINR(villa._displayPrice)}</span>
                        )}
                      </p>
                      {villa._hasOffer ? (
                        <p className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#D4AF37]/25 border border-[#F5DE93]/50 backdrop-blur-md text-[11px] font-semibold text-[#FCF3CF]">
                          <Tag className="w-3 h-3" />
                          {villa._discountPct > 0
                            ? `Flat ${villa._discountPct}% OFF`
                            : "Special Offer"}
                        </p>
                      ) : (
                        <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#F5DE93]">
                          <Star className="w-3 h-3 fill-[#F5DE93] text-[#F5DE93]" />
                          {villa._rating.toFixed(1)} • Verified stay
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Overlapping frosted pill CTA button */}
                  <button
                    type="button"
                    onClick={() => openVilla(villa)}
                    className="absolute bottom-0 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 px-4 py-2 rounded-full luxor-glass-strong text-[12px] font-bold text-[#1A1A1A] shadow-[0_8px_20px_rgba(26,26,26,0.12)] whitespace-nowrap active:scale-95 transition-transform"
                  >
                    <span>View villa</span>
                    <ChevronRight className="w-3.5 h-3.5 text-[#B88A1E]" />
                  </button>
                </div>
              );
            })}
          </div>

        </>
      )}

      {/* Celebrations & Gatherings — horizontal category cards */}
      {!loading && !error && eventCategories.length > 0 && (
        <section className="pt-7 pb-3 relative z-10">
          <div className="px-5 mb-4">
            <h2 className="text-[22px] font-bold leading-[1.15] tracking-[-0.025em] text-[#1A1A1A]">
              Celebrations &amp; Gatherings
            </h2>
          </div>
          <div className="flex gap-3.5 overflow-x-auto snap-x snap-mandatory px-5 pb-3 no-scrollbar">
            {eventCategories.map((item) => (
              <button
                key={item.title}
                type="button"
                onClick={() => navigate("/contact")}
                aria-label={`Enquire about ${item.title}`}
                className="w-[72vw] max-w-[275px] shrink-0 snap-start text-left rounded-[28px] bg-white border border-[#F0ECE4] p-2.5 shadow-[0_10px_28px_rgba(26,26,26,0.08)] active:scale-[0.98] transition-transform"
              >
                <div className="relative h-[190px] rounded-[22px] overflow-hidden bg-[#ECE6DA]">
                  <img
                    src={item.image}
                    alt={item.title}
                    loading="lazy"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      if (e.currentTarget.dataset.fbk) return;
                      e.currentTarget.dataset.fbk = "1";
                      e.currentTarget.src = "/placeholder.svg";
                    }}
                  />
                </div>
                <p className="px-2.5 pt-3.5 pb-2 text-[17px] font-bold tracking-[-0.02em] text-[#1A1A1A]">
                  {item.title}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* District-style Auto-Playing Villa Video Tours Rail (replaces Rent Your Property card) */}
      {!loading && !error && reelItems.length > 0 && (
        <section className="pt-7 pb-4 relative z-10">
          <div className="px-5 pb-3 flex items-center justify-between">
            <div>
              <h2 className="text-[20px] font-bold tracking-[-0.025em] text-[#1A1A1A] inline-flex items-center gap-1">
                <span>Villa tours</span>
                <ChevronRight className="w-5 h-5 text-[#B88A1E]" />
              </h2>
              <p className="text-[12.5px] text-[#7A746A] mt-0.5">
                Quick walkthroughs, private pools &amp; interiors
              </p>
            </div>
          </div>

          <div className="flex gap-3.5 overflow-x-auto snap-x snap-mandatory px-5 pb-2 no-scrollbar">
            {reelItems.map((item, reelIdx) => {
              const v = item.villa;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setReelMuted(false);
                    setReelFullscreen(false);
                    setActiveReelIndex(reelIdx);
                    setActiveReel(item);
                  }}
                  className="relative w-[58vw] max-w-[230px] h-[310px] rounded-[24px] overflow-hidden shrink-0 snap-start bg-[#1A1A1A] border border-white/40 shadow-[0_12px_28px_rgba(26,26,26,0.16)] text-left active:scale-[0.98] transition-transform"
                >
                  <video
                    src={item.videoUrl}
                    poster={v._cover || "/placeholder.svg"}
                    autoPlay
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                  />
                  {/* Subtle top-right District-style trending badge */}
                  <span className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/45 backdrop-blur-md border border-white/25 flex items-center justify-center">
                    <Flame className="w-4 h-4 text-[#F5DE93]" />
                  </span>
                  {/* Bottom scrim + details */}
                  <div className="absolute inset-x-0 bottom-0 pt-16 pb-3.5 px-3.5 bg-gradient-to-t from-black/85 via-black/45 to-transparent text-white">
                    <p className="text-[15px] font-bold leading-tight truncate">
                      {v.name || "Luxury Villa"}
                    </p>
                    <p className="text-[11px] text-white/80 truncate mt-0.5">
                      {v.location || "Chennai"} · {formatINR(v._displayPrice)}
                    </p>
                    <p className="text-[11px] font-semibold text-[#F5DE93] mt-1">
                      {item.viewedLabel}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Gallery Lightbox Modal */}
      {lightboxItem && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4"
          onClick={() => setLightboxItem(null)}
        >
          <button
            type="button"
            aria-label="Close photo"
            onClick={() => setLightboxItem(null)}
            className="absolute top-5 right-5 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxItem.url}
            alt={lightboxItem.villaName}
            className="max-h-[72vh] w-full object-contain rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          />
          <div className="mt-4 flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
            <div className="text-white text-center">
              <p className="text-sm font-bold">{lightboxItem.villaName}</p>
              <p className="text-xs text-white/70">{lightboxItem.location}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                const v = lightboxItem.villa;
                setLightboxItem(null);
                openVilla(v);
              }}
              className="px-4 py-2 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#A67C16] text-white text-xs font-bold"
            >
              View Villa
            </button>
          </div>
        </div>
      )}

      {/* Location Bottom Drawer (portaled to body so it always anchors cleanly at the bottom) */}
      {showLocationSheet &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="md:hidden fixed inset-0 z-[120] bg-black/45 backdrop-blur-[2px] flex items-end justify-center"
            onClick={() => setShowLocationSheet(false)}
            role="dialog"
            aria-modal="true"
            aria-label="Select location"
          >
            <div
              className="w-full max-w-md bg-[#FAF8F5] rounded-t-[28px] p-5 pt-2.5 pb-8 shadow-[0_-16px_48px_rgba(0,0,0,0.2)] border-t border-white/80 animate-sheet-up"
              style={{ fontFamily: "'Outfit', sans-serif" }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 rounded-full bg-[#D8D0C0] mx-auto mb-3.5" />
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-[17px] font-bold text-[#1A1A1A]">Select location</h3>
                <button
                  type="button"
                  onClick={() => setShowLocationSheet(false)}
                  aria-label="Close location sheet"
                  className="w-8 h-8 rounded-full bg-white border border-[#EDE6D8] flex items-center justify-center"
                >
                  <X className="w-4 h-4 text-[#1A1A1A]" />
                </button>
              </div>
              <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-0.5">
                {locations.map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => {
                      setSelectedLocation(loc);
                      setShowLocationSheet(false);
                    }}
                    className={`w-full text-left px-4 py-3.5 rounded-2xl text-[14px] font-semibold flex items-center justify-between transition-all ${
                      selectedLocation === loc
                        ? "bg-[#1A1A1A] text-white shadow-sm"
                        : "bg-white border border-[#EDE6D8] text-[#1A1A1A]"
                    }`}
                  >
                    <span className="truncate">{loc}</span>
                    {selectedLocation === loc && (
                      <span className="w-2.5 h-2.5 rounded-full bg-[#D4AF37] shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Video-Only Villa Tour Viewer: Horizontal swipe (Instagram Reels style) in both equal-gap popup & fullscreen */}
      {activeReel &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className={`md:hidden fixed inset-0 z-[130] flex items-center justify-center transition-colors duration-200 ${
              reelFullscreen ? "bg-black" : "bg-black/75 backdrop-blur-sm"
            }`}
            role="dialog"
            aria-modal="true"
            aria-label={activeReel.villa?.name || "Villa video tour"}
            onClick={(e) => {
              if (!reelFullscreen && e.target === e.currentTarget) {
                setActiveReel(null);
                setReelFullscreen(false);
              }
            }}
          >
            {/* Horizontal snap carousel */}
            <div
              ref={reelScrollerRef}
              onScroll={(e) => {
                const scroller = e.currentTarget;
                const center = scroller.scrollLeft + scroller.clientWidth / 2;
                let closestIdx = activeReelIndex;
                let minDist = Infinity;
                for (let i = 0; i < scroller.children.length; i++) {
                  const child = scroller.children[i];
                  const childCenter = child.offsetLeft + child.offsetWidth / 2;
                  const dist = Math.abs(childCenter - center);
                  if (dist < minDist) {
                    minDist = dist;
                    closestIdx = i;
                  }
                }
                if (closestIdx !== activeReelIndex && reelItems[closestIdx]) {
                  setActiveReelIndex(closestIdx);
                  setActiveReel(reelItems[closestIdx]);
                }
              }}
              onClick={(e) => {
                if (!reelFullscreen && e.target === e.currentTarget) {
                  setActiveReel(null);
                  setReelFullscreen(false);
                }
              }}
              className={`w-full h-full flex items-center overflow-x-auto snap-x snap-mandatory no-scrollbar ${
                reelFullscreen ? "gap-0 px-0" : "gap-3 px-5"
              }`}
            >
              {reelItems.map((item, idx) => {
                const isActive = idx === activeReelIndex;
                return (
                  <div
                    key={item.id || `modal-reel-${idx}`}
                    onClick={() => {
                      if (!isActive && reelScrollerRef.current) {
                        const slide = reelScrollerRef.current.children?.[idx];
                        if (slide) {
                          const targetLeft =
                            slide.offsetLeft -
                            (reelScrollerRef.current.clientWidth - slide.offsetWidth) / 2;
                          reelScrollerRef.current.scrollTo({
                            left: Math.max(0, targetLeft),
                            behavior: "smooth",
                          });
                        }
                      } else if (isActive) {
                        toggleActiveReelPlay();
                      }
                    }}
                    className={`relative shrink-0 snap-center snap-always bg-black overflow-hidden transition-all duration-300 ease-out ${
                      reelFullscreen
                        ? "w-screen h-[100dvh] rounded-none"
                        : `w-[calc(100vw-40px)] max-w-[400px] h-[calc(100dvh-40px)] rounded-[24px] shadow-[0_24px_64px_rgba(0,0,0,0.5)] border border-white/25 ${
                            isActive ? "scale-100 opacity-100" : "scale-[0.92] opacity-70"
                          }`
                    }`}
                  >
                    <video
                      ref={(el) => {
                        reelVideoRefs.current[idx] = el;
                      }}
                      src={item.videoUrl}
                      autoPlay={isActive}
                      loop
                      playsInline
                      preload={Math.abs(idx - activeReelIndex) <= 1 ? "auto" : "none"}
                      muted={!isActive || reelMuted}
                      poster={item.villa?._cover || undefined}
                      className="w-full h-full object-cover"
                    />
                    {isActive && reelPaused && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20">
                        <div className="w-16 h-16 rounded-full bg-black/60 border border-[#F5DE93]/50 flex items-center justify-center shadow-xl">
                          <Play className="w-7 h-7 text-[#F5DE93] fill-[#F5DE93] ml-1" />
                        </div>
                      </div>
                    )}
                    {isActive && (
                      <div
                        className="absolute inset-x-0 bottom-0 z-20 px-4 pb-3 pt-6 bg-gradient-to-t from-black/75 via-black/30 to-transparent"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-between text-[11px] font-semibold text-white/90 mb-1.5 pr-12">
                          <span className="truncate">{item.villa?.name || "Villa tour"}</span>
                          <span className="tabular-nums text-[#F5DE93] shrink-0 ml-2">
                            {formatReelTime(reelTime.current)} / {formatReelTime(reelTime.duration)}
                          </span>
                        </div>
                        <div
                          ref={reelBarRef}
                          role="slider"
                          aria-label="Seek video"
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={Math.round(reelProgress)}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            e.currentTarget.setPointerCapture?.(e.pointerId);
                            setReelScrubbing(true);
                            seekActiveReelByClientX(e.clientX);
                          }}
                          onPointerMove={(e) => {
                            if (!reelScrubbing) return;
                            e.stopPropagation();
                            seekActiveReelByClientX(e.clientX);
                          }}
                          onPointerUp={(e) => {
                            if (!reelScrubbing) return;
                            e.stopPropagation();
                            seekActiveReelByClientX(e.clientX);
                            setReelScrubbing(false);
                          }}
                          onPointerCancel={() => setReelScrubbing(false)}
                          className="relative py-2 cursor-pointer touch-none"
                        >
                          <div className={`w-full rounded-full bg-white/25 overflow-hidden transition-all ${reelScrubbing ? "h-2" : "h-1"}`}>
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] via-[#F5DE93] to-[#D4AF37]"
                              style={{ width: `${Math.min(100, Math.max(0, reelProgress))}%` }}
                            />
                          </div>
                          <div
                            className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full bg-[#F5DE93] shadow-[0_0_8px_rgba(212,175,55,0.8)] transition-transform ${
                              reelScrubbing ? "w-3.5 h-3.5 scale-110" : "w-2.5 h-2.5"
                            }`}
                            style={{ left: `${Math.min(100, Math.max(0, reelProgress))}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Top-left Close button */}
            <button
              type="button"
              aria-label="Close video tour"
              onClick={() => {
                setActiveReel(null);
                setReelFullscreen(false);
              }}
              className={`fixed z-[131] w-10 h-10 rounded-full bg-black/50 backdrop-blur-md border border-white/25 text-white flex items-center justify-center active:scale-95 transition-all ${
                reelFullscreen ? "top-4 left-4" : "top-8 left-8"
              }`}
            >
              <X className="w-5 h-5" />
            </button>

            {/* Top-right Fullscreen toggle button */}
            <button
              type="button"
              aria-label={reelFullscreen ? "Exit full screen" : "Enter full screen"}
              onClick={() => setReelFullscreen((f) => !f)}
              className={`fixed z-[131] w-10 h-10 rounded-full bg-black/50 backdrop-blur-md border border-white/25 text-white flex items-center justify-center active:scale-95 transition-all ${
                reelFullscreen ? "top-4 right-4" : "top-8 right-8"
              }`}
            >
              {reelFullscreen ? (
                <Minimize2 className="w-5 h-5" />
              ) : (
                <Maximize2 className="w-5 h-5" />
              )}
            </button>

            {/* Bottom-right Mute/Unmute toggle button */}
            <button
              type="button"
              aria-label={reelMuted ? "Unmute video" : "Mute video"}
              onClick={() => {
                setReelMuted((prev) => {
                  const next = !prev;
                  const activeEl = reelVideoRefs.current[activeReelIndex];
                  if (activeEl) {
                    activeEl.muted = next;
                  }
                  return next;
                });
              }}
              className={`fixed z-[131] w-10 h-10 rounded-full bg-black/50 backdrop-blur-md border border-white/25 text-white flex items-center justify-center active:scale-95 transition-all ${
                reelFullscreen ? "bottom-16 right-4" : "bottom-16 right-8"
              }`}
            >
              {reelMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>
          </div>,
          document.body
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

      {/* Shared Floating Bottom Navigation Bar */}
      <MobileBottomNav activeTab="home" />
    </div>
  );
}
