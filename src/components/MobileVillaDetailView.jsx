import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  BedDouble,
  CheckCircle2,
  Clock,
  Heart,
  MapPin,
  Maximize2,
  Phone,
  Share2,
  Star,
  Users,
  X,
} from "lucide-react";
import { API_BASE_URL } from "../config/api";
import { useAuth } from "../context/AuthContext";
import { friendlyErrorMessage } from "../utils/apiClient";
import { fetchAllActiveOffers, lowestOfferAmountForDate } from "../utils/offersApi";
import { fetchVillaAmenities } from "../utils/amenitiesApi";
import { toast } from "../utils/toast";
import { getAccurateVillaPrice } from "../utils/villaImageUtils";
import { formatTime12h } from "../utils/time";

const todayIST = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

const formatINR = (amount) => {
  const num = Number(amount) || 0;
  return num > 0 ? `₹${num.toLocaleString("en-IN")}` : "Price on request";
};

/**
 * Full-data mobile-only Villa Details view (md:hidden) in Luxor's golden theme
 * (#FAF8F5, #1A1A1A, #D4AF37 / #A67C16).
 */
export default function MobileVillaDetailView({
  villa,
  isSaved = false,
  offerPriceProp,
  onToggleSave,
  onShare,
  onBookNow,
}) {
  const navigate = useNavigate();
  const { isAuthenticated, authToken, logout } = useAuth();
  const isLoggedIn = Boolean(isAuthenticated && (authToken || localStorage.getItem("authToken")));
  const [activeSlide, setActiveSlide] = useState(0);
  const [reviews, setReviews] = useState([]);
  const [reviewsTotal, setReviewsTotal] = useState(0);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState("");
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [reviewSuccess, setReviewSuccess] = useState("");
  const [villaInfo, setVillaInfo] = useState(null);
  const [localOfferPrice, setLocalOfferPrice] = useState(0);
  const [showFullDesc, setShowFullDesc] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState(null);

  const heroScrollRef = useRef(null);

  const images = useMemo(() => {
    if (Array.isArray(villa?.images) && villa.images.length > 0) {
      return villa.images.filter(Boolean);
    }
    return villa?.mainImage ? [villa.mainImage] : [];
  }, [villa?.images, villa?.mainImage]);

  const villaId = villa?.id || villa?._id;
  const pricing = getAccurateVillaPrice(villa || {});
  const basePrice = Number(pricing?.weekday || villa?.weekdayPrice || villa?.price || 0);
  const effectiveOfferPrice =
    offerPriceProp !== undefined ? Number(offerPriceProp) || 0 : localOfferPrice;
  const hasOffer = effectiveOfferPrice > 0 && (basePrice <= 0 || effectiveOfferPrice < basePrice);
  const displayPrice = hasOffer ? effectiveOfferPrice : basePrice;

  // Reset slide & scroll positions when villa changes
  useEffect(() => {
    setActiveSlide(0);
    setShowFullDesc(false);
    if (heroScrollRef.current) {
      heroScrollRef.current.scrollLeft = 0;
    }
  }, [villaId]);

  // Fetch Villa Info from backend
  useEffect(() => {
    if (!villaId) return;
    let cancelled = false;
    fetch(`${API_BASE_URL}/api/villa-info/villa/${encodeURIComponent(villaId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setVillaInfo(data.villaInfo || data.data || null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [villaId]);

  // Only fetch offers if parent VillaDetails did not pass offerPriceProp
  useEffect(() => {
    if (offerPriceProp !== undefined || !villa?.name) return;
    let cancelled = false;
    fetchAllActiveOffers()
      .then((res) => {
        if (cancelled) return;
        const today = todayIST();
        const amt = lowestOfferAmountForDate(res?.offers || [], villa.name, today);
        setLocalOfferPrice(amt > 0 ? amt : 0);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [offerPriceProp, villa?.name]);

  // Fetch paginated reviews (top 20 first)
  const [reviewsFailed, setReviewsFailed] = useState(false);
  const [fetchedAmenities, setFetchedAmenities] = useState([]);

  useEffect(() => {
    setFetchedAmenities([]);
    if (!villa?.name) return;
    let cancelled = false;
    fetchVillaAmenities(villa.name)
      .then((res) => {
        if (cancelled) return;
        const list = res?.amenities || res?.data?.amenities || (Array.isArray(res) ? res : []);
        if (Array.isArray(list) && list.length > 0) {
          setFetchedAmenities(list);
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [villa?.name]);

  const loadReviews = useCallback(() => {
    if (!villaId) return;
    setReviewsFailed(false);
    fetch(`${API_BASE_URL}/api/reviews?villaId=${encodeURIComponent(villaId)}`)
      .then((res) => {
        if (!res.ok) throw new Error("Failed to fetch reviews");
        return res.json();
      })
      .then((data) => {
        if (!data) return;
        const list = Array.isArray(data.reviews) ? data.reviews : data.data || [];
        const total = Number(data.pagination?.total ?? list.length) || 0;
        setReviews(list);
        setReviewsTotal(total);
        setReviewsFailed(false);
      })
      .catch(() => {
        setReviewsFailed(true);
      });
  }, [villaId]);

  useEffect(() => {
    setReviews([]);
    setReviewsTotal(0);
    loadReviews();
  }, [loadReviews]);

  const ratingBreakdown = useMemo(
    () =>
      [5, 4, 3, 2, 1].map((star) => ({
        star,
        count: reviews.filter((r) => Number(r.rating) === star).length,
      })),
    [reviews]
  );
  const maxRatingCount = Math.max(1, ...ratingBreakdown.map((b) => b.count));
  const topReviews = useMemo(() => reviews.slice(0, 5), [reviews]);

  const submitReview = async (e) => {
    e.preventDefault();
    setReviewError("");
    setReviewSuccess("");
    const token = authToken || localStorage.getItem("authToken");
    if (!token) {
      navigate("/sign-in", { state: { from: window.location.pathname } });
      return;
    }
    if (!reviewText.trim()) {
      setReviewError("Please write a few words about your stay.");
      return;
    }
    setReviewSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/reviews`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ villaId, rating: reviewRating, comment: reviewText.trim() }),
      });
      if (res.status === 401) {
        logout?.();
        navigate("/sign-in", { state: { from: window.location.pathname } });
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        throw new Error(data.error || "Could not submit your review. Please try again.");
      }
      setReviewText("");
      setReviewRating(5);
      setReviewSuccess("Thank you! Your review has been published.");
      loadReviews();
    } catch (err) {
      setReviewError(friendlyErrorMessage(err, "Could not submit your review. Please try again."));
    } finally {
      setReviewSubmitting(false);
    }
  };

  // Sync hero carousel horizontal scroll with 1/N badge
  const handleHeroScroll = useCallback(() => {
    const el = heroScrollRef.current;
    if (!el || !el.clientWidth) return;
    const nextIdx = Math.round(el.scrollLeft / el.clientWidth);
    const clamped = Math.max(0, Math.min(images.length - 1, nextIdx));
    if (clamped !== activeSlide) {
      setActiveSlide(clamped);
    }
  }, [images.length, activeSlide]);

  const scrollToSlide = useCallback((idx) => {
    setActiveSlide(idx);
    const el = heroScrollRef.current;
    if (el && el.clientWidth) {
      el.scrollTo({ left: idx * el.clientWidth, behavior: "smooth" });
    }
  }, []);

  // Backend data fields (Go VillaInfo serializes checkIn / checkOut)
  const rawInfoDesc = String(villaInfo?.description || "").trim();
  const safeInfoDesc = /^seeded villa info for\b/i.test(rawInfoDesc) ? "" : rawInfoDesc;
  const fullDescription =
    safeInfoDesc ||
    String(villa?.longDescription || "").trim() ||
    String(villa?.description || "").trim() ||
    "Experience a serene private villa stay with spacious interiors, curated hospitality, and relaxing outdoor spaces crafted for unforgettable family getaways.";

  const effectiveAddress =
    String(villaInfo?.address || "").trim() ||
    String(villa?.location || "").trim() ||
    "ECR, Chennai";

  const checkInLabel =
    formatTime12h(villaInfo?.checkIn || villaInfo?.checkInTime || villa?.checkInTime || "14:00") ||
    "2:00 PM";
  const checkOutLabel =
    formatTime12h(
      villaInfo?.checkOut || villaInfo?.checkOutTime || villa?.checkOutTime || "12:00"
    ) || "12:00 PM";

  const amenities = useMemo(() => {
    const raw = fetchedAmenities.length > 0 ? fetchedAmenities : villa?.amenities;
    if (Array.isArray(raw)) {
      return raw
        .map((a) => (typeof a === "string" ? a : a?.name || a?.label || ""))
        .map((s) => s.trim())
        .filter(Boolean);
    }
    return [];
  }, [villa?.amenities, fetchedAmenities]);

  const handleShareClick = () => {
    if (onShare) {
      onShare();
      return;
    }
    const shareUrl = window.location.href;
    if (navigator.share) {
      navigator.share({ title: villa?.name || "Luxor Villa", url: shareUrl }).catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(shareUrl)
        .then(() => toast.success("Villa link copied to clipboard!"))
        .catch(() => {});
    }
  };

  const avgRating =
    Number(villa?.rating) ||
    (reviews.length > 0
      ? reviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) / reviews.length
      : 0);

  const isOpal = String(villa?.name || "").trim().toLowerCase() === "opal villa";

  return (
    <div
      className="md:hidden min-h-screen bg-[#FAF8F5] text-[#1A1A1A] pb-28 overflow-x-hidden"
      style={{ fontFamily: "'Outfit', sans-serif" }}
    >
      {/* Horizontally Swipeable Hero Photo Carousel with Rounded Bottom + Floating Controls */}
      <div className="relative w-full h-[360px] rounded-b-[32px] overflow-hidden bg-[#1A1A1A] shadow-[0_12px_28px_rgba(26,26,26,0.14)]">
        {images.length > 0 ? (
          <div
            ref={heroScrollRef}
            onScroll={handleHeroScroll}
            className="flex w-full h-full overflow-x-auto snap-x snap-mandatory no-scrollbar scroll-smooth"
            style={{ WebkitOverflowScrolling: "touch" }}
          >
            {images.map((src, idx) => (
              <div
                key={`${src}-slide-${idx}`}
                className="w-full h-full shrink-0 snap-center snap-always relative"
              >
                <img
                  src={src}
                  alt={`${villa?.name || "Luxury Villa"} photo ${idx + 1}`}
                  loading={idx === 0 ? "eager" : "lazy"}
                  role="button"
                  tabIndex={0}
                  onClick={() => setLightboxSrc(src)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setLightboxSrc(src);
                    }
                  }}
                  className="w-full h-full object-cover cursor-pointer"
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#D4AF37]/40 to-[#1A1A1A]" />
        )}

        {/* Top Floating Buttons */}
        <div className="absolute top-4 left-4 right-4 flex items-center justify-between z-10 pointer-events-none">
          <button
            type="button"
            aria-label="Go back"
            onClick={() => navigate(-1)}
            className="pointer-events-auto w-10 h-10 rounded-full bg-white/95 backdrop-blur-md shadow-md flex items-center justify-center active:scale-95 transition-transform"
          >
            <ArrowLeft className="w-5 h-5 text-[#1A1A1A]" />
          </button>

          <div className="flex items-center gap-2.5 pointer-events-auto">
            <button
              type="button"
              aria-label="Share villa"
              onClick={handleShareClick}
              className="w-10 h-10 rounded-full bg-white/95 backdrop-blur-md shadow-md flex items-center justify-center active:scale-95 transition-transform"
            >
              <Share2 className="w-[18px] h-[18px] text-[#1A1A1A]" />
            </button>
          </div>
        </div>

        {/* Dynamic Image Counter Pill */}
        {images.length > 1 && (
          <div className="pointer-events-none absolute bottom-4 right-4 px-3 py-1 rounded-full bg-black/55 backdrop-blur-md text-white text-[11px] font-semibold">
            {activeSlide + 1} / {images.length}
          </div>
        )}
      </div>

      {/* Title + Price Header Row */}
      <div className="px-5 pt-5">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-[24px] font-bold leading-tight tracking-[-0.02em] text-[#1A1A1A] min-w-0">
            {villa?.name || "Luxury Villa"}
          </h1>
          <div className="text-right shrink-0">
            {hasOffer && basePrice > 0 && (
              <span className="block text-[11px] text-[#7A746A] line-through leading-tight">
                {formatINR(basePrice)}
              </span>
            )}
            <span className="text-[20px] font-bold text-[#9F7514] leading-tight">
              {formatINR(displayPrice)}
            </span>
            {displayPrice > 0 && (
              <span className="block text-[10px] text-[#7A746A] leading-tight">per night</span>
            )}
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[#5C5548]">
          <span className="inline-flex items-center gap-1 min-w-0">
            <MapPin className="w-3.5 h-3.5 text-[#B88A1E] shrink-0" />
            <span className="truncate max-w-[210px]">{effectiveAddress}</span>
          </span>
          <span className="text-[#C8C0B2]">•</span>
          <span className="inline-flex items-center gap-1 font-semibold text-[#1A1A1A]">
            <Star className="w-3.5 h-3.5 fill-[#D4AF37] text-[#D4AF37]" />
            {avgRating > 0 ? `${avgRating.toFixed(1)}/5` : "New"}
            {reviewsTotal > 0 && (
              <span className="font-normal text-[#7A746A]">({reviewsTotal})</span>
            )}
          </span>
        </div>
      </div>

      {/* 3-Card Stat Grid */}
      <div className="px-5 pt-4">
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-[20px] bg-white border border-[#ECE6DA] p-3 shadow-[0_2px_10px_rgba(26,26,26,0.03)]">
            <BedDouble className="w-4 h-4 text-[#B88A1E] mb-1.5" />
            <p className="text-[10px] text-[#7A746A] font-medium">Rooms</p>
            <p className="text-[13px] font-bold text-[#1A1A1A] mt-0.5">
              {villa?.bedrooms || "—"} Bed{villa?.bathrooms ? ` · ${villa.bathrooms} Bath` : ""}
            </p>
          </div>

          <div className="rounded-[20px] bg-white border border-[#ECE6DA] p-3 shadow-[0_2px_10px_rgba(26,26,26,0.03)]">
            <Users className="w-4 h-4 text-[#B88A1E] mb-1.5" />
            <p className="text-[10px] text-[#7A746A] font-medium">Guests</p>
            <p className="text-[13px] font-bold text-[#1A1A1A] mt-0.5">
              Up to {villa?.guests || villa?.capacity || "—"}
            </p>
          </div>

          <div className="rounded-[20px] bg-white border border-[#ECE6DA] p-3 shadow-[0_2px_10px_rgba(26,26,26,0.03)]">
            <Maximize2 className="w-4 h-4 text-[#B88A1E] mb-1.5" />
            <p className="text-[10px] text-[#7A746A] font-medium">
              {villa?.area ? "Area" : "Check-in"}
            </p>
            <p className="text-[13px] font-bold text-[#1A1A1A] mt-0.5 truncate">
              {villa?.area ? `${villa.area} sq.ft` : checkInLabel}
            </p>
          </div>
        </div>
      </div>

      {/* Preview Thumbnail Strip (synced with hero swipe carousel) */}
      {images.length > 1 && (
        <div className="pt-5">
          <h2 className="px-5 text-[18px] font-bold tracking-[-0.015em] text-[#1A1A1A] mb-2.5">
            Preview
          </h2>
          <div className="flex gap-2.5 overflow-x-auto px-5 pb-1 no-scrollbar">
            {images.slice(0, 30).map((src, idx) => (
              <button
                key={`${src}-thumb-${idx}`}
                type="button"
                aria-label={`View photo ${idx + 1}`}
                onClick={() => scrollToSlide(idx)}
                className={`w-[78px] h-[64px] rounded-[16px] overflow-hidden shrink-0 border-2 transition-all ${
                  idx === activeSlide
                    ? "border-[#B88A1E] scale-[1.03]"
                    : "border-transparent opacity-85"
                }`}
              >
                <img
                  src={src}
                  alt=""
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Descriptions (sourced from real backend villaInfo / villa fields) */}
      <div className="px-5 pt-5">
        <h2 className="text-[18px] font-bold tracking-[-0.015em] text-[#1A1A1A] mb-2">
          Descriptions
        </h2>
        <p
          className={`text-[14px] leading-relaxed text-[#5C5548] whitespace-pre-line ${
            showFullDesc ? "" : "line-clamp-4"
          }`}
        >
          {fullDescription}
        </p>
        {fullDescription.length > 180 && (
          <button
            type="button"
            onClick={() => setShowFullDesc((s) => !s)}
            className="mt-1.5 text-[13px] font-semibold text-[#9F7514]"
          >
            {showFullDesc ? "Show less" : "Read more"}
          </button>
        )}

        {/* Opal Villa Tier Pricing (Opal-only hardcoded tiers) */}
        {isOpal && (
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="px-3 py-1.5 rounded-full bg-white border border-[#EDE4CE] text-[11px] font-semibold text-[#1A1A1A]">
              Mon–Thu: ₹40,000
            </span>
            <span className="px-3 py-1.5 rounded-full bg-white border border-[#EDE4CE] text-[11px] font-semibold text-[#1A1A1A]">
              Fri &amp; Sun: ₹45,000
            </span>
            <span className="px-3 py-1.5 rounded-full bg-[#FFF9E8] border border-[#E5C76B] text-[11px] font-semibold text-[#9F7514]">
              Sat: ₹65,000
            </span>
          </div>
        )}
      </div>

      {/* Amenities */}
      {amenities.length > 0 && (
        <div className="px-5 pt-6">
          <h2 className="text-[18px] font-bold tracking-[-0.015em] text-[#1A1A1A] mb-3">
            Amenities
          </h2>
          <div className="grid grid-cols-2 gap-2.5">
            {amenities.map((label, idx) => (
              <div
                key={`${label}-${idx}`}
                className="flex items-center gap-2 rounded-2xl bg-white border border-[#ECE6DA] px-3 py-2.5"
              >
                <CheckCircle2 className="w-4 h-4 text-[#B88A1E] shrink-0" />
                <span className="text-[12.5px] font-medium text-[#1A1A1A] truncate">
                  {label}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Check-in / Check-out & Location Card */}
      <div className="px-5 pt-6">
        <h2 className="text-[18px] font-bold tracking-[-0.015em] text-[#1A1A1A] mb-3">
          Stay Details
        </h2>
        <div className="rounded-[22px] bg-white border border-[#ECE6DA] p-4 space-y-3 shadow-[0_2px_10px_rgba(26,26,26,0.03)]">
          <div className="flex items-center justify-between text-[13px]">
            <span className="inline-flex items-center gap-2 text-[#5C5548]">
              <Clock className="w-4 h-4 text-[#B88A1E]" />
              Check-in
            </span>
            <span className="font-semibold text-[#1A1A1A]">{checkInLabel}</span>
          </div>
          <div className="flex items-center justify-between text-[13px]">
            <span className="inline-flex items-center gap-2 text-[#5C5548]">
              <Clock className="w-4 h-4 text-[#B88A1E]" />
              Check-out
            </span>
            <span className="font-semibold text-[#1A1A1A]">{checkOutLabel}</span>
          </div>
          <div className="flex items-start justify-between gap-3 text-[13px] pt-2 border-t border-[#F0EAE0]">
            <span className="inline-flex items-center gap-2 text-[#5C5548] shrink-0">
              <MapPin className="w-4 h-4 text-[#B88A1E]" />
              Address
            </span>
            <span className="font-medium text-[#1A1A1A] text-right leading-snug">
              {effectiveAddress}
            </span>
          </div>
        </div>
      </div>

      {/* Reviews: Google-style distribution + top 5 recent reviews + auth-gated Write a Review */}
      <div className="pt-6 px-5 space-y-4">
        <div>
          <h2 className="text-[18px] font-bold tracking-[-0.015em] text-[#1A1A1A]">
            Reviews
          </h2>
          {reviewsTotal > 0 && (
            <p className="text-[13px] text-[#5C5548] mt-1 flex items-center gap-1.5">
              <span className="text-amber-500">★</span>
              <span className="font-semibold text-[#1A1A1A]">
                {avgRating > 0 ? avgRating.toFixed(1) : "5.0"}
              </span>
              <span>· {reviewsTotal} total reviews</span>
            </p>
          )}
        </div>

        {reviewsFailed ? (
          <div className="rounded-[20px] bg-red-50 border border-red-200 px-4 py-4 text-sm text-red-700">
            Could not load reviews right now.
          </div>
        ) : reviews.length === 0 ? (
          <div className="rounded-[20px] bg-white border border-[#ECE6DA] px-4 py-4 text-sm text-[#7A746A]">
            No reviews yet — be the first to share your stay experience.
          </div>
        ) : (
          <>
            <div className="rounded-[20px] bg-white border border-[#ECE6DA] p-4 space-y-2 shadow-[0_2px_10px_rgba(26,26,26,0.03)]">
              {ratingBreakdown.map(({ star, count }) => (
                <div key={star} className="flex items-center gap-2.5">
                  <span className="w-7 shrink-0 text-xs text-[#5C5548] font-medium text-right">{star} ★</span>
                  <div className="flex-1 h-2 rounded-full bg-[#EFEAE0] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-400 transition-all"
                      style={{ width: `${(count / maxRatingCount) * 100}%` }}
                      role="progressbar"
                      aria-label={`${count} reviews with ${star} stars`}
                      aria-valuenow={count}
                      aria-valuemin={0}
                      aria-valuemax={maxRatingCount}
                    />
                  </div>
                  <span className="w-7 shrink-0 text-xs text-[#7A746A] text-right">{count}</span>
                </div>
              ))}
            </div>

            <div className="space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#7A746A]">
                Recent reviews
              </p>
              {topReviews.map((rev, idx) => {
                const name = rev.author || "Guest";
                const dt = rev.createdAt ? new Date(rev.createdAt) : null;
                const dateLabel =
                  dt && !Number.isNaN(dt.getTime())
                    ? dt.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })
                    : null;
                return (
                  <div
                    key={rev.id || idx}
                    className="rounded-[18px] bg-white border border-[#ECE6DA] p-3.5 shadow-[0_2px_8px_rgba(26,26,26,0.02)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap min-w-0">
                        <span className="text-[13px] font-bold text-[#1A1A1A] truncate">{name}</span>
                        <span className="text-amber-500 text-xs" aria-label={`${rev.rating || 5} out of 5 stars`}>
                          {"★".repeat(Math.max(0, Math.min(5, rev.rating || 0)))}
                          {"☆".repeat(Math.max(0, 5 - (rev.rating || 0)))}
                        </span>
                      </div>
                      {dateLabel && (
                        <span className="text-[11px] text-[#7A746A] shrink-0">{dateLabel}</span>
                      )}
                    </div>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#5C5548]">
                      {rev.comment}
                    </p>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {isLoggedIn ? (
          <form
            onSubmit={submitReview}
            className="rounded-[20px] bg-white border border-[#ECE6DA] p-4 space-y-3 shadow-[0_2px_10px_rgba(26,26,26,0.03)]"
          >
            <h3 className="text-[14px] font-bold text-[#1A1A1A]">Write a Review</h3>
            <div className="flex items-center gap-1" role="radiogroup" aria-label="Your rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={reviewRating === n}
                  aria-label={`${n} star${n > 1 ? "s" : ""}`}
                  onClick={() => setReviewRating(n)}
                  className={reviewRating >= n ? "text-amber-500 text-2xl leading-none" : "text-gray-300 text-2xl leading-none"}
                >
                  ★
                </button>
              ))}
            </div>
            <textarea
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              rows={3}
              maxLength={1000}
              placeholder="Share your experience at this villa…"
              aria-label="Your review"
              className="w-full rounded-xl border border-[#E5DEC9] bg-[#FAF8F5] px-3 py-2.5 text-[13px] text-[#1A1A1A] focus:outline-none focus:border-[#D4AF37]"
            />
            {reviewError && <p className="text-xs text-red-600" role="alert">{reviewError}</p>}
            {reviewSuccess && <p className="text-xs text-emerald-700" role="status">{reviewSuccess}</p>}
            <button
              type="submit"
              disabled={reviewSubmitting}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#A67C16] text-white text-[13px] font-bold disabled:opacity-60"
            >
              {reviewSubmitting ? "Submitting…" : "Submit Review"}
            </button>
          </form>
        ) : (
          <div className="rounded-[20px] bg-white border border-[#ECE6DA] p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-[13.5px] font-bold text-[#1A1A1A]">Want to share your experience?</h3>
              <p className="text-[11.5px] text-[#7A746A] mt-0.5">Sign in to write a review.</p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/sign-in", { state: { from: window.location.pathname } })}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#A67C16] text-white text-[12px] font-bold shrink-0"
            >
              Sign in
            </button>
          </div>
        )}
      </div>

      {/* Fullscreen Image Lightbox */}
      {lightboxSrc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Villa photo preview"
          tabIndex={-1}
          onKeyDown={(e) => {
            if (e.key === "Escape") setLightboxSrc(null);
          }}
          className="fixed inset-0 z-[90] bg-black/95 flex items-center justify-center p-4"
          onClick={() => setLightboxSrc(null)}
        >
          <button
            type="button"
            aria-label="Close photo"
            onClick={() => setLightboxSrc(null)}
            className="absolute top-5 right-5 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxSrc}
            alt={villa?.name || "Villa"}
            className="max-h-[82vh] w-full object-contain rounded-2xl"
          />
        </div>
      )}

      {/* Dual Sticky Bottom Action Bar */}
      <div className="fixed bottom-0 inset-x-0 z-50 bg-white/95 backdrop-blur-md border-t border-[#ECE6DA] px-4 py-3 flex items-center gap-3 shadow-[0_-8px_24px_rgba(26,26,26,0.08)]">
        <a
          href="tel:+917904040739"
          className="flex-1 inline-flex items-center justify-center gap-2 py-3.5 rounded-full bg-[#FAF8F5] border border-[#E5DEC9] text-[#1A1A1A] text-[14px] font-bold active:scale-95 transition-transform"
        >
          <Phone className="w-4 h-4 text-[#B88A1E]" />
          <span>Call Us</span>
        </a>

        <button
          type="button"
          onClick={onBookNow}
          className="flex-[1.3] inline-flex items-center justify-center gap-2 py-3.5 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#A67C16] text-white text-[14px] font-bold shadow-[0_6px_16px_rgba(184,138,30,0.35)] active:scale-95 transition-transform"
        >
          <span>Book Now</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
