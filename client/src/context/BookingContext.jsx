import { useCallback, useEffect, useState } from "react";
import BookingContext from "./bookingContext";
import { useAuth } from "./useAuth";
import { apiRequest, jsonBody } from "../lib/api";

export const BookingProvider = ({ children }) => {
  const [bookings, setBookings] = useState([]);
  const [error, setError] = useState("");
  const { user } = useAuth();

  const refreshBookings = useCallback(async () => {
    if (!user) {
      setBookings([]);
      return [];
    }
    const result = await apiRequest("/bookings");
    setBookings(result.bookings);
    setError("");
    return result.bookings;
  }, [user]);

  useEffect(() => {
    let active = true;
    if (!user) {
      setBookings([]);
      setError("");
      return undefined;
    }
    apiRequest("/bookings")
      .then((result) => {
        if (active) setBookings(result.bookings);
      })
      .catch((loadError) => {
        if (active) setError(loadError.message);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const createBooking = useCallback((details) => apiRequest("/bookings", {
    method: "POST",
    body: jsonBody(details),
  }), []);

  const cancelBooking = useCallback(async (bookingId) => {
    const result = await apiRequest(`/bookings/${bookingId}/cancel`, { method: "POST" });
    await refreshBookings();
    return result;
  }, [refreshBookings]);

  return (
    <BookingContext.Provider value={{ bookings, error, refreshBookings, createBooking, cancelBooking }}>
      {children}
    </BookingContext.Provider>
  );
};
