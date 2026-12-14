import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { useBookings } from "../context/useBookings.js";
import { apiRequest } from "../lib/api";
import { formatINR } from "../lib/payments";
import UpiQrPayment from "../Components/UpiQrPayment";
import { assets } from "../assets/assets";
import { Inview } from "../Components/motion/Inview";

const formatDate = (date) => new Date(`${date}T12:00:00+05:30`).toLocaleDateString("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});
const formatRentalWindow = (booking) => {
  if (booking.rentalType !== "hourly" || !booking.pickupAt || !booking.returnAt) {
    return `${formatDate(booking.pickupDate)} → ${formatDate(booking.returnDate)}`;
  }
  const options = { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" };
  const start = new Intl.DateTimeFormat("en-IN", options).format(new Date(booking.pickupAt));
  const end = new Intl.DateTimeFormat("en-IN", options).format(new Date(booking.returnAt));
  return `${start} → ${end} (IST)`;
};

const getBookingProgress = (booking) => {
  const started = { label: "Booking created", state: "complete" };
  switch (booking.status) {
    case "pending_payment":
      return {
        nextAction: booking.paymentMethod === "upi_qr"
          ? "Next: complete the UPI payment below and submit its reference."
          : "This booking is not confirmed. Cancel the unpaid hold or wait for it to expire before booking again.",
        steps: [
          started,
          { label: "Payment needed", state: "current" },
          { label: "Confirmed", state: "upcoming" },
        ],
      };
    case "payment_review":
      return {
        nextAction: "Next: wait for payment review. No further action is needed right now.",
        steps: [
          started,
          { label: "UPI submitted", state: "complete" },
          { label: "Payment review", state: "current" },
          { label: "Confirmed", state: "upcoming" },
        ],
      };
    case "confirmed":
      return {
        nextAction: "Your booking is confirmed. Check the pickup location and rental dates above before you travel.",
        steps: [
          started,
          { label: "Payment received", state: "complete" },
          { label: "Confirmed", state: "complete" },
        ],
      };
    case "cancellation_requested":
      return {
        nextAction: "Waiting for the host to review your request. The booking remains confirmed until a decision is recorded.",
        steps: [
          started,
          { label: "Payment received", state: "complete" },
          { label: "Confirmed", state: "complete" },
          { label: "Cancellation requested", state: "current" },
        ],
      };
    case "cancelled":
      return {
        nextAction: "This booking is cancelled and no longer holds the car.",
        steps: [
          started,
          { label: "Cancelled", state: "closed" },
        ],
      };
    case "payment_failed":
      return {
        nextAction: "Payment was not confirmed. This booking is closed; start a new booking when you are ready.",
        steps: [
          started,
          { label: "Payment failed", state: "failed" },
        ],
      };
    default:
      return {
        nextAction: "Check this booking's status for the latest update.",
        steps: [started],
      };
  }
};

const MyBookings = ({ onSignIn }) => {
  const { user, loading: authLoading } = useAuth();
  const { bookings, error, cancelBooking, refreshBookings } = useBookings();
  const [actionError, setActionError] = useState("");
  const [cancellingId, setCancellingId] = useState("");
  const [deletingId, setDeletingId] = useState("");

  const handleCancel = async (booking) => {
    const message = booking.status === "confirmed"
      ? "Send a cancellation request to the host? A paid booking is not cancelled until the host handles the refund."
      : "Cancel this unpaid booking and release its reservation?";
    if (!window.confirm(message)) return;
    setCancellingId(booking._id);
    setActionError("");
    try {
      const result = await cancelBooking(booking._id);
      if (result.message) setActionError(result.message);
    } catch (requestError) {
      setActionError(requestError.message);
    } finally {
      setCancellingId("");
    }
  };

  const handleDelete = async (booking) => {
    if (!window.confirm("Remove this cancelled or failed booking from your history?")) return;
    setDeletingId(booking._id);
    setActionError("");
    try {
      await apiRequest(`/bookings/${booking._id}`, { method: "DELETE" });
      await refreshBookings();
      setActionError("Booking removed from your history.");
    } catch (requestError) {
      setActionError(requestError.message);
    } finally {
      setDeletingId("");
    }
  };

  return (
    <main className="page-shell">
      <div className="page-container">
        <span className="eyebrow">YOUR NEXT ADVENTURE</span>
        <h1 className="page-title">My bookings.</h1>
        <p className="page-description">All your upcoming drives, together in one place.</p>

        {authLoading ? (
          <p className="page-description" role="status">Loading your account…</p>
        ) : !user ? (
          <div className="empty-state bookings-empty">
            <h2>Sign in to see your bookings.</h2>
            <p>Your confirmed trips are saved securely to your account.</p>
            <button type="button" className="button button-primary" onClick={onSignIn}>Sign in</button>
          </div>
        ) : error ? (
          <div className="empty-state bookings-empty" role="alert">
            <h2>We couldn&apos;t load your bookings.</h2>
            <p>{error}</p>
          </div>
        ) : bookings.length > 0 ? (
          <>
          {actionError && <p className="host-notice" role="status">{actionError}</p>}
          <div className="booking-list">
            {bookings.map((booking) => {
              const progress = getBookingProgress(booking);
              return (
                <Inview as="article" className="booking-row" key={booking._id}>
                  <img
                    src={booking.car.image}
                    alt={`${booking.car.brand} ${booking.car.model}`}
                    loading="lazy"
                  />
                  <div className="booking-row-content">
                    <div className="booking-row-heading">
                      <div>
                        <h2>{booking.car.brand} {booking.car.model}</h2>
                        <p>{booking.car.category} · {booking.car.location}</p>
                      </div>
                      <span className={`booking-status status-${booking.status}`}>
                        {booking.status === "pending_payment"
                          ? "Awaiting payment"
                          : booking.status === "payment_review"
                            ? "Payment under review"
                            : booking.status.replaceAll("_", " ")}
                      </span>
                    </div>
                    <div className="booking-row-bottom">
                      <span>{formatRentalWindow(booking)}</span>
                      <strong>{formatINR(booking.price)}</strong>
                    </div>
                    <div className="booking-progress">
                      <ol className="booking-timeline" aria-label={`Booking progress for ${booking.car.brand} ${booking.car.model}`}>
                        {progress.steps.map((step, index) => (
                          <li
                            className={`booking-timeline-step is-${step.state}`}
                            aria-current={step.state === "current" ? "step" : undefined}
                            key={`${step.label}-${index}`}
                          >
                            <span className="booking-step-marker" aria-hidden="true">
                              {step.state === "complete"
                                ? "✓"
                                : step.state === "failed" ? "!" : step.state === "closed" ? "–" : index + 1}
                            </span>
                            <span>{step.label}</span>
                          </li>
                        ))}
                      </ol>
                      <p className={`booking-next-action status-${booking.status}`}>{progress.nextAction}</p>
                    </div>
                    {booking.status === "pending_payment" && (
                      <p className="booking-pending-note">
                        This booking is not confirmed until payment succeeds. Your hold expires after 15 minutes.
                      </p>
                    )}
                    {booking.status === "payment_review" && (
                      <p className="booking-pending-note">
                        UPI reference {booking.upiPaymentReference} submitted. This booking is not confirmed until an admin verifies payment; dates are held for up to one hour after submission.
                      </p>
                    )}
                    {booking.status === "pending_payment" && booking.paymentMethod === "upi_qr" && (
                      <UpiQrPayment
                        bookingId={booking._id}
                        amountInPaise={booking.amountInPaise}
                        onSubmitted={refreshBookings}
                      />
                    )}
                    {["pending_payment", "confirmed"].includes(booking.status) && (
                      <button
                        type="button"
                        className="text-link booking-cancel"
                        disabled={cancellingId === booking._id}
                        onClick={() => handleCancel(booking)}
                      >
                        {cancellingId === booking._id ? "Updating…" : booking.status === "confirmed" ? "Request cancellation" : "Cancel unpaid booking"}
                      </button>
                    )}
                    {["cancelled", "payment_failed"].includes(booking.status) && (
                      <button
                        type="button"
                        className="booking-cancel history-delete-button"
                        disabled={deletingId === booking._id}
                        aria-label="Delete history"
                        title="Delete history"
                        onClick={() => handleDelete(booking)}
                      >
                        <img src={assets.delete_icon} alt="" />
                        <span className="history-delete-tooltip" role="tooltip">
                          {deletingId === booking._id ? "Deleting…" : "Delete history"}
                        </span>
                      </button>
                    )}
                  </div>
                </Inview>
              );
            })}
          </div>
          </>
        ) : (
          <div className="empty-state bookings-empty">
            <h2>No bookings just yet.</h2>
            <p>Your next favorite drive is waiting to be found.</p>
            <Link to="/cars" className="button button-primary">Explore the fleet</Link>
          </div>
        )}
      </div>
    </main>
  );
};

export default MyBookings;
