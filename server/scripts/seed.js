import "dotenv/config";
import mongoose from "mongoose";
import { Car } from "../src/models.js";

const cars = [
  {
    _id: "67ff5bc069c03d4e45f30b77",
    brand: "BMW", model: "X5", category: "SUV", seating_capacity: 5,
    fuel_type: "Hybrid", transmission: "Automatic", pricePerDay: 24999,
    location: "Mumbai", image: "https://images.unsplash.com/photo-1555215695-3004980ad54e?auto=format&fit=crop&w=1200&q=85",
    description: "A comfortable luxury SUV with room for the whole family and plenty of luggage.",
  },
  {
    _id: "67ff6b758f1b3684286a2a65",
    brand: "Toyota", model: "Corolla", category: "Compact", seating_capacity: 5,
    fuel_type: "Petrol", transmission: "Automatic", pricePerDay: 2999,
    location: "Delhi", image: "https://images.unsplash.com/photo-1621007947382-bb3c3994e3fb?auto=format&fit=crop&w=1200&q=85",
    description: "An easy-to-drive, fuel-efficient sedan for everyday city trips.",
  },
  {
    _id: "67ff6b9f8f1b3684286a2a68",
    brand: "Jeep", model: "Wrangler", category: "SUV", seating_capacity: 5,
    fuel_type: "Petrol", transmission: "Automatic", pricePerDay: 19999,
    location: "Bengaluru", image: "https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=1200&q=85",
    description: "A capable adventure SUV with space for your road-trip essentials.",
  },
  {
    _id: "68009c93a3f5fc6338ea7e34",
    brand: "Mercedes-Benz", model: "C-Class", category: "Luxury", seating_capacity: 5,
    fuel_type: "Petrol", transmission: "Automatic", pricePerDay: 8599,
    location: "Hyderabad", image: "https://images.unsplash.com/photo-1618843479313-40f8afb4b4d8?auto=format&fit=crop&w=1200&q=85",
    description: "A refined premium sedan for business travel and special occasions.",
  },
  {
    _id: "68009c93a3f5fc6338ea7e35",
    brand: "BMW", model: "M4", category: "Sports", seating_capacity: 4,
    fuel_type: "Petrol", transmission: "Automatic", pricePerDay: 21999,
    location: "Pune", image: "https://images.unsplash.com/photo-1555215695-3004980ad54e?auto=format&fit=crop&w=1200&q=85",
    description: "A powerful performance coupe that makes the open road feel special.",
  },
  {
    _id: "68009c93a3f5fc6338ea7e36",
    brand: "Hyundai", model: "Creta", category: "SUV", seating_capacity: 5,
    fuel_type: "Petrol", transmission: "Automatic", pricePerDay: 4999,
    location: "Chennai", image: "https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=1200&q=85",
    description: "A practical, comfortable SUV for family journeys and weekend getaways.",
  },
];

try {
  await mongoose.connect(process.env.MONGODB_URI);
  for (const car of cars) {
    await Car.updateOne({ _id: car._id }, { $setOnInsert: car }, { upsert: true });
  }
  console.info(`Seeded ${cars.length} starter listings.`);
} finally {
  await mongoose.disconnect();
}
