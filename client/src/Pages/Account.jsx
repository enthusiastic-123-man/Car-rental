import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { useBookings } from "../context/useBookings.js";
import { apiRequest, jsonBody } from "../lib/api";
import { formatINR } from "../lib/payments";

const MAX_AVATAR_FILE_BYTES = 10 * 1024 * 1024;
const MAX_AVATAR_IMAGE_BYTES = 12 * 1024;
const supportedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

const blobToDataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === "string") resolve(reader.result);
    else reject(new Error("Could not prepare the selected image."));
  };
  reader.onerror = () => reject(new Error("Could not read the selected image."));
  reader.readAsDataURL(blob);
});

const createAvatarDataUrl = async (file) => {
  if (!supportedImageTypes.has(file.type)) {
    throw new Error("Choose a JPG, PNG, or WebP image.");
  }
  if (file.size > MAX_AVATAR_FILE_BYTES) {
    throw new Error("Choose an image smaller than 10 MB.");
  }

  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This image could not be opened. Try a JPG, PNG, or WebP file.");
  }

  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Your browser could not prepare this image.");

    for (const maxDimension of [256, 192, 128, 96]) {
      const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      for (const quality of [0.82, 0.68, 0.54, 0.4]) {
        const blob = await new Promise((resolve) => {
          canvas.toBlob(resolve, "image/jpeg", quality);
        });
        if (!blob) throw new Error("Your browser could not prepare this image.");
        if (blob.size <= MAX_AVATAR_IMAGE_BYTES) return await blobToDataUrl(blob);
      }
    }

    throw new Error("This image could not be compressed enough. Try another image.");
  } finally {
    bitmap.close();
  }
};

