import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { cityList } from "../assets/assets";
import CarCard from "../Components/CarCard";
import { apiRequest } from "../lib/api";

const Cars = () => {
  const [searchParams] = useSearchParams();
  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [location, setLocation] = useState(searchParams.get("location") || "");
  const [category, setCategory] = useState(searchParams.get("category") || "");
  const [maxPrice, setMaxPrice] = useState("");
  const [cars, setCars] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const pickupDate = searchParams.get("pickup");
  const returnDate = searchParams.get("return");
  const rentalType = searchParams.get("rentalType") === "hourly" ? "hourly" : "daily";
  const pickupAt = searchParams.get("pickupAt");
  const returnAt = searchParams.get("returnAt");
  const categories = useMemo(
    () => [...new Set(cars.map((car) => car.category))].sort(),
    [cars]
  );

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (location) params.set("location", location);
      if (category) params.set("category", category);
      if (maxPrice) params.set("maxPrice", maxPrice);
      if (rentalType === "hourly" && pickupAt && returnAt) {
        params.set("rentalType", rentalType);
        params.set("pickupAt", pickupAt);
        params.set("returnAt", returnAt);
      } else if (pickupDate && returnDate) {
        params.set("pickup", pickupDate);
        params.set("return", returnDate);
      }

      setLoading(true);
      apiRequest(`/cars?${params.toString()}`)
        .then((result) => {
          if (active) {
            setCars(result.cars);
            setError("");
          }
        })
        .catch((requestError) => {
          if (active) setError(requestError.message);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query, location, category, maxPrice, pickupDate, returnDate, rentalType, pickupAt, returnAt]);

  const clearFilters = () => {
    setQuery("");
    setLocation("");
    setCategory("");
    setMaxPrice("");
  };
  const search = searchParams.toString();

  return (
    <main className="page-shell">
      <div className="page-container">
        <span className="eyebrow">THE OPEN ROAD, YOUR WAY</span>
        <h1 className="page-title">Find your next ride.</h1>
        <p className="page-description">
          Cars from every operating city are listed. Check each car&apos;s details for its pickup location.
          {rentalType === "hourly" && pickupAt && returnAt
            ? ` Times selected: ${pickupAt.replace("T", " ")} to ${returnAt.replace("T", " ")} IST.`
            : pickupDate && returnDate ? ` Dates selected: ${pickupDate} to ${returnDate}.` : ""}
        </p>

        <div className="filter-panel" aria-label="Filter cars">
          <input
            type="search"
            placeholder="Search make, model, or type"
            aria-label="Search make, model, or type"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="filter-control"
          />
          <select
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            aria-label="Prioritize pickup city"
            className="filter-control"
          >
            <option value="">All cities equally</option>
            {cityList.map((city) => <option key={city} value={city}>{city}</option>)}
          </select>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            aria-label="Filter by car type"
            className="filter-control"
          >
            <option value="">All car types</option>
            {categories.map((carCategory) => (
              <option key={carCategory} value={carCategory}>{carCategory}</option>
            ))}
          </select>
          <input
            type="number"
            min="1"
            placeholder="Max ₹ / day"
            aria-label="Maximum price per day in rupees"
            value={maxPrice}
            onChange={(event) => setMaxPrice(event.target.value)}
            className="filter-control"
          />
        </div>

        {!loading && !error && (
          <div className="results-line">
            <span><strong>{cars.length}</strong> {cars.length === 1 ? "car" : "cars"} available</span>
            {(query || location || category || maxPrice) && (
              <button type="button" className="text-link" onClick={clearFilters}>Clear filters</button>
            )}
          </div>
        )}

        {error ? (
          <div className="empty-state" role="alert">
            <h2>We couldn&apos;t load the cars.</h2>
            <p>{error}</p>
          </div>
        ) : loading ? (
          <p className="page-description" role="status">Finding available cars…</p>
        ) : cars.length ? (
          <div className="car-grid">
            {cars.map((car) => <CarCard key={car._id} car={car} search={search ? `?${search}` : ""} />)}
          </div>
        ) : (
          <div className="empty-state">
            <h2>No cars found for those dates.</h2>
            <p>Adjust your filters or choose different dates.</p>
            {(query || location || category || maxPrice) && (
              <button type="button" onClick={clearFilters} className="button button-primary">
                Clear filters
              </button>
            )}
          </div>
        )}
      </div>
    </main>
  );
};

export default Cars;
