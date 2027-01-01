import Spinner from '../components/Spinner'
import React, { useState, useEffect, useRef } from 'react';
import { useServerStatus } from '../context/ServerStatusContext';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { API_BASE_URL } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { Calendar, MapPin, Users, CheckCircle, Clock, AlertCircle, CreditCard, Home, Menu, ChevronRight, Ticket } from 'lucide-react';
import MobileSidebarDrawer from '../components/MobileSidebarDrawer';
import PaginationControls from '../components/PaginationControls';
import { useVillaCoverMap, coverForName, storageThumbUrl } from '../utils/villaImageUtils';
import { formatTime12h as formatTimeFor12Hour } from '../utils/time';
import { friendlyErrorMessage } from '../utils/apiClient';

// Fallback paths (live cover images come from coverForName via Supabase)
const villaImageMap = {
  "Amrith Palace": "/AmrithPalace/AP8.jpg",
  "East Coast Villa": "/eastcoastvilla/EC1.jpg",
  "Empire Anand Villa Samudra": "/empireanandvillasamudra/anandvilla1.jpg",
  "Ram Water Villa": "/ramwatervilla/RW1.jpg",
  "Lavish Villa I": "/LavishVilla 1/lvone18.jpg",
  "Lavish Villa II": "/LavishVilla 2/lvtwo22.jpg",
  "Lavish Villa III": "/LavishVilla 3/lvthree5.jpg",
  "Opal Villa": "/opal/opal5.jpg",
  "Opal": "/opal/opal5.jpg",
  "Hermes Villa 4Bhk": "/hermesvilla/hermes1.jpg",
  "Ram New Water Villa 5Bhk": "/ramnewwatervilla/ramnew1.jpg",
  "Rooftop Villa 2Bhk": "/rooftopvilla/rooftop1.jpg",
  "default": "/AmrithPalace/AP8.jpg",
};

// Helper function to find the appropriate villa image
const getVillaImage = (villaName) => {
  if (!villaName) return "/placeholder.svg";
  
  // Direct match
  if (villaImageMap[villaName]) {
    return villaImageMap[villaName];
  }
  
  // Case insensitive partial match
  const lowerName = villaName.toLowerCase();
  if (lowerName.includes('hermes')) {
    return villaImageMap["Hermes Villa 4Bhk"];
  } else if (lowerName.includes('rooftop')) {
    return villaImageMap["Rooftop Villa 2Bhk"];
  } else if (lowerName.includes('ram new') || lowerName.includes('new ram') || lowerName.includes('ramnew')) {
    return villaImageMap["Ram New Water Villa 5Bhk"];
  } else if (lowerName.includes('opal')) {
    return villaImageMap["Opal Villa"];
  } else if (lowerName.includes('amrith') || lowerName.includes('palace')) {
    return villaImageMap["Amrith Palace"];
  } else if (lowerName.includes('east') || lowerName.includes('coast')) {
    return villaImageMap["East Coast Villa"];
  } else if (lowerName.includes('empire') || lowerName.includes('anand') || lowerName.includes('samudra')) {
    return villaImageMap["Empire Anand Villa Samudra"];
  } else if (lowerName.includes('ram') || lowerName.includes('water')) {
    return villaImageMap["Ram Water Villa"];
  } else if (lowerName.includes('lavish') && lowerName.includes('iii')) {
    return villaImageMap["Lavish Villa III"];
  } else if (lowerName.includes('lavish') && lowerName.includes('ii')) {
    return villaImageMap["Lavish Villa II"];
  } else if (lowerName.includes('lavish') && lowerName.includes('i')) {
    return villaImageMap["Lavish Villa I"];
  }
  
  return "/placeholder.svg";
};

const bookingsSwrCache = new Map(); // `${filter}:${page}` -> { bookings, pagination }
if (typeof window !== "undefined") {
  window.addEventListener("luxor:auth-clear", () => {
    bookingsSwrCache.clear();
  });
  window.addEventListener("luxor:bookings-invalidate", () => {
    bookingsSwrCache.clear();
  });
}

