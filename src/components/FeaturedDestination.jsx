import React, { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ChevronLeft, ChevronRight, MapPin, Star, Heart, MoveHorizontal } from 'lucide-react'
import { withCoverFirst, storageThumbUrl } from '../utils/villaImageUtils'
import { api, fetchVillasCached } from '../utils/apiClient'
import { fetchAllActiveOffers, lowestOfferAmountForDate } from '../utils/offersApi'
import { useServerRecovery } from '../context/ServerStatusContext'
import { useAuth } from '../context/AuthContext'
import { useNavigate } from "react-router-dom"
import { toast } from "../utils/toast"

// Import villa image collections
// Amrith Palace Images

// East Coast Villa Images

// Empire Anand Villa Samudra Images

// Ram Water Villa Images

// LavishVilla 1 (22 images)

// LavishVilla 2 (22 images)

// LavishVilla 3 (18 images)

// Opal Villa Images

// Create villa image collections object
const villaImageCollections = {};

const getVillaImages = (villa) => {
  // DB/Supabase images first (cover = order 1); local collections as fallback
  const backendImages = Array.isArray(villa.images) ? villa.images.filter(Boolean) : [];
  if (backendImages.length > 0) return withCoverFirst(backendImages, villa.mainImage);
  if (villa.mainImage) return [villa.mainImage];

  const villaName = String(villa.name || '').trim().toLowerCase();
  const matchedKey = Object.keys(villaImageCollections).find(
    (key) => key.toLowerCase() === villaName,
  );
  if (matchedKey) return villaImageCollections[matchedKey];

  return [];
}

