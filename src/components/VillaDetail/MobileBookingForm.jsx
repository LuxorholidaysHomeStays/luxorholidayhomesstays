import React, { useEffect, useMemo, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Info,
  Loader2,
  Minus,
  Plus,
  Shield,
  Users,
  X,
} from "lucide-react"
import { toast } from "../../utils/toast"
import { fetchQuoteCached } from "../../utils/apiClient"
import { daysBetween, eachDay, isWeekendDay, minCheckInYMD, parseDay } from "../../utils/date"
import { fetchVillaOffers, lowestOfferAmountForDate } from "../../utils/offersApi"
import { useServerRecovery } from "../../context/ServerStatusContext"

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
]

const toYMD = (d) => {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

const formatShortDay = (ymd, withYear = false) => {
  const d = parseDay(ymd)
  if (!d) return ""
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
  })
}

const compactPrice = (val) => {
  const n = Number(val) || 0
  if (n <= 0) return ""
  if (n >= 1000) {
    const k = n / 1000
    return `₹${Number.isInteger(k) ? k : k.toFixed(1)}k`
  }
  return `₹${n}`
}

const OPAL_PACKAGES = [
  {
    id: "standard_full",
    name: "Standard Full Villa",
    badge: "Up to 10 Guests",
    desc: "Day-based rates (Mon–Thu ₹40k, Fri/Sun ₹45k, Sat ₹65k). All 4 bedrooms & amenities.",
  },
  {
    id: "villa_horizon_suite",
    name: "Villa + Horizon Suite",
    badge: "Up to 12 Guests",
    desc: "Full villa plus Horizon Suite (+₹25,000/night). Entire property unlocked.",
  },
  {
    id: "midweek_couple_regular",
    name: "Midweek Couple's Retreat",
    badge: "2 Adults · Mon–Thu",
    desc: "₹35,000/night. 1 bedroom open with common amenities; other rooms locked.",
  },
  {
    id: "midweek_couple_horizon",
    name: "Midweek Couple's + Horizon",
    badge: "2 Adults · Mon–Thu",
    desc: "₹60,000/night (₹35k + ₹25k). Horizon Suite plus common amenities.",
  },
  {
    id: "midweek_family",
    name: "Midweek Family Stay",
    badge: "Up to 5 Guests · Min 3 Nights",
    desc: "₹35,000/night. Up to 3 sleeping rooms prepared; remaining bedrooms locked.",
  },
]

const IST_YMD_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

const entryToYMD = (val) => {
  const s = String(val || "").trim()
  if (!s) return ""
  if (!s.includes("T")) return s.slice(0, 10)
  const dt = new Date(s)
  if (Number.isNaN(dt.getTime())) return s.slice(0, 10)
  return IST_YMD_FORMATTER.format(dt)
}

/**
 * Mobile-only booking bottom sheet for the Luxor gold/cream theme.
 * Flow: Step 1 — pick dates (and Opal package, when applicable);
 *       Step 2 — pick guests (adults / children / infants), review price, proceed.
 */
