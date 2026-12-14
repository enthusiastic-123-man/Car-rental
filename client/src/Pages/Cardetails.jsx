import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { useBookings } from "../context/useBookings.js";
import { apiRequest, jsonBody } from "../lib/api";
import { formatINR, getIndiaDate, loadRazorpayCheckout } from "../lib/payments";
import PickupMap from "../Components/PickupMap";
import UpiQrPayment from "../Components/UpiQrPayment";
import { Inview } from "../Components/motion/Inview";

const nextDay = (date) => {
  if (!date) return getIndiaDate();
  const next = new Date(`${date}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
};
const indiaDateTimeInput = (date = new Date()) =>
  new Date(date.getTime() + 330 * 60 * 1000).toISOString().slice(0, 16);
const parseIndiaInput = (value) => new Date(`${value}:00+05:30`).getTime();
const formatRentalEstimate = (amount, hourly) => new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: hourly ? 2 : 0,
  maximumFractionDigits: 2,
}).format(amount);
const Cardetails = ({ onSignIn }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { createBooking, refreshBookings } = useBookings();
  const [car, setCar] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("razorpay");
  const [upiPayment, setUpiPayment] = useState(null);
  const [pickupDate, setPickupDate] = useState(searchParams.get("pickup") || "");
  const [returnDate, setReturnDate] = useState(searchParams.get("return") || "");
  const [rentalType, setRentalType] = useState(searchParams.get("rentalType") === "hourly" ? "hourly" : "daily");
  const [pickupAt, setPickupAt] = useState(searchParams.get("pickupAt") || indiaDateTimeInput());
  const [returnAt, setReturnAt] = useState(searchParams.get("returnAt") || indiaDateTimeInput(new Date(Date.now() + 60 * 60 * 1000)));
  const [error, setError] = useState("");
  const [reviews, setReviews] = useState([]);
  const [canReview, setCanReview] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewForm, setReviewForm] = useState({ rating: 5, comment: "" });

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest(`/cars/${id}`)
      .then(({ car: result }) => {
        if (active) setCar(result);
      })
      .catch((requestError) => {
        if (active) setLoadError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const loadReviews = useCallback(async () => {
    try {
      const result = await apiRequest(`/cars/${id}/reviews`);
      setReviews(result.reviews);
      setCanReview(result.canReview);
      setCar((current) => current && ({
        ...current,
        reviewCount: result.reviews.length,
        averageRating: result.reviews.length
          ? result.reviews.reduce((total, review) => total + review.rating, 0) / result.reviews.length
          : null,
      }));
      setReviewError("");
    } catch (requestError) {
      setReviewError(requestError.message);
    }
  }, [id]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const days = pickupDate && returnDate
    ? (Date.parse(`${returnDate}T00:00:00.000Z`) - Date.parse(`${pickupDate}T00:00:00.000Z`)) / 86400000
    : 0;
  const hours = pickupAt && returnAt
    ? Math.ceil((parseIndiaInput(returnAt) - parseIndiaInput(pickupAt)) / 3600000)
    : 0;
  const total = car
    ? rentalType === "hourly" && hours > 0 && hours < 24
      ? Math.ceil((car.pricePerDay * 100 * hours) / 24) / 100
      : rentalType === "daily" && days > 0
        ? days * car.pricePerDay
        : 0
    : 0;

  const handleBook = async (event) => {
    event.preventDefault();
    setError("");
    if (!user) {
      setError("Sign in to continue to secure checkout.");
      onSignIn();
      return;
    }
    if (
      rentalType === "daily"
      ? !pickupDate || !returnDate || days < 1 || days > 30
      : !pickupAt || !returnAt || hours < 1 || hours > 23 || parseIndiaInput(pickupAt) < Date.now()
    ) {
      setError(rentalType === "daily"
        ? "Choose a rental period between 1 and 30 days."
        : "Choose a future hourly rental between 1 and 23 hours.");
      return;
    }

    setSubmitting(true);
    try {
      const order = await createBooking(rentalType === "hourly"
        ? { carId: car._id, rentalType, paymentMethod, pickupAt, returnAt }
        : { carId: car._id, rentalType, paymentMethod, pickupDate, returnDate });
      if (paymentMethod === "upi_qr") {
        setUpiPayment(order);
        setSubmitting(false);
        try {
          await refreshBookings();
        } catch (refreshError) {
          setError(refreshError.message);
        }
        return;
      }
      await loadRazorpayCheckout();
      const checkout = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: "ExpressWheels",
        description: `${order.car.brand} ${order.car.model} · ${rentalType === "hourly" ? `${hours} hours` : `${days} days`}`,
        order_id: order.orderId,
        prefill: { name: user.name, email: user.email },
        theme: {
          color: getComputedStyle(document.documentElement).getPropertyValue("--action-primary").trim(),
        },
        modal: {
          ondismiss: async () => {
            setSubmitting(false);
            try {
              await refreshBookings();
            } catch (refreshError) {
              setError(refreshError.message);
            }
          },
        },
        handler: async (payment) => {
          try {
            await apiRequest(`/bookings/${order.bookingId}/verify-payment`, {
              method: "POST",
              body: jsonBody({
                orderId: payment.razorpay_order_id,
                paymentId: payment.razorpay_payment_id,
                signature: payment.razorpay_signature,
              }),
            });
            await refreshBookings();
            navigate("/my-bookings");
          } catch (verificationError) {
            setError(verificationError.message);
            setSubmitting(false);
          }
        },
      });
      checkout.on("payment.failed", (payment) => {
        setError(payment.error?.description || "Payment wasn't completed. Please try again.");
        setSubmitting(false);
        refreshBookings().catch((refreshError) => setError(refreshError.message));
      });
      checkout.open();
    } catch (requestError) {
      setError(requestError.message);
      setSubmitting(false);
      try {
        await refreshBookings();
      } catch (refreshError) {
        setError(`${requestError.message} ${refreshError.message}`);
      }
    }
  };

  const submitReview = async (event) => {
    event.preventDefault();
    setReviewSubmitting(true);
    setReviewError("");
    try {
      await apiRequest(`/cars/${id}/reviews`, {
        method: "POST",
        body: jsonBody(reviewForm),
      });
      setReviewForm({ rating: 5, comment: "" });
      await loadReviews();
    } catch (requestError) {
      setReviewError(requestError.message);
    } finally {
      setReviewSubmitting(false);
    }
  };

  if (loading) {
    return <main className="page-shell page-container"><p className="page-description" role="status">Loading car details…</p></main>;
  }
  if (!car || loadError) {
    return (
      <main className="page-shell page-container">
        <div className="empty-state" role={loadError ? "alert" : undefined}>
          <h2>{loadError ? "We couldn't load this car." : "That car isn't on this road."}</h2>
          <p>{loadError || "Browse the fleet to find your next ride."}</p>
          <Link to="/cars" className="button button-primary">Back to all cars</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="page-shell">
      <div className="page-container">
        <Link to="/cars" className="detail-back">← Back to cars</Link>
        <Inview as="div" className="detail-layout">
          <img src={car.image} alt={`${car.brand} ${car.model}`} className="detail-image" />
          <div className="detail-copy">
            <p className="eyebrow">{car.category}</p>
            <h1>{car.brand} {car.model}</h1>
            <p className="detail-price">{formatINR(car.pricePerDay)}<span> / day</span></p>
            {car.reviewCount > 0 && (
              <p className="detail-rating">★ {car.averageRating.toFixed(1)} <span>· {car.reviewCount} review{car.reviewCount === 1 ? "" : "s"}</span></p>
            )}
            <p className="detail-description">{car.description}</p>
            <ul className="detail-specs">
              {[
                ["Seats", car.seating_capacity],
                ["Fuel", car.fuel_type],
                ["Transmission", car.transmission],
                ["Pickup city", car.location],
              ].map(([label, value]) => (
                <li key={label} className="detail-spec"><span>{label}</span>{value}</li>
              ))}
            </ul>

            <section className="pickup-section">
              <h2>Pickup location</h2>
              <p>{car.latitude == null || car.longitude == null
                ? `Approximate ${car.location} city center; the host hasn't added an exact pickup pin yet.`
                : `${car.location} · Exact host pickup pin`}</p>
              <PickupMap latitude={car.latitude} longitude={car.longitude} location={car.location} />
            </section>

            {!upiPayment && <form onSubmit={handleBook} className="booking-card">
              <h2>Book this car</h2>
              <label className="booking-type">
                Rental duration
                <select value={rentalType} onChange={(event) => setRentalType(event.target.value)}>
                  <option value="daily">Daily</option>
                  <option value="hourly">Hourly (1–23 hours)</option>
                </select>
              </label>
              <label className="booking-type">
                Payment method
                <select
                  value={paymentMethod}
                  onChange={(event) => setPaymentMethod(event.target.value)}
                  disabled={Boolean(upiPayment)}
                >
                  <option value="razorpay">Secure online checkout</option>
                  <option value="upi_qr">UPI QR · manual verification</option>
                </select>
              </label>
              {rentalType === "daily" ? <div className="booking-dates">
                <label>
                  Pick-up date
                  <input
                    type="date"
                    min={getIndiaDate()}
                    value={pickupDate}
                    onChange={(event) => {
                      const nextPickup = event.target.value;
                      setPickupDate(nextPickup);
                      if (returnDate && returnDate <= nextPickup) setReturnDate("");
                    }}
                    required
                  />
                </label>
                <label>
                  Return date
                  <input
                    type="date"
                    min={nextDay(pickupDate)}
                    value={returnDate}
                    onChange={(event) => setReturnDate(event.target.value)}
                    required
                  />
                </label>
              </div> : <div className="booking-dates">
                <label>
                  Pick-up time (India)
                  <input
                    type="datetime-local"
                    min={indiaDateTimeInput()}
                    value={pickupAt}
                    onChange={(event) => setPickupAt(event.target.value)}
                    required
                  />
                </label>
                <label>
                  Return time (India)
                  <input
                    type="datetime-local"
                    min={pickupAt}
                    value={returnAt}
                    onChange={(event) => setReturnAt(event.target.value)}
                    required
                  />
                </label>
              </div>}
              <div className="booking-total">
                <span>Estimated total {rentalType === "hourly"
                  ? hours > 0 && `· ${hours} billed hour${hours === 1 ? "" : "s"}`
                  : days > 0 && `· ${days} days`}</span>
                <strong>{formatRentalEstimate(total, rentalType === "hourly")}</strong>
              </div>
              <button type="submit" className="button button-primary" disabled={submitting || Boolean(upiPayment)}>
                {submitting
                  ? paymentMethod === "upi_qr" ? "Preparing QR payment…" : "Opening secure checkout…"
                  : upiPayment ? "UPI payment in progress"
                    : user ? "Continue to payment" : "Sign in to book"}
              </button>
              <p className="page-description">Your dates are reserved for 15 minutes while you complete payment.</p>
              {paymentMethod === "upi_qr" && !upiPayment && (
                <p className="page-description">UPI payments are reviewed manually. Your booking is confirmed only after an admin verifies the payment.</p>
              )}
              <p className="page-description">Base rental estimate; taxes, deposits, and insurance are not included.</p>
              {error && <p className="form-error" role="alert">{error}</p>}
            </form>}
            {upiPayment && (
              <UpiQrPayment
                bookingId={upiPayment.bookingId}
                amountInPaise={upiPayment.amount}
                onSubmitted={async () => {
                  await refreshBookings();
                  navigate("/my-bookings");
                }}
              />
            )}
          </div>
        </Inview>
        <Inview as="section" className="reviews-section">
          <div className="reviews-heading">
            <div>
              <span className="eyebrow">REAL CUSTOMER EXPERIENCES</span>
              <h2>Guest reviews</h2>
            </div>
            <span>{car.reviewCount || 0} review{car.reviewCount === 1 ? "" : "s"}</span>
          </div>
          {reviewError && <p className="form-error" role="alert">{reviewError}</p>}
          {canReview && (
            <form className="review-form" onSubmit={submitReview}>
              <h3>How was your rental?</h3>
              <label>
                Rating
                <select value={reviewForm.rating} onChange={(event) => setReviewForm((current) => ({ ...current, rating: Number(event.target.value) }))}>
                  {[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating} stars</option>)}
                </select>
              </label>
              <label>
                Your review
                <textarea
                  required
                  minLength={5}
                  maxLength={1000}
                  value={reviewForm.comment}
                  onChange={(event) => setReviewForm((current) => ({ ...current, comment: event.target.value }))}
                />
              </label>
              <button type="submit" className="button button-primary" disabled={reviewSubmitting}>
                {reviewSubmitting ? "Submitting…" : "Submit review"}
              </button>
            </form>
          )}
          {reviews.length ? (
            <div className="review-list">
              {reviews.map((review) => (
                <article className="review-card" key={review._id}>
                  <div className="review-author">
                    <span className="review-avatar">{review.user?.avatarUrl
                      ? <img src={review.user.avatarUrl} alt="" />
                      : review.user?.name?.slice(0, 1).toUpperCase()}</span>
                    <strong>{review.user?.name || "ExpressWheels customer"}</strong>
                    <span>{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</span>
                  </div>
                  <p>{review.comment}</p>
                </article>
              ))}
            </div>
          ) : !reviewError && <p className="page-description">No reviews yet. Be the first to share your experience after a completed rental.</p>}
        </Inview>
      </div>
    </main>
  );
};

export default Cardetails;
