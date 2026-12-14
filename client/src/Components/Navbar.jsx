import { useEffect, useRef, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { useBookings } from "../context/useBookings.js";

const Navbar = ({ setShowLogin }) => {
  const [open, setOpen] = useState(false);
  const [authError, setAuthError] = useState("");
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef(null);
  const profileButtonRef = useRef(null);
  const { user, signOut } = useAuth();
  const { bookings } = useBookings();
  const bookingUpdates = bookings.filter((booking) =>
    ["pending_payment", "payment_review", "cancellation_requested"].includes(booking.status)
  ).length;
  const closeMenu = () => setOpen(false);

  useEffect(() => {
    setAvatarLoadFailed(false);
  }, [user?.avatarUrl]);

  useEffect(() => {
    if (!accountMenuOpen) return undefined;

    const handlePointerDown = (event) => {
      if (!accountMenuRef.current?.contains(event.target)) setAccountMenuOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setAccountMenuOpen(false);
        profileButtonRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [accountMenuOpen]);

  const handleSignOut = async () => {
    try {
      await signOut();
      setAuthError("");
      closeMenu();
      setAccountMenuOpen(false);
    } catch (error) {
      setAuthError(error.message);
    }
  };

  return (
    <header className="site-header">
      <nav className="nav-inner" aria-label="Main navigation">
        <Link to="/" className="brand" onClick={closeMenu}>
          <span className="brand-mark">e</span>
          <span>express<span className="brand-light">wheels</span></span>
        </Link>

        <div className={`nav-links${open ? " is-open" : ""}`}>
          <NavLink to="/" end onClick={closeMenu} className={({ isActive }) => (isActive ? "active" : "")}>
            Home
          </NavLink>
          <NavLink to="/cars" onClick={closeMenu} className={({ isActive }) => (isActive ? "active" : "")}>
            Explore cars
          </NavLink>
          {user && ["owner", "admin"].includes(user.role) && (
            <NavLink to="/host" onClick={closeMenu} className={({ isActive }) => (isActive ? "active" : "")}>
              Host dashboard
            </NavLink>
          )}
          <a href="/#how-it-works" onClick={closeMenu}>Why ExpressWheels</a>
          {!user && (
            <button
              type="button"
              className="mobile-auth-link"
              onClick={() => {
                closeMenu();
                setShowLogin(true);
              }}
            >
              Sign in
            </button>
          )}
        </div>

        <div className="nav-actions">
          {user ? (
            <>
              <div className="nav-account" ref={accountMenuRef}>
                <button
                ref={profileButtonRef}
                type="button"
                className="button button-primary nav-profile"
                aria-label="Open account menu"
                aria-haspopup="true"
                aria-expanded={accountMenuOpen}
                onClick={() => {
                  closeMenu();
                  setAccountMenuOpen((isOpen) => !isOpen);
                }}
                >
                {user.avatarUrl && !avatarLoadFailed ? (
                  <img
                    className="nav-profile-image"
                    src={user.avatarUrl}
                    alt=""
                    draggable="false"
                    onError={() => setAvatarLoadFailed(true)}
                  />
                ) : (
                  <span aria-hidden="true">
                    {user.name.trim().charAt(0).toUpperCase() || "?"}
                  </span>
                )}
                </button>
                {accountMenuOpen && (
                <div className="nav-account-menu" role="group" aria-label="Account options">
                  <Link
                    to="/account"
                    className="nav-account-summary"
                    onClick={() => setAccountMenuOpen(false)}
                  >
                    <span className="nav-account-avatar">
                      {user.avatarUrl && !avatarLoadFailed ? (
                        <img
                          src={user.avatarUrl}
                          alt=""
                          draggable="false"
                          onError={() => setAvatarLoadFailed(true)}
                        />
                      ) : (
                        <span aria-hidden="true">{user.name.trim().charAt(0).toUpperCase() || "?"}</span>
                      )}
                    </span>
                    <span className="nav-account-identity">
                      <strong>{user.name}</strong>
                      <span>
                        {user.role === "owner" ? "Host account" : user.role === "admin" ? "Administrator" : "Renter account"}
                      </span>
                    </span>
                    <svg aria-hidden="true" viewBox="0 0 24 24">
                      <path d="m9 5 7 7-7 7" />
                    </svg>
                  </Link>
                  <div className="nav-account-divider" />
                  <Link
                    to="/my-bookings"
                    className="nav-account-bookings-link"
                    onClick={() => setAccountMenuOpen(false)}
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24">
                      <rect x="3.5" y="5" width="17" height="16" rx="2" />
                      <path d="M7.5 3v4M16.5 3v4M3.5 10h17" />
                    </svg>
                    <span className="nav-account-bookings-label">My bookings</span>
                    {bookingUpdates > 0 && (
                      <span className="nav-account-bookings-badge" aria-label={`${bookingUpdates} booking updates`}>
                        {bookingUpdates}
                      </span>
                    )}
                  </Link>
                  <Link to="/account" onClick={() => setAccountMenuOpen(false)}>
                    <svg aria-hidden="true" viewBox="0 0 24 24">
                      <circle cx="12" cy="8" r="3.5" />
                      <path d="M5 20c.5-3.1 3.2-5 7-5s6.5 1.9 7 5" />
                    </svg>
                    <span>Profile</span>
                  </Link>
                  <Link to="/account/personalization" onClick={() => setAccountMenuOpen(false)}>
                    <svg aria-hidden="true" viewBox="0 0 24 24">
                      <circle cx="12" cy="12" r="9" />
                      <path d="M12 7v5l3 2" />
                    </svg>
                    <span>Personalization</span>
                  </Link>
                  <Link to="/account/personalization#verification" onClick={() => setAccountMenuOpen(false)}>
                    <svg aria-hidden="true" viewBox="0 0 24 24">
                      <rect x="3" y="5" width="18" height="14" rx="2" />
                      <circle cx="9" cy="11" r="2" />
                      <path d="M6 16c.7-1.6 1.7-2.4 3-2.4s2.3.8 3 2.4M14 10h4M14 14h4" />
                    </svg>
                    <span>Driving licence</span>
                  </Link>
                  <div className="nav-account-divider" />
                  <Link to="/#faq-title" onClick={() => setAccountMenuOpen(false)}>
                    <svg aria-hidden="true" viewBox="0 0 24 24">
                      <circle cx="12" cy="12" r="9" />
                      <circle cx="12" cy="12" r="4" />
                      <path d="m5.6 5.6 3.6 3.6m5.6 5.6 3.6 3.6m0-12.8-3.6 3.6m-5.6 5.6-3.6 3.6" />
                    </svg>
                    <span>Help</span>
                    <svg className="nav-account-trailing-icon" aria-hidden="true" viewBox="0 0 24 24">
                      <path d="m9 5 7 7-7 7" />
                    </svg>
                  </Link>
                  <button type="button" onClick={handleSignOut}>
                    <svg aria-hidden="true" viewBox="0 0 24 24">
                      <path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5M15 16l4-4-4-4M19 12H9" />
                    </svg>
                    <span>Log out</span>
                  </button>
                </div>
                )}
              </div>
            </>
          ) : (
            <button
              type="button"
              className="button button-primary nav-sign-in"
              onClick={() => {
                closeMenu();
                setShowLogin(true);
              }}
            >
              Sign in
            </button>
          )}
        </div>
        {authError && <span className="nav-error" role="alert">{authError}</span>}

        <button
          type="button"
          className="mobile-menu-button"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen((isOpen) => !isOpen)}
        >
          {open ? "×" : "☰"}
        </button>
      </nav>
    </header>
  );
};

export default Navbar;
