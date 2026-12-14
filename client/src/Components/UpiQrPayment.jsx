import { useState } from "react";
import { apiRequest, jsonBody } from "../lib/api";

const UPI_ID = "animeshpanda398@oksbi";
const UPI_PAYEE = "Animesh Panda";
const formatPaymentAmount = (amountInPaise) => new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
}).format(amountInPaise / 100);
const getUpiPaymentUri = (bookingId, amountInPaise) => {
  const params = new URLSearchParams({
    pa: UPI_ID,
    pn: UPI_PAYEE,
    am: (amountInPaise / 100).toFixed(2),
    cu: "INR",
    tn: `ExpressWheels booking ${bookingId.slice(-8)}`,
  });
  return `upi://pay?${params.toString()}`;
};

const UpiQrPayment = ({ bookingId, amountInPaise, onSubmitted }) => {
  const [reference, setReference] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const openUpiApp = (event) => {
    if (!/Android/i.test(navigator.userAgent)) return;
    event.preventDefault();
    const paymentUri = getUpiPaymentUri(bookingId, amountInPaise);
    const intentUri = paymentUri.replace(
      /^upi:\/\/pay\?/,
      "intent://pay?"
    ) + "#Intent;scheme=upi;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end";
    window.location.href = intentUri;
  };

  const submitReference = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      await apiRequest(`/bookings/${bookingId}/submit-upi-reference`, {
        method: "POST",
        body: jsonBody({ reference }),
      });
      setSubmitted(true);
    } catch (requestError) {
      setError(requestError.message);
      setSubmitting(false);
      return;
    }
    try {
      await onSubmitted();
    } catch (refreshError) {
      setError(`Your payment reference was submitted, but booking status could not refresh: ${refreshError.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <p className="booking-pending-note" role="status">
        Your UPI reference was submitted. The booking remains unconfirmed until an admin verifies payment.
        {error && <span role="alert"> {error}</span>}
      </p>
    );
  }

  return (
    <section className="upi-payment-panel" aria-labelledby={`upi-payment-heading-${bookingId}`}>
      <div className="upi-payment-details">
        <h2 id={`upi-payment-heading-${bookingId}`}>Pay with UPI</h2>
        <p>Scan with any UPI app and pay the exact booking amount:</p>
        <strong className="upi-payment-amount">{formatPaymentAmount(amountInPaise)}</strong>
        <img src="/upi-qr.jpeg" alt={`UPI payment QR for ${UPI_PAYEE}`} />
        <p className="upi-payee">Pay to {UPI_PAYEE}</p>
        <code>{UPI_ID}</code>
        <a
          className="button button-primary"
          href={getUpiPaymentUri(bookingId, amountInPaise)}
          onClick={openUpiApp}
        >
          Choose UPI app
        </a>
        <p>Your device will show compatible UPI apps when available.</p>
      </div>
      <form className="upi-reference-form" onSubmit={submitReference}>
        <h3>Already paid?</h3>
        <p>Enter the transaction reference from your UPI app. The booking will remain unconfirmed until payment is checked.</p>
        <label>
          UPI transaction reference
          <input
            required
            minLength={6}
            maxLength={30}
            pattern="[A-Za-z0-9]{6,30}"
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            autoComplete="off"
          />
        </label>
        <button className="button button-primary" type="submit" disabled={submitting}>
          {submitting ? "Submitting reference…" : "Submit for verification"}
        </button>
        {error && <p className="form-error" role="alert">{error}</p>}
      </form>
    </section>
  );
};

export default UpiQrPayment;
