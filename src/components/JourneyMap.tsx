'use client';

import { useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Photo } from '@/lib/types';

const FINAL_STOP_MS = 1200;
const START_SPEED_FRACTION = 0.6;
const CRUISE_SPEED_MULTIPLIER = 1.8;
const MAX_RAMP_MS = 5000;
const MAX_METERS_PER_SECOND = 180;
const MIN_MS_PER_AVERAGE_LEG = 500;

const greenIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
  className: 'green-marker',
});

const peppermintIcon = L.icon({
  iconUrl: '/icon-192.png',
  iconSize: [42, 42],
  iconAnchor: [21, 21],
  popupAnchor: [0, -21],
  className: 'peppermint-marker',
});

interface JourneyMapProps {
  photos: Photo[];
}

export default function JourneyMap({ photos }: JourneyMapProps) {
  const [animationProgress, setAnimationProgress] = useState(0);
  const [animationKey, setAnimationKey] = useState(0);

  // Function to replay the animation
  const replayAnimation = () => {
    setAnimationProgress(0);
    setAnimationKey((prev) => prev + 1);
  };

  const sortedPhotos = useMemo(() => photos
    .filter((photo) => photo.latitude && photo.longitude)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()),
  [photos]);

  const steals = sortedPhotos.filter((photo) => photo.isSteal && !photo.isStartingPoint);
  const totalLocations = sortedPhotos.length;
  const msPerStop = Math.max(250, Math.min(FINAL_STOP_MS, 7500 / Math.max(1, steals.length)));

  useEffect(() => {
    if (totalLocations < 2) return;

    const totalMoves = totalLocations - 1;
    const earlyMoves = totalMoves - 1;
    const targetDuration = earlyMoves * msPerStop + FINAL_STOP_MS;
    const distances = [0];
    for (let i = 1; i < totalLocations; i++) {
      const from = sortedPhotos[i - 1];
      const to = sortedPhotos[i];
      const length = L.latLng(from.latitude!, from.longitude!).distanceTo([to.latitude!, to.longitude!]);
      distances.push(distances[i - 1] + length);
    }

    const totalDistance = distances[totalMoves];
    const finalLegStart = distances[earlyMoves];
    // Limit both map speed and the pace of closely spaced stops.
    const speedLimit = Math.min(
      MAX_METERS_PER_SECOND / 1000,
      totalDistance / totalMoves / MIN_MS_PER_AVERAGE_LEG,
    );
    const cruiseSpeed = Math.min(speedLimit, CRUISE_SPEED_MULTIPLIER * totalDistance / targetDuration);
    const finalSpeed = cruiseSpeed / CRUISE_SPEED_MULTIPLIER;
    const startSpeed = cruiseSpeed * START_SPEED_FRACTION;
    // A linear ramp averages the midpoint of its starting and cruising speeds.
    const averageRampSpeed = (startSpeed + cruiseSpeed) / 2;
    const rampTime = averageRampSpeed ? Math.min(MAX_RAMP_MS, finalLegStart / averageRampSpeed) : 0;
    const rampDistance = rampTime * averageRampSpeed;
    const finalLegTime = cruiseSpeed ? rampTime + (finalLegStart - rampDistance) / cruiseSpeed : 0;
    const duration = finalSpeed ? finalLegTime + (totalDistance - finalLegStart) / finalSpeed : 0;

    let segment = 0;
    let frame: number;
    let start: number | undefined;
    function animate(now: number) {
      start ??= now;
      const elapsed = now - start;
      if (elapsed >= duration) {
        setAnimationProgress(totalMoves);
        return;
      }

      let distance: number;
      if (elapsed < rampTime) {
        const speed = startSpeed + (cruiseSpeed - startSpeed) * (elapsed / rampTime);
        distance = elapsed * (startSpeed + speed) / 2;
      } else if (elapsed < finalLegTime) {
        distance = rampDistance + (elapsed - rampTime) * cruiseSpeed;
      } else {
        distance = finalLegStart + (elapsed - finalLegTime) * finalSpeed;
      }

      // Skip completed legs, including consecutive photos at the same location.
      while (segment < totalMoves && distances[segment + 1] <= distance) segment++;
      const progress = segment === totalMoves ? totalMoves
        : segment + (distance - distances[segment]) / (distances[segment + 1] - distances[segment]);
      setAnimationProgress(progress);
      if (progress < totalMoves) frame = requestAnimationFrame(animate);
    }

    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [sortedPhotos, totalLocations, msPerStop, animationKey]);

  // Group photos by location (same lat/lng)
  const locationGroups = new Map<string, { photos: Photo[]; stopNumbers: number[] }>();

  sortedPhotos.forEach((photo, index) => {
    const key = `${photo.latitude},${photo.longitude}`;
    const existing = locationGroups.get(key);

    if (existing) {
      existing.photos.push(photo);
      existing.stopNumbers.push(index + 1);
    } else {
      locationGroups.set(key, {
        photos: [photo],
        stopNumbers: [index + 1],
      });
    }
  });

  // Create unique locations for markers
  const uniqueLocations = Array.from(locationGroups.values());

  // Find current location (most recent steal with coordinates)
  const currentLocation = steals.length > 0
    ? steals.reduce((latest, photo) =>
        new Date(photo.createdAt) > new Date(latest.createdAt) ? photo : latest
      )
    : null;

  // Calculate visible markers based on animation progress
  const visibleMarkersCount = Math.floor(animationProgress);
  const hasArrived = animationProgress >= totalLocations - 1;

  // Create animated path with smooth interpolation
  const animatedPathCoordinates: [number, number][] = [];

  if (sortedPhotos.length > 0) {
    const currentSegment = Math.floor(animationProgress);
    const segmentProgress = animationProgress - currentSegment;

    // Add all completed segments
    for (let i = 0; i <= Math.min(currentSegment, sortedPhotos.length - 1); i++) {
      animatedPathCoordinates.push([sortedPhotos[i].latitude!, sortedPhotos[i].longitude!]);
    }

    // Add interpolated point for current segment
    if (currentSegment < sortedPhotos.length - 1 && segmentProgress > 0) {
      const start = sortedPhotos[currentSegment];
      const end = sortedPhotos[currentSegment + 1];
      const interpolatedLat = start.latitude! + (end.latitude! - start.latitude!) * segmentProgress;
      const interpolatedLng = start.longitude! + (end.longitude! - start.longitude!) * segmentProgress;
      animatedPathCoordinates.push([interpolatedLat, interpolatedLng]);
    }
  }

  // Calculate center of map based on all coordinates
  const centerLat =
    sortedPhotos.reduce((sum, photo) => sum + photo.latitude!, 0) /
    sortedPhotos.length;
  const centerLng =
    sortedPhotos.reduce((sum, photo) => sum + photo.longitude!, 0) /
    sortedPhotos.length;

  if (sortedPhotos.length === 0) {
    return (
      <div className="w-full h-[600px] bg-white/5 rounded-lg flex items-center justify-center">
        <p className="text-white/60">No locations to display yet</p>
      </div>
    );
  }

  return (
    <div className="w-full h-[600px] rounded-lg overflow-hidden relative">
      {/* Replay Button */}
      <button
        onClick={replayAnimation}
        className="absolute top-4 right-4 z-[1000] px-4 py-2 bg-[#c41e3a] text-white text-sm font-medium rounded-lg shadow-lg hover:bg-[#a01830] transition-all flex items-center gap-2"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
          <path fillRule="evenodd" d="M4.755 10.059a7.5 7.5 0 0112.548-3.364l1.903 1.903h-3.183a.75.75 0 100 1.5h4.992a.75.75 0 00.75-.75V4.356a.75.75 0 00-1.5 0v3.18l-1.9-1.9A9 9 0 003.306 9.67a.75.75 0 101.45.388zm15.408 3.352a.75.75 0 00-.919.53 7.5 7.5 0 01-12.548 3.364l-1.902-1.903h3.183a.75.75 0 000-1.5H2.984a.75.75 0 00-.75.75v4.992a.75.75 0 001.5 0v-3.18l1.9 1.9a9 9 0 0015.059-4.035.75.75 0 00-.53-.918z" clipRule="evenodd" />
        </svg>
        Replay Animation
      </button>

      <MapContainer
        center={[centerLat, centerLng]}
        zoom={17}
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />

        {/* Draw completed paths at reduced opacity */}
        {sortedPhotos.length > 1 &&
          sortedPhotos.slice(0, -1).map((photo, index) => {
            const nextPhoto = sortedPhotos[index + 1];
            const segmentIndex = index;

            // Only draw fully completed segments (not the one currently being animated)
            if (segmentIndex >= Math.floor(animationProgress)) return null;

            // Check if this is the final path to current location
            const isToCurrentLocation = currentLocation &&
              nextPhoto.latitude === currentLocation.latitude &&
              nextPhoto.longitude === currentLocation.longitude &&
              index === sortedPhotos.length - 2;

            const opacity = isToCurrentLocation ? 1.0 : 0.3;

            return (
              <Polyline
                key={`path-${index}`}
                positions={[
                  [photo.latitude!, photo.longitude!],
                  [nextPhoto.latitude!, nextPhoto.longitude!],
                ]}
                pathOptions={{
                  color: '#c41e3a',
                  weight: 3,
                  opacity: opacity,
                }}
              />
            );
          })
        }

        {/* Draw the currently animating segment with interpolation */}
        {animatedPathCoordinates.length > 1 && (
          <Polyline
            positions={[
              animatedPathCoordinates[animatedPathCoordinates.length - 2],
              animatedPathCoordinates[animatedPathCoordinates.length - 1],
            ]}
            pathOptions={{
              color: '#c41e3a',
              weight: 3,
              opacity: 1.0,
            }}
          />
        )}

        {!hasArrived && (
          <Marker
            position={animatedPathCoordinates[animatedPathCoordinates.length - 1]}
            icon={peppermintIcon}
            alt="Peppermint"
            interactive={false}
            keyboard={false}
            zIndexOffset={1000}
          />
        )}

        {/* Add markers for each unique location (appearing progressively) */}
        {uniqueLocations.map((location) => {
          const firstPhoto = location.photos[0];
          // Show marker only if animation has reached this stop number
          const shouldShow = location.stopNumbers[0] <= visibleMarkersCount + 1;

          if (!shouldShow) return null;

          const isDestination = hasArrived && location.stopNumbers.includes(totalLocations);

          return (
            <Marker
              key={`${firstPhoto.latitude}-${firstPhoto.longitude}-${isDestination}`}
              position={[firstPhoto.latitude!, firstPhoto.longitude!]}
              icon={isDestination ? peppermintIcon : greenIcon}
              alt={isDestination ? "Peppermint's final stop" : 'Previous stop'}
              zIndexOffset={isDestination ? 1000 : 0}
            >
              <Popup>
                <div className="text-sm">
                  {location.photos.length > 1 ? (
                    <>
                      <p className="font-semibold mb-2">
                        {location.photos.length} Stops at this location
                      </p>
                      {firstPhoto.address && (
                        <p className="text-xs text-gray-600 mb-3">{firstPhoto.address}</p>
                      )}
                      <div className="space-y-3 max-h-48 overflow-y-auto">
                        {location.photos.map((photo, idx) => (
                          <div key={photo.id} className="border-b border-gray-200 pb-2 last:border-b-0">
                            <p className="text-xs font-medium text-gray-700">
                              Stop #{location.stopNumbers[idx]}: {photo.uploaderName}
                            </p>
                            <p className="text-xs text-gray-500">
                              {new Date(photo.createdAt).toLocaleDateString()}
                            </p>
                            {photo.caption && (
                              <p className="text-xs mt-1 italic text-gray-600">{photo.caption}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="font-semibold mb-1">
                        Stop #{location.stopNumbers[0]}: {firstPhoto.uploaderName}
                      </p>
                      {firstPhoto.address && (
                        <p className="text-xs text-gray-600 mb-2">{firstPhoto.address}</p>
                      )}
                      <p className="text-xs text-gray-500">
                        {new Date(firstPhoto.createdAt).toLocaleDateString()}
                      </p>
                      {firstPhoto.caption && (
                        <p className="text-xs mt-1 italic">{firstPhoto.caption}</p>
                      )}
                    </>
                  )}
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}
