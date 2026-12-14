import mongoose from "mongoose";
import { config } from "./config.js";
import { Reservation } from "./models.js";
import { parseIndiaDateTime } from "./lib.js";

export async function connectDatabase() {
  await mongoose.connect(config.MONGODB_URI);
  console.info("Connected to MongoDB");
}

export async function migrateLegacyReservations() {
  const collectionExists = await mongoose.connection.db
    .listCollections({ name: Reservation.collection.collectionName })
    .hasNext();
  if (!collectionExists) await Reservation.createCollection();
  const legacyReservations = await Reservation.collection
    .find({ date: { $type: "string" } })
    .toArray();

  for (const reservation of legacyReservations) {
    const startsAt = parseIndiaDateTime(`${reservation.date}T00:00`);
    const endsAt = new Date(startsAt.getTime() + 86400000);
    await Reservation.collection.updateOne(
      { _id: reservation._id },
      {
        $set: { startsAt, endsAt },
        $unset: { date: "" },
      }
    );
  }

  const indexes = await Reservation.collection.indexes();
  if (indexes.some((index) => index.name === "car_1_date_1")) {
    await Reservation.collection.dropIndex("car_1_date_1");
  }
}