const MyBookings = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const VALID_FILTERS = ['all', 'confirmed', 'pending', 'cancelled', 'completed', 'expired'];
  const [showSidebar, setShowSidebar] = useState(false);
  const initialFilter = VALID_FILTERS.includes(searchParams.get('status')) ? searchParams.get('status') : 'all';
  const initialPage = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);
  const PAGE_SIZE = 5;
  const initialCached = bookingsSwrCache.get(`${initialFilter}:${initialPage}`);
  const [activeFilter, setActiveFilter] = useState(initialFilter);
  const [page, setPage] = useState(initialPage);
  const [bookings, setBookings] = useState(() => initialCached?.bookings || []);
  const [loading, setLoading] = useState(() => !initialCached);
  const [error, setError] = useState(null);
  const [pagination, setPagination] = useState(() => initialCached?.pagination || { page: initialPage, pageSize: PAGE_SIZE, total: 0, hasMore: false });
  const navigate = useNavigate();
  const { authToken, logout, loggingOutRef } = useAuth();
  const coverMap = useVillaCoverMap();
  const coverSrc = (name, useThumb = false) => {
    const c = coverForName(coverMap, name);
    if (!c) return getVillaImage(name);
    return useThumb ? storageThumbUrl(c) : c;
  };

  useEffect(() => {
    // Check for authentication. An intentional logout must not bounce to
    // /sign-in here: Navbar's logout flow navigates to /home right after,
    // and this passive effect would otherwise push /sign-in last.
    if (!authToken && !loggingOutRef.current) {
      navigate('/sign-in', { state: { from: '/my-bookings' }, replace: true });
      return;
    }
    if (authToken) fetchBookings();
  }, [authToken, navigate, page, activeFilter]);

  // URL mirrors tab + page so refresh/back/forward restore the same view.
  useEffect(() => {
    const params = {};
    if (activeFilter !== 'all') params.status = activeFilter;
    if (page > 1) params.page = String(page);
    if (searchParams.toString() !== new URLSearchParams(params).toString()) {
      setSearchParams(params); // push: Back/Forward walk tabs and pages
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFilter, page]);

  useEffect(() => {
    const urlStatus = searchParams.get('status');
    const urlFilter = VALID_FILTERS.includes(urlStatus) ? urlStatus : 'all';
    const urlPage = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);
    if (urlFilter !== activeFilter) setActiveFilter(urlFilter);
    if (urlPage !== page) setPage(urlPage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // When the server comes back after an outage, automatically refetch if
  // this page is sitting on the error panel — no manual Retry tap needed
  // (the Retry button remains as a fallback).
  const { isServerDown } = useServerStatus();
  const wasServerDownRef = useRef(false);
  useEffect(() => {
    if (isServerDown) {
      wasServerDownRef.current = true;
      return;
    }
    if (wasServerDownRef.current) {
      wasServerDownRef.current = false;
      if (error) fetchBookings();
    }
    // fetchBookings reads the latest filter/page from state via closure at
    // flip time; re-running only on the down->up transition is intended.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isServerDown]);

  const bookingsRef = useRef(initialCached?.bookings || []);
  const fetchSeqRef = useRef(0);

  const fetchBookings = async () => {
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    setError(null);

    try {
      const token = localStorage.getItem('authToken');

      if (!token) {
        throw new Error('Your session has expired. Please sign in again.');
      }

      const statusQuery = activeFilter && activeFilter !== 'all' ? `&status=${encodeURIComponent(activeFilter)}` : '';
      const response = await fetch(`${API_BASE_URL}/api/bookings/my?page=${page}&pageSize=${PAGE_SIZE}${statusQuery}`, {
        method: 'GET',
        cache: 'no-store',
        credentials: 'include',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (seq !== fetchSeqRef.current) return; // stale response; a newer fetch owns the UI

      if (!response.ok) {
        if (response.status === 401) {
          // Full logout (storage + AuthContext state). Clearing storage alone
          // left the in-memory session "authenticated" and bounced back here.
          await logout();
          navigate('/sign-in', { state: { from: '/my-bookings' }, replace: true });
          return;
        }
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Unable to load your bookings right now. Please try again.');
      }

      const data = await response.json();
      if (seq !== fetchSeqRef.current) return;
      const allBookings = data.bookings || [];
      const meta = data.pagination || { page, pageSize: PAGE_SIZE, total: allBookings.length, hasMore: false };
      // A direct link (or a shrinking list) can point past the last page. The
      // server answers with an empty page but a real total, which used to show
      // "No bookings found" beside "Page 99 of 2". Clamp and refetch instead.
      const totalPages = Math.max(1, Math.ceil((Number(meta.total) || 0) / (Number(meta.pageSize) || PAGE_SIZE)));
      if ((Number(meta.total) || 0) > 0 && page > totalPages) {
        setPage(totalPages);
        return;
      }
      if ((Number(meta.total) || 0) === 0 && page > 1) {
        setPage(1);
        return;
      }
      bookingsRef.current = allBookings;
      bookingsSwrCache.set(`${activeFilter}:${page}`, { bookings: allBookings, pagination: meta });
      setBookings(allBookings);
      setPagination(meta);
    } catch (err) {
      if (seq !== fetchSeqRef.current) return;
      setError(friendlyErrorMessage(err));
    } finally {
      if (seq === fetchSeqRef.current) setLoading(false);
    }
  };

  // New function to filter bookings
  const filterBookings = (filterType) => {
    setActiveFilter(filterType);
    // The backend filters by status, so every tab covers the full booking
    // history. Reset to page 1 when the tab changes.
    setPage(1);
  };

  const formatTimestampIST = (ts) => {
    if (!ts) return "Not specified";
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return "Not specified";
    const datePart = d.toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Kolkata' });
    const timePart = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).toUpperCase();
    return `${datePart} · ${timePart}`;
  };

  // Stay dates are stored date-only at UTC midnight; render them in UTC so
  // guests west of Greenwich don't see the previous day.
  const formatDate = (dateString) => {
    if (!dateString) return "Not specified";
    const d = new Date(dateString);
    if (Number.isNaN(d.getTime())) return "Not specified";
    const options = { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' };
    return d.toLocaleDateString(undefined, options);
  };

  // Booking address lives inside userDetails (possibly as a JSON string).
  // Returns a single display line, or '' when the booking has no address.
  const resolveBookingAddress = (booking) => {
    let details = booking?.userDetails;
    if (typeof details === 'string') {
      try { details = JSON.parse(details); } catch { details = null; }
    }
    let address = details?.address;
    if (typeof address === 'string') {
      try { address = JSON.parse(address); } catch { address = { street: address }; }
    }
    if (!address || typeof address !== 'object') return '';
    return [address.street, address.city, address.state, address.country, address.zipCode].filter(Boolean).join(', ');
  };

  // Short, human-friendly booking reference. The full ID stays available in
  // the tooltip so support can identify a booking without exposing a wall of
  // UUID text on a card.
  const getBookingRef = (booking) => {
    const raw = String(booking?.id ?? booking?._id ?? '');
    return raw.replace(/[^a-z0-9]/gi, '').slice(-8).toUpperCase() || '—';
  };

  // Get status badge color based on booking status
  const getStatusBadge = (status) => {
    switch(status) {
      case 'confirmed':
        return 'bg-emerald-100 text-emerald-700';
      case 'pending':
        return 'bg-amber-100 text-amber-700';
      case 'cancelled':
        return 'bg-red-100 text-red-700';
      case 'completed':
        return 'bg-blue-100 text-blue-700';
      case 'expired':
        return 'bg-orange-100 text-orange-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };
  
  // Get status icon based on booking status
  const getStatusIcon = (status) => {
    switch(status) {
      case 'confirmed':
        return <CheckCircle className="w-4 h-4 text-emerald-600" />;
      case 'pending':
        return <Clock className="w-4 h-4 text-amber-600" />;
      case 'cancelled':
        return <AlertCircle className="w-4 h-4 text-red-600" />;
      case 'completed':
        return <CheckCircle className="w-4 h-4 text-blue-600" />;
      case 'expired':
        return <Clock className="w-4 h-4 text-orange-600" />;
      default:
        return <Clock className="w-4 h-4 text-gray-600" />;
    }
  };

  // Enhanced loading state with more feedback
  if (loading) {
    return (
      <>
        <div className="md:hidden min-h-screen bg-[#FAF8F5] px-4 pt-5 pb-28 space-y-4" style={{ fontFamily: "'Outfit', sans-serif" }}>
          <div className="h-10 w-44 rounded-full bg-[#ECE6DA] animate-pulse" />
          <div className="flex gap-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-9 w-24 rounded-full bg-[#ECE6DA] animate-pulse shrink-0" />
            ))}
          </div>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-44 rounded-[24px] bg-[#ECE6DA] animate-pulse" />
          ))}
        </div>
        <div className="hidden md:flex min-h-[45vh] pt-20 items-center justify-center">
          <Spinner />
        </div>
      </>
    );
  }

  // Enhanced error state with retry button
  if (error && bookings.length === 0) {
    return (
      <div className="min-h-screen pt-6 md:pt-28 px-4 md:px-16 lg:px-24 xl:px-32 bg-gray-50">
        <div className="md:hidden mb-4">
          <button
            type="button"
            onClick={() => navigate('/home')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-gray-200 text-sm font-medium text-gray-800 shadow-sm"
          >
            Back to Home
          </button>
        </div>
        <div className="bg-white border border-red-200 p-6 rounded-xl text-gray-800 shadow-lg">
          <h2 className="text-2xl font-bold mb-4 text-red-600">Couldn't Load Bookings</h2>
          <p className="mb-4 text-gray-600">{error}</p>
          <div className="flex flex-col sm:flex-row gap-4">
            <button 
              onClick={fetchBookings} 
              className="bg-yellow-600 text-white px-6 py-2 rounded hover:bg-yellow-700 transition-colors duration-300"
            >
              Retry
            </button>
            <button 
              onClick={() => navigate('/')} 
              className="bg-transparent border border-yellow-500 text-yellow-600 px-6 py-2 rounded hover:bg-yellow-50 transition-colors duration-300"
            >
              Go to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  const MOBILE_STATUS_CHIPS = [
    { id: 'all', label: 'All' },
    { id: 'confirmed', label: 'Confirmed' },
    { id: 'pending', label: 'Pending' },
    { id: 'completed', label: 'Completed' },
    { id: 'cancelled', label: 'Cancelled' },
    { id: 'expired', label: 'Expired' },
  ];

  const mobileStatusStyle = (status) => {
    const s = String(status || '').toLowerCase();
    if (s === 'confirmed') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (s === 'pending') return 'bg-amber-50 text-[#9F7514] border-amber-200';
    if (s === 'cancelled') return 'bg-red-50 text-red-600 border-red-200';
    if (s === 'completed') return 'bg-blue-50 text-blue-700 border-blue-200';
    if (s === 'expired') return 'bg-orange-50 text-orange-700 border-orange-200';
    return 'bg-gray-100 text-gray-700 border-gray-200';
  };

  return (
    <>
      {/* Mobile-Only District-style Frosted Glass My Bookings View */}
      <div
        className="md:hidden min-h-screen bg-[#FAF8F5] text-[#1A1A1A] pb-28 relative overflow-x-clip"
        style={{ fontFamily: "'Outfit', sans-serif" }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none fixed top-0 left-0 right-0 h-64 bg-gradient-to-b from-[#F5E7C1]/50 via-[#FAF4E6]/25 to-transparent"
        />

        <header className="sticky top-0 z-30 bg-[#FAF8F5]/80 backdrop-blur-xl border-b border-white/75">
          <div className="px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2.5">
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
                <h1 className="text-[18px] font-bold tracking-[-0.02em] leading-tight">
                  My Bookings
                </h1>
                <p className="text-[11.5px] text-[#70685A]">
                  {pagination.total || bookings.length} {(pagination.total || bookings.length) === 1 ? 'stay' : 'stays'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="px-3.5 py-2 rounded-full luxor-glass text-[12px] font-semibold text-[#9F7514] active:scale-95 transition-transform"
            >
              Explore
            </button>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto px-4 pb-3 no-scrollbar">
            {MOBILE_STATUS_CHIPS.map((chip) => {
              const active = activeFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => filterBookings(chip.id)}
                  className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-semibold whitespace-nowrap shrink-0 transition-all ${
                    active
                      ? 'bg-gradient-to-r from-[#D4AF37] to-[#B88A1E] text-white shadow-[0_4px_12px_rgba(184,138,30,0.28)]'
                      : 'luxor-glass text-[#3F392F]'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </header>

        <div className="px-4 pt-4 space-y-3.5 relative z-10">
          {error && (
            <div className="rounded-2xl luxor-glass-strong p-4 text-center border border-red-200">
              <p className="text-xs text-red-600 mb-2">{error}</p>
              <button
                type="button"
                onClick={fetchBookings}
                className="px-4 py-1.5 rounded-full bg-[#1A1A1A] text-white text-xs font-semibold"
              >
                Retry
              </button>
            </div>
          )}

          {bookings.length === 0 ? (
            <div className="rounded-[24px] luxor-glass-strong p-7 text-center mt-4">
              <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/15 text-[#9F7514] flex items-center justify-center mx-auto mb-3">
                <Ticket className="w-6 h-6" />
              </div>
              <h2 className="text-[16px] font-bold text-[#1A1A1A] mb-1">
                No {activeFilter !== 'all' ? activeFilter : ''} bookings yet
              </h2>
              <p className="text-[12.5px] text-[#7A746A] mb-4">
                When you book a villa, your e-pass and stay details will appear here.
              </p>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="px-5 py-2.5 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#A67C16] text-white text-[13px] font-bold shadow-[0_6px_16px_rgba(184,138,30,0.3)]"
              >
                Browse Villas
              </button>
            </div>
          ) : (
            bookings.map((booking) => {
              const bid = booking.id ?? booking._id;
              return (
                <div
                  key={`m-${bid}`}
                  className="luxor-glass-strong rounded-[24px] overflow-hidden"
                >
                  <div className="p-3.5 flex items-center gap-3">
                    <img
                      src={coverSrc(booking.villaName, true)}
                      alt={booking.villaName || 'Villa'}
                      loading="lazy"
                      className="w-20 h-20 rounded-2xl object-cover shrink-0 bg-[#ECE6DA]"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="text-[15.5px] font-bold text-[#1A1A1A] truncate">
                          {booking.villaName || 'Villa'}
                        </h2>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border capitalize shrink-0 ${mobileStatusStyle(booking.status)}`}>
                          {booking.status || 'pending'}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-[#70685A] flex items-center gap-1 mt-0.5 truncate">
                        <MapPin className="w-3 h-3 text-[#B88A1E] shrink-0" />
                        <span className="truncate">{booking.location || 'Chennai'}</span>
                      </p>
                      <p className="text-[11px] text-[#8C8373] mt-1 font-medium">
                        Ref #{getBookingRef(booking)}
                      </p>
                    </div>
                  </div>

                  <div className="mx-3.5 py-2.5 border-t border-dashed border-[#DFD6C3] grid grid-cols-2 gap-2 text-[12px]">
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#8C8373]">
                        Check-in
                      </span>
                      <span className="font-bold text-[#1A1A1A]">{formatDate(booking.checkIn)}</span>
                    </div>
                    <div className="text-right">
                      <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#8C8373]">
                        Check-out
                      </span>
                      <span className="font-bold text-[#1A1A1A]">{formatDate(booking.checkOut)}</span>
                    </div>
                  </div>

                  <div className="px-3.5 py-3 bg-white/50 border-t border-[#EDE6D8] flex items-center justify-between gap-2">
                    <div>
                      <span className="block text-[10px] text-[#7A746A]">
                        {Number(booking.guests) > 0 ? `${booking.guests} Guest${booking.guests === 1 ? '' : 's'}` : 'Stay total'}
                        {Number(booking.totalDays) > 0 ? ` · ${booking.totalDays}N` : ''}
                      </span>
                      <span className="text-[15px] font-bold text-[#9F7514]">
                        {booking.totalAmount > 0 ? `₹${booking.totalAmount.toLocaleString('en-IN')}` : '—'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        navigate(`/booking/${bid}`, {
                          state: {
                            bookingId: bid,
                            villaName: booking.villaName,
                            villaImage: coverSrc(booking.villaName),
                          },
                        })
                      }
                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-full text-[#9F7514] hover:text-[#7A5810] active:scale-95 transition-transform text-[12.5px] font-bold"
                    >
                      <span>View Details</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}

          <div className="pt-1">
            <PaginationControls {...pagination} onPageChange={setPage} />
          </div>
        </div>

        <MobileSidebarDrawer
          isOpen={showSidebar}
          onClose={() => setShowSidebar(false)}
        />
      </div>

      {/* Desktop View (unchanged) */}
      <div className="hidden md:block min-h-screen pt-28 px-4 md:px-16 lg:px-24 xl:px-32 pb-16 bg-gray-50 relative">
      {/* Light pattern overlay */}
      <div className="absolute top-0 right-0 w-full h-full bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI2MCIgaGVpZ2h0PSI2MCIgdmlld0JveD0iMCAwIDYwIDYwIj48cGF0aCBkPSJNMzAgNTIuNWwtNS01LTUtNSAxMC0xMCAxMCAxMC01IDV6IiBmaWxsPSIjMEYxNzJBIiBmaWxsLW9wYWNpdHk9IjAuMDUiLz48L3N2Zz4=')] opacity-20 pointer-events-none"></div>
      
      <div className="relative z-10">
        <div className="flex flex-col items-start text-left mb-5">
          <h1 className="font-playfair text-3xl md:text-4xl lg:text-5xl text-gray-800 leading-tight">My Bookings</h1>
          <p className="text-gray-600 mt-2 md:text-lg">View and manage your luxury villa experiences</p>
        </div>

        {/* Filter buttons - NEW SECTION */}
        <div className="mb-6 bg-white p-3 rounded-lg shadow-sm flex flex-wrap gap-2 border border-gray-200">
          <button
            type="button" aria-pressed={activeFilter === 'all'}
            onClick={() => filterBookings('all')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors duration-200 ${
              activeFilter === 'all' 
                ? 'bg-yellow-100 text-yellow-800 border border-yellow-200' 
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border border-gray-200'
            }`}
          >
            All Bookings
          </button>
          
          <button
            type="button" aria-pressed={activeFilter === 'confirmed'}
            onClick={() => filterBookings('confirmed')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors duration-200 flex items-center gap-1 ${
              activeFilter === 'confirmed' 
                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' 
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border border-gray-200'
            }`}
          >
            <CheckCircle className="w-4 h-4" /> Confirmed
          </button>
          
          <button
            type="button" aria-pressed={activeFilter === 'pending'}
            onClick={() => filterBookings('pending')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors duration-200 flex items-center gap-1 ${
              activeFilter === 'pending'
                ? 'bg-amber-100 text-amber-800 border border-amber-200'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border border-gray-200'
            }`}
          >
            <Clock className="w-4 h-4" /> Pending
          </button>
          
          <button
            type="button" aria-pressed={activeFilter === 'cancelled'}
            onClick={() => filterBookings('cancelled')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors duration-200 flex items-center gap-1 ${
              activeFilter === 'cancelled'
                ? 'bg-red-100 text-red-800 border border-red-200'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border border-gray-200'
            }`}
          >
            <AlertCircle className="w-4 h-4" /> Cancelled
          </button>
          
                    <button
            type="button" aria-pressed={activeFilter === 'completed'}
            onClick={() => filterBookings('completed')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors duration-200 flex items-center gap-1 ${
              activeFilter === 'completed' 
                ? 'bg-blue-100 text-blue-800 border border-blue-200' 
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border border-gray-200'
            }`}
          >
            <CheckCircle className="w-4 h-4" /> Completed
          </button>
          
          <button
            type="button" aria-pressed={activeFilter === 'expired'}
            onClick={() => filterBookings('expired')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors duration-200 flex items-center gap-1 ${
              activeFilter === 'expired' 
                ? 'bg-orange-100 text-orange-800 border border-orange-200' 
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border border-gray-200'
            }`}
          >
            <Clock className="w-4 h-4" /> Expired
          </button>
        </div>

        {error && bookings.length > 0 && (
          <div className="mb-6 bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-xl text-sm flex flex-wrap items-center justify-between gap-3" role="alert">
            <span>{error}</span>
            <button type="button" onClick={fetchBookings} className="font-semibold underline underline-offset-2 hover:text-amber-900">Retry</button>
          </div>
        )}

        {/* Message when no bookings match the filter */}
        {bookings.length === 0 && !loading ? (
          <div className="bg-white border border-gray-200 p-8 rounded-xl shadow-lg text-center">
            <div className="w-20 h-20 mx-auto bg-gray-100 rounded-full flex items-center justify-center mb-6">
              <Calendar className="h-10 w-10 text-yellow-600" />
            </div>
            <h2 className="text-2xl font-medium mb-4 text-gray-800">
              {activeFilter === 'all' ? 'No bookings found' : `No ${activeFilter} bookings found`}
            </h2>
            <p className="text-gray-600 mb-6">
              {activeFilter === 'all'
                ? "You haven't made any bookings yet."
                : `You don't have any bookings with ${activeFilter} status.`}
            </p>
            <button
              onClick={() => (activeFilter === 'all' ? navigate('/') : filterBookings('all'))}
              className="bg-yellow-600 hover:bg-yellow-700 text-white px-6 py-2 rounded-lg transition duration-300"
            >
              {activeFilter === 'all' ? 'Browse Villas' : 'Show All Bookings'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-8">
            {bookings.map((booking) => (
              <div key={booking.id ?? booking._id} className="bg-white rounded-xl overflow-hidden shadow-md border border-gray-200 hover:shadow-lg transition duration-300">
                <div className="md:flex">
                  {/* Villa Image */}
                  <div className="md:w-1/3 h-72 md:h-auto relative overflow-hidden">
                    <img
                      src={coverSrc(booking.villaName, true)}
                      alt={booking.villaName || 'Villa'}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover transition-transform duration-500 hover:scale-110"
                      onError={(e) => {
                        if (e.currentTarget.dataset.fbk) return;
                        e.currentTarget.dataset.fbk = "1";
                        e.currentTarget.src = "/placeholder.svg";
                      }}
                    />
                    <div className="absolute top-0 left-0 m-4">
                      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium capitalize ${getStatusBadge(booking.status)}`}>
                        {getStatusIcon(booking.status)}
                        {booking.status}
                      </span>
                    </div>
                    {/* Light gradient overlay */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent opacity-50"></div>
                  </div>
                  
                  {/* Booking Details */}
                  <div className="md:w-2/3 p-6">
                    <div className="md:flex justify-between items-start">
                      <div>
                        <h2 className="font-playfair text-2xl md:text-3xl font-bold mb-2 text-gray-800">{booking.villaName || 'Villa'}</h2>
                        <p className="text-gray-600 flex items-center mb-3">
                          <MapPin className="h-4 w-4 mr-1 text-yellow-600" />
                          {booking.location || 'Location not specified'}
                        </p>
                        {resolveBookingAddress(booking) && (
                          <p className="text-gray-500 text-sm flex items-start mb-3">
                            <MapPin className="h-4 w-4 mr-1 mt-0.5 text-yellow-600 flex-shrink-0" />
                            <span className="break-words">
                              <span className="text-gray-400">Booking address: </span>
                              {resolveBookingAddress(booking)}
                            </span>
                          </p>
                        )}
                      </div>
                      
                      {/* Price Display */}
                      {booking.totalAmount > 0 && (
                        <div className="mt-2 md:mt-0 bg-emerald-50 border border-emerald-100 px-4 py-2 rounded-lg">
                          <div className="text-sm text-emerald-700 mb-1">Total</div>
                          <div className="text-lg font-bold text-gray-800">
                            ₹{booking.totalAmount.toLocaleString('en-IN')}
                          </div>
                        </div>
                      )}
                    </div>
                    
                    {/* Booking Information Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-6">
                      <div className="bg-gray-50 p-4 rounded-lg flex items-center gap-3 border border-gray-100">
                        <div className="bg-yellow-100 p-2 rounded-lg">
                          <Calendar className="h-5 w-5 text-yellow-600" />
                        </div>
                        <div>
                          <p className="text-sm text-gray-500">Check-in</p>
                          <p className="font-medium text-gray-800">{formatDate(booking.checkIn)}</p>
                          {booking.checkInTime && (
                            <p className="text-xs text-gray-500">
                              {formatTimeFor12Hour(booking.checkInTime)}
                            </p>
                          )}
                        </div>
                      </div>
                      
                      <div className="bg-gray-50 p-4 rounded-lg flex items-center gap-3 border border-gray-100">
                        <div className="bg-yellow-100 p-2 rounded-lg">
                          <Calendar className="h-5 w-5 text-yellow-600" />
                        </div>
                        <div>
                          <p className="text-sm text-gray-500">Check-out</p>
                          <p className="font-medium text-gray-800">{formatDate(booking.checkOut)}</p>
                          {booking.checkOutTime && (
                            <p className="text-xs text-gray-500">
                              {formatTimeFor12Hour(booking.checkOutTime)}
                            </p>
                          )}
                        </div>
                      </div>
                      
                      <div className="bg-gray-50 p-4 rounded-lg flex items-center gap-3 border border-gray-100 sm:col-span-2 lg:col-span-1">
                        <div className="bg-yellow-100 p-2 rounded-lg">
                          <Users className="h-5 w-5 text-yellow-600" />
                        </div>
                        <div>
                          <p className="text-sm text-gray-500">Guests</p>
                          <p className="font-medium text-gray-800">{Number(booking.guests) > 0 ? `${booking.guests} ${booking.guests === 1 ? 'Guest' : 'Guests'}` : '—'}</p>
                          {booking.infants > 0 && (
                            <p className="text-xs text-gray-500">+ {booking.infants} infant{booking.infants > 1 ? 's' : ''}</p>
                          )}
                        </div>
                      </div>
                    </div>
                    
                    {/* Additional Booking Info */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">
                      <div className="bg-gray-50 p-3 rounded-lg border border-gray-100">
                        <p className="text-sm text-gray-500">Guest Name</p>
                        <p className="font-medium text-gray-800">{booking.guestName || 'Not specified'}</p>
                      </div>

                      <div className="bg-gray-50 p-3 rounded-lg border border-gray-100">
                        <p className="text-sm text-gray-500">Booking ID</p>
                        <p className="font-medium text-gray-800" title={booking.id ?? booking._id}>
                          #{getBookingRef(booking)}
                        </p>
                      </div>

                      <div className="bg-gray-50 p-3 rounded-lg border border-gray-100">
                        <p className="text-sm text-gray-500">Duration</p>
                        <p className="font-medium text-gray-800">{Number(booking.totalDays) > 0 ? `${booking.totalDays} ${booking.totalDays === 1 ? 'Night' : 'Nights'}` : '—'}</p>
                      </div>
                    </div>

                    {booking.createdAt && (
                      <p className="text-xs text-gray-500 mt-2">
                        Booked on {formatTimestampIST(booking.createdAt)}
                      </p>
                    )}

                    {/* Expiry Information - Show only for expired bookings */}
                    {booking.status === 'expired' && booking.expiredAt && (
                      <div className="mt-4 p-3 bg-orange-50 border border-orange-200 rounded-lg">
                        <div className="flex items-center gap-2">
                          <Clock className="h-4 w-4 text-orange-600" />
                          <p className="text-sm text-orange-700">
                            <span className="font-medium">Expired on:</span> {formatDate(booking.expiredAt)}
                          </p>
                        </div>
                        <p className="text-xs text-orange-600 mt-1">
                          This booking has expired as the checkout date has passed.
                        </p>
                      </div>
                    )}
                    
                    {/* Payment Info & Actions */}
                    <div className="mt-6 pt-5 border-t border-gray-200 flex flex-col sm:flex-row sm:justify-between items-start sm:items-center gap-4">
                      <div className="flex items-center gap-2">
                        <CreditCard className="h-5 w-5 text-yellow-600" />
                        <span className="text-gray-600">{booking.paymentMethod || 'Payment method not specified'}</span>
                        {booking.isPaid && (
                          <span className="ml-2 inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                            Paid
                          </span>
                        )}
                      </div>
                      
                      <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
                        <button 
                          onClick={() => navigate(`/booking/${booking.id ?? booking._id}`, { 
                            state: { 
                              bookingId: booking.id ?? booking._id,
                              villaName: booking.villaName,
                              villaImage: coverSrc(booking.villaName)
                            }
                          })} 
                          className="flex-1 sm:flex-none bg-yellow-600 text-white px-6 py-3 rounded-lg hover:bg-yellow-700 transition-colors duration-300 flex items-center justify-center gap-2 font-medium"
                        >
                          View Details
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
        <PaginationControls {...pagination} onPageChange={setPage} />
      </div>
    </div>
    </>
  );
};

export default MyBookings;
