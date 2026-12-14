import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { assets } from "../assets/assets";
import CarCard from "../Components/CarCard";
import Hero from "../Components/Hero";
import { Hover } from "../Components/motion/Hover";
import { Inview } from "../Components/motion/Inview";
import { apiRequest } from "../lib/api";

const Home = () => {
  const [featuredCars, setFeaturedCars] = useState([]);
  const [vehicleCategories, setVehicleCategories] = useState([]);
  const [carsError, setCarsError] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest("/cars")
      .then(({ cars }) => {
        if (active) {
          setFeaturedCars(cars.slice(0, 3));
          const categories = new Map();
          cars.forEach((car) => {
            if (!categories.has(car.category)) {
              categories.set(car.category, { name: car.category, image: car.image });
            }
          });
          setVehicleCategories([...categories.values()]);
        }
      })
      .catch((error) => {
        if (active) setCarsError(error.message);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <main>
      <Hero />

      <Inview as="section" className="rental-highlights page-container" aria-label="Rental highlights">
        <article className="rental-highlight">
          <span aria-hidden="true">◷</span>
          <div>
            <strong>Rent by the hour or day</strong>
            <p>Pick a duration that fits your plans.</p>
          </div>
        </article>
        <article className="rental-highlight">
          <span aria-hidden="true">⌖</span>
          <div>
            <strong>Browse cars across cities</strong>
            <p>Check pickup details on each car listing.</p>
          </div>
        </article>
        <article className="rental-highlight">
          <span aria-hidden="true">₹</span>
          <div>
            <strong>Choose how to pay</strong>
            <p>Razorpay checkout or UPI QR with manual review.</p>
          </div>
        </article>
      </Inview>

      {vehicleCategories.length > 0 && (
        <Inview as="section" className="fleet-categories page-container" id="fleet-categories" aria-labelledby="fleet-categories-title">
          <div className="section-heading">
            <div>
              <span className="eyebrow">EXPLORE THE FLEET</span>
              <h2 id="fleet-categories-title">A car for every kind of plan.</h2>
              <p>Browse the vehicle types currently available.</p>
            </div>
            <Link to="/cars" className="text-link">
              View all cars <span aria-hidden="true">↗</span>
            </Link>
          </div>
          <div className="fleet-category-grid">
            {vehicleCategories.map((category) => (
              <Hover
                className="fleet-category-motion"
                key={category.name}
                to={{ y: -5, z: 8, scale: 1.02, rotateX: 2, rotateY: 2.5 }}
              >
                <Link
                  to={`/cars?category=${encodeURIComponent(category.name)}`}
                  className="fleet-category-card"
                >
                  <img src={category.image} alt="" loading="lazy" />
                  <span className="fleet-category-name">{category.name}</span>
                  <strong>Explore cars <span aria-hidden="true">↗</span></strong>
                </Link>
              </Hover>
            ))}
          </div>
        </Inview>
      )}

      <Inview as="section" className="section page-container" id="featured-cars" aria-labelledby="featured-cars-title">
        <div className="section-heading">
          <div>
            <span className="eyebrow">READY WHEN YOU ARE</span>
            <h2 id="featured-cars-title">Cars to get you going.</h2>
            <p>A look at some of the vehicles currently available.</p>
          </div>
          <Link to="/cars" className="text-link">
            Explore all cars <span aria-hidden="true">↗</span>
          </Link>
        </div>
        {featuredCars.length > 0 ? (
          <div className="car-grid">
            {featuredCars.map((car) => <CarCard key={car._id} car={car} />)}
          </div>
        ) : (
          <p className="page-description" role={carsError ? "alert" : "status"}>
            {carsError || "Loading the latest cars…"}
          </p>
        )}
      </Inview>

      <Inview as="section" className="benefits-section" id="how-it-works" aria-labelledby="benefits-title">
        <div className="page-container">
          <div className="section-heading benefits-heading">
            <div>
              <span className="eyebrow">THE GOOD STUFF, BUILT IN</span>
              <h2 id="benefits-title">More road. Less worry.</h2>
            </div>
            <p>
              Great cars, clear prices, and a smoother way to get wherever
              you&apos;re going.
            </p>
          </div>
          <div className="benefit-grid">
            <Hover
              as="article"
              className="benefit-card-motion benefit-card"
              to={{ y: -5, z: 10, scale: 1.02, rotateX: 2, rotateY: -2 }}
            >
              <span className="benefit-icon">✳</span>
              <h3>Book by the day or hour</h3>
              <p>
                Choose a daily rental or book an eligible car for 1–23 hours.
              </p>
            </Hover>
            <Hover
              as="article"
              className="benefit-card-motion benefit-card"
              to={{ y: -5, z: 10, scale: 1.02, rotateX: 2, rotateY: 2 }}
            >
              <span className="benefit-icon">₹</span>
              <h3>See your rental price</h3>
              <p>
                Review the estimated car rental total before you continue to payment.
              </p>
            </Hover>
            <Hover
              as="article"
              className="benefit-card-motion benefit-card"
              to={{ y: -5, z: 10, scale: 1.02, rotateX: 2, rotateY: -2 }}
            >
              <span className="benefit-icon">↗</span>
              <h3>Keep plans in one place</h3>
              <p>
                View your booking status and manage eligible reservations from your account.
              </p>
            </Hover>
          </div>
        </div>
      </Inview>

      <Inview as="section" className="faq-section page-container" aria-labelledby="faq-title">
        <div className="faq-intro">
          <span className="eyebrow">GOOD TO KNOW</span>
          <h2 id="faq-title">Before you hit the road.</h2>
          <p>Quick answers to help you book with confidence.</p>
        </div>
        <div className="faq-list">
          <details>
            <summary>Can I rent a car by the hour?</summary>
            <p>Yes. Choose hourly rental for bookings between 1 and 23 hours. For 24 hours or more, choose a daily rental.</p>
          </details>
          <details>
            <summary>When is my booking confirmed?</summary>
            <p>Razorpay bookings are confirmed after payment is captured. UPI QR bookings remain pending until an admin verifies the payment reference.</p>
          </details>
          <details>
            <summary>Can I cancel a booking?</summary>
            <p>You can cancel an unpaid booking from My bookings. For a paid booking, you can request cancellation; the host handles any applicable refund separately.</p>
          </details>
        </div>
      </Inview>

      <Inview as="section" className="testimonial-section page-container" aria-label="ExpressWheels promise">
        <div className="testimonial-image-wrap">
          <img
            src={assets.car_image5}
            alt="A car on a scenic mountain road at sunset"
          />
          <span className="testimonial-stamp">GOOD<br />MILES<br />AHEAD</span>
        </div>
        <div className="testimonial-copy">
          <span className="eyebrow">MADE FOR YOUR NEXT MILE</span>
          <blockquote>
            Pick a car, make a plan, and enjoy the drive ahead.
          </blockquote>
        </div>
      </Inview>

      <Inview as="section" className="final-cta page-container" aria-labelledby="final-cta-title">
        <div>
          <span className="eyebrow">
            YOUR NEXT DRIVE IS CLOSER THAN YOU THINK
          </span>
          <h2 id="final-cta-title">Ready when you are.</h2>
        </div>
        <Link to="/cars" className="button button-dark">
          Find your ride <span aria-hidden="true">↗</span>
        </Link>
      </Inview>

      <footer className="site-footer">
        <div className="page-container footer-inner">
          <Link to="/" className="brand footer-brand">
            <span className="brand-mark">e</span>
            <span>express<span className="brand-light">wheels</span></span>
          </Link>
          <span>
            Good cars. Good miles. © {new Date().getFullYear()} ExpressWheels
          </span>
          <Link to="/cars" className="footer-link">
            Browse cars
          </Link>
        </div>
      </footer>
    </main>
  );
};

export default Home;
