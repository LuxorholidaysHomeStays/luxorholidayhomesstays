import Spinner from '../components/Spinner'
import { useState, useEffect, useRef } from "react"
import { useParams, useNavigate, useLocation } from "react-router-dom"
import { API_BASE_URL } from "../config/api"
import { api, friendlyErrorMessage } from "../utils/apiClient"
import { useAuth } from "../context/AuthContext"
import { toast } from "../utils/toast"
import { formatTime12h } from "../utils/time"
import { useVillaCoverMap, coverForName } from "../utils/villaImageUtils"
import { useServerRecovery } from "../context/ServerStatusContext"
import {
  Calendar,
  Users,
  MapPin,
  Phone,
  Mail,
  Clock,
  CreditCard,
  CheckCircle,
  AlertCircle,
  ArrowLeft,
  Home,
  Download,
  X,
  Printer,
  Share2,
} from "lucide-react"

// Fallback paths (live cover images come from coverForName via Supabase)
const villaImageMap = {
  "Amrith Palace": "/AmrithPalace/AP8.jpg",
  "East Coast Villa": "/eastcoastvilla/EC1.jpg",
  "Empire Anand Villa Samudra": "/empireanandvillasamudra/anandvilla1.jpg",
  "Ram Water Villa": "/ramwatervilla/RW19.jpg",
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

const getVillaImage = (villaName) => {
  if (!villaName) return "/placeholder.svg"

  if (villaImageMap[villaName]) {
    return villaImageMap[villaName]
  }

  const lowerName = villaName.toLowerCase()
  if (lowerName.includes("hermes")) {
    return villaImageMap["Hermes Villa 4Bhk"]
  } else if (lowerName.includes("rooftop")) {
    return villaImageMap["Rooftop Villa 2Bhk"]
  } else if (lowerName.includes("ram new") || lowerName.includes("new ram") || lowerName.includes("ramnew")) {
    return villaImageMap["Ram New Water Villa 5Bhk"]
  } else if (lowerName.includes("opal")) {
    return villaImageMap["Opal Villa"]
  } else if (lowerName.includes("amrith") || lowerName.includes("palace")) {
    return villaImageMap["Amrith Palace"]
  } else if (lowerName.includes("east") || lowerName.includes("coast")) {
    return villaImageMap["East Coast Villa"]
  } else if (lowerName.includes("empire") || lowerName.includes("anand") || lowerName.includes("samudra")) {
    return villaImageMap["Empire Anand Villa Samudra"]
  } else if (lowerName.includes("ram") || lowerName.includes("water")) {
    return villaImageMap["Ram Water Villa"]
  } else if (
    lowerName.includes("lavish") &&
    lowerName.includes("i") &&
    !lowerName.includes("ii") &&
    !lowerName.includes("iii")
  ) {
    return villaImageMap["Lavish Villa I"]
  } else if (lowerName.includes("lavish") && lowerName.includes("ii")) {
    return villaImageMap["Lavish Villa II"]
  } else if (lowerName.includes("lavish") && lowerName.includes("iii")) {
    return villaImageMap["Lavish Villa III"]
  }

  return "/placeholder.svg"
}

const getShortConfirmationId = (booking, fallback = "") => {
  const rawId = String(booking?.id ?? booking?._id ?? fallback)
  const compactId = rawId.replace(/[^a-z0-9]/gi, "").slice(-8).toUpperCase()
  return compactId || "PENDING"
}


const PrintStyles = () => (
  <style type="text/css" media="print">
    {`
    /* Print ONLY the cloned ticket card (appended to <body> just before
       printing). The whole app shell is removed from layout — not merely
       hidden with visibility — so the PDF is a single tight page that
       contains the ticket and nothing else, like a downloaded pass. */
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body > *:not(.print-clone) { display: none !important; }

    .print-clone {
      display: block !important;
      width: 90mm !important;
      max-width: 90mm !important;
      margin: 0 !important;
      padding: 0 !important;
      border: 1px solid #e5c35b !important;
      border-radius: 3mm !important;
      overflow: hidden !important;
      box-shadow: none !important;
      background: #ffffff !important;
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
    .print-clone .ticket-image { height: 34mm !important; }
    .print-clone .ticket-content { padding: 4mm !important; }
    .print-clone .ticket-grid { gap: 3mm !important; }
    .print-clone .ticket-hide { display: none !important; }
    /* Deterministic narrow-ticket layout regardless of the print viewport:
       image on top, dates stacked, stats in three compact columns. */
    .print-clone .ticket-flex { display: block !important; }
    .print-clone .ticket-image { width: 100% !important; }
    .print-clone .ticket-content { width: 100% !important; }
    .print-clone .ticket-dates { grid-template-columns: 1fr !important; }
    .print-clone .ticket-stats { grid-template-columns: repeat(3, 1fr) !important; }
    .print-clone .ticket-footer-row { flex-direction: column !important; gap: 1mm !important; }

    [class*="text-gray-"] { color: #333 !important; }
    .text-emerald-400, .text-emerald-500, .text-emerald-600 { color: #D4AF37 !important; }
    [class*="border-gray-"] { border-color: #fef3c7 !important; }
    * {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    @page {
      margin: 0;
    }
    `}
  </style>
)

// The booked address is stored per booking in userDetails.address (the API
// has no top-level address field). Tolerate it arriving as a JSON string too.
const resolveBookingAddress = (booking) => {
  let details = booking?.userDetails
  if (typeof details === "string") {
    try { details = JSON.parse(details) } catch { details = null }
  }
  let address = details?.address
  if (typeof address === "string") {
    try { address = JSON.parse(address) } catch { address = { street: address } }
  }
  return address && typeof address === "object" ? address : booking?.address || booking?.primaryAddress || null
}

// Module-scope helpers: the mobile pass and desktop sections both call these,
// so they must NOT be nested inside a sub-component (that caused the
// "formatPhoneNumber is not defined" crash on the booking pass).
const formatPhoneNumber = (phone, countryCode) => {
  if (!phone) return "Not provided"
  const raw = String(phone).trim()
  let cc = countryCode ? String(countryCode).trim() : ""
  let digits = raw.replace(/\D/g, "")
  if (!cc) {
    const plusMatch = raw.match(/^\+\s*(\d{1,4})/)
    if (plusMatch) cc = `+${plusMatch[1]}`
  }
  if (!cc && digits.length === 12 && digits.startsWith("91")) {
    cc = "+91"
  }
  if (cc) {
    const ccDigits = cc.replace(/\D/g, "")
    if (ccDigits && digits.startsWith(ccDigits) && digits.length > ccDigits.length) {
      digits = digits.slice(ccDigits.length)
    }
  }
  let formattedPhone
  if (digits.length === 10) {
    formattedPhone = digits.replace(/(\d{3})(\d{3})(\d{4})/, "$1 $2 $3")
  } else if (digits.length > 10) {
    formattedPhone = digits.replace(/(\d{2})(\d{4})(\d{4})$/, "$1 $2 $3")
  } else {
    formattedPhone = digits
  }
  return `${cc} ${formattedPhone}`.trim()
}

const formatAddressLine = (address) => {
  if (!address) return ""
  if (typeof address === "string") return address
  return [address.street, address.city, address.state, address.country, address.zipCode]
    .filter(Boolean)
    .join(", ")
}

const BookingAddressDisplay = ({ address, booking }) => {
  if (!address || (!address.street && !address.city && !address.state && !address.country)) {
    return (
      <div className="text-center py-6">
        <MapPin className="h-12 w-12 mx-auto text-gray-300 mb-3" />
        <p className="text-gray-500 text-sm">No address information provided for this booking</p>
      </div>
    )
  }

  return (
    <div className="space-y-3 sm:space-y-4">
      <div>
        <div className="text-xs sm:text-sm text-gray-500 mb-1">Booking Address</div>
        <div className="flex items-start gap-1 sm:gap-2">
          <MapPin className="h-3 w-3 sm:h-4 sm:w-4 text-gray-500 mt-1 flex-shrink-0" />
          <div className="text-gray-700 text-xs sm:text-sm leading-relaxed">{formatAddressLine(address)}</div>
        </div>
      </div>

      {/* Individual Address Components */}
      {address.street && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mt-4">
          <div>
            <div className="text-xs text-gray-500 mb-1">Street</div>
            <div className="text-gray-700 text-xs sm:text-sm">{address.street}</div>
          </div>

          {address.city && (
            <div>
              <div className="text-xs text-gray-500 mb-1">City</div>
              <div className="text-gray-700 text-xs sm:text-sm">{address.city}</div>
            </div>
          )}

          {address.state && (
            <div>
              <div className="text-xs text-gray-500 mb-1">State</div>
              <div className="text-gray-700 text-xs sm:text-sm">{address.state}</div>
            </div>
          )}

          {address.country && (
            <div>
              <div className="text-xs text-gray-500 mb-1">Country</div>
              <div className="text-gray-700 text-xs sm:text-sm">{address.country}</div>
            </div>
          )}

          {address.zipCode && (
            <div>
              <div className="text-xs text-gray-500 mb-1">ZIP Code</div>
              <div className="text-gray-700 text-xs sm:text-sm">{address.zipCode}</div>
            </div>
          )}
        </div>
      )}

    </div>
  )
}

