import React, { useEffect, useState, useRef } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { toast } from "../utils/toast"
import {
  Calendar,
  Users,
  MapPin,
  Phone,
  Clock,
  Mail,
  User,
  Shield,
  CreditCard,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Lock,
  Sparkles,
  Tag,
  Ticket,
  X,
} from "lucide-react"
import { useAuth } from "../context/AuthContext"
import { useServerRecovery } from "../context/ServerStatusContext"
import { api, fetchQuoteCached, friendlyErrorMessage } from "../utils/apiClient"
import { useVillaCoverMap, coverForName } from "../utils/villaImageUtils"
import { API_BASE_URL, requireApiBaseUrl } from "../config/api"
import { countryCodes } from "../utils/countryCodes"
import { parseDay } from "../utils/date"
import MobileCalendarDrawer from "../components/MobileCalendarDrawer"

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
  default: "/AmrithPalace/AP8.jpg",
}

const loadRazorpayScript = () => {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      return resolve(true)
    }
    const script = document.createElement("script")
    script.src = "https://checkout.razorpay.com/v1/checkout.js"
    script.async = true
    script.onload = () => resolve(true)
    script.onerror = () => {
      console.error("Failed to load Razorpay script")
      resolve(false)
    }
    document.body.appendChild(script)
  })
}

// Helper to clean & extract valid human name (not email address)
const getCleanName = (rawName, userObj) => {
  if (rawName && typeof rawName === "string" && !rawName.includes("@") && rawName.trim().length > 0) {
    return rawName.trim()
  }
  const uName = userObj?.name || userObj?.firstName || ""
  if (uName && typeof uName === "string" && !uName.includes("@") && uName.trim().length > 0) {
    return uName.trim()
  }
  // Check previous booking details from localStorage
  const lastGuest = localStorage.getItem("lastBookingGuest")
  if (lastGuest) {
    try {
      const parsed = JSON.parse(lastGuest)
      if (parsed.name && !parsed.name.includes("@") && parsed.name.trim().length > 0) {
        return parsed.name.trim()
      }
    } catch (_e) {
      /* ignore invalid JSON */
    }
  }
  return ""
}

const getCleanEmail = (rawEmail, userObj) => {
  if (rawEmail && typeof rawEmail === "string" && rawEmail.includes("@")) {
    return rawEmail.trim()
  }
  if (userObj?.email && typeof userObj.email === "string" && userObj.email.includes("@")) {
    return userObj.email.trim()
  }
  const lastGuest = localStorage.getItem("lastBookingGuest")
  if (lastGuest) {
    try {
      const parsed = JSON.parse(lastGuest)
      if (parsed.email && parsed.email.includes("@")) return parsed.email.trim()
    } catch (_e) {
      /* ignore invalid JSON */
    }
  }
  return ""
}

const getCleanPhone = (rawPhone, userObj) => {
  // Strip any international prefix (+91, +44, …), not just India's, so a
  // previously saved guest phone still fills this field correctly.
  const sanitize = (p) => (p ? String(p).replace(/^\+\d+\s*/, "").replace(/\D/g, "").slice(-10) : "")
  if (rawPhone && sanitize(rawPhone).length >= 10) return sanitize(rawPhone)
  const uPhone = userObj?.phoneNumber || userObj?.phone || ""
  if (uPhone && sanitize(uPhone).length >= 10) return sanitize(uPhone)
  const lastGuest = localStorage.getItem("lastBookingGuest")
  if (lastGuest) {
    try {
      const parsed = JSON.parse(lastGuest)
      if (parsed.phone && sanitize(parsed.phone).length >= 10) return sanitize(parsed.phone)
    } catch (_e) {
      /* ignore invalid JSON */
    }
  }
  return ""
}

// Money on this page must render exactly as the server quotes it. Falling back
// to a raw float produced totals like "₹195,142.5" (and disagreed with the
// paise amount Razorpay captures), so every amount goes through one formatter.
const formatMoney = (value) => {
  const amount = Number(value)
  if (!Number.isFinite(amount)) return "0"
  return amount.toLocaleString("en-IN", { minimumFractionDigits: amount % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })
}