const Account = ({ onSignIn, initialSection = "profile" }) => {
  const { user, loading, updateProfile } = useAuth();
  const { bookings, error: bookingError } = useBookings();
  const isPersonalization = initialSection === "personalization";
  const accountType = user?.role === "owner"
    ? "Host account"
    : user?.role === "admin" ? "Administrator" : "Renter account";
  const userId = user?.id;
  const [profile, setProfile] = useState({ name: "", avatarUrl: "" });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [preparingPhoto, setPreparingPhoto] = useState(false);
  const [verification, setVerification] = useState({
    legalName: "",
    phone: "",
    licenseNumber: "",
    licenseExpiry: "",
    status: "not_submitted",
    reviewNote: "",
  });
  const [verificationLoading, setVerificationLoading] = useState(true);
  const [verificationLoadError, setVerificationLoadError] = useState("");
  const [verificationSaving, setVerificationSaving] = useState(false);

  useEffect(() => {
    if (user) setProfile({ name: user.name, avatarUrl: user.avatarUrl || "" });
  }, [user]);

  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    setVerificationLoading(true);
    setVerificationLoadError("");
    apiRequest("/auth/verification")
      .then(({ verification: savedVerification }) => {
        if (active) setVerification(savedVerification);
      })
      .catch((requestError) => {
        if (active) {
          setVerificationLoadError(requestError.message);
          setError(requestError.message);
        }
      })
      .finally(() => {
        if (active) setVerificationLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  const handlePhotoChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setPreparingPhoto(true);
    setError("");
    setNotice("");
    try {
      const avatarUrl = await createAvatarDataUrl(file);
      setProfile((current) => ({ ...current, avatarUrl }));
      setNotice("Image ready. Save your profile to apply it.");
    } catch (photoError) {
      setError(photoError.message);
    } finally {
      setPreparingPhoto(false);
    }
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await updateProfile(profile);
      setNotice("Profile updated.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const submitVerification = async (event) => {
    event.preventDefault();
    setVerificationSaving(true);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest("/auth/verification", {
        method: "PATCH",
        body: jsonBody({
          legalName: verification.legalName,
          phone: verification.phone,
          licenseNumber: verification.licenseNumber,
          licenseExpiry: verification.licenseExpiry,
        }),
      });
      setVerification(result.verification);
      setNotice("Your details were sent for manual review.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setVerificationSaving(false);
    }
  };

  const removeVerification = async () => {
    if (!window.confirm("Remove your driving-licence details and withdraw any pending review?")) return;
    setVerificationSaving(true);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest("/auth/verification", { method: "DELETE" });
      setVerification(result.verification);
      setNotice("Your driving-licence details were removed.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setVerificationSaving(false);
    }
  };

  const verificationStatus = {
    not_submitted: "Not submitted",
    pending: "Pending review",
    approved: "Approved after in-person check",
    rejected: "Changes requested",
  }[verification.status] || "Not submitted";

  if (loading) {
    return <main className="page-shell page-container"><p className="page-description" role="status">Loading your account…</p></main>;
  }
  if (!user) {
    return (
      <main className="page-shell page-container">
        <div className="empty-state">
          <h2>Sign in to see your account.</h2>
          <p>Your profile and rental history live here.</p>
          <button type="button" className="button button-primary" onClick={onSignIn}>Sign in</button>
        </div>
      </main>
    );
  }

  return (
    <main className="page-shell">
      <div className="page-container">
        <span className="eyebrow">
          {isPersonalization ? "MAKE IT YOURS" : "YOUR EXPRESSWHEELS ACCOUNT"}
        </span>
        <h1 className="page-title">
          {isPersonalization ? "Personalization." : "Your profile."}
        </h1>
        <p className="page-description">
        {isPersonalization
          ? "Edit your profile details and driving-licence verification."
          : `${user.email} · ${accountType}`}
        </p>
        {error && <p className="form-error" role="alert">{error}</p>}
        {notice && <p className="host-notice" role="status">{notice}</p>}

        {isPersonalization ? (
          <div className="account-grid">
            <section className="account-panel" id="personalization">
              <h2>Personal information</h2>
              <form className="account-form" onSubmit={saveProfile}>
                <label>
                  Name
                  <input
                    required
                    minLength={2}
                    maxLength={100}
                    value={profile.name}
                    onChange={(event) => setProfile((current) => ({ ...current, name: event.target.value }))}
                  />
                </label>
                <div className="account-avatar-control">
                  <div className="account-avatar-preview">
                    {profile.avatarUrl
                      ? <img src={profile.avatarUrl} alt="Profile preview" />
                      : <span aria-hidden="true">{profile.name.trim().charAt(0).toUpperCase() || "?"}</span>}
                  </div>
                  <label className="account-avatar-picker">
                    <span className="account-avatar-picker-title">Profile photo</span>
                    <span className="account-avatar-picker-button">Change photo</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoChange}
                      disabled={saving || preparingPhoto}
                    />
                  </label>
                </div>
                <p className="account-avatar-help">
                  JPG, PNG or WebP · up to 10 MB
                </p>
                {preparingPhoto && <p className="page-description" role="status">Preparing your photo…</p>}
                <button
                  className="button button-primary"
                  type="submit"
                  disabled={saving || preparingPhoto}
                >
                  {saving ? "Saving…" : "Save changes"}
                </button>
              </form>
            </section>
            <section className="account-panel verification-panel" id="verification">
              <span className="eyebrow">DRIVER VERIFICATION</span>
              <h2>Verify your driving licence</h2>
              <p className="page-description">
                Submit your details for manual review. An administrator checks the original licence in person.
              </p>
              <p className={`verification-status verification-status-${verification.status}`} role="status">
                {verificationStatus}
              </p>
              {verification.reviewNote && (
                <p className="verification-review-note">Review note: {verification.reviewNote}</p>
              )}
              {verificationLoading ? (
                <p className="page-description" role="status">Loading verification details…</p>
              ) : (
                <form className="account-form" onSubmit={submitVerification}>
                  <label>
                    Legal name (as printed on your licence)
                    <input
                      required
                      minLength={2}
                      maxLength={100}
                      value={verification.legalName}
                      disabled={verificationSaving || verification.status === "pending"}
                      onChange={(event) => setVerification((current) => ({ ...current, legalName: event.target.value }))}
                    />
                  </label>
                  <label>
                    Mobile number
                    <input
                      required
                      type="tel"
                      autoComplete="tel"
                      placeholder="+91 9876543210"
                      value={verification.phone}
                      disabled={verificationSaving || verification.status === "pending"}
                      onChange={(event) => setVerification((current) => ({ ...current, phone: event.target.value }))}
                    />
                  </label>
                  <label>
                    Driving licence number
                    <input
                      required
                      minLength={5}
                      maxLength={30}
                      autoComplete="off"
                      value={verification.licenseNumber}
                      disabled={verificationSaving || verification.status === "pending"}
                      onChange={(event) => setVerification((current) => ({ ...current, licenseNumber: event.target.value }))}
                    />
                  </label>
                  <label>
                    Licence expiry date
                    <input
                      required
                      type="date"
                      value={verification.licenseExpiry}
                      disabled={verificationSaving || verification.status === "pending"}
                      onChange={(event) => setVerification((current) => ({ ...current, licenseExpiry: event.target.value }))}
                    />
                  </label>
                  <p className="account-avatar-help">
                    Private to you and administrators. No document image is stored; the phone number is not OTP-verified.
                  </p>
                  <button
                    className="button button-primary"
                    type="submit"
                    disabled={verificationSaving || verification.status === "pending"}
                  >
                    {verificationSaving
                      ? "Submitting…"
                      : verification.status === "pending"
                        ? "Waiting for review"
                        : verification.status === "approved"
                          ? "Submit updated details"
                          : "Submit for review"}
                  </button>
                  {verification.status !== "not_submitted" && (
                    <button
                      className="verification-remove-button"
                      type="button"
                      disabled={verificationSaving}
                      onClick={removeVerification}
                    >
                      Remove my verification details
                    </button>
                  )}
                </form>
              )}
            </section>
          </div>
        ) : (
          <>
            <section className="account-profile-card" id="profile">
              <div className="account-profile-avatar">
                {user.avatarUrl
                  ? <img src={user.avatarUrl} alt="" />
                  : <span aria-hidden="true">{user.name.trim().charAt(0).toUpperCase() || "?"}</span>}
              </div>
              <div className="account-profile-details">
                <span className="eyebrow">PROFILE DETAILS</span>
                <h2>{user.name}</h2>
                <dl>
                  <div>
                    <dt>Email</dt>
                    <dd>{user.email}</dd>
                  </div>
                  <div>
                    <dt>Account type</dt>
                    <dd>{accountType}</dd>
                  </div>
                  {verificationLoading ? (
                    <div className="account-driver-loading">
                      <dt>Driver details</dt>
                      <dd>Loading…</dd>
                    </div>
                  ) : verificationLoadError ? (
                    <div className="account-driver-loading">
                      <dt>Driver details</dt>
                      <dd>Could not load details</dd>
                    </div>
                  ) : (
                    <>
                      <div>
                        <dt>Legal name</dt>
                        <dd>{verification.legalName || "Not provided"}</dd>
                      </div>
                      <div>
                        <dt>Mobile number</dt>
                        <dd>{verification.phone || "Not provided"}</dd>
                      </div>
                      <div>
                        <dt>Driving licence</dt>
                        <dd>{verification.licenseNumber || "Not provided"}</dd>
                      </div>
                      <div>
                        <dt>Licence expiry</dt>
                        <dd>{verification.licenseExpiry || "Not provided"}</dd>
                      </div>
                      <div>
                        <dt>Verification</dt>
                        <dd>
                          <span className={`verification-status verification-status-${verification.status}`}>
                            {verificationStatus}
                          </span>
                        </dd>
                      </div>
                    </>
                  )}
                </dl>
              </div>
            </section>

            <section className="account-history">
              <div className="account-history-heading">
                <div>
                  <h2>Recent rentals</h2>
                  <p className="page-description">A quick view of your booking history.</p>
                </div>
                <Link to="/my-bookings" className="text-link">All bookings</Link>
              </div>
              {bookingError ? (
                <p className="form-error" role="alert">{bookingError}</p>
              ) : bookings.length ? (
                <div className="account-bookings">
                  {bookings.slice(0, 3).map((booking) => (
                    <article className="account-booking" key={booking._id}>
                      <div>
                        <strong>{booking.car?.brand} {booking.car?.model}</strong>
                        <span>{booking.pickupDate} → {booking.returnDate}</span>
                      </div>
                      <strong>{formatINR(booking.price)}</strong>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="empty-state account-empty">
                  <h3>No bookings yet.</h3>
                  <p>Find a car for your next trip.</p>
                  <Link to="/cars" className="button button-primary">See cars</Link>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
};

export default Account;
