import { MapContainer, TileLayer, Marker } from 'react-leaflet';
import { divIcon } from 'leaflet';
import 'leaflet/dist/leaflet.css';

const pin = divIcon({
  className: '',
  html: '<div class="size-5 rounded-full bg-red-600 border-[3px] border-white shadow-lg"></div>',
  iconSize: [20, 20],
});

export default function AddressMap({ latitude, longitude }: { latitude: number; longitude: number }) {
  const point: [number, number] = [latitude, longitude];
  return (
    <MapContainer center={point} zoom={17} scrollWheelZoom={false} className="isolate h-48 rounded-xl">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Marker position={point} icon={pin} title="Suggested location" />
    </MapContainer>
  );
}
