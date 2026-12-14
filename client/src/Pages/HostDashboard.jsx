import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { apiRequest, jsonBody } from "../lib/api";
import { formatINR } from "../lib/payments";
import PickupMap from "../Components/PickupMap";

const emptyCar = {
  brand: "",
  model: "",
  image: "",
  category: "Sedan",
  seating_capacity: 5,
  fuel_type: "Petrol",
  transmission: "Automatic",
  pricePerDay: "",
  location: "",
  latitude: "",
  longitude: "",
  description: "",
};

const HostDashboard = () => {
  const { user, loading } = useAuth();
  const [cars, setCars] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [verificationRequests, setVerificationRequests] = useState([]);
  const [carForm, setCarForm] = useState(emptyCar);
  const [editingPinId, setEditingPinId] = useState("");
  const [pinDraft, setPinDraft] = useState({ latitude: "", longitude: "" });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [reviewingPaymentId, setReviewingPaymentId] = useState("");
  const [reviewingVerificationId, setReviewingVerificationId] = useState("");

  const loadHostData = useCallback(async () => {
    const results = await Promise.all([
      apiRequest("/cars/mine"),
      apiRequest("/bookings/host"),
      user?.role === "admin" ? apiRequest("/auth/verification/review-queue") : Promise.resolve(null),
    ]);
    setCars(results[0].cars);
    setBookings(results[1].bookings);
    setVerificationRequests(results[2]?.requests || []);
  }, [user?.role]);

  useEffect(() => {
    if (!user || !["owner", "admin"].includes(user.role)) return;
    loadHostData().catch((loadError) => setError(loadError.message));
  }, [user, loadHostData]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (carForm.latitude === "" || carForm.longitude === "") {
      setError("Choose the exact pickup point on the map before publishing.");
      return;
    }
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      await apiRequest("/cars", { method: "POST", body: jsonBody(carForm) });
      setCarForm(emptyCar);
      setNotice("Your car is now listed.");
      await loadHostData();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async (carId) => {
    if (!window.confirm("Remove this car from the marketplace?")) return;
    setError("");
    try {
      await apiRequest(`/cars/${carId}`, { method: "DELETE" });
      await loadHostData();
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const savePickupPin = async (carId) => {
    if (pinDraft.latitude === "" || pinDraft.longitude === "") {
      setError("Choose the exact pickup point on the map.");
      return;
    }
    setError("");
    try {
      await apiRequest(`/cars/${carId}`, {
        method: "PATCH",
        body: jsonBody(pinDraft),
      });
      setEditingPinId("");
      setNotice("Pickup location updated.");
      await loadHostData();
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const resolveCancellation = async (booking, decision) => {
    const confirmed = decision === "refund-issued"
      ? window.confirm("Only continue if you have already handled the customer's refund outside ExpressWheels. This will cancel the booking and release the car.")
      : window.confirm("Decline this cancellation request and keep the booking confirmed?");
    if (!confirmed) return;
    setError("");
    setNotice("");
    try {
      await apiRequest(`/bookings/${booking._id}/resolve-cancellation`, {
        method: "POST",
        body: jsonBody({ decision }),
      });
      setNotice(decision === "refund-issued"
        ? "Cancellation recorded and the car's dates are now available."
        : "Cancellation request declined.");
      await loadHostData();
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const reviewUpiPayment = async (booking, decision) => {
    const confirmed = decision === "confirm"
      ? window.confirm(`Confirm only after verifying UPI reference ${booking.upiPaymentReference} in your payment account. Has the exact amount been received?`)
      : window.confirm(`Reject UPI reference ${booking.upiPaymentReference} and release this car's dates?`);
    if (!confirmed) return;
    setReviewingPaymentId(booking._id);
    setError("");
    setNotice("");
    try {
      await apiRequest(`/bookings/${booking._id}/review-upi-payment`, {
        method: "POST",
        body: jsonBody({ decision }),
      });
      setNotice(decision === "confirm" ? "UPI payment verified and booking confirmed." : "UPI payment rejected and dates released.");
      await loadHostData();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setReviewingPaymentId("");
    }
  };

  const reviewVerification = async (request, decision) => {
    let note = "";
    if (decision === "approved") {
      if (!window.confirm(`Approve ${request.legalName} only after matching licence ${request.licenseNumber} to the original document in person. Continue?`)) return;
    } else {
      note = window.prompt("Add a short reason so the user knows what to correct:", "");
      if (note === null) return;
      if (!note.trim()) {
        setError("Enter a reason when requesting verification changes.");
        return;
      }
    }

    setReviewingVerificationId(request.userId);
    setError("");
    setNotice("");
    try {
      await apiRequest(`/auth/verification/${request.userId}/review`, {
        method: "POST",
        body: jsonBody({ decision, note }),
      });
      setNotice(decision === "approved" ? "Licence check recorded." : "Verification changes requested.");
      await loadHostData();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setReviewingVerificationId("");
    }
  };

  if (loading) {
    return <main className="page-shell page-container"><p className="page-description" role="status">Loading your account…</p></main>;
  }
  if (!user) {
    return (
      <main className="page-shell page-container">
        <div className="empty-state">
          <h2>Sign in to manage your cars.</h2>
          <p>Choose “I want to list my car” when creating your host account.</p>
        </div>
      </main>
    );
  }
  if (!["owner", "admin"].includes(user.role)) {
    return (
      <main className="page-shell page-container">
        <div className="empty-state">
          <h2>Host access is required.</h2>
          <p>Sign out and create an account as a host to list a car.</p>
        </div>
      </main>
    );
  }

  return (
    <main className="page-shell">
      <div className="page-container">
        <span className="eyebrow">YOUR HOST SPACE</span>
        <h1 className="page-title">Manage your cars.</h1>
        <p className="page-description">Add a listing and keep an eye on incoming reservations.</p>

        {error && <p className="form-error" role="alert">{error}</p>}
        {notice && <p className="host-notice" role="status">{notice}</p>}

        <section className="host-section">
          <h2 className="host-heading">Your listings <span>{cars.length}</span></h2>
          {cars.length ? (
            <div className="host-car-list">
              {cars.map((car) => (
                <article className="host-car-row" key={car._id}>
                  <img src={car.image} alt="" loading="lazy" />
                  <div>
                    <h3>{car.brand} {car.model}</h3>
                    <p>{car.location} · {formatINR(car.pricePerDay)} / day</p>
                  </div>
                  <button type="button" className="host-remove" onClick={() => handleRemove(car._id)}>
                    Remove listing
                  </button>
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => {
                      setError("");
                      setEditingPinId((current) => current === car._id ? "" : car._id);
                      setPinDraft({ latitude: car.latitude ?? "", longitude: car.longitude ?? "" });
                    }}
                  >
                    {editingPinId === car._id ? "Close map" : "Set pickup pin"}
                  </button>
                  {editingPinId === car._id && (
                    <div className="host-pin-editor">
                      <p className="page-description">Click the exact pickup point, then save it.</p>
                      <PickupMap
                        latitude={pinDraft.latitude}
                        longitude={pinDraft.longitude}
                        location={car.location}
                        editable
                        onPick={({ latitude, longitude }) => setPinDraft({ latitude, longitude })}
                      />
                      <span className="pickup-pin-status" role="status">
                        {pinDraft.latitude === "" ? "No exact pickup pin selected" : `Pin: ${pinDraft.latitude}, ${pinDraft.longitude}`}
                      </span>
                      <button type="button" className="button button-primary" onClick={() => savePickupPin(car._id)}>
                        Save pickup pin
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <p className="page-description">You don&apos;t have any listings yet.</p>
          )}
        </section>

        <section className="host-section">
          <h2 className="host-heading">Recent bookings <span>{bookings.length}</span></h2>
          {bookings.length ? (
            <div className="host-car-list">
              {bookings.map((booking) => (
                <article className="host-booking-row" key={booking._id}>
                  <div>
                    <h3>{booking.car.brand} {booking.car.model}</h3>
                    <p>
                      {booking.user.name} · {booking.user.email} · {booking.rentalType === "hourly"
                        ? `${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(booking.pickupAt))} to ${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(booking.returnAt))} IST`
                        : `${booking.pickupDate} to ${booking.returnDate}`}
                    </p>
                  </div>
                  <span className={`booking-status status-${booking.status}`}>
                    {booking.status === "pending_payment" ? "Awaiting payment" : booking.status.replaceAll("_", " ")}
                  </span>
                  {booking.status === "payment_review" && (
                    <div className="upi-review-actions">
                      <p>UPI reference: <strong>{booking.upiPaymentReference}</strong></p>
                      {user.role === "admin" && (
                        <>
                          <button
                            type="button"
                            className="button button-primary"
                            disabled={reviewingPaymentId === booking._id}
                            onClick={() => reviewUpiPayment(booking, "confirm")}
                          >
                            {reviewingPaymentId === booking._id ? "Reviewing…" : "Verify & confirm"}
                          </button>
                          <button
                            type="button"
                            className="host-remove"
                            disabled={reviewingPaymentId === booking._id}
                            onClick={() => reviewUpiPayment(booking, "reject")}
                          >
                            Reject & release dates
                          </button>
                        </>
                      )}
                    </div>
                  )}
                  {booking.status === "cancellation_requested" && (
                    <div className="host-cancellation-actions">
                      <p>Paid cancellation request. Handle any refund outside the app before releasing the dates.</p>
                      <button type="button" className="button button-primary" onClick={() => resolveCancellation(booking, "refund-issued")}>
                        Refund handled · cancel booking
                      </button>
                      <button type="button" className="host-remove" onClick={() => resolveCancellation(booking, "decline")}>
                        Decline request
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <p className="page-description">New booking requests will appear here.</p>
          )}
        </section>

        {user.role === "admin" && (
          <section className="host-section">
            <h2 className="host-heading">Driving licence reviews <span>{verificationRequests.length}</span></h2>
            {verificationRequests.length ? (
              <div className="host-car-list">
                {verificationRequests.map((request) => (
                  <article className="host-booking-row verification-review-row" key={request.userId}>
                    <div>
                      <h3>{request.legalName}</h3>
                      <p>{request.name} · {request.email} · {request.phone}</p>
                      <p>Licence: {request.licenseNumber} · Expires {request.licenseExpiry}</p>
                    </div>
                    <p className="verification-review-warning">
                      Check the original physical licence in person before approving. Submitted details alone do not verify identity.
                    </p>
                    <div className="verification-review-actions">
                      <button
                        type="button"
                        className="button button-primary"
                        disabled={reviewingVerificationId === request.userId}
                        onClick={() => reviewVerification(request, "approved")}
                      >
                        {reviewingVerificationId === request.userId ? "Saving…" : "Approve after in-person check"}
                      </button>
                      <button
                        type="button"
                        className="host-remove"
                        disabled={reviewingVerificationId === request.userId}
                        onClick={() => reviewVerification(request, "rejected")}
                      >
                        Request changes
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="page-description">No licence reviews are waiting.</p>
            )}
          </section>
        )}

        <section className="host-section">
          <h2 className="host-heading">List a car</h2>
          <form className="host-form" onSubmit={handleSubmit}>
            {[
              ["brand", "Make"],
              ["model", "Model"],
              ["category", "Type"],
              ["location", "Pickup city"],
              ["fuel_type", "Fuel"],
              ["transmission", "Transmission"],
              ["seating_capacity", "Seats"],
              ["pricePerDay", "Price per day (₹)"],
            ].map(([field, label]) => (
              <label className="host-field" key={field}>
                {label}
                <input
                  required
                  className="filter-control"
                  type={["seating_capacity", "pricePerDay"].includes(field) ? "number" : "text"}
                  min={field === "seating_capacity" ? "2" : field === "pricePerDay" ? "1" : undefined}
                  value={carForm[field]}
                  onChange={(event) => setCarForm((current) => ({
                    ...current,
                    [field]: event.target.value,
                    ...(field === "location" ? { latitude: "", longitude: "" } : {}),
                  }))}
                />
              </label>
            ))}
            <label className="host-field host-field-wide">
              Exact pick-up pin
              <p className="page-description">Choose the pickup city, then click the exact pickup point on the map.</p>
              <PickupMap
                latitude={carForm.latitude}
                longitude={carForm.longitude}
                location={carForm.location}
                editable
                onPick={({ latitude, longitude }) => setCarForm((current) => ({ ...current, latitude, longitude }))}
              />
              <span className="pickup-pin-status" role="status">
                {carForm.latitude === "" ? "No exact pickup pin selected" : `Pin: ${carForm.latitude}, ${carForm.longitude}`}
              </span>
            </label>
            <label className="host-field host-field-wide">
              Secure image URL (HTTPS)
              <input
                required
                className="filter-control"
                type="url"
                placeholder="https://…"
                value={carForm.image}
                onChange={(event) => setCarForm((current) => ({ ...current, image: event.target.value }))}
              />
            </label>
            <label className="host-field host-field-wide">
              Description
              <textarea
                required
                className="filter-control host-description"
                minLength={10}
                maxLength={2000}
                value={carForm.description}
                onChange={(event) => setCarForm((current) => ({ ...current, description: event.target.value }))}
              />
            </label>
            <button type="submit" className="button button-primary" disabled={submitting}>
              {submitting ? "Adding listing…" : "Publish listing"}
            </button>
          </form>
        </section>
        <Link to="/cars" className="text-link">Browse the marketplace ↗</Link>
      </div>
    </main>
  );
};

export default HostDashboard;
