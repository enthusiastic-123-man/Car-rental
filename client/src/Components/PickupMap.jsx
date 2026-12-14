import { MapContainer, Marker, TileLayer, useMapEvents } from "react-leaflet";
import { divIcon } from "leaflet";
import "leaflet/dist/leaflet.css";

const cityCoordinates = {
  mumbai: [19.076, 72.8777],
  delhi: [28.6139, 77.209],
  bengaluru: [12.9716, 77.5946],
  hyderabad: [17.385, 78.4867],
  pune: [18.5204, 73.8567],
  chennai: [13.0827, 80.2707],
};
const pinIcon = divIcon({
  className: "pickup-map-marker",
  html: "<span></span>",
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

function getCityCoordinates(location = "") {
  const city = Object.keys(cityCoordinates).find((name) => location.toLowerCase().includes(name));
  return cityCoordinates[city] || [20.5937, 78.9629];
}

export default function PickupMap({ latitude, longitude, location, editable = false, onPick }) {
  const hasExactPin = latitude !== "" && latitude !== null && latitude !== undefined
    && longitude !== "" && longitude !== null && longitude !== undefined
    && Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude));
  const markerPosition = hasExactPin
    ? [Number(latitude), Number(longitude)]
    : getCityCoordinates(location);

  return (
    <MapContainer
      key={location}
      center={markerPosition}
      zoom={hasExactPin ? 14 : 11}
      scrollWheelZoom={false}
      className="pickup-map"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Marker position={markerPosition} icon={pinIcon} />
      {editable && <MapClickHandler onPick={onPick} />}
    </MapContainer>
  );
}

function MapClickHandler({ onPick }) {
  useMapEvents({
    click(event) {
      onPick({ latitude: Number(event.latlng.lat.toFixed(6)), longitude: Number(event.latlng.lng.toFixed(6)) });
    },
  });
  return null;
}
