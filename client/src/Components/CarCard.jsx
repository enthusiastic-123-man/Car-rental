import { Link } from "react-router-dom";
import { assets } from "../assets/assets";
import { Hover } from "./motion/Hover";

const formatPrice = (amount) => new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
}).format(amount);

const CarCard = ({ car, search = "" }) => (
  <Hover
    className="car-card-motion"
    to={{ y: -6, z: 10, scale: 1.02, rotateX: 2, rotateY: -2.5 }}
  >
    <Link to={`/car-details/${car._id}${search}`} className="car-card">
      <div className="car-card-image">
        <img src={car.image} alt={`${car.brand} ${car.model}`} loading="lazy" />
        {car.isAvailable && <span className="available-badge">Available now</span>}
      </div>
      <div className="car-card-content">
        <div className="car-card-topline">
          <div>
            <h3>{car.brand} {car.model}</h3>
            <span className="car-category">{car.category}</span>
          </div>
          <p className="car-price">{formatPrice(car.pricePerDay)}<span> / day</span></p>
        </div>
        <div className="car-card-meta">
          <span><img src={assets.users_icon} alt="" />{car.seating_capacity} seats</span>
          <span><img src={assets.fuel_icon} alt="" />{car.fuel_type}</span>
        </div>
      </div>
    </Link>
  </Hover>
);

export default CarCard;
