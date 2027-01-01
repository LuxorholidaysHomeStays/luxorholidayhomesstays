// Utility functions for offers API calls

import { API_BASE_URL } from '../config/api'

/**
 * Fetch offer for a specific villa and date
 * @param {string} villaName - The name of the villa
 * @param {string} date - The date to check for offers (YYYY-MM-DD)
 * @returns {Promise<Object>} - Promise resolving to offer data
 */
const OFFER_YMD_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const toOfferYMD = (val) => {
  const s = String(val || '').trim();
  if (!s) return '';
  if (!s.includes('T')) return s.slice(0, 10);
  const dt = new Date(s);
  if (Number.isNaN(dt.getTime())) return s.slice(0, 10);
  return OFFER_YMD_FORMATTER.format(dt);
};

export const fetchVillaOfferForDate = async (villaName, date) => {
  try {

    
    const encodedVillaName = encodeURIComponent(villaName);
    const response = await fetch(`${API_BASE_URL}/api/offers/villa/${encodedVillaName}/date?date=${date}`, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      if (response.status === 404) {
    
        return { success: true, hasOffer: false };
      }
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();

    
    return {
      success: true,
      hasOffer: !!data.offer,
      offer: data.offer || null,
    };
  } catch (error) {
    console.error(`[OFFERS API] Error fetching offer for ${villaName}:`, error);
    return { 
      success: false, 
      hasOffer: false,
      error: error.message 
    };
  }
};

/**
 * Fetch ALL active offers for a villa (any dates). Used by the calendar to
 * overlay offer prices per day.
 */
export const fetchVillaOffers = async (villaName) => {
  try {
    const encodedVillaName = encodeURIComponent(villaName);
    const response = await fetch(`${API_BASE_URL}/api/offers/villa/${encodedVillaName}`, {
      method: 'GET',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!response.ok) return { success: false, offers: [] };
    const data = await response.json();
    return { success: true, offers: data.offers || [] };
  } catch (error) {
    console.error(`[OFFERS API] Error fetching offers for ${villaName}:`, error);
    return { success: false, offers: [] };
  }
};

/**
 * Lowest final offer price covering a date (YYYY-MM-DD), or 0 when none.
 * Matches backend pricing: the entered amount IS the final nightly price,
 * the lowest covering offer wins, and boundaries are inclusive.
 */
export const lowestOfferAmountForDate = (offers, villaName, dateStr) => {
  if (!offers?.length || !dateStr) return 0;
  let best = 0;
  const targetName = String(villaName || '').trim().toLowerCase();
  for (const o of offers) {
    if (String(o.villaName || '').trim().toLowerCase() !== targetName) continue;
    if (o.isActive === false) continue;
    const amount = Number(o.offerAmount) || 0;
    if (amount <= 0) continue;
    const from = toOfferYMD(o.offerDateFrom);
    const to = toOfferYMD(o.offerDateTo);
    if (from && to && dateStr >= from && dateStr <= to) {
      if (best === 0 || amount < best) best = amount;
    }
  }
  return best;
};

/**
 * Fetch offers for a villa within a date range
 * @param {string} villaName - The name of the villa
 * @param {string} startDate - Start date (YYYY-MM-DD)
 * @param {string} endDate - End date (YYYY-MM-DD)
 * @returns {Promise<Object>} - Promise resolving to offers data
 */
export const fetchVillaOffersForDateRange = async (villaName, startDate, endDate) => {
  try {

    
    const encodedVillaName = encodeURIComponent(villaName);
    const response = await fetch(`${API_BASE_URL}/api/offers/villa/${encodedVillaName}/date-range?startDate=${startDate}&endDate=${endDate}`, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();
    const offers = data.offers || [];

    
    return {
      success: true,
      count: offers.length,
      offers: offers,
    };
  } catch (error) {
    console.error(`[OFFERS API] Error fetching offers for ${villaName} date range:`, error);
    return { 
      success: false, 
      count: 0,
      offers: [],
      error: error.message 
    };
  }
};

/**
 * Fetch all active offers. Deduped in flight and cached briefly so multiple
 * home sections don't fire identical requests on every mount; pass
 * `{ force: true }` to bypass the cache (e.g. after server recovery).
 * Failures are never cached.
 * @param {{ force?: boolean }} [options]
 * @returns {Promise<Object>} - Promise resolving to all active offers
 */
let activeOffersCache = null; // { at: number, promise: Promise }
let lastActiveOffers = null; // In-memory SWR snapshot (clears on hard reload)
let lastActiveOffersAt = 0;
const ACTIVE_OFFERS_TTL_MS = 30000;

export const getCachedActiveOffers = () =>
  Array.isArray(lastActiveOffers) ? lastActiveOffers : null;

export const invalidateActiveOffersCache = () => {
  activeOffersCache = null;
  lastActiveOffers = null;
  lastActiveOffersAt = 0;
};

export const fetchAllActiveOffers = async (options = {}) => {
  const force = Boolean(options && options.force);
  if (!force && lastActiveOffers && Date.now() - lastActiveOffersAt < ACTIVE_OFFERS_TTL_MS) {
    return { success: true, count: lastActiveOffers.length, offers: lastActiveOffers };
  }
  if (!force && activeOffersCache && Date.now() - activeOffersCache.at < ACTIVE_OFFERS_TTL_MS) {
    return activeOffersCache.promise;
  }
  const promise = (async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/offers/active`, {
        method: 'GET',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      const offers = data.offers || [];
      lastActiveOffers = offers;
      lastActiveOffersAt = Date.now();

      return {
        success: true,
        count: offers.length,
        offers: offers,
      };
    } catch (error) {
      if (activeOffersCache && activeOffersCache.promise === promise) activeOffersCache = null;
      return {
        success: false,
        count: 0,
        offers: [],
        error: error.message
      };
    }
  })();
  activeOffersCache = { at: Date.now(), promise };
  promise.then((res) => {
    if (!res.success && activeOffersCache && activeOffersCache.promise === promise) activeOffersCache = null;
  });
  return promise;
};

/**
 * Calculate pricing with offers for booking
 * @param {string} villaName - Villa name
 * @param {string} checkInDate - Check-in date
 * @param {string} checkOutDate - Check-out date  
 * @param {number} originalPrice - Original price per night
 * @returns {Promise<Object>} - Pricing information with offers
 */
export const calculatePricingWithOffers = async (villaName, checkInDate, checkOutDate, originalPrice) => {
  try {

    
    const offers = await fetchVillaOffersForDateRange(villaName, checkInDate, checkOutDate);
    
    if (!offers.success || offers.count === 0 || !offers.offers.length) {
      return {
        hasOffer: false,
        originalPrice: originalPrice,
        finalPrice: originalPrice,
        savings: 0,
        offerDetails: null
      };
    }

    // Filter strictly to active offers with a positive finite amount.
    // Offer amount is the FINAL per-night price (never subtracted) and must
    // never raise the price above originalPrice.
    const validOffers = offers.offers.filter(
      (o) => o && o.isActive !== false && Number.isFinite(Number(o.offerAmount)) && Number(o.offerAmount) > 0
    );
    if (!validOffers.length) {
      return {
        hasOffer: false,
        originalPrice: originalPrice,
        finalPrice: originalPrice,
        savings: 0,
        offerDetails: null
      };
    }

    const bestOffer = validOffers.reduce((best, current) =>
      Number(current.offerAmount) < Number(best.offerAmount) ? current : best
    );
    const bestAmount = Number(bestOffer.offerAmount);
    if (Number(originalPrice) > 0 && bestAmount >= Number(originalPrice)) {
      return {
        hasOffer: false,
        originalPrice: originalPrice,
        finalPrice: originalPrice,
        savings: 0,
        offerDetails: null
      };
    }

    const savings = Math.max(0, Number(originalPrice) - bestAmount);
    return {
      hasOffer: true,
      originalPrice: originalPrice,
      finalPrice: bestAmount,
      savings: savings,
      offerDetails: bestOffer
    };
  } catch (error) {
    console.error('[OFFERS API] Error calculating pricing with offers:', error);
    return {
      hasOffer: false,
      originalPrice: originalPrice,
      finalPrice: originalPrice,
      savings: 0,
      offerDetails: null,
      error: error.message
    };
  }
};

/**
 * Check if a specific date has an offer for a villa
 * @param {string} villaName - Villa name
 * @param {Date} date - Date to check
 * @returns {Promise<boolean>} - True if offer exists for the date
 */
export const hasOfferForDate = async (villaName, date) => {
  try {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const dateString = `${y}-${m}-${d}`; // Local YYYY-MM-DD (no UTC day shift)
    const result = await fetchVillaOfferForDate(villaName, dateString);
    return result.success && result.hasOffer;
  } catch (error) {
    console.error(`[OFFERS API] Error checking offer for date:`, error);
    return false;
  }
};