export default function MobileBookingForm({
  villa,
  checkInDate,
  checkOutDate,
  onDateChange,
  adults = 1,
  children = 0,
  infants = 0,
  onGuestChange,
  blockedDates = [],
  blockedDatesError = false,
  onRetryBlockedDates,
  offersError = false,
  onRetryOffers,
  isSignedIn = false,
  userData = null,
  villaOffers: villaOffersProp,
  onClose,
}) {
  const navigate = useNavigate()
  const [step, setStep] = useState(1)

  const isOpal = (villa?.name || "").trim().toLowerCase() === "opal villa"
  const [selectedPackage, setSelectedPackage] = useState("standard_full")
  const [includeHorizonSuite, setIncludeHorizonSuite] = useState(false)

  const weekdayPrice = isOpal ? 40000 : Number(villa?.weekdayPrice) || Number(villa?.price) || 0
  const weekendPrice = isOpal ? 65000 : Number(villa?.weekendPrice) || weekdayPrice

  const hasOffersProp = Array.isArray(villaOffersProp)
  const [fetchedOffers, setFetchedOffers] = useState([])
  const offersReloadRef = useRef(null)
  useEffect(() => {
    if (hasOffersProp) return
    let cancelled = false
    if (!villa?.name) return
    const loadOffers = () => {
      fetchVillaOffers(villa.name).then((res) => {
        if (!cancelled) setFetchedOffers(res.offers || [])
      })
    }
    offersReloadRef.current = loadOffers
    loadOffers()
    return () => {
      cancelled = true
      offersReloadRef.current = null
    }
  }, [villa?.name, hasOffersProp])
  useServerRecovery(() => {
    offersReloadRef.current?.()
  })
  const villaOffers = hasOffersProp ? villaOffersProp : fetchedOffers

  const isPromoSelected = [
    "midweek_couple_regular",
    "midweek_couple_horizon",
    "midweek_family",
  ].includes(selectedPackage)
  const horizonSelected =
    includeHorizonSuite ||
    selectedPackage === "villa_horizon_suite" ||
    selectedPackage === "midweek_couple_horizon"

  const today = useMemo(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), now.getDate())
  }, [])
  const todayStr = useMemo(() => toYMD(today), [today])

  const [viewYear, setViewYear] = useState(() => {
    const d = parseDay(checkInDate) || today
    return d.getFullYear()
  })
  const [viewMonth, setViewMonth] = useState(() => {
    const d = parseDay(checkInDate) || today
    return d.getMonth()
  })

  useEffect(() => {
    const d = parseDay(checkInDate)
    if (d) {
      setViewYear(d.getFullYear())
      setViewMonth(d.getMonth())
    }
  }, [checkInDate])

  const horizonExtra =
    horizonSelected && selectedPackage !== "midweek_couple_horizon" ? 25000 : 0

  const nightlyBase = (day) => {
    if (!isOpal) return isWeekendDay(day) ? weekendPrice : weekdayPrice
    if (selectedPackage === "midweek_couple_regular" || selectedPackage === "midweek_family") {
      return 35000
    }
    if (selectedPackage === "midweek_couple_horizon") return 60000
    const dow = day.getDay()
    const tier = dow === 6 ? 65000 : dow === 5 || dow === 0 ? 45000 : 40000
    return tier + horizonExtra
  }

  let maxGuests = Number(villa?.guests) || 10
  if (isOpal) {
    if (selectedPackage === "midweek_couple_regular" || selectedPackage === "midweek_couple_horizon") {
      maxGuests = 2
    } else if (selectedPackage === "midweek_family") {
      maxGuests = 5
    } else if (horizonSelected) {
      maxGuests = 12
    } else {
      maxGuests = 10
    }
  }

  useEffect(() => {
    if (adults + children > maxGuests) {
      const excess = adults + children - maxGuests
      const newChildren = Math.max(0, children - excess)
      const remaining = adults + newChildren - maxGuests
      const newAdults = Math.max(1, adults - Math.max(0, remaining))
      onGuestChange?.(newAdults, newChildren, infants)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maxGuests])

  const totalNights =
    checkInDate && checkOutDate ? daysBetween(checkInDate, checkOutDate) : 0

  // Server quote (same endpoint as the desktop form). The server owns the
  // service fee / GST split; until it returns we avoid inventing numbers.
  const [quote, setQuote] = useState(null)
  const [quoteError, setQuoteError] = useState("")

  useEffect(() => {
    let cancelled = false
    setQuote(null)
    setQuoteError("")

    const villaId = villa?.id || villa?._id
    if (!villaId || !checkInDate || !checkOutDate) return

    const quotePayload = {
      villaId,
      checkIn: checkInDate,
      checkOut: checkOutDate,
      package: isOpal ? selectedPackage : undefined,
      includeHorizonSuite: isOpal
        ? includeHorizonSuite ||
          selectedPackage === "villa_horizon_suite" ||
          selectedPackage === "midweek_couple_horizon"
        : undefined,
    }

    fetchQuoteCached(quotePayload)
      .then((data) => {
        if (!cancelled) {
          if (data?.breakdown) {
            setQuote(data.breakdown)
            setQuoteError("")
          } else if (data?.error) {
            setQuoteError(data.error)
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setQuote(null)
          setQuoteError("Unable to calculate the price right now. Please try again.")
        }
      })

    return () => {
      cancelled = true
    }
  }, [villa?.id, villa?._id, checkInDate, checkOutDate, selectedPackage, includeHorizonSuite, isOpal])

  const localBase = (() => {
    if (!checkInDate || !checkOutDate || totalNights <= 0) return weekdayPrice
    let total = 0
    eachDay(checkInDate, checkOutDate).forEach((day) => {
      const ymd = toYMD(day)
      const base = nightlyBase(day)
      if (!isPromoSelected && !horizonSelected && villaOffers?.length) {
        const offer = lowestOfferAmountForDate(villaOffers, villa?.name, ymd)
        total += offer > 0 && offer < base ? offer : base
      } else {
        total += base
      }
    })
    return total
  })()

  const estServiceFee = Math.round(localBase * 0.05)
  const estTaxAmount = Math.round((localBase + estServiceFee) * 0.18)
  const estGrandTotal = localBase + estServiceFee + estTaxAmount

  const baseAccommodationTotal = quote?.base ?? localBase
  const serviceFee = quote?.serviceFee ?? estServiceFee
  const taxAmount = quote?.gstAmount ?? estTaxAmount
  const grandTotal = quote?.total ?? estGrandTotal
  const pricingPending = !quote
  const [proceeding, setProceeding] = useState(false)

  useEffect(() => {
    setProceeding(false)
  }, [checkInDate, checkOutDate, adults, children, infants, selectedPackage, includeHorizonSuite])

  const [nowTick, setNowTick] = useState(Date.now())

  const activeBlockedEntries = useMemo(() => {
    if (!blockedDates) return []
    const arr = blockedDates instanceof Set ? Array.from(blockedDates) : Array.isArray(blockedDates) ? blockedDates : []
    return arr.filter((b) => {
      if (b && typeof b === "object" && b.type === "lock" && b.expiresAt) {
        const exp = Date.parse(b.expiresAt)
        return Number.isNaN(exp) ? true : exp > nowTick
      }
      return true
    })
  }, [blockedDates, nowTick])

  useEffect(() => {
    const arr = blockedDates instanceof Set ? Array.from(blockedDates) : Array.isArray(blockedDates) ? blockedDates : []
    const nextExpiry = arr
      .filter((b) => b && typeof b === "object" && b.type === "lock" && b.expiresAt)
      .map((b) => Date.parse(b.expiresAt))
      .filter((t) => Number.isFinite(t) && t > Date.now())
      .sort((a, b) => a - b)[0]
    if (!nextExpiry) return
    const delay = Math.max(250, nextExpiry - Date.now() + 250)
    const timer = setTimeout(() => setNowTick(Date.now()), delay)
    return () => clearTimeout(timer)
  }, [blockedDates, nowTick])

  const normalizedBlocks = useMemo(() => {
    return activeBlockedEntries
      .map((entry) => {
        if (typeof entry === "string") {
          const d = entryToYMD(entry)
          return d ? { ci: d, co: d, single: true, type: "booking" } : null
        }
        if (entry && typeof entry === "object") {
          const ci = entryToYMD(entry.checkIn || entry.startDate)
          const co = entryToYMD(entry.checkOut || entry.endDate)
          if (ci && co) return { ci, co, single: false, type: entry.type || "booking" }
          if (ci) return { ci, co: ci, single: true, type: entry.type || "booking" }
        }
        return null
      })
      .filter(Boolean)
  }, [activeBlockedEntries])

  const getBlockInfo = (ymd) => {
    for (const b of normalizedBlocks) {
      if (b.single ? ymd === b.ci : ymd >= b.ci && ymd < b.co) {
        return { isBlocked: true, type: b.type }
      }
    }
    return { isBlocked: false, type: null }
  }

  const doesRangeOverlapBlocked = (startYmd, endYmd) => {
    if (!startYmd || !endYmd) return false
    for (const b of normalizedBlocks) {
      if (b.single) {
        if (b.ci >= startYmd && b.ci < endYmd) return true
      } else if (startYmd < b.co && b.ci < endYmd) {
        return true
      }
    }
    return false
  }

  const hasInvalidMidweekNights = (startYmd, endYmd) => {
    if (!startYmd || !endYmd) return false
    return eachDay(startYmd, endYmd).some((d) => {
      const dow = d.getDay()
      if (selectedPackage === "midweek_family") {
        return dow === 5 || dow === 6
      }
      return dow === 0 || dow === 5 || dow === 6
    })
  }

  const priceForDate = (ymd) => {
    const day = parseDay(ymd)
    const base = day ? nightlyBase(day) : weekdayPrice
    if (isPromoSelected || horizonSelected) return { base, offer: 0, final: base }
    const offer = lowestOfferAmountForDate(villaOffers, villa?.name, ymd)
    const final = offer > 0 && offer < base ? offer : base
    return { base, offer: final < base ? final : 0, final }
  }

  const cells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1)
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
    const startOffset = (firstOfMonth.getDay() + 6) % 7
    const list = []
    for (let i = 0; i < startOffset; i += 1) list.push(null)
    const pickingCheckout = Boolean(checkInDate && !checkOutDate)
    const minCheckIn = minCheckInYMD()
    for (let day = 1; day <= daysInMonth; day += 1) {
      const d = new Date(viewYear, viewMonth, day)
      const ymd = toYMD(d)
      const isPast = ymd < minCheckIn
      const blockInfo = getBlockInfo(ymd)
      const isBlocked = blockInfo.isBlocked
      const isMidweekBlocked =
        isOpal &&
        selectedPackage.startsWith("midweek_") &&
        (selectedPackage === "midweek_family"
          ? d.getDay() === 5 || d.getDay() === 6
          : d.getDay() === 0 || d.getDay() === 5 || d.getDay() === 6)
      const validCheckoutTarget =
        pickingCheckout &&
        !isPast &&
        ymd > checkInDate &&
        !doesRangeOverlapBlocked(checkInDate, ymd) &&
        !(isOpal && selectedPackage.startsWith("midweek_") && hasInvalidMidweekNights(checkInDate, ymd))
      const priceInfo = !isPast && (!isBlocked || validCheckoutTarget) && !isMidweekBlocked ? priceForDate(ymd) : { base: 0, offer: 0, final: 0 }
      list.push({
        day,
        ymd,
        disabled: isPast || ((isBlocked || isMidweekBlocked) && !validCheckoutTarget),
        isBlocked,
        blockType: blockInfo.type,
        price: priceInfo.final,
        basePrice: priceInfo.base,
        hasOffer: priceInfo.offer > 0,
      })
    }
    return list
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewYear, viewMonth, today, normalizedBlocks, villaOffers, selectedPackage, includeHorizonSuite, isOpal, weekdayPrice, weekendPrice, checkInDate, checkOutDate])

  const canGoPrev =
    viewYear > today.getFullYear() ||
    (viewYear === today.getFullYear() && viewMonth > today.getMonth())

  const handlePrevMonth = () => {
    if (!canGoPrev) return
    if (viewMonth === 0) {
      setViewYear((y) => y - 1)
      setViewMonth(11)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1)
      setViewMonth(0)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const handleSelectDay = (cell) => {
    if (!cell || cell.disabled) return
    if (!checkInDate || (checkInDate && checkOutDate)) {
      onDateChange?.(cell.ymd, "")
      return
    }
    if (cell.ymd <= checkInDate) {
      onDateChange?.(cell.ymd, "")
      return
    }
    if (doesRangeOverlapBlocked(checkInDate, cell.ymd)) {
      toast.warning("Some dates in your selected range are already booked. Please choose available dates.")
      onDateChange?.(cell.ymd, "")
      return
    }
    if (isOpal && selectedPackage.startsWith("midweek_") && hasInvalidMidweekNights(checkInDate, cell.ymd)) {
      toast.warning(
        selectedPackage === "midweek_family"
          ? "Midweek Family Stay is valid for Sunday–Thursday nights only."
          : "Midweek packages are valid for Monday–Thursday nights only."
      )
      onDateChange?.("", "")
      return
    }
    onDateChange?.(checkInDate, cell.ymd)
  }

  const handleClearDates = () => {
    onDateChange?.("", "")
  }

  const selectPackage = (pkg) => {
    if (selectedPackage === pkg.id) return
    setSelectedPackage(pkg.id)
    setIncludeHorizonSuite(
      pkg.id === "villa_horizon_suite" || pkg.id === "midweek_couple_horizon"
    )
    onDateChange?.("", "")
    setStep(1)
    toast.info(`Switched to ${pkg.name}. Please select your stay dates.`)
  }

  const goToGuests = () => {
    if (!checkInDate || !checkOutDate) {
      toast.warning("Please select your check-in and check-out dates.")
      return
    }
    if (totalNights < 1) {
      toast.warning("Check-out date must be at least 1 day after check-in.")
      return
    }
    if (totalNights >= 28) {
      toast.info("Stays of 28 nights or longer require a custom quotation. Please call our concierge.")
      return
    }
    if (isOpal) {
      if (totalNights < 2) {
        toast.warning("Opal Villa requires a minimum stay of 2 nights.")
        return
      }
      if (selectedPackage === "midweek_family" && totalNights < 3) {
        toast.warning("Midweek Family Stay requires a minimum stay of 3 nights.")
        return
      }
      if (selectedPackage.startsWith("midweek_") && hasInvalidMidweekNights(checkInDate, checkOutDate)) {
        toast.warning(
          selectedPackage === "midweek_family"
            ? "Midweek Family Stay is valid for Sunday–Thursday nights only."
            : "Midweek packages are valid for Monday–Thursday nights only."
        )
        return
      }
    }
    setStep(2)
  }

  const handleProceedToBooking = () => {
    if (proceeding) return
    setProceeding(true)
    setTimeout(() => setProceeding(false), 2000)
    if (!checkInDate || !checkOutDate) {
      toast.warning("Please select your check-in and check-out dates.")
      setStep(1)
      return
    }
    if (totalNights < 1) {
      toast.warning("Check-out date must be at least 1 day after check-in.")
      setStep(1)
      return
    }
    if (totalNights >= 28) {
      toast.info("Stays of 28 nights or longer require a custom quotation. Please call our concierge.")
      return
    }
    if (isOpal) {
      if (totalNights < 2) {
        toast.warning("Opal Villa requires a minimum stay of 2 nights.")
        return
      }
      if (selectedPackage === "midweek_family" && totalNights < 3) {
        toast.warning("Midweek Family Stay requires a minimum stay of 3 nights.")
        return
      }
      if (selectedPackage.startsWith("midweek_") && hasInvalidMidweekNights(checkInDate, checkOutDate)) {
        toast.warning(
          selectedPackage === "midweek_family"
            ? "Midweek Family Stay is valid for Sunday–Thursday nights only."
            : "Midweek packages are valid for Monday–Thursday nights only."
        )
        return
      }
    }

    const totalGuests = adults + children
    if (totalGuests > maxGuests) {
      toast.warning(`This package accommodates a maximum of ${maxGuests} guests.`)
      return
    }

    const hasHorizon =
      isOpal &&
      (includeHorizonSuite ||
        selectedPackage === "villa_horizon_suite" ||
        selectedPackage === "midweek_couple_horizon")

    const bookingPayload = {
      villaId: villa?._id || villa?.id,
      villaName: villa?.name,
      location: villa?.location || "",
      checkInDate,
      checkOutDate,
      checkIn: checkInDate,
      checkOut: checkOutDate,
      totalNights,
      totalDays: totalNights,
      adults,
      children,
      infants,
      guests: totalGuests,
      pricePerNight: weekdayPrice,
      weekendPrice,
      package: isOpal ? selectedPackage : undefined,
      includeHorizonSuite: hasHorizon,
      breakdown: {
        basePrice: baseAccommodationTotal,
        serviceFee,
        taxAmount,
        total: grandTotal,
        discountAmount: quote?.discountAmount || 0,
        discountRate: quote?.discountRate || 0,
        requiresApproval: quote?.requiresApproval || false,
      },
      totalAmount: grandTotal,
      guestName: userData?.name || "",
      email: userData?.email || "",
      phone: userData?.phoneNumber || userData?.phone || "",
      countryCode: "+91",
    }

    localStorage.setItem("pendingBookingReview", JSON.stringify(bookingPayload))
    localStorage.removeItem(`bookingHoldExpiry:${bookingPayload.villaId}:${checkInDate}:${checkOutDate}`)
    localStorage.setItem("pendingBookingData", JSON.stringify(bookingPayload))

    const isAuth = isSignedIn || Boolean(userData) || Boolean(localStorage.getItem("authToken"))

    if (!isAuth) {
      toast.warning("Please sign in to complete your booking.")
      navigate("/sign-in", {
        state: {
          from: "/booking-review",
          bookingData: bookingPayload,
        },
      })
      return
    }

    navigate("/booking-review", {
      state: { bookingData: bookingPayload },
    })
  }

  const guestsSummary = [
    adults > 0 ? `${adults} Adult${adults > 1 ? "s" : ""}` : "",
    children > 0 ? `${children} Child${children > 1 ? "ren" : ""}` : "",
    infants > 0 ? `${infants} Infant${infants > 1 ? "s" : ""}` : "",
  ]
    .filter(Boolean)
    .join(" · ")

  const dateSummary =
    checkInDate && checkOutDate
      ? `${formatShortDay(checkInDate)} — ${formatShortDay(checkOutDate, true)}`
      : "Select dates"

  const step1Ready =
    Boolean(checkInDate) && Boolean(checkOutDate) && totalNights >= 1

  const proceedDisabled =
    pricingPending ||
    proceeding ||
    quote?.isAvailable === false ||
    Boolean(quoteError) ||
    !quote

  return (
    <div
      className="md:hidden flex flex-col max-h-[78dvh] bg-[#FAF8F5] text-[#1A1A1A]"
      style={{ fontFamily: "'Outfit', sans-serif" }}
    >
      {/* Drag handle + header */}
      <div className="shrink-0 px-4 pt-2 pb-2.5 bg-[#FAF8F5] border-b border-[#EDE6D8]">
        <div className="flex justify-center pb-2">
          <span className="w-10 h-1 rounded-full bg-[#D8D0C0]" />
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-[17px] font-bold tracking-[-0.02em] text-[#1A1A1A] leading-tight truncate">
              {step === 1 ? "Select your dates" : "Guests & price"}
            </h3>
            <p className="text-[11.5px] text-[#7A746A] mt-0.5 truncate">
              {villa?.name || "Luxury Villa"} · Step {step} of 2
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking form"
            className="w-9 h-9 rounded-full bg-white border border-[#EDE6D8] flex items-center justify-center text-[#1A1A1A] shrink-0 active:scale-95 transition-transform"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step indicator */}
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setStep(1)}
            className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-[11.5px] font-bold border transition-colors ${
              step === 1
                ? "bg-gradient-to-r from-[#D4AF37] to-[#A67C16] text-white border-transparent shadow-[0_4px_12px_rgba(184,138,30,0.28)]"
                : "bg-white text-[#9F7514] border-[#E8DFCC]"
            }`}
          >
            <span
              className={`w-4 h-4 rounded-full text-[9px] flex items-center justify-center font-bold ${
                step === 1 ? "bg-white/25 text-white" : "bg-[#F5ECD8] text-[#9F7514]"
              }`}
            >
              1
            </span>
            Dates
          </button>
          <button
            type="button"
            onClick={() => {
              if (step === 1) goToGuests()
              else setStep(2)
            }}
            className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-[11.5px] font-bold border transition-colors ${
              step === 2
                ? "bg-gradient-to-r from-[#D4AF37] to-[#A67C16] text-white border-transparent shadow-[0_4px_12px_rgba(184,138,30,0.28)]"
                : "bg-white text-[#9F7514] border-[#E8DFCC]"
            }`}
          >
            <span
              className={`w-4 h-4 rounded-full text-[9px] flex items-center justify-center font-bold ${
                step === 2 ? "bg-white/25 text-white" : "bg-[#F5ECD8] text-[#9F7514]"
              }`}
            >
              2
            </span>
            Guests &amp; Price
          </button>
        </div>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-2.5">
        {step === 1 && (
          <div className="space-y-2.5">
            {offersError && !isPromoSelected && (
              <p className="text-[11px] text-[#7A746A] bg-white border border-[#ECE6DA] rounded-xl px-3 py-2">
                Offer prices couldn&apos;t be checked right now.{" "}
                <button
                  type="button"
                  onClick={() => onRetryOffers?.()}
                  className="underline font-semibold text-[#9F7514]"
                >
                  Retry
                </button>
              </p>
            )}

            {/* Opal Villa packages */}
            {isOpal && (
              <div className="rounded-[22px] bg-white border border-[#E8DFCC] p-3.5 shadow-[0_2px_10px_rgba(26,26,26,0.03)]">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-[11px] font-bold text-[#1A1A1A] uppercase tracking-wider flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-[#B88A1E]" />
                    Select Stay Package
                  </span>
                  <span className="text-[10px] font-semibold text-[#9F7514] bg-[#FFF6DF] px-2 py-0.5 rounded-full">
                    Villa Opal Plan
                  </span>
                </div>
                <div className="space-y-2">
                  {OPAL_PACKAGES.map((pkg) => {
                    const active = selectedPackage === pkg.id
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => selectPackage(pkg)}
                        className={`w-full text-left rounded-2xl border px-3 py-2.5 transition-all ${
                          active
                            ? "border-[#D4AF37] bg-[#FFFBF0] ring-1 ring-[#D4AF37]/60"
                            : "border-[#EDE6D8] bg-white"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                                active
                                  ? "border-[#B88A1E] bg-[#B88A1E]"
                                  : "border-[#D8D0C0] bg-white"
                              }`}
                            >
                              {active && <Check className="w-2.5 h-2.5 text-white" />}
                            </span>
                            <span className="text-[12px] font-bold text-[#1A1A1A] truncate">
                              {pkg.name}
                            </span>
                          </span>
                          <span className="text-[9.5px] font-semibold text-[#7A746A] bg-[#FAF8F5] border border-[#EDE6D8] px-2 py-0.5 rounded-full shrink-0">
                            {pkg.badge}
                          </span>
                        </div>
                        <p className="text-[10.5px] text-[#7A746A] mt-1 pl-6 leading-relaxed">
                          {pkg.desc}
                        </p>
                      </button>
                    )
                  })}
                </div>
                {selectedPackage === "standard_full" && (
                  <label className="mt-2.5 flex items-center justify-between gap-3 rounded-2xl bg-[#FAF8F5] border border-[#EDE6D8] px-3 py-2.5 cursor-pointer">
                    <div>
                      <span className="block text-[11.5px] font-bold text-[#1A1A1A]">
                        Add Horizon Suite (+₹25,000 / night)
                      </span>
                      <span className="text-[10px] text-[#7A746A]">Expands capacity to 12 guests</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={includeHorizonSuite}
                      onChange={(e) => setIncludeHorizonSuite(e.target.checked)}
                      className="w-4 h-4 accent-[#B88A1E] rounded cursor-pointer"
                    />
                  </label>
                )}
              </div>
            )}

            {/* Date summary cards */}
            <div className="grid grid-cols-2 gap-2.5">
              <div
                className={`rounded-[16px] bg-white px-3 py-2 border shadow-[0_1px_6px_rgba(26,26,26,0.03)] transition-colors ${
                  checkInDate ? "border-[#D4AF37]" : "border-[#ECE6DA]"
                }`}
              >
                <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#8C8373]">
                  <Calendar className="w-3 h-3 text-[#B88A1E]" />
                  Check-in
                </span>
                <span
                  className={`block text-[14px] font-bold mt-1 ${
                    checkInDate ? "text-[#1A1A1A]" : "text-[#A9A192]"
                  }`}
                >
                  {checkInDate ? formatShortDay(checkInDate, true) : "Add date"}
                </span>
              </div>
              <div
                className={`rounded-[16px] bg-white px-3 py-2 border shadow-[0_1px_6px_rgba(26,26,26,0.03)] transition-colors ${
                  checkOutDate ? "border-[#D4AF37]" : "border-[#ECE6DA]"
                }`}
              >
                <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#8C8373]">
                  <Calendar className="w-3 h-3 text-[#B88A1E]" />
                  Check-out
                </span>
                <span
                  className={`block text-[14px] font-bold mt-1 ${
                    checkOutDate ? "text-[#1A1A1A]" : "text-[#A9A192]"
                  }`}
                >
                  {checkOutDate ? formatShortDay(checkOutDate, true) : "Add date"}
                </span>
              </div>
            </div>

            {blockedDatesError && (
              <div
                className="p-3 bg-amber-50 border border-amber-200 rounded-2xl text-[11px] text-amber-800 font-medium flex items-start gap-2"
                role="alert"
              >
                <Info className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                <span className="flex-1">
                  Live availability couldn&apos;t be loaded, so some dates may already be taken.
                </span>
                <button
                  type="button"
                  onClick={() => onRetryBlockedDates?.()}
                  className="shrink-0 underline font-semibold text-amber-900"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Inline mobile calendar */}
            <div className="rounded-[18px] bg-white border border-[#ECE6DA] p-3 shadow-[0_2px_8px_rgba(26,26,26,0.03)]">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <p className="text-[11px] font-bold text-[#1A1A1A] uppercase tracking-wider">
                    {checkInDate && checkOutDate
                      ? `${totalNights} Night${totalNights > 1 ? "s" : ""} selected`
                      : checkInDate
                      ? "Now select check-out"
                      : "Tap check-in date"}
                  </p>
                  <p className="text-[10.5px] text-[#7A746A] mt-0.5">
                    Nightly rates shown under each date
                  </p>
                </div>
                {(checkInDate || checkOutDate) && (
                  <button
                    type="button"
                    onClick={handleClearDates}
                    className="text-[11px] font-semibold text-[#9F7514] underline underline-offset-2 px-1 py-1"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="flex items-center justify-center gap-4 mb-2">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  disabled={!canGoPrev}
                  aria-label="Previous month"
                  className="w-8 h-8 rounded-full bg-[#FAF8F5] border border-[#EDE6D8] flex items-center justify-center text-[#1A1A1A] disabled:opacity-35"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-[15px] font-bold text-[#1A1A1A] min-w-[140px] text-center">
                  {MONTH_NAMES[viewMonth]} {viewYear}
                </span>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  aria-label="Next month"
                  className="w-8 h-8 rounded-full bg-[#FAF8F5] border border-[#EDE6D8] flex items-center justify-center text-[#1A1A1A]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1.5 mb-2 text-center">
                {WEEKDAYS.map((w) => (
                  <span key={w} className="text-[10.5px] font-semibold text-[#8C8373]">
                    {w}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-y-1.5 gap-x-1">
                {cells.map((cell, idx) => {
                  if (!cell) return <div key={`empty-${idx}`} />
                  const isStart = checkInDate && cell.ymd === checkInDate
                  const isEnd = checkOutDate && cell.ymd === checkOutDate
                  const inRange =
                    checkInDate && checkOutDate && cell.ymd > checkInDate && cell.ymd < checkOutDate
                  const isToday = cell.ymd === todayStr

                  return (
                    <button
                      key={cell.ymd}
                      type="button"
                      disabled={cell.disabled}
                      onClick={() => handleSelectDay(cell)}
                      className="flex flex-col items-center gap-0.5 focus:outline-none disabled:cursor-not-allowed"
                    >
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center text-[12px] font-semibold transition-all ${
                          isStart || isEnd
                            ? "bg-gradient-to-br from-[#D4AF37] to-[#A67C16] text-white shadow-[0_4px_12px_rgba(184,138,30,0.38)] scale-[1.03]"
                            : inRange
                            ? "bg-[#D4AF37]/18 text-[#1A1A1A] border border-[#D4AF37]/40"
                            : cell.disabled
                            ? "bg-[#EFEAE0]/60 text-[#B8B0A0] line-through"
                            : isToday
                            ? "bg-white text-[#1A1A1A] border-[1.5px] border-[#B88A1E]"
                            : "bg-white text-[#1A1A1A] border border-[#ECE6DA] shadow-[0_1px_4px_rgba(26,26,26,0.03)] active:scale-95"
                        }`}
                      >
                        {cell.day}
                      </span>
                      {!cell.disabled && cell.price > 0 ? (
                        <span
                          className={`text-[9px] font-medium leading-none flex flex-col items-center ${
                            isStart || isEnd
                              ? "text-[#9F7514] font-bold"
                              : cell.hasOffer
                              ? "text-emerald-600 font-semibold"
                              : "text-[#7A746A]"
                          }`}
                        >
                          {cell.hasOffer && cell.basePrice > cell.price && (
                            <span className="text-[7px] text-[#9A9285] line-through leading-none">
                              {compactPrice(cell.basePrice)}
                            </span>
                          )}
                          <span>{compactPrice(cell.price)}</span>
                        </span>
                      ) : cell.isBlocked ? (
                        <span className={`text-[8.5px] leading-none ${cell.blockType === "lock" ? "text-amber-600" : "text-red-400"}`}>
                          {cell.blockType === "lock" ? "Hold" : "Full"}
                        </span>
                      ) : (
                        <span className="h-[10px]" />
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Nightly rate hint */}
            <p className="text-[11px] text-[#7A746A] px-1">
              {isOpal && isPromoSelected
                ? `Package rate: ₹${nightlyBase(new Date()).toLocaleString("en-IN")} / night`
                : `Weekdays ₹${weekdayPrice.toLocaleString("en-IN")} · Weekends ₹${weekendPrice.toLocaleString("en-IN")} / night`}
            </p>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-2.5">
            {/* Date summary with edit */}
            <div className="rounded-[22px] bg-white border border-[#ECE6DA] px-4 py-3 flex items-center justify-between gap-3 shadow-[0_2px_10px_rgba(26,26,26,0.03)]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#FFF6DF] flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4 text-[#B88A1E]" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8C8373]">
                    Stay dates
                  </p>
                  <p className="text-[12.5px] font-bold text-[#1A1A1A] truncate">{dateSummary}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="shrink-0 text-[11.5px] font-bold text-[#9F7514] bg-[#FFF6DF] border border-[#E8D9B5] px-3 py-1.5 rounded-full"
              >
                Edit
              </button>
            </div>

            {/* Guests card */}
            <div className="rounded-[18px] bg-white border border-[#ECE6DA] p-3 shadow-[0_2px_8px_rgba(26,26,26,0.03)]">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-bold text-[#1A1A1A] uppercase tracking-wider flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#B88A1E]" />
                  Guests
                </span>
                <span className="text-[10px] font-semibold text-[#7A746A] bg-[#FAF8F5] border border-[#EDE6D8] px-2 py-0.5 rounded-full">
                  Max {maxGuests} guests
                </span>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between border-b border-[#F0EAE0] pb-2">
                  <div>
                    <span className="block text-[13px] font-bold text-[#1A1A1A]">Adults</span>
                    <span className="text-[10.5px] text-[#7A746A]">Ages 13 and above</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      aria-label="Decrease adults"
                      onClick={() => onGuestChange?.(Math.max(1, adults - 1), children, infants)}
                      disabled={adults <= 1}
                      className="w-7 h-7 rounded-full bg-[#FAF8F5] border border-[#E5DEC9] flex items-center justify-center text-[#1A1A1A] disabled:opacity-30"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-6 text-center text-[15px] font-bold text-[#1A1A1A]">
                      {adults}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase adults"
                      onClick={() =>
                        onGuestChange?.(Math.min(maxGuests, adults + 1), children, infants)
                      }
                      disabled={adults + children >= maxGuests}
                      className="w-7 h-7 rounded-full bg-[#1A1A1A] text-white flex items-center justify-center disabled:opacity-30"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between border-b border-[#F0EAE0] pb-2">
                  <div>
                    <span className="block text-[13px] font-bold text-[#1A1A1A]">Children</span>
                    <span className="text-[10.5px] text-[#7A746A]">Ages 2 to 12</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      aria-label="Decrease children"
                      onClick={() => onGuestChange?.(adults, Math.max(0, children - 1), infants)}
                      disabled={children <= 0}
                      className="w-7 h-7 rounded-full bg-[#FAF8F5] border border-[#E5DEC9] flex items-center justify-center text-[#1A1A1A] disabled:opacity-30"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-6 text-center text-[15px] font-bold text-[#1A1A1A]">
                      {children}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase children"
                      onClick={() =>
                        onGuestChange?.(
                          adults,
                          Math.max(0, Math.min(maxGuests - adults, children + 1)),
                          infants
                        )
                      }
                      disabled={adults + children >= maxGuests}
                      className="w-7 h-7 rounded-full bg-[#1A1A1A] text-white flex items-center justify-center disabled:opacity-30"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <span className="block text-[13px] font-bold text-[#1A1A1A]">Infants</span>
                    <span className="text-[10.5px] text-[#7A746A]">Under 2 years</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      aria-label="Decrease infants"
                      onClick={() =>
                        onGuestChange?.(adults, children, Math.max(0, infants - 1))
                      }
                      disabled={infants <= 0}
                      className="w-7 h-7 rounded-full bg-[#FAF8F5] border border-[#E5DEC9] flex items-center justify-center text-[#1A1A1A] disabled:opacity-30"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-6 text-center text-[15px] font-bold text-[#1A1A1A]">
                      {infants}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase infants"
                      onClick={() =>
                        onGuestChange?.(adults, children, Math.min(5, infants + 1))
                      }
                      disabled={infants >= 5}
                      className="w-7 h-7 rounded-full bg-[#1A1A1A] text-white flex items-center justify-center disabled:opacity-30"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
              <p className="mt-2 pt-2 border-t border-[#F0EAE0] text-[10.5px] text-[#7A746A]">
                {guestsSummary || "1 Adult"}
              </p>
            </div>

            {/* Pricing summary */}
            <div className="rounded-[18px] bg-white border border-[#ECE6DA] p-3 shadow-[0_2px_8px_rgba(26,26,26,0.03)]">
              <span className="block text-[11px] font-bold text-[#1A1A1A] uppercase tracking-wider mb-3">
                Price Breakdown
              </span>

              {quoteError && (
                <div className="mb-3 p-3 bg-red-50 border border-red-200 rounded-xl text-[11px] text-red-600 font-medium">
                  {quoteError}
                </div>
              )}

              {quote && quote.isAvailable === false && (
                <div className="mb-3 p-3 bg-red-50 border border-red-200 rounded-xl text-[11px] text-red-600 font-medium">
                  These dates are no longer available for this villa. Please select different
                  dates.
                </div>
              )}

              {quote?.requiresApproval && (
                <div className="mb-3 p-3 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-800 font-medium flex items-center gap-2">
                  <Info className="w-4 h-4 shrink-0 text-amber-600" />
                  <span>Stays of 14+ nights receive a 15% discount and are subject to host approval.</span>
                </div>
              )}

              {quote?.customQuote && (
                <div className="mb-3 p-3 bg-blue-50 border border-blue-200 rounded-xl text-[11px] text-blue-800 font-medium flex items-center gap-2">
                  <Info className="w-4 h-4 shrink-0 text-blue-600" />
                  <span>Stays of 28+ nights require a custom quotation. Please contact our concierge.</span>
                </div>
              )}

              {quote ? (
                <div className="space-y-2.5 text-[12.5px]">
                  <div className="flex justify-between text-[#5C5548]">
                    <span>
                      Accommodation ({totalNights} Night{totalNights > 1 ? "s" : ""})
                    </span>
                    {quote?.offerDiscountAmount > 0 ? (
                      <span className="text-right">
                        <span className="line-through text-gray-400 mr-2">
                          ₹
                          {(
                            (quote?.base || baseAccommodationTotal) +
                            (quote?.discountAmount || 0) +
                            quote.offerDiscountAmount
                          ).toLocaleString("en-IN")}
                        </span>
                        <span className="font-semibold text-green-600">
                          ₹
                          {(
                            (quote?.base || baseAccommodationTotal) +
                            (quote?.discountAmount || 0)
                          ).toLocaleString("en-IN")}
                        </span>
                      </span>
                    ) : (
                      <span className="font-semibold text-[#1A1A1A]">
                        ₹
                        {(
                          (quote?.base || baseAccommodationTotal) +
                          (quote?.discountAmount || 0)
                        ).toLocaleString("en-IN")}
                      </span>
                    )}
                  </div>

                  {quote?.discountAmount > 0 && (
                    <div className="flex justify-between text-green-600 font-medium">
                      <span>
                        Length-of-Stay Discount (
                        {(Number(quote.discountRate) * 100).toFixed(0)}%)
                      </span>
                      <span>-₹{Number(quote.discountAmount).toLocaleString("en-IN")}</span>
                    </div>
                  )}

                  <div className="flex justify-between text-[#5C5548]">
                    <span>Service Fee (5%)</span>
                    <span className="font-semibold text-[#1A1A1A]">
                      ₹{Number(serviceFee).toLocaleString("en-IN")}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#5C5548]">
                    <span>GST (18%)</span>
                    <span className="font-semibold text-[#1A1A1A]">
                      ₹{Number(taxAmount).toLocaleString("en-IN")}
                    </span>
                  </div>
                  <div className="flex justify-between text-[15px] font-extrabold text-[#1A1A1A] border-t border-dashed border-[#E5DEC9] pt-3">
                    <span>Total Payable</span>
                    <span className="text-[#9F7514]">
                      ₹{Number(grandTotal).toLocaleString("en-IN")}
                    </span>
                  </div>
                </div>
              ) : (
                !quoteError && (
                  <div className="space-y-1.5 text-[12px]">
                    <div className="flex justify-between text-[#5C5548]">
                      <span>Accommodation ({totalNights} Night{totalNights > 1 ? "s" : ""})</span>
                      <span className="font-semibold text-[#1A1A1A]">₹{Number(localBase).toLocaleString("en-IN")}</span>
                    </div>
                    <div className="flex justify-between text-[#5C5548]">
                      <span>Service Fee (5%)</span>
                      <span className="font-semibold text-[#1A1A1A]">₹{Number(estServiceFee).toLocaleString("en-IN")}</span>
                    </div>
                    <div className="flex justify-between text-[#5C5548]">
                      <span>GST (18%)</span>
                      <span className="font-semibold text-[#1A1A1A]">₹{Number(estTaxAmount).toLocaleString("en-IN")}</span>
                    </div>
                    <div className="flex justify-between text-[14px] font-extrabold text-[#1A1A1A] border-t border-dashed border-[#E5DEC9] pt-2">
                      <span>Estimated Total</span>
                      <span className="text-[#9F7514]">~₹{Number(estGrandTotal).toLocaleString("en-IN")}</span>
                    </div>
                    <p className="text-[10px] text-[#8C8373]">Calculating final price…</p>
                  </div>
                )
              )}
            </div>
          </div>
        )}
      </div>

      {/* Sticky footer */}
      <div className="shrink-0 bg-white border-t border-[#EDE6D8] px-4 py-2.5">
        {step === 1 ? (
          <div className="space-y-2">
            {checkInDate && checkOutDate && totalNights > 0 && (
              <div className="flex items-center justify-between text-[11px] text-[#7A746A] px-1">
                <span>
                  {formatShortDay(checkInDate)} — {formatShortDay(checkOutDate)} · {totalNights}{" "}
                  Night{totalNights > 1 ? "s" : ""}
                </span>
                <span className="font-semibold text-[#9F7514]">
                  {pricingPending
                    ? `~₹${Number(estGrandTotal).toLocaleString("en-IN")}`
                    : `₹${Number(grandTotal).toLocaleString("en-IN")}`}
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={goToGuests}
              disabled={!step1Ready}
              className="w-full py-3 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#A67C16] text-white text-[13.5px] font-bold flex items-center justify-center gap-2 shadow-[0_6px_16px_rgba(184,138,30,0.3)] active:scale-[0.98] transition-transform disabled:opacity-45 disabled:shadow-none"
            >
              <span>
                {step1Ready
                  ? "Continue to Guests"
                  : checkInDate && !checkOutDate
                  ? "Select check-out date"
                  : "Select dates to continue"}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-3.5 rounded-full bg-[#FAF8F5] border border-[#E5DEC9] text-[#1A1A1A] text-[13px] font-bold active:scale-95 transition-transform"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Dates</span>
            </button>
            <button
              type="button"
              disabled={proceedDisabled}
              onClick={handleProceedToBooking}
              className="flex-1 py-3.5 px-3 rounded-full bg-gradient-to-r from-[#D4AF37] via-[#C29B2C] to-[#A67C16] text-white text-[14px] font-bold flex items-center justify-center gap-2 shadow-[0_8px_20px_rgba(184,138,30,0.32)] active:scale-[0.98] transition-transform disabled:opacity-45 disabled:shadow-none"
            >
              {!quoteError && pricingPending ? (
                <Loader2 className="w-5 h-5 animate-spin" aria-label="Loading price" />
              ) : (
                <>
                  <span>
                    {quoteError
                      ? "Pricing unavailable"
                      : quote?.isAvailable === false
                      ? "Dates Unavailable"
                      : "Proceed to Booking"}
                  </span>
                  {!proceedDisabled && <ArrowRight className="w-4 h-4" />}
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