const CancellationRequestStatus = ({ booking }) => {
  if (!booking.cancelRequestPending) return null

  return (
    <div className="bg-amber-50 border-l-4 border-amber-500 p-4 rounded-r-md mb-6">
      <div className="flex">
        <div className="flex-shrink-0">
          <Clock className="h-5 w-5 text-amber-600" />
        </div>
        <div className="ml-3">
          <h3 className="text-sm font-medium text-amber-800">Cancellation Request Pending</h3>
          <div className="mt-2 text-sm text-amber-700">
            <p>
              Your cancellation request has been submitted and is awaiting admin approval. Once approved, your booking will be cancelled and a refund of
              ₹{Number(booking.refundAmount || 0).toLocaleString("en-IN")}
              ({booking.refundPercentage || 0}% of total amount) will be processed according to our policy.
            </p>
            <p className="mt-2">
              This usually takes 1-2 business days. We'll notify you by email when your request has been processed.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

const bookingDetailSwrCache = new Map(); // id -> booking
if (typeof window !== "undefined") {
  window.addEventListener("luxor:auth-clear", () => {
    bookingDetailSwrCache.clear();
  });
}

const BookingDetails = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { userData, authToken, logout, loggingOutRef } = useAuth()

  const cachedBooking = id ? bookingDetailSwrCache.get(String(id)) : null
  const [booking, setBooking] = useState(cachedBooking || null)
  const bookingRef = useRef(cachedBooking || null)
  const fetchSeqRef = useRef(0)
  useEffect(() => {
    bookingRef.current = booking
  }, [booking])
  const [loading, setLoading] = useState(!cachedBooking)
  const [error, setError] = useState(null)
  const [isPrintView, setIsPrintView] = useState(false)
  const [showCancelModal, setShowCancelModal] = useState(false)
  const [cancellationReason, setCancellationReason] = useState("")
  const [isCancelling, setIsCancelling] = useState(false)
  const cancelInFlightRef = useRef(false)
  const downloadInFlightRef = useRef(false)
  const [downloadingKind, setDownloadingKind] = useState("")
  const [cancelSuccess, setCancelSuccess] = useState(false)

  const [guestContactInfo, setGuestContactInfo] = useState(null)
  const [loadingGuestInfo, setLoadingGuestInfo] = useState(false)

  const bookingId = id || location.state?.bookingId
  const villaImage = location.state?.villaImage
  const villaName = location.state?.villaName
  const coverMap = useVillaCoverMap()
  const coverSrc = (name) => coverForName(coverMap, name) || getVillaImage(name)

  useEffect(() => {
    if (!authToken) {
      if (!loggingOutRef?.current) {
        toast.warning("Please log in to view your booking details.");
        navigate("/sign-in", { state: { from: location.pathname }, replace: true });
      }
      return;
    }
    if (bookingId) {
      fetchBookingDetails();
    } else {
      setError("Booking ID not found");
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingId, authToken, navigate]);

  useEffect(() => {
    if (booking && booking.email) {
      fetchGuestDetails()
    }
  }, [booking?.id])

  // Cancel modal: Escape closes (unless submitting) + background scroll lock.
  useEffect(() => {
    if (!showCancelModal) return
    const onKey = (e) => { if (e.key === "Escape" && !isCancelling) setShowCancelModal(false) }
    window.addEventListener("keydown", onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      window.removeEventListener("keydown", onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [showCancelModal, isCancelling])

  const fetchBookingDetails = async () => {
    const seq = ++fetchSeqRef.current
    try {
      if (!bookingRef.current) setLoading(true)

      const token = authToken || localStorage.getItem("authToken")
      const response = await fetch(`${API_BASE_URL}/api/bookings/${bookingId}`, {
        method: "GET",
        cache: "no-store",
        credentials: "include",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      })
      if (seq !== fetchSeqRef.current) return

      if (response.status === 401) {
        await logout()
        navigate("/sign-in", { state: { from: location.pathname }, replace: true })
        return
      }
      if (response.status === 403) {
        setError("This booking belongs to another account, so it can't be shown here.")
        setLoading(false)
        return
      }
      if (response.status === 404 || response.status === 400) {
        setError("Booking not found. It may have been removed or the link is incorrect.")
        setLoading(false)
        return
      }
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}))
        throw new Error(errData.error || "Unable to load booking details.")
      }

      const data = await response.json()
      const nextBooking = data.booking || data.data || data
      if (id && nextBooking) bookingDetailSwrCache.set(String(id), nextBooking)
      setBooking(nextBooking)
      setError(null)
      setLoading(false)
    } catch (err) {
      setError(err instanceof TypeError
        ? "Cannot reach the server. Please check your connection and try again."
        : err.message || "Unable to load booking details. Please try again later.")
      setLoading(false)
    }
  }

  // Auto-refetch after an outage when sitting on the error panel.
  useServerRecovery(() => {
    if (error) fetchBookingDetails()
  })

  const fetchGuestDetails = async () => {
    if (!authToken) return

    try {
      setLoadingGuestInfo(true)
      // No email is sent: the server derives the address from the session token,
      // so this can only ever return the signed-in guest's own details.
      const data = await api("/api/bookings/guest-details")
      if (data?.success) setGuestContactInfo(data.guestDetails)
    } catch {
      // Guest contact details are supplementary; the booking record already
      // carries the guest name, email and phone, so a failure here is silent.
    } finally {
      setLoadingGuestInfo(false)
    }
  }

  const cancelBooking = async () => {
    if (!booking || !bookingId || !authToken) {
      toast.error("Missing booking information. Please refresh and try again.")
      return
    }

    // Add validation for required cancellation reason
    if (!cancellationReason.trim()) {
      toast.warning("Please provide a reason for cancellation")
      return
    }
    if (cancelInFlightRef.current) return
    cancelInFlightRef.current = true

    setIsCancelling(true)
    setBooking((prev) => ({ ...prev, processingCancel: true }))

    try {
      

      const response = await fetch(`${API_BASE_URL}/api/cancel-requests`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${authToken}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          bookingId: bookingId,
          reason: cancellationReason || "User initiated cancellation",
        }),
      })

      

      let data
      try {
        const text = await response.text()
        
        data = text ? JSON.parse(text) : {}
      } catch {
        throw new Error("Something went wrong. Please try again.")
      }

      if (!response.ok) {
        throw new Error(data.error || "Could not submit your cancellation request. Please try again.")
      }

      if (!data.success) {
        throw new Error(data.error || "Cancellation request failed")
      }

      

      // Update booking with cancellation pending status
      const updatedBooking = {
        ...booking,
        processingCancel: false,
        cancelRequestPending: true,
        cancelRequestId: data.cancelRequest?.id,
        refundAmount: data.cancelRequest?.refundAmount || 0,
        refundPercentage: data.cancelRequest?.refundPercentage || 0,
      }
      setBooking(updatedBooking)
      if (id) bookingDetailSwrCache.set(String(id), updatedBooking)
      window.dispatchEvent(new CustomEvent("luxor:bookings-invalidate"))

      setCancelSuccess(true)
      setIsCancelling(false)
      cancelInFlightRef.current = false
      toast.success("Cancellation request submitted successfully. Awaiting admin approval.")
    } catch (err) {
      // Remove processing state FIRST so a toast failure can never strand the
      // modal in its "Cancelling..." state with the page overlay locked.
      cancelInFlightRef.current = false
      setBooking((prev) => ({ ...prev, processingCancel: false }))
      setIsCancelling(false)
      toast.error(friendlyErrorMessage(err, "Something went wrong. Please try again."))
    }
  }

  // Print exactly one tight page holding only the ticket card.
  //
  // The ticket is cloned onto <body> (outside the React tree) just before
  // printing; print CSS hides every other body child with display:none, so
  // nothing else takes layout space or spills onto extra PDF pages. The
  // @page size is set from the measured ticket height so the saved PDF page
  // is the ticket itself, not an A4 sheet with the ticket floating in it.
  const preparePrintClone = () => {
    document.querySelectorAll(".print-clone").forEach((el) => el.remove())
    const ticket = document.querySelector(".print-ticket")
    if (!ticket) return null

    const clone = ticket.cloneNode(true)
    clone.classList.add("print-clone")
    clone.classList.remove("print-ticket")
    clone.querySelectorAll(".ticket-hide").forEach((el) => el.remove())

    // Force the stacked (narrow-page) ticket layout for measurement, using
    // the same dimensions the print CSS applies.
    clone.style.width = "340px"
    clone.style.maxWidth = "340px"
    const flexRow = clone.querySelector(".ticket-flex")
    if (flexRow) flexRow.style.display = "block"
    const image = clone.querySelector(".ticket-image")
    if (image) {
      image.style.height = "128px"
      image.style.width = "100%"
    }
    const content = clone.querySelector(".ticket-content")
    if (content) {
      content.style.padding = "15px"
      content.style.width = "100%"
    }
    const dates = clone.querySelector(".ticket-dates")
    if (dates) dates.style.gridTemplateColumns = "1fr"
    const stats = clone.querySelector(".ticket-stats")
    if (stats) stats.style.gridTemplateColumns = "repeat(3, 1fr)"
    const footerRow = clone.querySelector(".ticket-footer-row")
    if (footerRow) footerRow.style.flexDirection = "column"

    document.body.appendChild(clone)
    // Force layout so the measured height matches the printed ticket.
    const heightPx = clone.offsetHeight || clone.scrollHeight || 460
    const heightMm = Math.ceil((heightPx * 25.4) / 96) + 2

    let pageStyle = document.getElementById("ticket-page-size")
    if (!pageStyle) {
      pageStyle = document.createElement("style")
      pageStyle.id = "ticket-page-size"
      document.head.appendChild(pageStyle)
    }
    pageStyle.textContent = `@page { size: 90mm ${heightMm}mm; margin: 0; }`
    return clone
  }

  const cleanupPrintClone = () => {
    document.querySelectorAll(".print-clone").forEach((el) => el.remove())
    document.body.classList.remove("print-mode")
    setIsPrintView(false)
  }

  useEffect(() => {
    const onBeforePrint = () => preparePrintClone()
    const onAfterPrint = () => cleanupPrintClone()
    window.addEventListener("beforeprint", onBeforePrint)
    window.addEventListener("afterprint", onAfterPrint)
    return () => {
      window.removeEventListener("beforeprint", onBeforePrint)
      window.removeEventListener("afterprint", onAfterPrint)
    }
    // preparePrintClone only reads the DOM, so it does not need to re-run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const togglePrintView = () => {
    preparePrintClone()
    document.body.classList.add("print-mode")
    // Let the browser lay out the clone, then print; the ticket-only print
    // CSS and the measured @page size produce a single-page PDF.
    setTimeout(() => window.print(), 80)
  }

  const downloadBookingDoc = async (kind) => {
    if (downloadInFlightRef.current) return
    downloadInFlightRef.current = true
    setDownloadingKind(kind)
    try {
      const token = authToken || localStorage.getItem("authToken")
      const res = await fetch(`${API_BASE_URL}/api/bookings/${bookingId}/${kind}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.status === 401) {
        await logout()
        navigate("/sign-in", { state: { from: location.pathname }, replace: true })
        return
      }
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d.error || `Failed to download the ${kind}. Please try again.`)
      }
      const blob = await res.blob()
      const disposition = res.headers.get("Content-Disposition") || ""
      const match = disposition.match(/filename="?([^"]+)"?/)
      const filename = match?.[1] || `${kind === "invoice" ? "tax-invoice" : "receipt"}-${bookingId}.pdf`
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (e) {
      toast.error(friendlyErrorMessage(e, `Could not download the ${kind}. Please try again.`))
    } finally {
      downloadInFlightRef.current = false
      setDownloadingKind("")
    }
  }

  const handleShare = async () => {
    const shareData = {
      title: `Booking Confirmation - ${booking?.villaName || "Luxury Villa"}`,
      text: `My booking at ${booking?.villaName || "Luxury Villa"} from ${formatShortDate(booking?.checkIn)} to ${formatShortDate(booking?.checkOut)}`,
      url: window.location.href,
    }

    let canShare = false
    try { canShare = Boolean(navigator.share && navigator.canShare && navigator.canShare(shareData)) } catch { canShare = false }
    if (canShare) {
      try {
        await navigator.share(shareData)
      } catch (err) {
        if (err.name !== "AbortError") {
          fallbackShare()
        }
      }
    } else {
      fallbackShare()
    }
  }

  const fallbackShare = () => {
    const url = window.location.href
    const text = `Check out my booking at ${booking?.villaName || "Luxury Villa"} - ${url}`

    if (navigator.clipboard) {
      navigator.clipboard
        .writeText(text)
        .then(() => {
          toast.success("Booking link copied to clipboard!")
        })
        .catch(() => {
          promptToCopy(text)
        })
    } else {
      promptToCopy(text)
    }
  }

  const promptToCopy = (text) => {
    const textArea = document.createElement("textarea")
    textArea.value = text
    document.body.appendChild(textArea)
    textArea.select()
    try {
      document.execCommand("copy")
      toast.success("Booking link copied to clipboard!")
    } catch (err) {
      toast.error("Unable to copy the link. Please copy it from your browser's address bar.")
    }
    document.body.removeChild(textArea)
  }

  const formatDate = (dateString) => {
    if (!dateString) return "Not specified"
    const d = new Date(dateString)
    if (Number.isNaN(d.getTime())) return "Not specified"
    // Stay dates are stored date-only at UTC midnight; render them in UTC so
    // guests west of Greenwich don't see the previous day.
    const options = { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }
    return d.toLocaleDateString(undefined, options)
  }

  const formatShortDate = (dateString) => {
    if (!dateString) return "Not specified"
    const d = new Date(dateString)
    if (Number.isNaN(d.getTime())) return "Not specified"
    const options = { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }
    return d.toLocaleDateString(undefined, options)
  }

  const formatTimestampIST = (ts) => {
    if (!ts) return "Not specified"
    const d = new Date(ts)
    if (Number.isNaN(d.getTime())) return "Not specified"
    const datePart = d.toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Kolkata" })
    const timePart = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }).toUpperCase()
    return `${datePart} · ${timePart}`
  }

  const getStatusIcon = (status) => {
    switch (status) {
      case "confirmed":
        return <CheckCircle className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600" />
      case "pending":
        return <Clock className="w-4 h-4 sm:w-5 sm:h-5 text-amber-600" />
      case "cancelled":
        return <AlertCircle className="w-4 h-4 sm:w-5 sm:h-5 text-red-600" />
      case "completed":
        return <CheckCircle className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600" />
      case "expired":
        return <Clock className="w-4 h-4 sm:w-5 sm:h-5 text-orange-600" />
      default:
        return null
    }
  }

  const GuestContactDisplay = ({ guestInfo, booking }) => {
    // Use the merged data (API response + booking data)
    // The booking record is authoritative for who booked; session profile
    // data only fills gaps (avatar etc.), never overrides the booking guest.
    const mergedGuestInfo = {
      ...guestInfo,
      ...booking.guestInfo,
      name: booking.guestName || guestInfo?.name,
      email: booking.email || guestInfo?.email,
      phone: booking.phone || guestInfo?.phone,
      countryCode: booking.guestInfo?.countryCode || guestInfo?.countryCode,
      address: resolveBookingAddress(booking) || (typeof guestInfo?.address === "string" && guestInfo.address ? { street: guestInfo.address } : guestInfo?.address),
    }
    const samePhone = Boolean(
      booking.phone &&
      guestInfo?.phone &&
      String(booking.phone).replace(/\D/g, "").slice(-10) === String(guestInfo.phone).replace(/\D/g, "").slice(-10)
    )

    return (
      <div className="space-y-3 sm:space-y-4">
        <div>
          <div className="text-xs sm:text-sm text-gray-500 mb-1">Guest Contact Information</div>
          <div className="flex items-center gap-2">
            {mergedGuestInfo.profileImage && (
              <img
                src={mergedGuestInfo.profileImage}
                alt="Profile"
                className="w-8 h-8 rounded-full object-cover border border-gray-200"
              />
            )}
            <div className="font-medium text-gray-700 text-sm sm:text-base">
              {mergedGuestInfo.name || booking.guestName || "Guest User"}
            </div>
          </div>
        </div>

        <div>
          <div className="text-xs sm:text-sm text-gray-500 mb-1">Email</div>
          <div className="flex items-center gap-1 sm:gap-2">
            <Mail className="h-3 w-3 sm:h-4 sm:w-4 text-gray-500" />
            <span className="text-gray-700 text-xs sm:text-sm">{mergedGuestInfo.email || booking.email}</span>
          </div>
        </div>

        <div>
          <div className="text-xs sm:text-sm text-gray-500 mb-1">Contact Number</div>
          <div className="flex items-center gap-1 sm:gap-2">
            <Phone className="h-3 w-3 sm:h-4 sm:w-4 text-gray-500" />
            <span className="text-gray-700 text-xs sm:text-sm">
              {mergedGuestInfo.phone
                ? formatPhoneNumber(mergedGuestInfo.phone, mergedGuestInfo.countryCode)
                : "Not provided"}
            </span>
            {samePhone && (
              <span className="ml-2 px-2 py-1 bg-green-100 text-green-700 text-xs rounded-full">Verified</span>
            )}
          </div>
        </div>

        {/* Add Contact Address */}
        {mergedGuestInfo.address && (mergedGuestInfo.address.street || mergedGuestInfo.address.city) && (
          <div>
            <div className="text-xs sm:text-sm text-gray-500 mb-1">Contact Address</div>
            <div className="flex items-start gap-1 sm:gap-2">
              <MapPin className="h-3 w-3 sm:h-4 sm:w-4 text-gray-500 mt-1 flex-shrink-0" />
              <div className="text-gray-700 text-xs sm:text-sm leading-relaxed">
                { [
                  mergedGuestInfo.address.street,
                  mergedGuestInfo.address.city,
                  mergedGuestInfo.address.state,
                  mergedGuestInfo.address.country,
                  mergedGuestInfo.address.zipCode,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </div>
            </div>
          </div>
        )}

      </div>
    )
  }

  if (loading) {
    return <Spinner fullHeight />
  }

  if (error) {
    return (
      <div className="min-h-screen pt-6 md:pt-28 px-4 md:px-12 lg:px-16 xl:px-24 bg-gray-50">
        <div className="md:hidden mb-4">
          <button
            type="button"
            onClick={() => navigate("/my-bookings")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-gray-200 text-sm font-medium text-gray-800 shadow-sm"
          >
            Back to My Bookings
          </button>
        </div>
        <div className="flex flex-col items-center justify-center min-h-[60vh]">
          <div className="bg-white p-6 sm:p-8 rounded-xl text-center max-w-md mx-auto border border-gray-200 shadow-md">
            <div className="mb-6">
              <AlertCircle className="w-16 h-16 mx-auto text-red-500 mb-4" />
            </div>
            <h2 className="text-xl sm:text-2xl font-bold mb-3 text-red-600">Couldn't Load Booking Details</h2>
            <p className="mb-6 text-sm sm:text-base text-gray-600">{error}</p>
            <div className="space-y-3">
              <button
                onClick={fetchBookingDetails}
                className="w-full bg-yellow-600 text-white px-6 py-3 rounded-lg text-sm sm:text-base font-medium hover:bg-yellow-700 transition-colors"
              >
                Try Again
              </button>
              <button
                onClick={() => navigate("/my-bookings")}
                className="w-full bg-gray-100 text-gray-700 px-6 py-3 rounded-lg text-sm sm:text-base border border-gray-200 hover:bg-gray-200 transition-colors"
              >
                Back to My Bookings
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!booking) {
    return (
      <div className="min-h-screen pt-6 md:pt-28 px-4 md:px-12 lg:px-16 xl:px-24 bg-gray-50">
        <div className="md:hidden mb-4">
          <button
            type="button"
            onClick={() => navigate("/my-bookings")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-gray-200 text-sm font-medium text-gray-800 shadow-sm"
          >
            Back to My Bookings
          </button>
        </div>
        <div className="flex flex-col items-center justify-center min-h-[60vh]">
          <div className="bg-white p-6 sm:p-8 rounded-xl text-center max-w-md mx-auto border border-gray-200 shadow-md">
            <div className="mb-6">
              <AlertCircle className="w-16 h-16 mx-auto text-gray-500 mb-4" />
            </div>
            <h2 className="text-xl sm:text-2xl font-bold mb-3 text-gray-800">Booking Not Found</h2>
            <p className="mb-6 text-sm sm:text-base text-gray-600">
              We couldn't find the booking you're looking for. It may have been removed or the link might be incorrect.
            </p>
            <div className="space-y-3">
              <button
                onClick={() => navigate("/my-bookings")}
                className="w-full bg-yellow-600 text-white px-6 py-3 rounded-lg text-sm sm:text-base font-medium hover:bg-yellow-700 transition-colors"
              >
                View My Bookings
              </button>
              <button
                onClick={() => navigate("/")}
                className="w-full bg-gray-100 text-gray-700 px-6 py-3 rounded-lg text-sm sm:text-base border border-gray-200 hover:bg-gray-200 transition-colors"
              >
                Browse Villas
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const mStatusStyle = (st) => {
    const s = String(st || "").toLowerCase()
    if (s === "confirmed") return "bg-emerald-50 text-emerald-700 border-emerald-200"
    if (s === "pending") return "bg-amber-50 text-[#9F7514] border-amber-200"
    if (s === "cancelled") return "bg-red-50 text-red-600 border-red-200"
    if (s === "completed") return "bg-blue-50 text-blue-700 border-blue-200"
    return "bg-gray-100 text-gray-700 border-gray-200"
  }

  return (
    <div className="relative">
      {/* Mobile-Only District-Style Frosted Glass E-Pass View */}
      {!isPrintView && (
        <div
          className="md:hidden min-h-screen bg-[#FAF8F5] text-[#1A1A1A] pb-28 relative overflow-x-clip no-print"
          style={{ fontFamily: "'Outfit', sans-serif" }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none fixed top-0 left-0 right-0 h-64 bg-gradient-to-b from-[#F5E7C1]/50 via-[#FAF4E6]/25 to-transparent"
          />

          <header className="sticky top-0 z-30 bg-[#FAF8F5]/80 backdrop-blur-xl border-b border-white/75 px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => navigate("/my-bookings")}
                aria-label="Back to My Bookings"
                className="w-9 h-9 rounded-full luxor-glass flex items-center justify-center shrink-0 active:scale-95 transition-transform"
              >
                <ArrowLeft className="w-4 h-4 text-[#1A1A1A]" />
              </button>
              <div className="min-w-0">
                <h1 className="text-[16.5px] font-bold tracking-[-0.02em] truncate">
                  Booking Pass
                </h1>
                <p className="text-[11px] text-[#70685A] truncate">
                  Ref #{getShortConfirmationId(booking, id)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold border capitalize ${mStatusStyle(booking.status)}`}>
                {booking.status || "pending"}
              </span>
            </div>
          </header>

          <div className="px-4 pt-4 space-y-4 relative z-10">
            {/* Hero Villa Ticket Card */}
            <div className="luxor-glass-strong rounded-[26px] overflow-hidden">
              <div className="relative h-44 bg-[#ECE6DA]">
                <img
                  src={coverForName(coverMap, booking.villaName) || getVillaImage(booking.villaName)}
                  alt={booking.villaName || "Villa"}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent" />
                <div className="absolute bottom-3 left-4 right-4 text-white">
                  <h2 className="text-[20px] font-bold tracking-[-0.02em] leading-tight">
                    {booking.villaName || "Luxury Villa"}
                  </h2>
                  <p className="text-[12px] text-white/85 flex items-center gap-1 mt-0.5 truncate">
                    <MapPin className="w-3.5 h-3.5 text-[#F5DE93] shrink-0" />
                    <span className="truncate">{booking.location || "Chennai, Tamil Nadu"}</span>
                  </p>
                </div>
              </div>

              <div className="p-4 space-y-3">
                <div className="grid grid-cols-2 gap-3 pb-3 border-b border-dashed border-[#DFD6C3]">
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-[#8C8373]">
                      Check-in
                    </span>
                    <p className="text-[14px] font-bold text-[#1A1A1A] mt-0.5">
                      {formatShortDate(booking.checkIn)}
                    </p>
                    <p className="text-[11.5px] text-[#70685A]">
                      {booking.checkInTime ? formatTime12h(booking.checkInTime) : "2:00 PM"}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-[#8C8373]">
                      Check-out
                    </span>
                    <p className="text-[14px] font-bold text-[#1A1A1A] mt-0.5">
                      {formatShortDate(booking.checkOut)}
                    </p>
                    <p className="text-[11.5px] text-[#70685A]">
                      {booking.checkOutTime ? formatTime12h(booking.checkOutTime) : "11:00 AM"}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-2xl bg-white/75 border border-[#EDE6D8] py-2.5 px-1">
                    <span className="block text-[10px] text-[#8C8373] font-semibold">Guests</span>
                    <span className="text-[13.5px] font-bold text-[#1A1A1A]">
                      {booking.guests || "—"}
                    </span>
                  </div>
                  <div className="rounded-2xl bg-white/75 border border-[#EDE6D8] py-2.5 px-1">
                    <span className="block text-[10px] text-[#8C8373] font-semibold">Nights</span>
                    <span className="text-[13.5px] font-bold text-[#1A1A1A]">
                      {booking.totalDays || "—"}
                    </span>
                  </div>
                  <div className="rounded-2xl bg-white/75 border border-[#EDE6D8] py-2.5 px-1">
                    <span className="block text-[10px] text-[#8C8373] font-semibold">Total</span>
                    <span className="text-[13.5px] font-bold text-[#9F7514]">
                      {booking.totalAmount > 0 ? `₹${Number(booking.totalAmount).toLocaleString("en-IN")}` : "—"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Guest Info Card */}
            <div className="luxor-glass-strong rounded-[22px] p-4 space-y-2.5">
              <h3 className="text-[12px] font-bold uppercase tracking-wider text-[#8C8373]">
                Guest Information
              </h3>
              <div className="flex items-center justify-between text-[13.5px]">
                <span className="text-[#70685A]">Primary guest</span>
                <span className="font-semibold text-[#1A1A1A]">{booking.guestName || "—"}</span>
              </div>
              {booking.email && (
                <div className="flex items-center justify-between text-[13px] gap-2">
                  <span className="text-[#70685A] shrink-0">Email</span>
                  <span className="font-medium text-[#1A1A1A] truncate">{booking.email}</span>
                </div>
              )}
              {booking.phone && (
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-[#70685A]">Phone</span>
                  <span className="font-medium text-[#1A1A1A]">{formatPhoneNumber(booking.phone)}</span>
                </div>
              )}
              {resolveBookingAddress(booking) && (
                <div className="pt-2 border-t border-[#EDE6D8] text-[12.5px] text-[#5C5549]">
                  <span className="block text-[10.5px] font-semibold text-[#8C8373] mb-0.5">Address</span>
                  <span>{formatAddressLine(resolveBookingAddress(booking))}</span>
                </div>
              )}
            </div>

            {/* Documents Row */}
            <div className="luxor-glass-strong rounded-[22px] p-4 space-y-2.5">
              <h3 className="text-[12px] font-bold uppercase tracking-wider text-[#8C8373]">
                Documents &amp; Support
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => downloadBookingDoc("receipt")}
                  disabled={!(booking.isPaid || booking.status === "confirmed" || booking.status === "completed") || Boolean(downloadingKind)}
                  className="py-2.5 px-3 rounded-2xl luxor-glass text-[12.5px] font-semibold text-[#1A1A1A] flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5 text-[#B88A1E]" />
                  <span>{downloadingKind === "receipt" ? "Loading…" : "Receipt"}</span>
                </button>
                <button
                  type="button"
                  onClick={togglePrintView}
                  className="py-2.5 px-3 rounded-2xl bg-[#1A1A1A] text-white text-[12.5px] font-semibold flex items-center justify-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Print Pass</span>
                </button>
              </div>
              {booking.isPaid && (
                <button
                  type="button"
                  onClick={() => downloadBookingDoc("invoice")}
                  disabled={Boolean(downloadingKind)}
                  className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#A67C16] text-white text-[13px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-60 shadow-[0_6px_16px_rgba(184,138,30,0.28)]"
                >
                  <Download className="w-4 h-4" />
                  <span>{downloadingKind === "invoice" ? "Downloading…" : "Download Tax Invoice"}</span>
                </button>
              )}
              <a
                href="mailto:luxorholidayhomestays@gmail.com"
                className="block text-center text-[11.5px] text-[#7A746A] pt-1"
              >
                Need help? <span className="font-semibold text-[#9F7514] underline">luxorholidayhomestays@gmail.com</span>
              </a>
            </div>

            {/* Cancellation Action */}
            {(booking.status === "confirmed" || booking.status === "pending") && !booking.cancelRequestPending && (
              <button
                type="button"
                onClick={() => setShowCancelModal(true)}
                className="w-full py-3 rounded-2xl bg-red-50 border border-red-200 text-red-600 text-[13px] font-semibold flex items-center justify-center gap-2"
              >
                <AlertCircle className="w-4 h-4" />
                Request Cancellation
              </button>
            )}
            {booking.cancelRequestPending && (
              <div className="w-full py-3 rounded-2xl bg-amber-50 border border-amber-200 text-[#9F7514] text-[13px] font-semibold flex items-center justify-center gap-2">
                <Clock className="w-4 h-4 animate-pulse" />
                Cancellation Pending Approval
              </div>
            )}
          </div>
        </div>
      )}

      {/* Desktop View (unchanged) + shared Print View */}
      <div
        className={`${isPrintView ? "block" : "hidden md:block"} min-h-screen ${isPrintView ? "print-mode" : "pt-28"} px-4 md:px-12 lg:px-16 xl:px-24 pb-16 bg-gray-50`}
      >
        <PrintStyles />

        <div className={`${isPrintView ? "print-container" : "max-w-5xl mx-auto"}`}>
        {/* Back Navigation */}
        {!isPrintView && (
          <button
            onClick={() => navigate("/my-bookings")}
            className="flex items-center gap-2 text-gray-600 hover:text-yellow-600 mb-6 group no-print"
          >
            <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
            <span className="text-sm md:text-base">Back to My Bookings</span>
          </button>
        )}

        {/* Print Header */}
        {isPrintView && (
          <div className="mb-8 print-only">
            <div className="flex justify-between items-center mb-4">
              <h1 className="text-3xl font-bold text-gray-800">Booking Confirmation</h1>
              <div className="flex items-center">
                <img src="/logo.png" alt="Luxor Stay" className="h-12" />
              </div>
            </div>
            <div className="h-1 bg-yellow-500 w-full"></div>
          </div>
        )}

        {/* Print/Download Action Bar */}
        {!isPrintView && (
          <div className="bg-white rounded-xl shadow-md p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3 sm:gap-4 mb-6 no-print border border-gray-200">
            <div className="flex items-center">
              <div className="p-2 sm:p-3 bg-yellow-100 rounded-full mr-3">
                <Download className="h-5 w-5 sm:h-6 sm:w-6 text-yellow-600" />
              </div>
              <div>
                <h3 className="font-bold text-gray-800 text-sm sm:text-base">Booking Document</h3>
                <p className="text-xs sm:text-sm text-gray-500">Save or print your booking confirmation</p>
              </div>
            </div>
            <div className="flex gap-2 sm:gap-3 mt-2 sm:mt-0">
              <button
                onClick={togglePrintView}
                className="flex items-center gap-1 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg bg-yellow-600 text-white text-xs sm:text-sm font-medium hover:bg-yellow-700 transition-colors"
              >
                <Printer className="h-3 w-3 sm:h-4 sm:w-4" />
                Print / Download
              </button>
              <button
                onClick={() => downloadBookingDoc("receipt")}
                disabled={!(booking.isPaid || booking.status === "confirmed" || booking.status === "completed") || Boolean(downloadingKind)}
                title={!(booking.isPaid || booking.status === "confirmed" || booking.status === "completed") ? "Receipt is available after payment confirmation" : undefined}
                className="flex items-center gap-1 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg bg-white text-gray-700 text-xs sm:text-sm font-medium hover:bg-gray-50 transition-colors border border-gray-300 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Download className="h-3 w-3 sm:h-4 sm:w-4" />
                {downloadingKind === "receipt" ? "Downloading..." : "Receipt"}
              </button>
              {booking.isPaid && (
                <button
                  onClick={() => downloadBookingDoc("invoice")}
                  disabled={Boolean(downloadingKind)}
                  className="flex items-center gap-1 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg bg-white text-gray-700 text-xs sm:text-sm font-medium hover:bg-gray-50 transition-colors border border-gray-300 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Download className="h-3 w-3 sm:h-4 sm:w-4" />
                  {downloadingKind === "invoice" ? "Downloading..." : "Tax Invoice"}
                </button>
              )}
              <button
                onClick={handleShare}
                className="flex items-center gap-1 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg bg-gray-200 text-gray-700 text-xs sm:text-sm hover:bg-gray-300 transition-colors"
              >
                <Share2 className="h-3 w-3 sm:h-4 sm:w-4" />
                Share
              </button>
            </div>
          </div>
        )}

        {/* Booking Header */}
        <div
          className={`print-ticket ${isPrintView ? "ticket-document bg-white border-emerald-100" : "bg-white border-gray-200"} rounded-xl ${isPrintView ? "" : "shadow-md"} overflow-hidden mb-6 sm:mb-8 page-break-inside-avoid border relative`}
        >
          {/* Processing overlay */}
          {booking.processingCancel && (
            <div className="absolute inset-0 bg-gray-900/70 backdrop-blur-sm flex items-center justify-center z-20 rounded-xl">
              <div className="bg-white p-4 sm:p-6 rounded-lg shadow-lg max-w-xs w-full text-center">
                <div className="mx-auto w-12 h-12 mb-4 relative">
                  <div className="animate-spin h-full w-full rounded-full border-4 border-gray-200 border-t-yellow-600"></div>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <AlertCircle className="w-5 h-5 text-yellow-600" />
                  </div>
                </div>
                <h3 className="text-lg font-bold text-gray-800 mb-2">Processing Cancellation</h3>
                <p className="text-gray-600 text-sm">Please wait while we process your cancellation request...</p>
              </div>
            </div>
          )}

          <div className="ticket-flex md:flex">
            {/* Villa Image */}
            <div className="ticket-image md:w-1/3 h-48 sm:h-60 md:h-auto relative overflow-hidden">
              <img
                src={villaImage || coverSrc(booking.villaName)}
                alt={booking.villaName}
                className="w-full h-full object-cover"
                onError={(e) => {
                  if (e.currentTarget.dataset.fbk) return
                  e.currentTarget.dataset.fbk = "1"
                  e.currentTarget.src = "/placeholder.svg"
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-gray-900/80 via-gray-900/40 to-transparent flex flex-col justify-end p-3 sm:p-4">
                <h2 className="text-white text-lg sm:text-xl font-bold">{booking.villaName}</h2>
                <p className="text-white/90 flex items-center text-xs sm:text-sm">
                  <MapPin className="h-3 w-3 sm:h-4 sm:w-4 mr-1" />
                  {booking.location || "Location on request"}
                </p>
              </div>
            </div>

            {/* Booking Summary */}
            <div className="ticket-content md:w-2/3 p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 mb-3 sm:mb-4">
                <div>
                  <div className="text-xs sm:text-sm text-gray-500 mb-1">Booking Reference</div>
                  <div className="text-lg sm:text-xl font-bold text-yellow-600">
                    #{getShortConfirmationId(booking, bookingId)}
                  </div>
                </div>
                <div
                  className={`flex items-center gap-1 sm:gap-2 px-3 sm:px-4 py-1 sm:py-2 rounded-full ${
                    booking.status === "confirmed"
                      ? "bg-emerald-100 text-emerald-700"
                      : booking.status === "pending"
                      ? "bg-amber-100 text-amber-700"
                      : booking.status === "cancelled"
                      ? "bg-red-100 text-red-700"
                      : booking.status === "completed"
                      ? "bg-blue-100 text-blue-700"
                      : booking.status === "expired"
                      ? "bg-orange-100 text-orange-700"
                      : "bg-gray-100 text-gray-700"
                  } text-xs sm:text-sm`}
                >
                  {getStatusIcon(booking.status)}
                  <span className="font-medium capitalize">{booking.status}</span>
                </div>
              </div>

              <div className="ticket-dates grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 mb-4 sm:mb-6">
                <div>
                  <div className="text-xs sm:text-sm text-gray-500 mb-1">Check-in</div>
                  <div className="flex items-center gap-1 sm:gap-2">
                    <Calendar className="h-4 w-4 sm:h-5 sm:w-5 text-yellow-600" />
                    <div className="flex flex-col">
                      <span className="font-medium text-gray-700 text-xs sm:text-sm">
                        {formatDate(booking.checkIn)}
                      </span>
                      {booking.checkInTime && (
                        <span className="text-xs text-gray-500">
                          {formatTime12h(booking.checkInTime)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div>
                  <div className="text-xs sm:text-sm text-gray-500 mb-1">Check-out</div>
                  <div className="flex items-center gap-1 sm:gap-2">
                    <Calendar className="h-4 w-4 sm:h-5 sm:w-5 text-yellow-600" />
                    <div className="flex flex-col">
                      <span className="font-medium text-gray-700 text-xs sm:text-sm">
                        {formatDate(booking.checkOut)}
                      </span>
                      {booking.checkOutTime && (
                        <span className="text-xs text-gray-500">
                          {formatTime12h(booking.checkOutTime)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="ticket-stats grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                <div>
                  <div className="text-xs sm:text-sm text-gray-500 mb-1">Guests</div>
                  <div className="flex items-center gap-1 sm:gap-2">
                    <Users className="h-4 w-4 sm:h-5 sm:w-5 text-yellow-600" />
                    <span className="font-medium text-gray-700 text-xs sm:text-sm">{Number(booking.guests) > 0 ? `${booking.guests} Guests` : "—"}</span>
                  </div>
                </div>
                <div>
                  <div className="text-xs sm:text-sm text-gray-500 mb-1">Duration</div>
                  <div className="flex items-center gap-1 sm:gap-2">
                    <Clock className="h-4 w-4 sm:h-5 sm:w-5 text-yellow-600" />
                    <span className="font-medium text-gray-700 text-xs sm:text-sm">{Number(booking.totalDays) > 0 ? `${booking.totalDays} Nights` : "—"}</span>
                  </div>
                </div>
                <div>
                  <div className="text-xs sm:text-sm text-gray-500 mb-1">Total Amount</div>
                  <div className="flex items-center gap-1 sm:gap-2">
                    <CreditCard className="h-4 w-4 sm:h-5 sm:w-5 text-yellow-600" />
                    <span className="font-medium text-gray-700 text-xs sm:text-sm">
                      {Number(booking.totalAmount) > 0 ? `₹${Number(booking.totalAmount).toLocaleString("en-IN")}` : "—"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Booking date footer — part of the ticket on screen and in print */}
              <div className="mt-6 pt-4 border-t border-gray-200">
                <div className="ticket-footer-row flex justify-between text-sm">
                  <div>
                    Booking Date:{" "}
                    <span className="font-medium">
                      {formatTimestampIST(booking.bookingDate || booking.createdAt)}
                    </span>
                  </div>
                  <div>
                    Confirmation ID: <span className="font-medium">{getShortConfirmationId(booking, bookingId)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Cancellation Request Status - New Section */}
        {!isPrintView && booking.cancelRequestPending && <CancellationRequestStatus booking={booking} />}

        {/* Booking Details */}
        <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 mb-6 sm:mb-8 ${isPrintView ? "ticket-hide" : ""}`}>
          {/* Guest Information - Enhanced with Contact Info */}
          <div
            className={`${isPrintView ? "bg-white border-emerald-100" : "bg-white border-gray-200"} p-4 sm:p-6 rounded-xl ${isPrintView ? "" : "shadow-md"} page-break-inside-avoid border`}
          >
            <h3 className="text-lg sm:text-xl font-bold mb-4 sm:mb-6 flex items-center gap-2 text-gray-800">
              <Users className="h-4 w-4 sm:h-5 sm:w-5 text-yellow-600" />
              Guest Information
            </h3>
            <GuestContactDisplay guestInfo={guestContactInfo} booking={booking} />
          </div>

          {/* Payment Details */}
          <div
            className={`${isPrintView ? "bg-white border-emerald-100" : "bg-white border-gray-200"} p-4 sm:p-6 rounded-xl ${isPrintView ? "" : "shadow-md"} page-break-inside-avoid border`}
          >
            <h3 className="text-lg sm:text-xl font-bold mb-4 sm:mb-6 flex items-center gap-2 text-gray-800">
              <CreditCard className="h-4 w-4 sm:h-5 sm:w-5 text-yellow-600" />
              Payment Details
            </h3>
            <div className="space-y-3 sm:space-y-4">
              {(() => {
                // The server prices the stay and stores the breakdown, so the
                // receipt shows what was actually charged. Dividing the total by
                // 1.239 invented a fee and a tax that older bookings never charged.
                const hasBreakdown =
                  booking.baseAmount != null && booking.serviceFee != null && booking.gstAmount != null;

                if (!hasBreakdown) {
                  return (
                    <div className="flex justify-between items-center">
                      <div className="text-gray-500 text-xs sm:text-sm">
                        Total charged for {booking.totalDays} {booking.totalDays === 1 ? 'night' : 'nights'}
                      </div>
                      <div className="font-medium text-gray-700 text-xs sm:text-sm">
                        ₹{Number(booking.totalAmount || 0).toLocaleString("en-IN")}
                      </div>
                    </div>
                  );
                }

                return (
                  <>
                    <div className="flex justify-between items-center">
                      <div className="text-gray-500 text-xs sm:text-sm">Base Price ({booking.totalDays} nights)</div>
                      <div className="font-medium text-gray-700 text-xs sm:text-sm">
                        ₹{Number(booking.baseAmount).toLocaleString("en-IN")}
                      </div>
                    </div>
                    <div className="flex justify-between items-center">
                      <div className="text-gray-500 text-xs sm:text-sm">Service Fee (5%)</div>
                      <div className="font-medium text-gray-700 text-xs sm:text-sm">
                        ₹{Number(booking.serviceFee).toLocaleString("en-IN")}
                      </div>
                    </div>
                    <div className="flex justify-between items-center">
                      <div className="text-gray-500 text-xs sm:text-sm">Taxes (18%)</div>
                      <div className="font-medium text-gray-700 text-xs sm:text-sm">
                        ₹{Number(booking.gstAmount).toLocaleString("en-IN")}
                      </div>
                    </div>
                  </>
                );
              })()}
              <div className="border-t border-gray-200 pt-3 sm:pt-4 mt-3 sm:mt-4">
                <div className="flex justify-between items-center text-sm sm:text-lg">
                  <div className="font-semibold text-gray-700">Total Amount</div>
                  <div className="font-bold text-yellow-600">₹{Number(booking.totalAmount || 0).toLocaleString("en-IN")}</div>
                </div>
              </div>
              <div className="bg-gray-50 p-3 sm:p-4 rounded-lg mt-3 sm:mt-4 border border-gray-200">
                <div className="flex justify-between items-center mb-3">
                  <div className="flex items-center gap-1 sm:gap-2">
                    <div className={booking.isPaid ? "text-emerald-600" : "text-amber-600"}>
                      {booking.isPaid ? (
                        <CheckCircle className="h-4 w-4 sm:h-5 sm:w-5" />
                      ) : (
                        <AlertCircle className="h-4 w-4 sm:h-5 sm:w-5" />
                      )}
                    </div>
                    <span className="font-medium text-gray-700 text-xs sm:text-sm">Payment Status</span>
                  </div>
                  <div
                    className={`font-semibold text-xs sm:text-sm ${booking.isPaid ? "text-emerald-600" : "text-amber-600"}`}
                  >
                    {booking.isPaid ? "Paid" : booking.status === "pending" ? "Awaiting Payment" : "Payment Due at Property"}
                  </div>
                </div>

                {/* Payment Method */}
                <div className="flex justify-between items-center pt-3 border-t border-gray-200">
                  <div className="flex items-center gap-1 sm:gap-2">
                    <CreditCard className="h-4 w-4 sm:h-5 sm:w-5 text-gray-500" />
                    <span className="font-medium text-gray-700 text-xs sm:text-sm">Payment Method</span>
                  </div>
                  <div className="font-semibold text-xs sm:text-sm text-gray-700">
                    {booking.paymentMethod || "Not specified"}
                  </div>
                </div>

                {/* Transaction ID for paid bookings */}
                {booking.isPaid && booking.paymentId && (
                  <div className="flex justify-between items-center pt-3 border-t border-gray-200">
                    <div className="flex items-center gap-1 sm:gap-2">
                      <CreditCard className="h-4 w-4 sm:h-5 sm:w-5 text-gray-500" />
                      <span className="font-medium text-gray-700 text-xs sm:text-sm">Transaction ID</span>
                    </div>
                    <div className="font-mono text-xs sm:text-sm text-gray-600">{booking.paymentId}</div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Booking Address - New Section */}
          <div
            className={`${isPrintView ? "bg-white border-emerald-100" : "bg-white border-gray-200"} p-4 sm:p-6 rounded-xl ${isPrintView ? "" : "shadow-md"} page-break-inside-avoid border lg:col-span-1 md:col-span-2`}
          >
            <h3 className="text-lg sm:text-xl font-bold mb-4 sm:mb-6 flex items-center gap-2 text-gray-800">
              <MapPin className="h-4 w-4 sm:h-5 sm:w-5 text-yellow-600" />
              Booking Address
            </h3>
            <BookingAddressDisplay address={resolveBookingAddress(booking)} booking={booking} />
          </div>
        </div>

        {/* Cancellation Policy */}
        <div
          className={`${isPrintView ? "ticket-hide " : ""}${isPrintView ? "bg-white border-emerald-100" : "bg-white border-gray-200"} p-4 sm:p-6 rounded-xl ${isPrintView ? "" : "shadow-md"} mb-6 sm:mb-8 page-break-inside-avoid border`}
        >
          <h3 className="text-lg sm:text-xl font-bold mb-3 sm:mb-4 flex items-center gap-2 text-gray-800">
            <AlertCircle className="h-4 w-4 sm:h-5 sm:w-5 text-yellow-600" />
            Cancellation Policy
          </h3>
          <div className="text-gray-700">
            <ul className="list-disc list-inside space-y-1 sm:space-y-2 text-xs sm:text-sm">
              <li>Free cancellation up to 30 days before check-in (75% refund)</li>
              <li>Cancellation between 15-30 days: 50% refund</li>
              <li>Cancellation within 15 days of check-in: Non-refundable</li>
              <li>Early departure or no-show: No refund</li>
            </ul>
          </div>
        </div>

        {/* Important Notes - added for print view */}
        {isPrintView && (
          <div className="bg-white p-4 sm:p-6 rounded-xl mb-6 sm:mb-8 border border-emerald-100 page-break-inside-avoid">
            <h3 className="text-lg font-bold mb-3 sm:mb-4 text-gray-800">Important Information</h3>
            <ul className="space-y-1 sm:space-y-2 text-gray-700 text-xs sm:text-sm">
              <li>• Check-in time: 2:00 PM - 8:00 PM. Please inform us in advance for late check-ins.</li>
              <li>• Check-out time: 11:00 AM</li>
              <li>• A security deposit of ₹10,000 may be required at check-in, refundable upon departure.</li>
              <li>• Please present this confirmation along with a valid ID at check-in.</li>
              <li>• Pets are {(booking.villaName || "").toLowerCase().includes("pet") ? "allowed" : "not allowed"}.</li>
              <li>• For any assistance, contact us at +91 79040 40739 or luxorholidayhomestays@gmail.com</li>
            </ul>
          </div>
        )}

        {/* Print view footer */}
        {isPrintView && (
          <div className="mt-3 text-center text-gray-700 text-[10px] print-only">
            <p>Thank you for choosing Luxor Holiday Home Stays.</p>
            <p>Present this ticket and a valid ID at check-in.</p>
          </div>
        )}

        {/* Action Buttons - Hide in print view */}
        {!isPrintView && (
          <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 no-print">
            <button
              onClick={togglePrintView}
              className="flex-1 bg-yellow-600 text-white px-4 sm:px-6 py-2.5 sm:py-3 rounded-lg hover:bg-yellow-700 transition-colors flex items-center justify-center gap-1 sm:gap-2 text-xs sm:text-sm font-medium"
            >
              <Printer className="h-4 w-4 sm:h-5 sm:w-5" />
              Print / Download PDF
            </button>
            <button
            onClick={() => navigate("/")}
              className="flex-1 bg-gray-100 text-gray-700 px-4 sm:px-6 py-2.5 sm:py-3 rounded-lg hover:bg-gray-200 transition-colors flex items-center justify-center gap-1 sm:gap-2 text-xs sm:text-sm border border-gray-200"
            >
              <Home className="h-4 w-4 sm:h-5 sm:w-5" />
              Browse Villas
            </button>
            {(booking.status === "confirmed" || booking.status === "pending") && !booking.cancelRequestPending && (
              <button
                onClick={() => setShowCancelModal(true)}
                className="flex-1 bg-red-50 text-red-600 border border-red-200 px-4 sm:px-6 py-2.5 sm:py-3 rounded-lg hover:bg-red-100 transition-colors flex items-center justify-center gap-1 sm:gap-2 text-xs sm:text-sm"
              >
                <AlertCircle className="h-4 w-4 sm:h-5 sm:w-5" />
                Cancel Booking
              </button>
            )}
            {booking.cancelRequestPending && (
              <button
                disabled
                className="flex-1 bg-amber-50 text-amber-600 border border-amber-200 px-4 sm:px-6 py-2.5 sm:py-3 rounded-lg cursor-not-allowed flex items-center justify-center gap-1 sm:gap-2 text-xs sm:text-sm"
              >
                <Clock className="h-4 w-4 sm:h-5 sm:w-5 animate-pulse" />
                Cancellation Pending
              </button>
            )}
          </div>
        )}
      </div>
      </div>

      {/* Cancellation Modal (shared mobile + desktop) */}
      {showCancelModal && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => {
            if (!isCancelling) {
              setShowCancelModal(false)
              setCancellationReason("")
              setCancelSuccess(false)
            }
          }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="cancel-booking-title" className="bg-white rounded-xl p-4 sm:p-6 max-w-md w-full max-h-[90vh] overflow-y-auto border border-gray-200 shadow-lg" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4 sm:mb-6">
              <h3 id="cancel-booking-title" className="text-lg sm:text-xl font-bold text-gray-800">Cancel Booking</h3>
              <button
                type="button"
                disabled={isCancelling}
                aria-label="Close cancellation dialog"
                onClick={() => {
                  setShowCancelModal(false)
                  setCancellationReason("")
                  setCancelSuccess(false)
                }}
                className="p-1 rounded-full hover:bg-gray-100 text-gray-500 hover:text-gray-700 disabled:opacity-40"
              >
                <X className="h-4 w-4 sm:h-5 sm:w-5" />
              </button>
            </div>

            {!cancelSuccess ? (
              <>
                <div className="bg-amber-50 border-l-4 border-amber-500 p-3 sm:p-4 mb-4 sm:mb-6">
                  <div className="flex items-start">
                    <AlertCircle className="h-4 w-4 sm:h-5 sm:w-5 text-amber-600 mr-2 flex-shrink-0 mt-0.5" />
                    <div>
                      <h4 className="font-semibold text-amber-700 text-sm sm:text-base">
                        Are you sure you want to cancel?
                      </h4>
                      {/* Calculate days until check-in (IST) and display refund percentage */}
                      {(() => {
                        const checkInDay = String(booking.checkIn || "").slice(0, 10)
                        const checkInTime = String(booking.checkInTime || "14:00").slice(0, 5)
                        const checkInIstMs = checkInDay ? new Date(`${checkInDay}T${checkInTime}:00+05:30`).getTime() : new Date(booking.checkIn).getTime()
                        const daysUntilCheckIn = Math.ceil((checkInIstMs - Date.now()) / (1000 * 60 * 60 * 24))
                        let refundPercentage = 0
                        if (daysUntilCheckIn > 30) {
                          refundPercentage = 75
                        } else if (daysUntilCheckIn > 15) {
                          refundPercentage = 50
                        }
                        const refundAmount = Math.round((booking.totalAmount * refundPercentage) / 100)

                        return (
                          <div className="text-xs sm:text-sm text-amber-600 mt-1">
                            <p>Based on our cancellation policy:</p>
                            <p className="mt-1 font-medium">
                              {daysUntilCheckIn > 30 ? (
                                <>You will receive a 75% refund (₹{refundAmount.toLocaleString()})</>
                              ) : daysUntilCheckIn > 15 ? (
                                <>You will receive a 50% refund (₹{refundAmount.toLocaleString()})</>
                              ) : (
                                <>No refund will be issued for cancellations within 15 days of check-in</>
                              )}
                            </p>
                            <p className="mt-1">Days until check-in: {daysUntilCheckIn}</p>
                          </div>
                        )
                      })()}
                    </div>
                  </div>
                </div>

                <div className="mb-4 sm:mb-6">
                  <label
                    htmlFor="cancellationReason"
                    className="block text-xs sm:text-sm font-medium text-gray-700 mb-1"
                  >
                    Reason for cancellation <span className="text-red-600">*</span>
                  </label>
                  <textarea
                    id="cancellationReason"
                    value={cancellationReason}
                    onChange={(e) => setCancellationReason(e.target.value)}
                    rows={3}
                    className={`w-full bg-white border ${
                      !cancellationReason.trim() && isCancelling ? 'border-red-500' : 'border-gray-300'
                    } text-gray-700 rounded-lg px-3 py-2 text-xs sm:text-sm focus:ring-2 focus:ring-yellow-500 focus:border-yellow-500`}
                    placeholder="Please let us know why you're cancelling"
                    required
                  />
                  {!cancellationReason.trim() && isCancelling && (
                    <p className="mt-1 text-xs text-red-600">Please provide a reason for cancellation</p>
                  )}
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={cancelBooking}
                    disabled={isCancelling || !cancellationReason.trim()}
                    className={`flex-1 px-3 sm:px-4 py-2 rounded text-xs sm:text-sm font-medium ${
                      isCancelling || !cancellationReason.trim()
                        ? "bg-red-300 text-white cursor-not-allowed"
                        : "bg-red-600 text-white hover:bg-red-700"
                    }`}
                  >
                    {isCancelling ? (
                      <div className="flex items-center justify-center">
                        <svg
                          className="animate-spin -ml-1 mr-2 h-4 w-4 text-white"
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                        >
                          <circle
                            className="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                          ></circle>
                          <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                          ></path>
                        </svg>
                        Cancelling...
                      </div>
                    ) : (
                      "Yes, Cancel Booking"
                    )}
                  </button>
                  <button
                    onClick={() => setShowCancelModal(false)}
                    disabled={isCancelling}
                    className="flex-1 bg-gray-100 text-gray-700 border border-gray-200 px-3 sm:px-4 py-2 rounded text-xs sm:text-sm hover:bg-gray-200 transition-colors"
                  >
                    No, Keep It
                  </button>
                </div>
              </>
            ) : (
              <div className="text-center">
                <div className="w-12 h-12 sm:w-16 sm:h-16 bg-emerald-100 rounded-full mx-auto mb-4 flex items-center justify-center border border-emerald-200">
                  <CheckCircle className="h-6 w-6 sm:h-8 sm:w-8 text-emerald-600" />
                </div>
                <h3 className="text-base sm:text-lg font-bold mb-2 text-gray-800">Cancellation Request Submitted</h3>
                {/* Show refund info if applicable */}
                {booking.refundAmount > 0 ? (
                  <p className="text-gray-600 text-xs sm:text-sm mb-3">
                    A refund of ₹{booking.refundAmount.toLocaleString()} ({booking.refundPercentage}%) will be processed
                    according to our policy.
                  </p>
                ) : (
                  <p className="text-gray-600 text-xs sm:text-sm mb-3">
                    No refund will be issued based on our cancellation policy.
                  </p>
                )}
                <p className="text-gray-600 text-xs sm:text-sm mb-6">You'll receive a confirmation email shortly.</p>
                <button
                  onClick={() => {
                    setShowCancelModal(false)
                    setIsCancelling(false)
                    navigate("/my-bookings", { state: { refresh: true } })
                  }}
                  className="w-full bg-yellow-600 text-white px-4 py-2 rounded text-xs sm:text-sm hover:bg-yellow-700 transition-colors"
                >
                  Back to My Bookings
                </button>
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  )
}

export default BookingDetails