// Check-in/out times are stored as 24-hour "14:00" but guests read 12-hour
// clock times. Keep both in one place so the summary and the booking match.
const formatTime12h = (value, fallback) => {
  const raw = String(value || fallback || "").trim()
  if (/^\d{1,2}:\d{2}\s*(am|pm)$/i.test(raw)) return raw.toUpperCase()
  const [h, m] = raw.split(":").map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return ""
  const suffix = h >= 12 ? "PM" : "AM"
  const hour = h % 12 || 12
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`
}

const PACKAGE_LABELS = {
  standard_full: "Full Villa",
  villa_horizon_suite: "Villa + Horizon Suite",
  midweek_couple_regular: "Midweek Couple's Retreat",
  midweek_couple_horizon: "Midweek Couple's + Horizon Suite",
  midweek_family: "Midweek Family Stay",
}

const formatStayDate = (value, options) => {
  const date = parseDay(value)
  return date ? date.toLocaleDateString("en-US", options) : ""
}

export default function BookingReview() {
  const location = useLocation()
  const navigate = useNavigate()
  const { authToken, isAuthenticated, user, logout } = useAuth()
  const coverMap = useVillaCoverMap()

  const [bookingData, setBookingData] = useState(null)
  const [paymentProcessing, setPaymentProcessing] = useState(false)

  // Guest details form state
  const [guestName, setGuestName] = useState("")
  const [guestEmail, setGuestEmail] = useState("")
  const [phone, setPhone] = useState("")
  const [countryCode, setCountryCode] = useState("+91")
  // Guest address for this booking — stored per booking on the server and
  // shown on the booking details, admin view and tax invoice.
  const [address, setAddress] = useState({ street: "", city: "", state: "", country: "India", zipCode: "" })
  const setAddressField = (field) => (e) => setAddress((prev) => ({ ...prev, [field]: e.target.value }))

  // Hold Timer (5 minutes) and server-side booking lock.
  // The pill always shows "Slot reserved for: MM:SS" counting down to the
  // SERVER lock expiry. At zero the hold is over (slot released) and the red
  // expired state appears with an explicit Extend action — never an
  // automatic renewal.
  const [timeLeft, setTimeLeft] = useState(300)
  const [slotTaken, setSlotTaken] = useState(false)
  const [slotTakenReason, setSlotTakenReason] = useState("taken")
  const [holdRenewFailed, setHoldRenewFailed] = useState(false)
  const [holdConfirmed, setHoldConfirmed] = useState(false)
  const [renewingHold, setRenewingHold] = useState(false)
  const timerRef = useRef(null)
  const renewingRef = useRef(false)
  const holdKeyRef = useRef(null)
  const lockPayloadRef = useRef(null)
  const lockIdRef = useRef(null)
  const lockRetryRef = useRef(null)
  // One in-flight lock POST per villa+dates. StrictMode mounts the effect twice
  // in development; without this the page sent two identical hold requests.
  const lockCreatePromiseRef = useRef(null)
  const [bookingLockId, setBookingLockId] = useState(null)

  const rememberLockId = (id) => {
    lockIdRef.current = id
    setBookingLockId(id)
  }

  // Runs the MM:SS countdown to the SERVER lock expiry. At zero the hold is
  // genuinely over (slot released): show the expired state. A fresh hold is
  // only ever created by an explicit user action (new selection / Extend),
  // never silently by a refresh or by this timer.
  const expiredHandledRef = useRef(false)

  const handleHoldExpired = (fallbackVillaId) => {
    if (expiredHandledRef.current) return
    expiredHandledRef.current = true
    if (timerRef.current) clearInterval(timerRef.current)
    setHoldConfirmed(false)
    setHoldRenewFailed(true)
    const activeLockId = lockIdRef.current
    if (activeLockId && API_BASE_URL) {
      const token = localStorage.getItem("authToken")
      if (token) {
        fetch(`${API_BASE_URL}/api/booking-locks/${activeLockId}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
          keepalive: true,
        }).catch(() => {})
      }
      lockIdRef.current = null
    }
    try {
      if (holdKeyRef.current) localStorage.removeItem(holdKeyRef.current)
      localStorage.removeItem("pendingBookingReview")
      localStorage.removeItem("pendingBookingData")
    } catch {
      /* storage unavailable */
    }
    toast.warning("Your reservation hold expired. Please select your dates again.")
    const targetId =
      fallbackVillaId ||
      lockPayloadRef.current?.villaId ||
      bookingData?.villaId ||
      bookingData?.id ||
      bookingData?._id
    if (targetId) {
      navigate(`/villa/${encodeURIComponent(targetId)}`, { replace: true })
    } else {
      navigate("/", { replace: true })
    }
  }

  const startHoldCountdown = (expiryMs) => {
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = setInterval(() => {
      const remaining = Math.max(0, Math.floor((expiryMs - Date.now()) / 1000))
      setTimeLeft(remaining)
      if (remaining <= 0) {
        clearInterval(timerRef.current)
        handleHoldExpired()
      }
    }, 1000)
  }

  // Creates a fresh 5-minute server lock and restarts the countdown in the
  // same pill. Returns false when the slot is gone (taken/offline).
  const renewHold = async () => {
    if (renewingRef.current) return false
    const payload = lockPayloadRef.current
    if (!payload) return false
    renewingRef.current = true
    setRenewingHold(true)
    try {
      requireApiBaseUrl()
      const token = localStorage.getItem("authToken")
      const lockResponse = await fetch(`${API_BASE_URL}/api/booking-locks`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      })
      if (!lockResponse.ok) {
        if (lockResponse.status === 401) {
          await handleSessionExpired()
          return false
        }
        const isConflict = lockResponse.status === 409
        setHoldConfirmed(false)
        setHoldRenewFailed(true)
        setSlotTaken(true)
        setSlotTakenReason(isConflict ? "taken" : "error")
        return false
      }
      const lockData = await lockResponse.json().catch(() => ({}))
      const newLockId = lockData.id || lockData.lock?.id
      if (newLockId && lockIdRef.current && newLockId !== lockIdRef.current) {
        try {
          await fetch(`${API_BASE_URL}/api/booking-locks/${lockIdRef.current}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${token}` },
          })
        } catch (e) {
          console.warn("Failed to release old lock:", e)
        }
      }
      if (newLockId) rememberLockId(newLockId)
      const serverExpiry = Date.parse(lockData.lock?.expiresAt || lockData.expiresAt || "")
      const expiry = !isNaN(serverExpiry) ? serverExpiry : Date.now() + 5 * 60 * 1000
      if (holdKeyRef.current) localStorage.setItem(holdKeyRef.current, String(expiry))
      setHoldRenewFailed(false)
      setSlotTaken(false)
      setSlotTakenReason("taken")
      setHoldConfirmed(true)
      setTimeLeft(Math.max(0, Math.floor((expiry - Date.now()) / 1000)))
      startHoldCountdown(expiry)
      return true
    } catch (e) {
      console.warn("Failed to renew booking hold:", e)
      setHoldConfirmed(false)
      setHoldRenewFailed(true)
      setSlotTaken(true)
      setSlotTakenReason("offline")
      return false
    } finally {
      renewingRef.current = false
      setRenewingHold(false)
    }
  }

  useEffect(() => {
    const searchParams = new URLSearchParams(location.search)
    if (searchParams.get("razorpay_payment_id") && searchParams.get("razorpay_order_id")) {
      return
    }

    // Auth check
    const token = authToken || localStorage.getItem("authToken")
    if (!isAuthenticated && !token) {
      localStorage.setItem("authRedirectUrl", "/booking-review")
      if (location.state?.bookingData) {
        localStorage.setItem("pendingBookingReview", JSON.stringify(location.state.bookingData))
      }
      toast.warning("Please sign in to complete your booking.")
      navigate("/sign-in", { state: { from: "/booking-review" }, replace: true })
      return
    }

    // Load booking data from location state or localStorage
    let data = location.state?.bookingData
    if (!data) {
      const stored = localStorage.getItem("pendingBookingReview") || localStorage.getItem("pendingBookingData")
      if (stored) {
        try {
          data = JSON.parse(stored)
        } catch (e) {
          console.error("Failed to parse stored booking data:", e)
        }
      }
    }

    const hasRequiredFields = Boolean(
      data &&
      (data.villaId || data.id || data._id) &&
      (data.checkInDate || data.checkIn) &&
      (data.checkOutDate || data.checkOut)
    )

    if (!hasRequiredFields) {
      toast.error("No active booking found. Please select a villa and dates to book.")
      navigate("/")
      return
    }

    {
      setBookingData(data)
      setGuestName(getCleanName(data.guestName, user))
      setGuestEmail(getCleanEmail(data.email, user))
      setPhone(getCleanPhone(data.phone, user))
      if (data.countryCode) setCountryCode(data.countryCode)

      // Prefill the address: booking payload → last guest → profile address.
      const savedAddress = (() => {
        const candidates = [data.address, user?.address]
        try {
          const last = JSON.parse(localStorage.getItem("lastBookingGuest") || "{}")
          candidates.push(last.address)
        } catch { /* ignore */ }
        for (const c of candidates) {
          if (c && typeof c === "object" && (c.street || c.city)) return c
          if (typeof c === "string" && c.trim()) return { street: c }
        }
        return null
      })()
      if (savedAddress) {
        setAddress({
          street: savedAddress.street || "",
          city: savedAddress.city || "",
          state: savedAddress.state || "",
          country: savedAddress.country || "India",
          zipCode: savedAddress.zipCode || "",
        })
      }

      // Remember the lock payload so an expired hold can be renewed in place.
      lockPayloadRef.current = {
        villaId: data.villaId || data.id || data._id,
        villaName: data.villaName || "Villa",
        checkIn: data.checkInDate || data.checkIn,
        checkOut: data.checkOutDate || data.checkOut,
      }
      holdKeyRef.current = `bookingHoldExpiry:${lockPayloadRef.current.villaId}:${lockPayloadRef.current.checkIn}:${lockPayloadRef.current.checkOut}`

      // If this exact villa+dates hold already expired (e.g. refresh after
      // the 5 minutes ran out), do NOT silently create a fresh lock — the
      // slot was released; the guest re-selects dates to book again.
      const storedExpiry = Number(localStorage.getItem(holdKeyRef.current))
      const holdAlreadyExpired = !isNaN(storedExpiry) && storedExpiry > 0 && storedExpiry <= Date.now()

      // Create server-side booking lock when data loads
      const lockRequestKey = `${lockPayloadRef.current.villaId}|${lockPayloadRef.current.checkIn}|${lockPayloadRef.current.checkOut}`
      const createLockOnce = async () => {
        try {
          // Never silently create a fresh hold after the stored one expired
          // (e.g. the retry after a server outage happened minutes later).
          const storedNow = Number(localStorage.getItem(holdKeyRef.current))
          if (!isNaN(storedNow) && storedNow > 0 && storedNow <= Date.now()) {
            setTimeLeft(0)
            lockRetryRef.current = null
            handleHoldExpired(data?.villaId || data?.id || data?._id)
            return
          }
          requireApiBaseUrl()
          const lockAbort = new AbortController()
          const lockTimer = window.setTimeout(() => lockAbort.abort(), 8000)
          let lockResponse
          try {
            lockResponse = await fetch(`${API_BASE_URL}/api/booking-locks`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify(lockPayloadRef.current),
              signal: lockAbort.signal,
            })
          } finally {
            window.clearTimeout(lockTimer)
          }
          if (lockResponse.ok) {
            const lockData = await lockResponse.json()
            const newLockId = lockData.id || lockData.lock?.id
            if (newLockId) rememberLockId(newLockId)
            setSlotTaken(false)
            setSlotTakenReason("taken")
            setHoldConfirmed(true)
            setPricingUnavailable(false)
            // Anchor to the SERVER lock expiry (source of truth). The backend
            // returns the existing lock unchanged on refresh within the
            // window, so the countdown continues seamlessly; after expiry we
            // never reach here because createLock is skipped below.
            const serverExpiry = Date.parse(lockData.lock?.expiresAt || lockData.expiresAt || "")
            const expiryMs = !isNaN(serverExpiry)
              ? serverExpiry
              : (storedExpiry > Date.now() ? storedExpiry : Date.now() + 5 * 60 * 1000)
            if (holdKeyRef.current) localStorage.setItem(holdKeyRef.current, String(expiryMs))
            setHoldRenewFailed(false)
            setTimeLeft(Math.max(0, Math.floor((expiryMs - Date.now()) / 1000)))
            startHoldCountdown(expiryMs)
          } else {
            if (lockResponse.status === 401) {
              await handleSessionExpired()
              return
            }
            const lockErr = await lockResponse.json().catch(() => ({}))
            const isConflict = lockResponse.status === 409
            setHoldConfirmed(false)
            setHoldRenewFailed(false)
            setSlotTaken(true)
            setSlotTakenReason(isConflict ? "taken" : "error")
            toast.error(
              isConflict
                ? (lockErr.error || "These dates were just taken by another guest. Please choose different dates.")
                : "We couldn't confirm your slot hold right now. Please check your connection and retry."
            )
          }
        } catch (e) {
          console.warn("Failed to create booking lock:", e)
          setHoldConfirmed(false)
          setHoldRenewFailed(false)
          setSlotTaken(true)
          setSlotTakenReason("offline")
          toast.error("Cannot reach the server — your slot hold could not be confirmed. Please check your connection.")
        }
      }
      const createLock = () => {
        const inFlight = lockCreatePromiseRef.current
        if (inFlight && inFlight.key === lockRequestKey) return inFlight.promise
        const promise = createLockOnce()
        lockCreatePromiseRef.current = { key: lockRequestKey, promise }
        promise.finally(() => {
          if (lockCreatePromiseRef.current?.promise === promise) lockCreatePromiseRef.current = null
        })
        return promise
      }
      lockRetryRef.current = createLock
      if (!holdAlreadyExpired) {
        createLock()
      }
    }

    // Countdown seeding: while the original hold is still valid, keep
    // counting from its stored expiry (createLock then re-anchors to the
    // server expiry). Once expired, stay expired until the guest picks
    // dates again (booking-form clears the key on a fresh selection) or
    // explicitly extends below.
    const holdKey = holdKeyRef.current || "bookingHoldExpiry"
    const seededExpiry = Number(localStorage.getItem(holdKey))
    if (!isNaN(seededExpiry) && seededExpiry > 0 && seededExpiry <= Date.now()) {
      setTimeLeft(0)
      handleHoldExpired(lockPayloadRef.current?.villaId)
    } else if (!isNaN(seededExpiry) && seededExpiry > Date.now()) {
      setHoldConfirmed(true)
      setTimeLeft(Math.max(0, Math.floor((seededExpiry - Date.now()) / 1000)))
      startHoldCountdown(seededExpiry)
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
      lockRetryRef.current = null
      // Release server-side lock on unmount (ref: state here would be stale)
      const activeLockId = lockIdRef.current
      if (activeLockId && API_BASE_URL) {
        fetch(`${API_BASE_URL}/api/booking-locks/${activeLockId}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
          keepalive: true,
        }).catch((e) => console.warn("Failed to release lock on unmount:", e))
      }
    }
  // Key the lock lifecycle off stable auth/route primitives so AuthContext
  // profile refreshes or location.state object identity changes never tear
  // down and delete an active 5-minute booking hold mid-checkout.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state?.bookingData?.villaId, location.state?.bookingData?.id, location.state?.bookingData?.checkInDate, location.state?.bookingData?.checkIn, location.state?.bookingData?.checkOutDate, location.state?.bookingData?.checkOut, isAuthenticated, authToken, navigate])

  // Guest edits are stored back into the pending booking for this villa/dates,
  // so a refresh (or returning from sign-in) keeps what the guest typed and the
  // address travels with the booking payload instead of only in a global
  // "last guest" blob. No payment/card data is ever written here.
  useEffect(() => {
    if (!bookingData) return
    const addressSnapshot = {
      street: address.street,
      city: address.city,
      state: address.state,
      country: address.country,
      zipCode: address.zipCode,
    }
    const guestSnapshot = {
      guestName,
      email: guestEmail,
      phone: phone.replace(/\D/g, ""),
      countryCode,
      address: addressSnapshot,
    }
    try {
      localStorage.setItem("pendingBookingReview", JSON.stringify({ ...bookingData, ...guestSnapshot }))
      const pendingData = localStorage.getItem("pendingBookingData")
      if (pendingData) {
        const parsed = JSON.parse(pendingData)
        if (parsed && typeof parsed === "object") {
          localStorage.setItem("pendingBookingData", JSON.stringify({ ...parsed, ...guestSnapshot }))
        }
      }
    } catch {
      /* storage unavailable — the form still works for this visit */
    }
  }, [bookingData, guestName, guestEmail, phone, countryCode, address])

  // Mobile UPI return handler: Razorpay redirects the browser back to
  // /booking-review?razorpay_payment_id=…&razorpay_order_id=…&razorpay_signature=…
  // after the guest pays in GPay/PhonePe/Paytm. Verify server-side (the
  // backend re-checks the signature and amount) and continue to My Bookings.
  const paymentReturnHandledRef = useRef(false)
  const [verifyingPaymentReturn, setVerifyingPaymentReturn] = useState(false)
  const [confirmingBooking, setConfirmingBooking] = useState(false)
  const [paymentReturnError, setPaymentReturnError] = useState("")

  const verifyMobilePaymentReturn = async ({ paymentId, orderId, signature, context }) => {
    setVerifyingPaymentReturn(true)
    setPaymentReturnError("")
    try {
      requireApiBaseUrl()
      const token = authToken || localStorage.getItem("authToken")
      const res = await fetch(`${API_BASE_URL}/api/payments/verify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...(context?.bookingId ? { bookingId: String(context.bookingId) } : {}),
          ...(context?.address ? { bookingData: { address: context.address } } : {}),
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: signature,
        }),
      })
      const result = await res.json().catch(() => ({}))
      if (res.status === 401) {
        await handleSessionExpired(window.location.pathname + window.location.search)
        return
      }
      if (res.ok && result.success === true) {
        window.history.replaceState({}, "", window.location.pathname)
        sessionStorage.removeItem("razorpayVerifyContext")
        localStorage.removeItem("razorpayVerifyContext")
        localStorage.removeItem("pendingBookingReview")
        localStorage.removeItem("pendingBookingData")
        toast.success("Payment successful! Your luxury stay is confirmed.")
        navigate("/my-bookings", { replace: true })
      } else {
        const msg = result.error || result.message || "Payment verification failed. Please check My Bookings or contact support."
        setPaymentReturnError(msg)
        toast.error(msg)
      }
    } catch (err) {
      const msg = friendlyErrorMessage(err, "Payment verification failed. Please check My Bookings or contact support.")
      setPaymentReturnError(msg)
      toast.error(msg)
    } finally {
      setVerifyingPaymentReturn(false)
    }
  }

  useEffect(() => {
    if (paymentReturnHandledRef.current) return
    const params = new URLSearchParams(location.search)
    const paymentError = params.get("payment_error")
    if (paymentError) {
      paymentReturnHandledRef.current = true
      window.history.replaceState({}, "", window.location.pathname)
      sessionStorage.removeItem("razorpayVerifyContext")
      localStorage.removeItem("razorpayVerifyContext")
      toast.error(paymentError)
      return
    }
    const paymentId = params.get("razorpay_payment_id")
    const orderId = params.get("razorpay_order_id")
    const signature = params.get("razorpay_signature")
    if (!paymentId || !orderId || !signature) return
    paymentReturnHandledRef.current = true

    let context = null
    try {
      context = JSON.parse(
        sessionStorage.getItem("razorpayVerifyContext") ||
        localStorage.getItem("razorpayVerifyContext") ||
        "null"
      )
    } catch {
      context = null
    }
    verifyMobilePaymentReturn({ paymentId, orderId, signature, context })
    // Runs once on mount (payment return); navigate/toast are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Manual fallback (shown only if an automatic renewal failed): renew the
  // same 5-minute hold again. The pill design stays exactly the same.
  const handleExtendHold = async () => {
    if (renewingRef.current) return
    setHoldRenewFailed(false)
    const renewed = await renewHold()
    if (renewed) {
      toast.info("Reservation hold extended by 5 minutes.")
    } else {
      toast.error("Could not extend the reservation hold — the slot may have been taken or the server is unreachable. Please try again.")
    }
  }

  const handleRemoveSelectedStay = () => {
    const activeLockId = lockIdRef.current
    if (activeLockId && API_BASE_URL) {
      const token = localStorage.getItem("authToken")
      if (token) {
        fetch(`${API_BASE_URL}/api/booking-locks/${activeLockId}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
          keepalive: true,
        }).catch(() => {})
      }
      lockIdRef.current = null
    }
    try {
      if (holdKeyRef.current) localStorage.removeItem(holdKeyRef.current)
      localStorage.removeItem("pendingBookingReview")
      localStorage.removeItem("pendingBookingData")
    } catch {
      /* storage unavailable */
    }
    const targetId = bookingData?.villaId || bookingData?.id || bookingData?._id
    if (targetId) {
      navigate(`/villa/${encodeURIComponent(targetId)}`, { replace: true })
    } else {
      navigate("/", { replace: true })
    }
  }

  const openChangeDrawer = async () => {
    setShowChangeDrawer(true)
    const villaId = bookingData?.villaId || bookingData?.id || bookingData?._id
    if (!villaId || drawerBlockedDates.length > 0) return
    try {
      const [bookRes, adminRes] = await Promise.allSettled([
        api(`/api/bookings/blocked-dates/${encodeURIComponent(villaId)}`, { auth: false }),
        api(`/api/blocked-dates/villa/${encodeURIComponent(villaId)}`, { auth: false }),
      ])
      const expand = (items, outSet) => {
        if (!Array.isArray(items)) return
        for (const item of items) {
          if (typeof item === "string") {
            outSet.add(item.slice(0, 10))
          } else if (item && (item.checkIn || item.startDate) && (item.checkOut || item.endDate)) {
            const start = parseDay(item.checkIn || item.startDate)
            const end = parseDay(item.checkOut || item.endDate)
            if (!start || !end) continue
            const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate())
            while (cur < end) {
              const y = cur.getFullYear()
              const m = String(cur.getMonth() + 1).padStart(2, "0")
              const d = String(cur.getDate()).padStart(2, "0")
              outSet.add(`${y}-${m}-${d}`)
              cur.setDate(cur.getDate() + 1)
            }
          }
        }
      }
      const blockedSet = new Set()
      if (bookRes.status === "fulfilled") {
        const d = bookRes.value
        expand(d?.blockedDates || d?.dates || (Array.isArray(d) ? d : []), blockedSet)
      }
      if (adminRes.status === "fulfilled") {
        const d = adminRes.value
        expand(d?.blockedDates || d?.dates || (Array.isArray(d) ? d : []), blockedSet)
      }
      setDrawerBlockedDates(Array.from(blockedSet))
    } catch {
      /* calendar still works; server re-validates on quote & lock */
    }
  }

  const handleApplyChangeDates = async ({ checkIn: nextIn, checkOut: nextOut, guests: nextGuests }) => {
    if (!nextIn || !nextOut || nextOut <= nextIn) {
      toast.error("Please select valid check-in and check-out dates.")
      return
    }
    const nextAdults = Math.max(1, Number(nextGuests) || totalGuests || 2)
    const updated = {
      ...bookingData,
      checkIn: nextIn,
      checkInDate: nextIn,
      checkOut: nextOut,
      checkOutDate: nextOut,
      adults: nextAdults,
      children: 0,
    }
    pendingBookingRef.current = null
    setBookingData(updated)
    try {
      localStorage.setItem("pendingBookingReview", JSON.stringify(updated))
      const rawPending = localStorage.getItem("pendingBookingData")
      if (rawPending) {
        const parsed = JSON.parse(rawPending)
        if (parsed && typeof parsed === "object") {
          localStorage.setItem("pendingBookingData", JSON.stringify({
            ...parsed,
            checkIn: nextIn,
            checkInDate: nextIn,
            checkOut: nextOut,
            checkOutDate: nextOut,
            adults: nextAdults,
            children: 0,
          }))
        }
      }
    } catch {
      /* storage unavailable */
    }
    if (lockPayloadRef.current) {
      try {
        if (holdKeyRef.current) localStorage.removeItem(holdKeyRef.current)
      } catch { /* ignore */ }
      lockPayloadRef.current = {
        ...lockPayloadRef.current,
        checkIn: nextIn,
        checkOut: nextOut,
      }
      holdKeyRef.current = `bookingHoldExpiry:${lockPayloadRef.current.villaId}:${nextIn}:${nextOut}`
      expiredHandledRef.current = false
      setHoldConfirmed(false)
      setSlotTaken(false)
      setSlotTakenReason("taken")
      const ok = await renewHold()
      if (ok) {
        toast.success("Dates & guests updated.")
      }
    }
  }

  const formatTimer = (seconds) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`
  }

  const getVillaImage = (name) => {
    const cover = coverForName(coverMap, name)
    if (cover) return cover
    if (!name) return "/placeholder.svg"
    // Longest keys first so "Lavish Villa II" never matches "Lavish Villa I".
    const entries = Object.entries(villaImageMap)
      .filter(([k]) => k !== "default")
      .sort((a, b) => b[0].length - a[0].length)
    for (const [key, image] of entries) {
      if (name.toLowerCase().includes(key.toLowerCase())) {
        return image
      }
    }
    return "/placeholder.svg"
  }

  // The backend owns pricing: it charges the base nightly rate plus a 5% service
  // fee plus 18% GST, and stores that split on the booking. Deriving these numbers
  // here as well is how the page came to show a different total from the one
  // Razorpay captured, so the amounts now come from /api/quote and nothing is
  // computed locally.
  const [serverPricing, setServerPricing] = useState(null)
  const [pricingError, setPricingError] = useState("")
  const [pricingUnavailable, setPricingUnavailable] = useState(false)
  const [quoteRetry, setQuoteRetry] = useState(0)
  const [showChangeDrawer, setShowChangeDrawer] = useState(false)
  const [drawerBlockedDates, setDrawerBlockedDates] = useState([])

  const quoteVillaId = bookingData?.villaId || bookingData?.id || bookingData?._id
  const quoteCheckIn = bookingData?.checkInDate || bookingData?.checkIn
  const quoteCheckOut = bookingData?.checkOutDate || bookingData?.checkOut
  const quotePackage = bookingData?.package
  const quoteHorizon = bookingData?.includeHorizonSuite

  useEffect(() => {
    let cancelled = false
    setServerPricing(null)
    setPricingError("")
    setPricingUnavailable(false)

    if (!quoteVillaId || !quoteCheckIn || !quoteCheckOut) {
      setPricingError("Select your dates to see the final price.")
      return
    }

    fetchQuoteCached(
      { villaId: quoteVillaId, checkIn: quoteCheckIn, checkOut: quoteCheckOut, package: quotePackage, includeHorizonSuite: quoteHorizon },
      quoteRetry > 0
    )
      .then((data) => {
        if (cancelled) return
        if (data?.breakdown) {
          setServerPricing(data.breakdown)
          setPricingUnavailable(data.isAvailable === false)
        } else {
          setPricingError("We could not price these dates. Please try again.")
        }
      })
      .catch(() => {
        if (!cancelled) setPricingError("We could not reach the pricing service. Please retry.")
      })

    return () => {
      cancelled = true
    }
  }, [quoteVillaId, quoteCheckIn, quoteCheckOut, quotePackage, quoteHorizon, quoteRetry, authToken])

  // Server back after an outage: retry the price quote / slot hold
  // automatically instead of leaving the guest on an offline error panel.
  useServerRecovery(() => {
    if (pricingError) setQuoteRetry((r) => r + 1)
    if (slotTaken && (slotTakenReason === "offline" || slotTakenReason === "error") && !holdRenewFailed) {
      setSlotTaken(false)
      setSlotTakenReason("taken")
      lockRetryRef.current?.()
    }
  })

  const totalNights = serverPricing?.nights || 0
  const totalGuests = (Number(bookingData?.adults) || 1) + (Number(bookingData?.children) || 0)
  const baseAccommodation = serverPricing?.base || 0
  const serviceFee = serverPricing?.serviceFee || 0
  const taxAmount = serverPricing?.gstAmount || 0
  const offerDiscount = serverPricing?.offerDiscountAmount || 0
  const grandTotal = serverPricing?.total || 0
  const selectedPackage = bookingData?.package || ""
  const hasHorizonAddon =
    Boolean(bookingData?.includeHorizonSuite) ||
    selectedPackage === "villa_horizon_suite" ||
    selectedPackage === "midweek_couple_horizon"
  const checkInTimeLabel = formatTime12h(bookingData?.checkInTime, "14:00")
  const checkOutTimeLabel = formatTime12h(bookingData?.checkOutTime, "11:00")

  // Expired session mid-booking: preserve the pending booking for post-login
  // resume (booking-form already stored it; re-save the live state too),
  // clear the stale token, and send the guest to sign-in instead of dead-ending
  // on a raw error toast.
  const handleSessionExpired = async (returnTo = "/booking-review") => {
    // Capture the pending booking before logout() wipes booking state.
    const pending = bookingData
      ? JSON.stringify(bookingData)
      : localStorage.getItem("pendingBookingReview")
    // logout() clears BOTH storage and AuthContext state — clearing storage
    // alone left the in-memory session "authenticated", so /sign-in bounced
    // straight back here.
    await logout()
    localStorage.setItem("authRedirectUrl", returnTo)
    if (pending) localStorage.setItem("pendingBookingReview", pending)
    toast.warning("Your session has expired. Please sign in again to continue your booking.")
    navigate("/sign-in", { state: { from: returnTo }, replace: true })
  }

  const paymentInFlightRef = useRef(false)
  const pendingBookingRef = useRef(null) // { id, key } — reused across payment retries
  const finishPayment = () => {
    paymentInFlightRef.current = false
    setPaymentProcessing(false)
  }

  const handleProceedPayment = async () => {
    try {
      requireApiBaseUrl()
    } catch (err) {
      toast.error(friendlyErrorMessage(err, "Cannot connect to booking server."))
      return
    }

    if ((timeLeft <= 0 && holdRenewFailed) || !holdConfirmed) {
      // Keep the guest on this page so they can tap Extend 5 Mins instead of
      // being bounced away with no way to recover their selection.
      if (timeLeft <= 0 && holdRenewFailed) {
        handleHoldExpired()
      } else if (slotTaken) {
        toast.warning("Your slot hold isn't confirmed yet. Please retry the hold before paying.")
      } else {
        toast.info("Confirming your 5-minute slot hold, please wait a moment.")
      }
      return
    }

    if (serverPricing?.customQuote) {
      toast.info("Stays of 28 nights or longer require a custom quotation. Please call our concierge.")
      return
    }

    // Never start a payment we cannot price. Charging a locally computed total
    // against a server-side booking is what let the shown and captured amounts
    // disagree.
    if (!serverPricing || grandTotal <= 0) {
      toast.warning(pricingError || "The price for these dates is still loading. Please try again.")
      return
    }

    if (pricingUnavailable) {
      toast.warning("These dates are no longer available. Please go back and choose different dates.")
      return
    }

    const cleanName = guestName.trim()
    if (!cleanName || cleanName.includes("@") || cleanName.length < 2) {
      toast.warning("Please enter the primary guest's full name (not an email address).")
      return
    }

    const cleanEmail = guestEmail.trim()
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      toast.warning("Please enter a valid email address for booking confirmation.")
      return
    }

    const cleanDigits = phone.replace(/\D/g, "")
    const validPhone = countryCode === "+91"
      ? cleanDigits.length === 10
      : cleanDigits.length >= 7 && cleanDigits.length <= 15
    if (!validPhone) {
      toast.warning(
        countryCode === "+91"
          ? "Please enter a valid 10-digit mobile number."
          : "Please enter a valid mobile number (7 to 15 digits)."
      )
      return
    }

    const bookingAddress = {
      street: address.street.trim(),
      city: address.city.trim(),
      state: address.state.trim(),
      country: address.country.trim() || "India",
      zipCode: address.zipCode.trim(),
    }
    if (!bookingAddress.street || !bookingAddress.city) {
      toast.warning("Please enter your street address and city for this booking.")
      return
    }

    // Save for future pre-filling
    localStorage.setItem(
      "lastBookingGuest",
      JSON.stringify({
        name: cleanName,
        email: cleanEmail,
        phone: cleanDigits.slice(-10),
        countryCode: countryCode,
        address: bookingAddress,
      })
    )

    if (paymentInFlightRef.current) return
    paymentInFlightRef.current = true
    setPaymentProcessing(true)
    const token = authToken || localStorage.getItem("authToken")
    const idempotencyKey = pendingBookingRef.current?.key || crypto.randomUUID()

    try {
      const scriptReady = await loadRazorpayScript()
      if (!scriptReady) {
        throw new Error("Unable to load payment gateway. Please check your internet connection.")
      }

      const bookingPayload = {
        villaId: bookingData.villaId || bookingData.id || bookingData._id,
        villaName: bookingData.villaName || "Luxury Villa",
        checkIn: bookingData.checkInDate || bookingData.checkIn,
        checkOut: bookingData.checkOutDate || bookingData.checkOut,
        checkInTime: "14:00",
        checkOutTime: "11:00",
        guests: totalGuests,
        infants: Number(bookingData?.infants || 0),
        totalDays: totalNights,
        guestName: cleanName,
        email: cleanEmail,
        phone: `${countryCode} ${cleanDigits}`,
        address: bookingAddress,
        paymentMethod: "Razorpay",
        package: bookingData?.package,
        includeHorizonSuite: bookingData?.includeHorizonSuite,
        status: "pending",
        paymentStatus: "pending",
      }

      // 1. Create (or, on payment retry, reuse) the booking record. Reuse
      // keeps one pending booking + one idempotency key per checkout attempt
      // sequence instead of minting a duplicate pending booking per retry.
      let bookingId = pendingBookingRef.current?.id || null
      if (!bookingId) {
        const bookingRes = await fetch(`${API_BASE_URL}/api/bookings`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
            "Idempotency-Key": idempotencyKey,
          },
          body: JSON.stringify(bookingPayload),
        })

        if (!bookingRes.ok) {
          if (bookingRes.status === 401) {
            await handleSessionExpired()
            return
          }
          const errorData = await bookingRes.json().catch(() => ({}))
          throw new Error(errorData.error || errorData.message || "Unable to start your booking. Please try again.")
        }

        const createdBookingData = await bookingRes.json()
        const bookingRecord = createdBookingData.booking || createdBookingData.data || createdBookingData
        bookingId = bookingRecord?.id || bookingRecord?._id || bookingRecord?.bookingId
        if (!bookingId) {
          throw new Error("Could not create your booking. Please try again.")
        }
        pendingBookingRef.current = { id: String(bookingId), key: idempotencyKey }
        rememberLockId(null)
      }

      // 2. Create Razorpay order. The backend is the pricing authority: it ignores
      // any client-supplied amount and calculates the total from the booking record.
      const orderRes = await fetch(`${API_BASE_URL}/api/payments/create-order`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          bookingId: String(bookingId),
          notes: {
            villaName: bookingPayload.villaName,
            guestName: bookingPayload.guestName,
          },
        }),
      })

      if (!orderRes.ok) {
        if (orderRes.status === 401) {
          await handleSessionExpired()
          return
        }
        const errorData = await orderRes.json().catch(() => ({}))
        throw new Error(errorData.error || errorData.message || "Unable to start payment. Please try again.")
      }

      const orderData = await orderRes.json()
      const order = orderData.order || orderData

      // 3. Launch Razorpay Checkout
      const keyId = orderData.keyId || orderData.key || import.meta.env.VITE_RAZORPAY_KEY
      if (!keyId) {
        throw new Error("Online payments are temporarily unavailable. Please contact support.")
      }

      // Remember which booking this checkout belongs to. On mobile, UPI
      // apps (GPay/PhonePe/Paytm) take the user out of the browser and
      // Razorpay redirects back via the backend callback with the payment
      // ids in the query string instead of calling `handler` — the return
      // handler on mount verifies the payment from this context. Desktop
      // uses the direct handler below and never redirects.
      const isMobileDevice =
        /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
        (navigator.maxTouchPoints > 0 && window.innerWidth < 1024)
      const verifyCtx = JSON.stringify({ bookingId: String(bookingId), address: bookingAddress })
      sessionStorage.setItem("razorpayVerifyContext", verifyCtx)
      localStorage.setItem("razorpayVerifyContext", verifyCtx)

      const options = {
        key: keyId,
        amount: order.amount,
        currency: order.currency || "INR",
        name: "Luxor Holiday Homes Stays",
        description: `Reservation for ${bookingPayload.villaName}`,
        order_id: order.id,
        // Redirect ONLY on mobile: UPI apps (GPay/PhonePe/Paytm) take the
        // guest out of the browser, so Razorpay must redirect back via the
        // backend callback (which 302s here with the payment ids). On
        // desktop/web the direct `handler` below fires in-page — no redirect,
        // no full-page callback (which previously 404'd on the SPA host).
        ...(isMobileDevice
          ? { redirect: true, callback_url: `${API_BASE_URL}/api/payments/razorpay-callback` }
          : {}),
        prefill: {
          name: cleanName,
          email: cleanEmail,
          contact: `${countryCode}${cleanDigits}`,
        },
        theme: {
          color: "#D4AF37",
        },
        handler: async (response) => {
          setConfirmingBooking(true)
          try {
            // 4. Verify payment
            const verifyRes = await fetch(`${API_BASE_URL}/api/payments/verify`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                bookingId: String(bookingId),
                bookingData: { address: bookingAddress },
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            })

            if (verifyRes.status === 401) {
              await handleSessionExpired()
              return
            }
            const verifyResult = await verifyRes.json()

            if (verifyResult.success === true) {
              pendingBookingRef.current = null
              sessionStorage.removeItem("razorpayVerifyContext")
              localStorage.removeItem("pendingBookingReview")
              localStorage.removeItem("pendingBookingData")
              toast.success("Payment successful! Your luxury stay is confirmed.")
              navigate("/my-bookings", { replace: true })
            } else {
              throw new Error(verifyResult.error || verifyResult.message || "Payment verification failed.")
            }
          } catch (verifyErr) {
            console.error("Payment verification failed:", verifyErr)
            toast.error(friendlyErrorMessage(verifyErr, "Payment verification failed. Please contact customer support."))
          } finally {
            setConfirmingBooking(false)
            finishPayment()
          }
        },
        modal: {
          ondismiss: async () => {
            // Checkout closed without paying (modal flow). Clear the return
            // context so a stale redirect can never verify/abandon wrongly.
            // In the mobile UPI redirect flow Razorpay does not dismiss the
            // modal — the browser navigates away and back via callback_url.
            sessionStorage.removeItem("razorpayVerifyContext")
            finishPayment()
            // Release booking lock on payment dismissal (abandoned checkout)
            if (bookingLockId) {
              try {
                await fetch(`${API_BASE_URL}/api/booking-locks/${bookingLockId}`, {
                  method: "DELETE",
                  headers: { Authorization: `Bearer ${token}` },
                })
                rememberLockId(null)
              } catch (e) {
                console.warn("Failed to release lock on payment dismissal:", e)
              }
            }
          },
        },
      }

      const rzpInstance = new window.Razorpay(options)
      rzpInstance.open()

      rzpInstance.on("payment.failed", (err) => {
        toast.error(err.error?.description || "Payment was not completed.")
      })
    } catch (err) {
      console.error("Booking payment error:", err)
      toast.error(friendlyErrorMessage(err, "Something went wrong while processing your payment."))
      finishPayment()
    }
  }

  const formatShortDateLabel = (raw) => {
    const d = parseDay(raw)
    if (!d) return raw || "—"
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })
  }

  return (
    <>
      {(confirmingBooking || verifyingPaymentReturn) && (
        <div
          className="fixed inset-0 z-[120] bg-[#FAF8F5]/95 backdrop-blur-md flex items-center justify-center p-6"
          role="status"
          aria-live="polite"
          aria-label="We are confirming your booking"
        >
          <div className="w-full max-w-sm rounded-[28px] bg-white border border-[#EDE6D8] shadow-[0_20px_50px_rgba(26,26,26,0.12)] p-8 text-center space-y-5">
            <div className="relative w-16 h-16 mx-auto">
              <div className="absolute inset-0 rounded-full border-4 border-[#F2E9D2]" />
              <div className="absolute inset-0 rounded-full border-4 border-transparent border-t-[#D4AF37] border-r-[#A67C16] animate-spin" />
              <div className="absolute inset-2.5 rounded-full bg-gradient-to-br from-[#FAF3DF] to-[#F2E4BE] flex items-center justify-center">
                <Shield className="w-5 h-5 text-[#9F7514] animate-pulse" />
              </div>
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold tracking-[-0.015em] text-[#1A1A1A]">
                We are confirming your booking
              </h2>
              <p className="text-xs text-[#6E675C] leading-relaxed">
                Verifying your payment and securing your stay. Please do not close this page.
              </p>
            </div>
            <div className="flex items-center justify-center gap-1.5 pt-1">
              <span className="w-2 h-2 rounded-full bg-[#D4AF37] animate-bounce" style={{ animationDelay: "0ms" }} />
              <span className="w-2 h-2 rounded-full bg-[#D4AF37] animate-bounce" style={{ animationDelay: "150ms" }} />
              <span className="w-2 h-2 rounded-full bg-[#D4AF37] animate-bounce" style={{ animationDelay: "300ms" }} />
            </div>
          </div>
        </div>
      )}

      {/* Mobile-Only Ticket Checkout View (District style, Luxor white & gold glass theme) */}
      <div
        className="md:hidden min-h-screen bg-[#FAF8F5] text-[#1A1A1A] pb-32 relative overflow-x-clip"
        style={{ fontFamily: "'Outfit', sans-serif" }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none fixed top-0 left-0 right-0 h-64 bg-gradient-to-b from-[#F5E7C1]/50 via-[#FAF4E6]/25 to-transparent"
        />

        {/* Sticky Top Header */}
        <header className="sticky top-0 z-30 bg-[#FAF8F5]/80 backdrop-blur-xl border-b border-white/75 px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Go back"
              className="w-9 h-9 rounded-full luxor-glass flex items-center justify-center shrink-0 active:scale-95 transition-transform"
            >
              <ArrowLeft className="w-4 h-4 text-[#1A1A1A]" />
            </button>
            <h1 className="text-[17px] font-bold tracking-[-0.02em] truncate">
              Review your booking
            </h1>
          </div>

          {renewingHold || (holdConfirmed && !holdRenewFailed) ? (
            <div
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50/90 border border-emerald-200 text-emerald-700 text-[12px] font-bold shrink-0"
              role="status"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{renewingHold ? "…" : formatTimer(timeLeft)}</span>
            </div>
          ) : holdRenewFailed ? (
            <div className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-red-50 border border-red-200 text-red-600 text-[11px] font-bold shrink-0">
              <Clock className="w-3 h-3" />
              <span>Expired</span>
            </div>
          ) : slotTaken ? (
            <div className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-red-50 border border-red-200 text-red-600 text-[11px] font-bold shrink-0">
              <Clock className="w-3 h-3" />
              <span>Hold unavailable</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-[#9F7514] text-[12px] font-bold shrink-0">
              <Clock className="w-3.5 h-3.5 animate-spin" />
              <span>Reserving…</span>
            </div>
          )}
        </header>

        {verifyingPaymentReturn || paymentReturnError ? (
          <div className="min-h-[55vh] flex items-center justify-center px-5 relative z-10">
            <div className="w-full max-w-sm rounded-[24px] bg-white border border-[#ECE6DA] p-6 text-center shadow-sm space-y-4">
              {verifyingPaymentReturn ? (
                <>
                  <div className="w-9 h-9 mx-auto rounded-full border-[3px] border-[#E8DFC8] border-t-[#B88A1E] animate-spin" role="status" aria-label="Confirming payment" />
                  <h2 className="text-[16px] font-bold text-[#1A1A1A]">Confirming your payment…</h2>
                  <p className="text-[13px] text-[#7A746A]">Please wait while we verify your transaction.</p>
                </>
              ) : (
                <>
                  <h2 className="text-[16px] font-bold text-red-600">Payment Verification Issue</h2>
                  <p className="text-[13px] text-[#5C5549]">{paymentReturnError}</p>
                  <div className="flex flex-col gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const p = new URLSearchParams(location.search)
                        let ctx = null
                        try { ctx = JSON.parse(sessionStorage.getItem("razorpayVerifyContext") || localStorage.getItem("razorpayVerifyContext") || "null") } catch { ctx = null }
                        verifyMobilePaymentReturn({
                          paymentId: p.get("razorpay_payment_id") || "",
                          orderId: p.get("razorpay_order_id") || "",
                          signature: p.get("razorpay_signature") || "",
                          context: ctx,
                        })
                      }}
                      className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#A67C16] text-white text-[13px] font-bold"
                    >
                      Retry Verification
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate("/my-bookings", { replace: true })}
                      className="w-full py-2.5 rounded-xl border border-[#E5DEC9] text-[#1A1A1A] text-[13px] font-semibold"
                    >
                      Go to My Bookings
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : !serverPricing && !pricingError ? (
          <div className="min-h-[48vh] flex items-center justify-center relative z-10">
            <div className="w-7 h-7 rounded-full border-[2.5px] border-[#E8DFC8] border-t-[#B88A1E] animate-spin" role="status" aria-label="Loading" />
          </div>
        ) : (
        <div className="px-4 pt-4 space-y-4 relative z-10">
          {slotTaken && (
            <div className="rounded-2xl bg-red-50 border border-red-200 p-3.5 flex items-center justify-between gap-3" role="alert">
              <p className="text-[12.5px] font-medium text-red-700">
                {slotTakenReason === "offline"
                  ? "Cannot reach the booking server right now."
                  : slotTakenReason === "error"
                  ? "Could not confirm your slot hold. Please try again."
                  : "These dates are currently held by another guest."}
              </p>
              <button
                type="button"
                onClick={() => lockRetryRef.current?.()}
                className="px-3 py-1.5 rounded-xl bg-red-600 text-white text-[12px] font-bold shrink-0"
              >
                Retry hold
              </button>
            </div>
          )}

          {/* Villa Summary Row */}
          <div className="flex items-center gap-3.5">
            <img
              src={getVillaImage(bookingData?.villaName)}
              alt={bookingData?.villaName || "Villa"}
              className="w-[68px] h-[68px] rounded-2xl object-cover border border-white shadow-sm shrink-0 bg-[#ECE6DA]"
              onError={(e) => {
                if (e.currentTarget.dataset.fbk) return
                e.currentTarget.dataset.fbk = "1"
                e.currentTarget.src = "/placeholder.svg"
              }}
            />
            <div className="min-w-0">
              <h2 className="text-[18px] font-bold tracking-[-0.02em] text-[#1A1A1A] truncate">
                {bookingData?.villaName || "Luxury Villa"}
              </h2>
              <p className="text-[12.5px] text-[#70685A] flex items-center gap-1 mt-0.5 line-clamp-2">
                <MapPin className="w-3.5 h-3.5 text-[#B88A1E] shrink-0" />
                <span>{bookingData?.villaLocation || bookingData?.location || "Chennai, Tamil Nadu"}</span>
              </p>
            </div>
          </div>

          {/* Ticket Summary Card */}
          <div className="luxor-glass-strong rounded-[24px] p-4 space-y-3">
            <div className="pb-3 border-b border-[#EDE6D8] flex items-center justify-between gap-2">
              <span className="text-[14px] font-bold text-[#1A1A1A]">
                {formatShortDateLabel(quoteCheckIn)} | {checkInTimeLabel}
                <span className="mx-1.5 text-[#B88A1E]">→</span>
                {formatShortDateLabel(quoteCheckOut)}
              </span>
              <button
                type="button"
                onClick={handleRemoveSelectedStay}
                aria-label="Remove selected stay"
                title="Remove selected stay"
                className="w-7 h-7 rounded-full flex items-center justify-center text-[#7A746A] hover:text-[#1A1A1A] hover:bg-[#F3EDE0] active:scale-95 transition shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[14px] font-semibold text-[#1A1A1A]">
                  1 × Villa Stay | {totalNights || "—"} {totalNights === 1 ? "Night" : "Nights"}
                </p>
                <p className="text-[12px] text-[#7A746A] mt-0.5">
                  {totalGuests} {totalGuests === 1 ? "Guest" : "Guests"}
                  {hasHorizonAddon ? " · Horizon Suite included" : ""}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-[15px] font-bold text-[#1A1A1A]">
                  {serverPricing ? `₹${formatMoney(baseAccommodation)}` : "—"}
                </p>
                <button
                  type="button"
                  onClick={openChangeDrawer}
                  className="text-[11.5px] font-medium text-[#9F7514] underline underline-offset-2 mt-0.5"
                >
                  Change
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-dashed border-[#DFD6C3] flex items-start gap-2.5">
              <Ticket className="w-4 h-4 text-[#B88A1E] shrink-0 mt-0.5" />
              <p className="text-[12px] text-[#5C5549] leading-snug">
                <span className="font-bold text-[#1A1A1A]">Instant E-Pass:</span>{" "}
                Confirmation receipt &amp; invoice available right away in My Bookings.
              </p>
            </div>
          </div>

          {/* Savings / Direct Booking Perks Card */}
          <div className="luxor-glass rounded-[22px] p-4 flex items-center justify-between gap-3 border border-[#D4AF37]/35">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#9F7514]">
                {offerDiscount > 0 ? "Special Offer Applied" : "Direct Booking Privilege"}
              </p>
              <p className="text-[14.5px] font-bold text-[#1A1A1A] mt-0.5 leading-snug">
                {offerDiscount > 0
                  ? `You save ₹${formatMoney(offerDiscount)} on this stay`
                  : "Best price & priority check-in support"}
              </p>
              <p className="text-[11.5px] text-[#7A746A] mt-1">
                Check-out by {checkOutTimeLabel}
              </p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#F7E8BF] to-[#D4AF37]/40 border border-[#D4AF37]/40 flex items-center justify-center shrink-0 shadow-sm">
              {offerDiscount > 0 ? (
                <Tag className="w-5 h-5 text-[#9A7113]" />
              ) : (
                <Sparkles className="w-5 h-5 text-[#9A7113]" />
              )}
            </div>
          </div>

          {/* Centered Divider: OFFERS / BREAKDOWN */}
          <div className="flex items-center gap-3 pt-1">
            <span className="flex-1 h-px bg-[#E5DEC9]" />
            <span className="text-[11px] font-bold tracking-[0.14em] text-[#8C8373] uppercase">
              Price Summary
            </span>
            <span className="flex-1 h-px bg-[#E5DEC9]" />
          </div>

          <div className="luxor-glass-strong rounded-[22px] p-4 space-y-2.5 text-[13px]">
            {pricingError ? (
              <div className="text-center py-2">
                <p className="text-xs text-amber-800 mb-2">{pricingError}</p>
                <button
                  type="button"
                  onClick={() => setQuoteRetry((r) => r + 1)}
                  className="text-xs font-bold text-[#9F7514] underline"
                >
                  Retry quote
                </button>
              </div>
            ) : !serverPricing ? (
              <p className="text-center text-xs text-[#7A746A] py-2">Calculating live total…</p>
            ) : (
              <>
                <div className="flex justify-between text-[#5C5549] gap-2">
                  <span>Villa stay ({totalNights} night{totalNights === 1 ? "" : "s"})</span>
                  {offerDiscount > 0 ? (
                    <span className="text-right">
                      <span className="line-through text-[#9A9285] mr-1.5">
                        ₹{formatMoney(baseAccommodation + offerDiscount + (serverPricing?.discountAmount || 0))}
                      </span>
                      <span className="font-semibold text-emerald-700">
                        ₹{formatMoney(baseAccommodation + (serverPricing?.discountAmount || 0))}
                      </span>
                    </span>
                  ) : (
                    <span className="font-semibold text-[#1A1A1A]">
                      ₹{formatMoney(baseAccommodation + (serverPricing?.discountAmount || 0))}
                    </span>
                  )}
                </div>
                {(serverPricing?.discountAmount || 0) > 0 && (
                  <div className="flex justify-between text-emerald-700 font-medium">
                    <span>Length-of-Stay Discount ({Math.round((serverPricing.discountRate || 0) * 100)}%)</span>
                    <span>−₹{formatMoney(serverPricing.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#5C5549]">
                  <span>Service fee (5%)</span>
                  <span className="font-semibold text-[#1A1A1A]">₹{formatMoney(serviceFee)}</span>
                </div>
                <div className="flex justify-between text-[#5C5549]">
                  <span>Taxes (GST 18%)</span>
                  <span className="font-semibold text-[#1A1A1A]">₹{formatMoney(taxAmount)}</span>
                </div>
                <div className="pt-2.5 border-t border-[#EDE6D8] flex justify-between items-baseline">
                  <span className="text-[14px] font-bold text-[#1A1A1A]">Total payable</span>
                  <span className="text-[17px] font-bold text-[#9F7514]">₹{formatMoney(grandTotal)}</span>
                </div>
              </>
            )}
          </div>

          {/* Centered Divider: GUEST DETAILS */}
          <div className="flex items-center gap-3 pt-1">
            <span className="flex-1 h-px bg-[#E5DEC9]" />
            <span className="text-[11px] font-bold tracking-[0.14em] text-[#8C8373] uppercase">
              Guest Details
            </span>
            <span className="flex-1 h-px bg-[#E5DEC9]" />
          </div>

          <div className="luxor-glass-strong rounded-[22px] p-4 space-y-3">
            <div>
              <label className="block text-[11.5px] font-semibold text-[#6F685B] mb-1">
                Full name
              </label>
              <input
                type="text"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="Primary guest name"
                className="w-full h-11 rounded-xl bg-white/85 border border-[#E5DEC9] px-3.5 text-[13.5px] text-[#1A1A1A] outline-none focus:border-[#D4AF37]"
              />
            </div>

            <div>
              <label className="block text-[11.5px] font-semibold text-[#6F685B] mb-1">
                Email address
              </label>
              <input
                type="email"
                value={guestEmail}
                onChange={(e) => setGuestEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-11 rounded-xl bg-white/85 border border-[#E5DEC9] px-3.5 text-[13.5px] text-[#1A1A1A] outline-none focus:border-[#D4AF37]"
              />
            </div>

            <div>
              <label className="block text-[11.5px] font-semibold text-[#6F685B] mb-1">
                Mobile number
              </label>
              <div className="flex gap-2">
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  aria-label="Country dial code"
                  className="h-11 rounded-xl bg-white/85 border border-[#E5DEC9] px-2 text-[13px] text-[#1A1A1A] outline-none focus:border-[#D4AF37] shrink-0"
                >
                  {countryCodes.map((c) => (
                    <option key={`${c.code}-${c.name}`} value={c.code}>
                      {c.flag ? `${c.flag} ` : ""}{c.code}
                    </option>
                  ))}
                </select>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="flex-1 min-w-0 h-11 rounded-xl bg-white/85 border border-[#E5DEC9] px-3.5 text-[13.5px] text-[#1A1A1A] outline-none focus:border-[#D4AF37]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11.5px] font-semibold text-[#6F685B] mb-1">
                Street address
              </label>
              <input
                type="text"
                value={address.street}
                onChange={(e) => setAddress((p) => ({ ...p, street: e.target.value }))}
                placeholder="House no., street name"
                className="w-full h-11 rounded-xl bg-white/85 border border-[#E5DEC9] px-3.5 text-[13.5px] text-[#1A1A1A] outline-none focus:border-[#D4AF37]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11.5px] font-semibold text-[#6F685B] mb-1">
                  City
                </label>
                <input
                  type="text"
                  value={address.city}
                  onChange={(e) => setAddress((p) => ({ ...p, city: e.target.value }))}
                  placeholder="City"
                  className="w-full h-11 rounded-xl bg-white/85 border border-[#E5DEC9] px-3.5 text-[13.5px] text-[#1A1A1A] outline-none focus:border-[#D4AF37]"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-semibold text-[#6F685B] mb-1">
                  State
                </label>
                <input
                  type="text"
                  value={address.state}
                  onChange={(e) => setAddress((p) => ({ ...p, state: e.target.value }))}
                  placeholder="Tamil Nadu"
                  className="w-full h-11 rounded-xl bg-white/85 border border-[#E5DEC9] px-3.5 text-[13.5px] text-[#1A1A1A] outline-none focus:border-[#D4AF37]"
                />
              </div>
            </div>
          </div>

          <p className="text-[11px] text-center text-[#7A746A] px-2">
            256-bit encrypted checkout via Razorpay ·{" "}
            <a href="/terms" target="_blank" rel="noreferrer" className="underline text-[#9F7514]">
              Terms
            </a>{" "}
            &amp;{" "}
            <a href="/privacy" target="_blank" rel="noreferrer" className="underline text-[#9F7514]">
              Privacy
            </a>
          </p>
        </div>

        )}

        {/* Sticky Bottom Glass Payment Bar (District Ticket Checkout style) */}
        <div className={`${!serverPricing && !pricingError ? "hidden" : "flex"} md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/88 backdrop-blur-2xl border-t border-[#EDE6D8] shadow-[0_-10px_30px_rgba(26,26,26,0.08)] px-4 py-3 items-center justify-between gap-3`}>
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#7A746A]">
              <Shield className="w-3 h-3 text-[#B88A1E]" />
              Pay Using
            </span>
            <p className="text-[13px] font-bold text-[#1A1A1A] truncate">
              Razorpay UPI / Cards
            </p>
          </div>

          <button
            type="button"
            onClick={handleProceedPayment}
            disabled={paymentProcessing || pricingUnavailable || !serverPricing || slotTaken || holdRenewFailed || Boolean(serverPricing?.customQuote)}
            className="flex items-center gap-3 pl-4 pr-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#A67C16] text-white shadow-[0_8px_20px_rgba(184,138,30,0.35)] disabled:opacity-60 active:scale-[0.98] transition-transform shrink-0"
          >
            <div className="text-left leading-tight">
              <span className="block text-[9.5px] uppercase tracking-wide text-white/85 font-semibold">
                Total
              </span>
              <span className="text-[13.5px] font-bold">
                {serverPricing ? `₹${formatMoney(grandTotal)}` : "—"}
              </span>
            </div>
            <span className="h-6 w-px bg-white/30" />
            <span className="inline-flex items-center gap-1 text-[14px] font-bold">
              {paymentProcessing ? "Paying…" : "Pay Now"}
              <ChevronRight className="w-4 h-4" />
            </span>
          </button>
        </div>
      </div>

      {showChangeDrawer && (
        <div className="md:hidden">
          <MobileCalendarDrawer
            isOpen={showChangeDrawer}
            onClose={() => setShowChangeDrawer(false)}
            checkIn={quoteCheckIn || ""}
            checkOut={quoteCheckOut || ""}
            guests={totalGuests || 2}
            showGuests={true}
            maxGuests={Number(bookingData?.maxGuests) || 25}
            blockedDates={drawerBlockedDates}
            title="Change dates & guests"
            onApply={handleApplyChangeDates}
          />
        </div>
      )}

      {/* Desktop View (unchanged) */}
      <div className="hidden md:block min-h-screen bg-[#faf8f5] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        {/* Navigation back */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-[#ca8a04] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Villa Details</span>
          </button>

          {/* Slot Reservation Hold Badge — amber MM:SS pill anchored to the
              server expiry; red expired/not-confirmed states are explicit and
              never fake a countdown. */}
          {renewingHold || (holdConfirmed && !holdRenewFailed) ? (
            <div className="flex items-center gap-2 bg-[#ca8a04]/10 text-[#ca8a04] px-3.5 py-1.5 rounded-full text-xs font-bold border border-[#ca8a04]/20 animate-pulse" role="status">
              <Clock className="w-3.5 h-3.5" />
              <span>{renewingHold ? "Extending hold…" : `Slot reserved for: ${formatTimer(timeLeft)}`}</span>
            </div>
          ) : holdRenewFailed ? (
            <div className="flex items-center gap-2 bg-red-50 text-red-600 px-3.5 py-1.5 rounded-full text-xs font-bold border border-red-200" role="status">
              <Clock className="w-3.5 h-3.5" />
              <span>Hold expired — returning to villa…</span>
            </div>
          ) : slotTaken ? (
            <div className="flex items-center gap-2 bg-red-50 text-red-600 px-3.5 py-1.5 rounded-full text-xs font-bold border border-red-200" role="status">
              <Clock className="w-3.5 h-3.5" />
              <span>Hold not confirmed</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 bg-[#ca8a04]/10 text-[#ca8a04] px-3.5 py-1.5 rounded-full text-xs font-bold border border-[#ca8a04]/20" role="status">
              <Clock className="w-3.5 h-3.5 animate-spin" />
              <span>Reserving your slot…</span>
            </div>
          )}
        </div>

        <div className="text-center mb-8">
          <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">Review & Confirm Stay</h1>
          <p className="text-gray-500 text-sm mt-1">
            Review your booking details and enter guest contact info
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Villa & Stay Summary (5 Cols) */}
          <div className="lg:col-span-5 bg-white rounded-3xl shadow-xl border border-gray-200/80 overflow-hidden">
            <div className="relative h-64 overflow-hidden">
              <img
                src={getVillaImage(bookingData?.villaName)}
                alt={bookingData?.villaName || "Villa"}
                className="w-full h-full object-cover"
                onError={(e) => {
                  if (e.currentTarget.dataset.fbk) return
                  e.currentTarget.dataset.fbk = "1"
                  e.currentTarget.src = "/placeholder.svg"
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"></div>
              <div className="absolute bottom-5 left-5 right-5 text-white">
                <span className="text-[11px] font-bold uppercase tracking-wider bg-[#ca8a04] px-2.5 py-1 rounded-full">
                  Confirmed Selection
                </span>
                <h2 className="text-2xl font-bold mt-2">{bookingData?.villaName || "Luxury Villa"}</h2>
                <div className="flex items-center gap-1 text-xs text-white/80 mt-1">
                  <MapPin className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>{bookingData?.villaLocation || bookingData?.location || "Location on request"}</span>
                </div>
              </div>
            </div>

            <div className="p-6 space-y-4 text-sm">
              <div className="bg-gray-50/80 rounded-2xl p-4 border border-gray-100 space-y-3">
                <div className="flex items-center justify-between pb-3 border-b border-gray-200/60 gap-3">
                  <div className="flex items-center gap-2 text-gray-600 shrink-0">
                    <Calendar className="w-4 h-4 text-[#ca8a04]" />
                    <span>Dates</span>
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-gray-900 block">
                      {bookingData?.checkInDate || bookingData?.checkIn
                        ? `${formatStayDate(bookingData.checkInDate || bookingData.checkIn, { month: "short", day: "numeric" })} — ${formatStayDate(bookingData.checkOutDate || bookingData.checkOut, { month: "short", day: "numeric", year: "numeric" })}`
                        : "Dates Selected"}
                    </span>
                    <span className="text-[11px] text-gray-500 block mt-0.5">
                      Check-in {checkInTimeLabel} · Check-out {checkOutTimeLabel}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between pb-3 border-b border-gray-200/60">
                  <div className="flex items-center gap-2 text-gray-600">
                    <Clock className="w-4 h-4 text-[#ca8a04]" />
                    <span>Duration</span>
                  </div>
                  <span className="font-bold text-gray-900">
                    {serverPricing ? `${totalNights} Night${totalNights > 1 ? "s" : ""}` : "—"}
                  </span>
                </div>

                <div className={`flex items-center justify-between ${selectedPackage || hasHorizonAddon ? "pb-3 border-b border-gray-200/60" : ""}`}>
                  <div className="flex items-center gap-2 text-gray-600">
                    <Users className="w-4 h-4 text-[#ca8a04]" />
                    <span>Guests</span>
                  </div>
                  <span className="font-bold text-gray-900">
                    {bookingData?.adults || 1} Adult{bookingData?.adults > 1 ? "s" : ""}
                    {bookingData?.children > 0 && `, ${bookingData.children} Child${bookingData.children > 1 ? "ren" : ""}`}
                    {bookingData?.infants > 0 && `, ${bookingData.infants} Infant${bookingData.infants > 1 ? "s" : ""}`}
                  </span>
                </div>

                {(selectedPackage || hasHorizonAddon) && (
                  <div className="space-y-1.5">
                    {(selectedPackage || hasHorizonAddon) && (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-gray-600">Package</span>
                        <span className="font-bold text-gray-900 text-right">
                          {PACKAGE_LABELS[selectedPackage] || (hasHorizonAddon ? "Villa + Horizon Suite" : selectedPackage)}
                        </span>
                      </div>
                    )}
                    {hasHorizonAddon && selectedPackage !== "villa_horizon_suite" && selectedPackage !== "midweek_couple_horizon" && (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-gray-600">Add-on</span>
                        <span className="font-bold text-gray-900 text-right">Horizon Suite (+₹25,000 / night)</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Secure Booking Guarantee */}
              <div className="flex items-center gap-3 p-3.5 bg-emerald-50 rounded-2xl border border-emerald-100 text-xs text-emerald-800">
                <Shield className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>100% Guaranteed Luxury Stay with Direct Villa Host Support</span>
              </div>
            </div>
          </div>

          {/* Right Column: Contact Details & Price Breakdown (7 Cols) */}
          <div className="lg:col-span-7 space-y-6">
            {/* Primary Guest Details Card */}
            <div className="bg-white rounded-3xl shadow-xl border border-gray-200/80 p-6 sm:p-8 space-y-5">
              <div className="border-b border-gray-100 pb-4">
                <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                  <User className="w-5 h-5 text-[#ca8a04]" />
                  <span>Primary Guest Details</span>
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Booking confirmation & access details will be sent here
                </p>
              </div>

              <div className="space-y-4">
                {/* Full Name */}
                <div>
                  <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5" htmlFor="guestName">
                    Full Name <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      id="guestName"
                      maxLength={100}
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="e.g. Rahul Sharma"
                      className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#ca8a04] focus:border-transparent outline-none transition-all"
                    />
                  </div>
                </div>

                {/* Email Address */}
                <div>
                  <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5" htmlFor="guestEmail">
                    Email Address <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      id="guestEmail"
                      maxLength={254}
                      value={guestEmail}
                      onChange={(e) => setGuestEmail(e.target.value)}
                      placeholder="e.g. rahul@example.com"
                      className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#ca8a04] focus:border-transparent outline-none transition-all"
                    />
                  </div>
                </div>

                {/* Mobile Phone Number */}
                <div>
                  <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5" htmlFor="phone">
                    Mobile Number <span className="text-red-500">*</span>
                  </label>
                  <div className="flex gap-2">
                    <div className="w-32 sm:w-44 shrink-0">
                      <select
                        id="countryCode"
                        aria-label="Country code"
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        className="w-full px-3 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-gray-800 focus:bg-white focus:ring-2 focus:ring-[#ca8a04] outline-none transition-all"
                      >
                        {countryCodes.map(({ code, name, flag }) => (
                          <option key={code} value={code}>{flag} {code} · {name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="relative flex-1">
                      <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        id="phone"
                        inputMode="tel"
                        maxLength={15}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="10-digit mobile number"
                        className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#ca8a04] focus:border-transparent outline-none transition-all"
                      />
                    </div>
                  </div>
                </div>

                {/* Guest Address — stored with this booking */}
                <div>
                  <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5" htmlFor="street">
                    Street Address <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      id="street"
                      maxLength={200}
                      value={address.street}
                      onChange={setAddressField("street")}
                      placeholder="e.g. 12 Beach Road, ECR"
                      className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#ca8a04] focus:border-transparent outline-none transition-all"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5" htmlFor="city">
                      City <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      id="city"
                      maxLength={100}
                      value={address.city}
                      onChange={setAddressField("city")}
                      placeholder="e.g. Chennai"
                      className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#ca8a04] focus:border-transparent outline-none transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5" htmlFor="state">
                      State
                    </label>
                    <input
                      type="text"
                      id="state"
                      maxLength={100}
                      value={address.state}
                      onChange={setAddressField("state")}
                      placeholder="e.g. Tamil Nadu"
                      className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#ca8a04] focus:border-transparent outline-none transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5" htmlFor="zipCode">
                      Zip / Postal Code
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      id="zipCode"
                      maxLength={12}
                      value={address.zipCode}
                      onChange={setAddressField("zipCode")}
                      placeholder="e.g. 600119"
                      className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#ca8a04] focus:border-transparent outline-none transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5" htmlFor="country">
                      Country
                    </label>
                    <input
                      type="text"
                      id="country"
                      maxLength={100}
                      value={address.country}
                      onChange={setAddressField("country")}
                      placeholder="India"
                      className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#ca8a04] focus:border-transparent outline-none transition-all"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Price Breakdown & Pay Now Card */}
            <div className="bg-white rounded-3xl shadow-xl border border-gray-200/80 p-6 sm:p-8 space-y-6">
              <div className="border-b border-gray-100 pb-4">
                <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-[#ca8a04]" />
                  <span>Price Summary</span>
                </h3>
              </div>

              {pricingError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 font-medium flex flex-wrap items-center justify-between gap-2" role="alert">
                  <span>{pricingError}</span>
                  <button type="button" onClick={() => setQuoteRetry((r) => r + 1)} className="font-semibold underline underline-offset-2 hover:text-red-900">Retry</button>
                </div>
              )}

              <div className="space-y-3 text-sm">
                {serverPricing ? (
                <>
                <div className="flex justify-between text-gray-600">
                  <span>Accommodation ({totalNights} Night{totalNights > 1 ? "s" : ""})</span>
                  {offerDiscount > 0 ? (
                    <span className="text-right">
                      <span className="line-through text-gray-400 mr-2">₹{formatMoney(baseAccommodation + offerDiscount + (serverPricing?.discountAmount || 0))}</span>
                      <span className="font-semibold text-green-600">₹{formatMoney(baseAccommodation + (serverPricing?.discountAmount || 0))}</span>
                    </span>
                  ) : (
                    <span className="font-semibold text-gray-900">₹{formatMoney(baseAccommodation + (serverPricing?.discountAmount || 0))}</span>
                  )}
                </div>
                {(serverPricing?.discountAmount || 0) > 0 && (
                  <div className="flex justify-between text-green-600">
                    <span>Length-of-Stay Discount ({Math.round((serverPricing.discountRate || 0) * 100)}%)</span>
                    <span className="font-semibold">− ₹{formatMoney(serverPricing.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-gray-600">
                  <span>Service Fee (5%)</span>
                  <span className="font-semibold text-gray-900">₹{formatMoney(serviceFee)}</span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>GST (18%)</span>
                  <span className="font-semibold text-gray-900">₹{formatMoney(taxAmount)}</span>
                </div>
                <div className="flex justify-between text-lg font-extrabold text-gray-900 border-t border-dashed border-gray-200 pt-4">
                  <span>Total Payable</span>
                  <span className="text-[#ca8a04] text-xl">₹{formatMoney(grandTotal)}</span>
                </div>
                </>
                ) : (
                  !pricingError && <p className="text-sm text-gray-500">Calculating exact price…</p>
                )}
              </div>

              {pricingUnavailable && serverPricing && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 font-medium" role="alert">
                  These dates are no longer available. Please go back and choose different dates.
                </div>
              )}

              {slotTaken && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 font-medium flex flex-wrap items-center justify-between gap-2" role="alert">
                  <span>
                    {slotTakenReason === "offline"
                      ? "We can't reach the server right now, so your slot hold isn't confirmed. Please check your connection and retry."
                      : slotTakenReason === "error"
                        ? "We couldn't confirm your slot hold right now. Please retry."
                        : "These dates were just taken by another guest. Please go back and choose different dates."}
                  </span>
                  {slotTakenReason !== "taken" && (
                    <button
                      type="button"
                      onClick={() => {
                        setSlotTaken(false)
                        setSlotTakenReason("taken")
                        if (holdRenewFailed) handleExtendHold()
                        else lockRetryRef.current?.()
                      }}
                      className="font-semibold underline underline-offset-2 hover:text-red-900 shrink-0"
                    >
                      Retry hold
                    </button>
                  )}
                </div>
              )}

              {/* Pay Now Button */}
              <button
                type="button"
                onClick={handleProceedPayment}
                disabled={paymentProcessing || slotTaken || pricingUnavailable || !serverPricing}
                className="w-full bg-gradient-to-r from-[#D4AF37] via-[#ca8a04] to-[#BFA181] hover:brightness-105 text-white py-4 px-6 rounded-2xl font-bold flex items-center justify-center gap-3 shadow-xl shadow-[#D4AF37]/30 transition-all transform hover:scale-[1.01] active:scale-[0.98] disabled:opacity-75 disabled:cursor-not-allowed"
              >
                {paymentProcessing ? (
                  <span className="flex items-center gap-2">
                    <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span>Securing Reservation...</span>
                  </span>
                ) : (
                  serverPricing ? (
                    <>
                      <Lock className="w-5 h-5" />
                      <span>{`Pay ₹${formatMoney(grandTotal)} via Razorpay`}</span>
                    </>
                  ) : (
                    <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" aria-label="Loading price">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                  )
                )}
              </button>

              <div className="space-y-2 text-center">
                <div className="flex items-center justify-center gap-2 text-xs text-gray-400">
                  <Shield className="w-4 h-4 text-gray-400" />
                  <span>256-bit Encrypted & Powered by Razorpay Secure Payments</span>
                </div>
                <p className="text-[11px] text-gray-400">
                  Pay by UPI, card or netbanking. On mobile, UPI apps open securely and return you here to confirm your booking.
                </p>
                <p className="text-[11px] text-gray-500">
                  By continuing you agree to our{" "}
                  <a href="/terms" target="_blank" rel="noreferrer" className="underline hover:text-[#ca8a04]">Terms &amp; Conditions</a>
                  {" "}and{" "}
                  <a href="/privacy" target="_blank" rel="noreferrer" className="underline hover:text-[#ca8a04]">Privacy Policy</a>.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    </>
  )
}
