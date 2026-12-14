import { useState } from "react";
import { assets, cityList } from "../assets/assets";
import { Link, useNavigate } from "react-router-dom";
import { getIndiaDate } from "../lib/payments";
import { Hover } from "./motion/Hover";
import { Inview } from "./motion/Inview";

const todayString = getIndiaDate();
const nextDay = (date) => {
  if (!date) return todayString;
  const next = new Date(`${date}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
};
const indiaDateTimeInput = (date = new Date()) =>
  new Date(date.getTime() + 330 * 60 * 1000).toISOString().slice(0, 16);
const parseIndiaInput = (value) => new Date(`${value}:00+05:30`).getTime();

const Hero = () => {
  const [pickupLocation, setPickupLocation] = useState("");
  const [rentalType, setRentalType] = useState("daily");
  const [pickupDate, setPickupDate] = useState("");
  const [returnDate, setReturnDate] = useState("");
  const [pickupAt, setPickupAt] = useState(() => indiaDateTimeInput());
  const [returnAt, setReturnAt] = useState(() => indiaDateTimeInput(new Date(Date.now() + 60 * 60 * 1000)));
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const handleSubmit = (event) => {
    event.preventDefault();
    setError("");
    const params = new URLSearchParams({ location: pickupLocation, rentalType });
    if (rentalType === "daily") {
      const days = pickupDate && returnDate
        ? (Date.parse(`${returnDate}T00:00:00Z`) - Date.parse(`${pickupDate}T00:00:00Z`)) / 86400000
        : 0;
      if (days < 1 || days > 30) {
        setError("Choose a daily rental period between 1 and 30 days.");
        return;
      }
      params.set("pickup", pickupDate);
      params.set("return", returnDate);
    } else {
      const duration = parseIndiaInput(returnAt) - parseIndiaInput(pickupAt);
      if (!pickupAt || !returnAt || parseIndiaInput(pickupAt) < Date.now() || duration <= 0 || Math.ceil(duration / 3600000) > 23) {
        setError("Choose a future rental time between 1 and 23 hours.");
        return;
      }
      params.set("pickupAt", pickupAt);
      params.set("returnAt", returnAt);
    }
    navigate(`/cars?${params.toString()}`);
  };

  return (
    <section className="hero-section" aria-labelledby="home-title">
      <div className="hero-content page-container">
        <Inview as="div" className="hero-copy">
          <span className="eyebrow hero-eyebrow">
            <span className="eyebrow-dot" />
            EXPRESSWHEELS · CAR RENTALS ACROSS INDIA
          </span>
          <h1 id="home-title">
            Your next drive
            <br />
            <span>starts here.</span>
          </h1>
          <p>
            Find a car for the way you want to travel. Choose your pickup city,
            dates, and ride, then book in minutes.
          </p>
          <div className="hero-social-proof">
            <span>Daily &amp; hourly rentals <b>·</b> Browse cars across cities <b>·</b> Pay online or by UPI</span>
          </div>
          <Link to="/cars" className="button button-primary hero-browse-button">
            Explore the fleet <span aria-hidden="true">↗</span>
          </Link>
        </Inview>
        <Hover
          as="figure"
          className="hero-visual"
          from={{ rotateX: 0, rotateY: 0 }}
          to={{ rotateX: 1.2, rotateY: -1.6, y: -4, z: 8, scale: 1.01 }}
        >
          <img
            src={assets.car_imageN}
            alt="A rental car ready for a scenic drive"
            fetchPriority="high"
          />
          <figcaption className="hero-image-caption">
            <span className="hero-image-kicker">MAKE ROOM FOR THE GOOD PART</span>
            <strong>Find your way out there.</strong>
            <span>Choose your car. Set your pace.</span>
          </figcaption>
          <span className="hero-image-stamp" aria-hidden="true">GO<br />YOUR<br />OWN WAY</span>
        </Hover>
      </div>

      <Inview as="form" className="booking-search page-container" onSubmit={handleSubmit}>
        <label className="booking-field">
          <span className="field-icon">⌖</span>
          <span className="field-content">
            <span className="field-label">Prioritize pickup city</span>
            <select
              value={pickupLocation}
              onChange={(event) => setPickupLocation(event.target.value)}
              required
              aria-label="Prioritize pickup city"
            >
              <option value="" disabled>
                Choose a preferred city
              </option>
              {cityList.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>
          </span>
        </label>
        <label className="booking-field">
          <span className="field-icon">◷</span>
          <span className="field-content">
            <span className="field-label">Rental duration</span>
            <select value={rentalType} onChange={(event) => setRentalType(event.target.value)} aria-label="Rental duration">
              <option value="daily">Daily</option>
              <option value="hourly">Hourly</option>
            </select>
          </span>
        </label>
        {rentalType === "daily" ? <>
        <label className="booking-field">
          <span className="field-icon">▦</span>
          <span className="field-content">
            <span className="field-label">Pick-up date</span>
            <input
              type="date"
              value={pickupDate}
              min={todayString}
              onChange={(event) => {
                const nextPickup = event.target.value;
                setPickupDate(nextPickup);
                if (returnDate && returnDate <= nextPickup) {
                  setReturnDate("");
                }
              }}
              required
              aria-label="Pick-up date"
            />
          </span>
        </label>
        <label className="booking-field">
          <span className="field-icon">▦</span>
          <span className="field-content">
            <span className="field-label">Return date</span>
            <input
              type="date"
              value={returnDate}
              min={nextDay(pickupDate)}
              onChange={(event) => setReturnDate(event.target.value)}
              required
              aria-label="Return date"
            />
          </span>
        </label>
        </> : <>
        <label className="booking-field">
          <span className="field-icon">▦</span>
          <span className="field-content">
            <span className="field-label">Pick-up time · IST</span>
            <input
              type="datetime-local"
              min={indiaDateTimeInput()}
              value={pickupAt}
              onChange={(event) => setPickupAt(event.target.value)}
              required
              aria-label="Pick-up date and time in India"
            />
          </span>
        </label>
        <label className="booking-field">
          <span className="field-icon">▦</span>
          <span className="field-content">
            <span className="field-label">Return time · IST</span>
            <input
              type="datetime-local"
              min={pickupAt}
              value={returnAt}
              onChange={(event) => setReturnAt(event.target.value)}
              required
              aria-label="Return date and time in India"
            />
          </span>
        </label>
        </>}
        <button type="submit" className="button button-primary search-button">
          <img src={assets.search_icon} alt="" />
          Find a car
        </button>
      </Inview>
      {error && <p className="hero-search-error" role="alert">{error}</p>}
    </section>
  );
};

export default Hero;
