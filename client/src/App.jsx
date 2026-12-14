import React, { useState } from "react";
import Navbar from "./Components/Navbar";
import AuthModal from "./Components/AuthModal";
import { Link, Route, Routes } from "react-router-dom";
import Home from "./Pages/Home";
import Cars from "./Pages/Cars";
import MyBooking from "./Pages/MyBookings";
import Cardetails from "./Pages/Cardetails";
import HostDashboard from "./Pages/HostDashboard";
import Account from "./Pages/Account";
import { IntroOverlay } from "./Components/motion/IntroOverlay";

function App() {
  const [showLogin, setShowLogin] = useState(false);

  return (
    <>
      <Navbar setShowLogin={setShowLogin} />
      {showLogin && <AuthModal onClose={() => setShowLogin(false)} />}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/car-details/:id" element={<Cardetails onSignIn={() => setShowLogin(true)} />} />
        <Route path="/cars" element={<Cars />} />
        <Route path="/my-bookings" element={<MyBooking onSignIn={() => setShowLogin(true)} />} />
        <Route path="/host" element={<HostDashboard />} />
        <Route
          path="/account/personalization"
          element={<Account onSignIn={() => setShowLogin(true)} initialSection="personalization" />}
        />
        <Route path="/account" element={<Account onSignIn={() => setShowLogin(true)} />} />
        <Route
          path="*"
          element={
            <main className="page-shell page-container">
              <span className="eyebrow">404 · WRONG TURN</span>
              <h1 className="page-title">This road ends here.</h1>
              <p className="page-description">
                Let&apos;s get you back to the good part.
              </p>
              <Link to="/" className="button button-primary not-found-button">
                Back home
              </Link>
            </main>
          }
        />
      </Routes>
        <IntroOverlay />
    </>
  );
}

export default App;