export const FeaturedDestination = () => {
  const [properties, setProperties] = useState([]);

  // Refetch automatically when the server recovers from an outage (no hard
  // refresh needed); the loader ref always points at the latest closure.
  const reloadRef = useRef(null);
  const offersReloadRef = useRef(null);
  useServerRecovery(() => {
    reloadRef.current?.();
    offersReloadRef.current?.();
  });

  const [activeOffers, setActiveOffers] = useState([])
  useEffect(() => {
    let cancelled = false
    const loadOffers = (force = false) => {
      fetchAllActiveOffers(force ? { force: true } : undefined).then((res) => {
        if (!cancelled && res.success) setActiveOffers(res.offers || [])
      })
    }
    offersReloadRef.current = () => loadOffers(true)
    loadOffers()
    return () => { cancelled = true }
  }, [])
  const offerPriceForProperty = (property) => {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())
    const offer = lowestOfferAmountForDate(activeOffers, property?.name, today)
    return offer > 0 && offer < Number(property?.price || 0) ? offer : 0
  }
  const [favIds, setFavIds] = useState(() => new Set());
  const favBusyRef = useRef(new Set());
  const { isAuthenticated, authToken } = useAuth();

  // Load the signed-in user's favorites so hearts reflect saved state, and
  // clear them when the user logs out (logout on /home doesn't remount this
  // component, so stale hearts would otherwise leak across accounts).
  useEffect(() => {
    if (!isAuthenticated || !authToken) {
      setFavIds(new Set());
      return;
    }
    let cancelled = false;
    api("/api/users/favorites")
      .then((data) => {
        if (!cancelled && data?.success) {
          setFavIds(new Set((data.favorites || []).map((f) => String(f.villaId || f.villa_id || "")).filter(Boolean)));
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [isAuthenticated, authToken]);

  const handleFavorite = async (e, property) => {
    e.stopPropagation();
    if (!isAuthenticated || !authToken) {
      toast.info("Please log in to save this villa to your favorites.");
      navigate("/sign-in?redirect=" + encodeURIComponent(window.location.pathname + window.location.search));
      return;
    }
    const villaId = String(property.id || property._id || "");
    if (!villaId || favBusyRef.current.has(villaId)) return;
    favBusyRef.current.add(villaId);
    const isFav = favIds.has(villaId);
    try {
      if (isFav) {
        await api(`/api/users/favorites/${encodeURIComponent(villaId)}`, { method: "DELETE" });
      } else {
        await api("/api/users/favorites", {
          method: "POST",
          body: { villaId, villaName: property.name, villaLocation: property.location, villaPrice: property.price, villaImage: property.featuredImage || null },
        });
      }
      setFavIds((prev) => { const next = new Set(prev); if (isFav) next.delete(villaId); else next.add(villaId); return next; });
      toast.success(isFav ? "Villa removed from your favorites." : "Villa added to your favorites!");
    } catch (err) {
      if (err?.status === 401) {
        toast.error("Your session has expired. Please sign in again.");
      } else {
        toast.error("There was a problem updating your favorites. Please try again.");
      }
    } finally {
      favBusyRef.current.delete(villaId);
    }
  };
  const [activeIndex, setActiveIndex] = useState(0)
  const [isTransitioning, setIsTransitioning] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const navigate = useNavigate();

  // Touch/swipe support
  const touchStartRef = useRef(null);
  const touchEndRef = useRef(null);
  const autoplayPausedRef = useRef(false);
  const nextSlideRef = useRef(null);

  const handleTouchStart = (e) => {
    touchStartRef.current = e.targetTouches[0].clientX;
  };

  const handleTouchMove = (e) => {
    touchEndRef.current = e.targetTouches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (!touchStartRef.current || !touchEndRef.current) return;
    const distance = touchStartRef.current - touchEndRef.current;
    if (distance > 50) nextSlide();
    else if (distance < -50) prevSlide();
    touchStartRef.current = null;
    touchEndRef.current = null;
  };

  const nextSlide = () => {
    if (isTransitioning || properties.length === 0) return
    setIsTransitioning(true)
    setActiveIndex((prev) => (prev === properties.length - 1 ? 0 : prev + 1))
  }

  const prevSlide = () => {
    if (isTransitioning || properties.length === 0) return
    setIsTransitioning(true)
    setActiveIndex((prev) => (prev === 0 ? properties.length - 1 : prev - 1))
  }

  useEffect(() => {
    const timer = setTimeout(() => setIsTransitioning(false), 700)
    return () => clearTimeout(timer)
  }, [activeIndex])

  nextSlideRef.current = nextSlide;
  useEffect(() => {
    const interval = setInterval(() => {
      if (!autoplayPausedRef.current && !document.hidden) nextSlideRef.current?.();
    }, 7000); // Change interval to 7 seconds
    return () => clearInterval(interval)
  }, [properties.length])

  // Show hand swipe animation on first load
  const [showSwipeHint, setShowSwipeHint] = useState(true)
  useEffect(() => {
    if (showSwipeHint) {
      const timer = setTimeout(() => setShowSwipeHint(false), 3000)
      return () => clearTimeout(timer)
    }
  }, [showSwipeHint])

  // Fetch properties from backend
  useEffect(() => {
    let cancelled = false;
    const fetchProperties = async (force = false) => {
      reloadRef.current = () => fetchProperties(true);
      setLoading(true);
      setError(null);
      try {
        const data = await fetchVillasCached(force);
        if (cancelled) return;
        

        const villaList = Array.isArray(data) ? data : (data.villas || data.data || []);

        // Map backend data to carousel property format
        const processedProperties = villaList.map((villa, idx) => {
          // Try to match villa name with our image collections
          const villaName = villa.name || "";
          let images = [];
          let featuredImage = null;

          images = getVillaImages(villa);
          featuredImage = images[0] ? storageThumbUrl(images[0]) : null;

          const isOpalPrice = (villa.name || "").trim().toLowerCase() === "opal villa";
          const displayPrice = isOpalPrice ? 40000 : Number(villa.price) || 0;
          return {
            id: villa.id || villa._id || `villa-${idx}`,
            _id: villa._id || villa.id || `villa-${idx}`,
            name: villa.name,
            location: villa.location || "",
            rating: Number(villa.rating) || 0,
            guests: Number(villa.guests) || 0,
            rooms: Number(villa.bedrooms) || 0,
            baths: Number(villa.bathrooms) || 0,
            price: displayPrice,
            weekdayPrice: isOpalPrice ? 40000 : Number(villa.weekdayPrice) || Number(villa.price) || 0,
            weekendPrice: isOpalPrice ? 45000 : Number(villa.weekendPrice) || Number(villa.weekendprice) || 0,
            formattedPrice: displayPrice ? `₹${displayPrice.toLocaleString("en-IN")}` : "Price on request",
            featuredImage: featuredImage, // Single image for carousel
            images: images, // All images for detail view
            bestRated: Number(villa.rating) >= 4.5,
            category: villa.location?.split(",")[1]?.trim() || "All",
            amenities: Array.isArray(villa.amenities) ? villa.amenities : (villa.facilities?.map(f => f.name) || []),
            description: villa.description || "",
            type: villa.type || "VILLA"
          };
        });

        if (!cancelled) setProperties(processedProperties);
      } catch (err) {
        if (cancelled) return;
        console.error("Error fetching villas:", err);
        // No fabricated fallback properties on outage: keep any previously
        // loaded properties and show the error + Retry below.
        setError("We couldn't load villas right now. Please try again in a moment.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchProperties();
    return () => {
      cancelled = true;
    };
  }, []);

  // Handler for View Details button - navigate to villa/:id with all images
  const handleViewDetails = (property) => {
    const villaId = property._id || property.id;

    // Prepare data for villa details page
    const villaData = {
      id: villaId,
      _id: villaId,
      name: property.name,
      location: property.location,
      price: property.price,
      description: property.description,
      images: property.images, // Pass ALL images to the detail view
      guests: property.guests,
      bedrooms: property.rooms,
      bathrooms: property.baths,
      rating: property.rating,
      amenities: property.amenities,
      type: property.type
    };

    

    // Navigate to villa details page
    navigate(`/villa/${villaId}`, {
      state: { villa: villaData }
    });
  };

  return (
    <section className="bg-white py-16">
      <div className="max-w-7xl mx-auto relative golden-luxury-featured px-4">
        {/* Title with animation */}
        <motion.div
          className="mb-10 text-center"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <h2 className="text-2xl sm:text-3xl font-bold text-amber-800 mb-2 flex items-center justify-center">
            Featured Properties
          </h2>
          <div className="flex justify-center">
            <motion.div
              className="h-1.5 bg-gradient-to-r from-yellow-600 to-yellow-400 rounded-full"
              initial={{ width: 0 }}
              animate={{ width: "5rem" }}
              transition={{ duration: 0.8, delay: 0.3 }}
            />
          </div>
        </motion.div>

        {/* Loading and error states */}
        {loading && (
          <div className="flex justify-center py-20">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-amber-600"></div>
          </div>
        )}

        {error && (
          <div className="bg-amber-50 text-amber-800 p-4 rounded-lg mb-6 text-center border border-amber-200" role="alert">
            {error}{" "}
            <button type="button" onClick={() => reloadRef.current?.()} className="font-semibold underline underline-offset-2 hover:text-amber-900">
              Retry
            </button>
          </div>
        )}

        {!loading && !error && properties.length === 0 && (
          <div className="text-center text-gray-500 py-10">No properties are available right now. Please check back soon.</div>
        )}

        {/* Carousel Container */}
        {!loading && properties.length > 0 && (
          <div
            className="relative overflow-hidden rounded-2xl shadow-lg"
            onMouseEnter={() => { autoplayPausedRef.current = true }}
            onMouseLeave={() => { autoplayPausedRef.current = false }}
            onFocus={() => { autoplayPausedRef.current = true }}
            onBlur={() => { autoplayPausedRef.current = false }}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            {/* Hand swipe hint animation */}
            <AnimatePresence>
              {showSwipeHint && (
                <motion.div
                  className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.5 }}
                >
                  <motion.div
                    className="bg-gradient-to-r from-amber-900/80 to-yellow-900/80 text-amber-100 px-4 py-2 rounded-full flex items-center gap-2 shadow-lg border border-amber-600"
                    animate={{
                      x: [0, -50, 0],
                      opacity: [0.9, 0.6, 0.9]
                    }}
                    transition={{
                      repeat: 2,
                      duration: 1.5,
                      repeatType: "reverse"
                    }}
                  >
                    <MoveHorizontal className="w-4 h-4" />
                    <span className="text-sm font-medium">Swipe to explore</span>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Navigation Arrows */}
            <button
              onClick={prevSlide}
              disabled={isTransitioning}
              aria-label="Previous property"
              className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 z-10 bg-black/40 hover:bg-black/65 text-white backdrop-blur-md p-2 sm:p-3 rounded-full shadow-lg border border-white/20 disabled:opacity-30 transition-all cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </button>

            <button
              onClick={nextSlide}
              disabled={isTransitioning}
              aria-label="Next property"
              className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 z-10 bg-black/40 hover:bg-black/65 text-white backdrop-blur-md p-2 sm:p-3 rounded-full shadow-lg border border-white/20 disabled:opacity-30 transition-all cursor-pointer"
            >
              <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </button>

            {/* Crossfade Carousel */}
            <div className="relative h-[420px] sm:h-[480px] md:h-[540px] lg:h-[600px] w-full">
              {properties.map((property, index) => (
                <AnimatePresence key={property.id}>
                  {Math.abs(index - activeIndex) <= 1 && index === activeIndex && (
                    <motion.div
                      className="absolute inset-0"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.7 }}
                    >
                      <div className="h-full w-full relative">
                        {/* Property Image - ONLY SHOW ONE FEATURED IMAGE HERE */}
                        <motion.img
                          src={property.featuredImage}
                          alt={property.name}
                          className="w-full h-full object-cover"
                          loading={index === activeIndex ? "eager" : "lazy"}
                          fetchPriority={index === activeIndex ? "high" : "auto"}
                          decoding="async"
                          width="1200"
                          height="600"
                          initial={{ scale: 1.08 }}
                          animate={{ scale: 1 }}
                          transition={{ duration: 0.7 }}
                          onError={(e) => {
                            if (e.currentTarget.dataset.fbk) return;
                            e.currentTarget.dataset.fbk = "1";
                            e.currentTarget.src = "/placeholder.svg";
                          }}
                        />

                        {/* Rating Badge */}
                        <motion.div
                          className="absolute top-3 sm:top-5 left-3 sm:left-5 bg-black/50 backdrop-blur-md rounded-full px-2.5 sm:px-3 py-1 sm:py-1.5 flex items-center gap-1 shadow-lg border border-white/20"
                          style={{ display: property.rating > 0 ? undefined : "none" }}
                          initial={{ opacity: 0, y: -20 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.2 }}
                        >
                          <span className="font-bold text-xs sm:text-sm text-white">{property.rating}</span>
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        </motion.div>

                        {/* Property details - Ultra-Transparent Glass Card */}
                        <motion.div
                          className="absolute bottom-2.5 left-2.5 right-2.5 sm:bottom-4 sm:left-4 sm:right-4 md:bottom-6 md:left-6 md:right-6 p-3.5 sm:p-5 md:p-6 rounded-2xl border border-white/30 text-white backdrop-blur-[3px]"
                          style={{
                            background: 'rgba(0, 0, 0, 0.18)',
                            boxShadow: '0 8px 32px 0 rgba(0, 0, 0, 0.3), inset 0 1px 1px 0 rgba(255, 255, 255, 0.25)'
                          }}
                          initial={{ opacity: 0, y: 30 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.3, duration: 0.5 }}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                            <motion.h3
                              className="text-lg sm:text-2xl md:text-3xl font-bold text-white"
                              initial={{ opacity: 0, y: 15 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: 0.4 }}
                            >
                              {property.name}
                            </motion.h3>

                            {/* Best Rated Badge */}
                            {property.bestRated && (
                              <motion.span
                                className="inline-flex items-center gap-1 text-amber-300 font-semibold text-[10px] sm:text-xs px-2.5 py-0.5 rounded-full border border-amber-300/40"
                                style={{ background: 'rgba(245, 158, 11, 0.25)' }}
                                initial={{ opacity: 0, scale: 0.8 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ delay: 0.45 }}
                              >
                                <Star className="w-3 h-3 fill-amber-300 text-amber-300" />
                                Best Rated
                              </motion.span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-3 text-xs sm:text-sm">
{property.location && (
                            <motion.div
                              className="flex items-center gap-1.5 text-amber-300 font-medium"
                              initial={{ opacity: 0, y: 15 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: 0.5 }}
                            >
                              <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 shrink-0" />
                              <span>{property.location}</span>
                            </motion.div>
                            )}

                            {(property.guests > 0 || property.rooms > 0 || property.baths > 0) && (
                              <motion.p
                                className="text-gray-100 font-normal text-[11px] sm:text-xs md:text-sm"
                                initial={{ opacity: 0, y: 15 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.55 }}
                              >
                                {[
                                  property.guests > 0 ? `Up to ${property.guests} Guests` : null,
                                  property.rooms > 0 ? `${property.rooms} Rooms` : null,
                                  property.baths > 0 ? `${property.baths} Baths` : null,
                                ].filter(Boolean).join(" • ")}
                              </motion.p>
                            )}
                          </div>

                          <motion.div
                            className="flex items-center justify-between gap-3 pt-2.5 border-t border-white/20"
                            initial={{ opacity: 0, y: 15 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.6 }}
                          >
                            <div>
                              <div className="flex items-baseline gap-1 flex-wrap">
                                {(() => {
                                  const activeOfferAmt = offerPriceForProperty(property);
                                  return activeOfferAmt > 0 ? (
                                    <>
                                      <span className="text-sm sm:text-lg font-semibold text-white/60 line-through">
                                        {property.formattedPrice || `₹${property.price.toLocaleString()}`}
                                      </span>
                                      <span className="text-lg sm:text-2xl md:text-3xl font-extrabold text-green-300">
                                        ₹{activeOfferAmt.toLocaleString("en-IN")}
                                      </span>
                                      <span className="align-middle text-[10px] font-semibold text-green-700 bg-green-100 border border-green-300 rounded px-1 py-0.5">Offer</span>
                                    </>
                                  ) : (
                                    <span className="text-lg sm:text-2xl md:text-3xl font-extrabold text-amber-400">
                                      {property.formattedPrice || `₹${property.price.toLocaleString()}`}
                                    </span>
                                  );
                                })()}
                              </div>
                              <p className="text-[10px] sm:text-xs text-gray-200 font-medium">Per Night + Taxes</p>
                            </div>

                            <motion.button
                              className="font-bold text-xs sm:text-sm px-4 sm:px-6 py-2 sm:py-2.5 rounded-xl shadow-lg border border-amber-300 transition-all duration-300 cursor-pointer text-stone-950"
                              style={{
                                background: 'linear-gradient(135deg, #f59e0b 0%, #fbbf24 100%)',
                              }}
                              whileHover={{ scale: 1.05, boxShadow: "0 8px 24px rgba(245, 158, 11, 0.5)" }}
                              whileTap={{ scale: 0.95 }}
                              onClick={() => handleViewDetails(property)}
                            >
                              View Details
                            </motion.button>
                          </motion.div>
                        </motion.div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              ))}
            </div>
          </div>
        )}

        {/* Pagination Dots - Enhanced */}
        <div className="flex justify-center gap-2 mt-6">
          {properties.map((_, index) => (
            <motion.button
              key={index}
              aria-label={`Go to property ${index + 1}`}
              aria-current={activeIndex === index ? "true" : undefined}
              onClick={() => setActiveIndex(index)}
              className="relative h-2 rounded-full transition-all"
              animate={{
                width: activeIndex === index ? "1.5rem" : "0.5rem",
                backgroundColor: activeIndex === index ? "#d97706" : "#fbbf24"
              }}
              transition={{ duration: 0.3 }}
              whileHover={{
                scale: 1.1,
                backgroundColor: activeIndex === index ? "#d97706" : "#f59e0b"
              }}
            >
              {activeIndex === index && (
                <motion.div
                  className="absolute inset-0 rounded-full bg-amber-400"
                  initial={{ opacity: 0, scale: 1 }}
                  animate={{
                    opacity: [0, 0.5, 0],
                    scale: [1, 1.5, 1.8],
                  }}
                  transition={{
                    duration: 1.5,
                    repeat: Infinity,
                  }}
                />
              )}
            </motion.button>
          ))}
        </div>
      </div>
    </section>
  )
}

export default FeaturedDestination

// You can also keep the named export if you want
export const AnimatedCarousel = FeaturedDestination