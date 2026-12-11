'use client';

import { useState } from 'react';
import Link from 'next/link';
import InfiniteScroll from 'react-infinite-scroll-component';
import PhotoGallery from '@/components/PhotoGallery';
import UploadModal from '@/components/UploadModal';
import { Camera, MapPinned, Snowflake, Images, LayoutGrid, Rows2, Plus } from 'lucide-react';
import { useFeed } from '@/lib/season';
import { savePhoto } from '@/lib/photos';
import MoonAdmin from '@/components/MoonAdmin';
import { useNotifications } from '@/lib/notifications';

const PHOTOS_PER_PAGE = 10;

export default function Home() {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [displayedCount, setDisplayedCount] = useState(PHOTOS_PER_PAGE);

  const [compact, setCompact] = useState(false);
  const openUpload = () => setIsUploadOpen(true);
  useNotifications();
  const { rows: photos, loading: isLoading, error } = useFeed('photos', displayedCount + 1);
  const loadMore = () => {
    setDisplayedCount((prev) => prev + PHOTOS_PER_PAGE);
  };

  const hasMore = displayedCount < photos.length;

  const handleUpload = async (data: {
    file: File | null;
    uploaderName: string;
    caption: string;
    isSteal: boolean;
    videoUrl: string;
    address: string;
  }) => {
    // Geocode address if this is a steal
    let latitude = null;
    let longitude = null;
    let fullAddress = '';
    if (data.isSteal && data.address) {
      // Append city, state, and ZIP to street address
      fullAddress = `${data.address}, West Jordan, UT 84081`;

      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
            fullAddress,
          )}&format=json&limit=1`,
          {
            headers: {
              'User-Agent': 'PeppermintTracker/1.0',
            },
          },
        );
        const results = await response.json();
        if (results && results.length > 0) {
          latitude = parseFloat(results[0].lat);
          longitude = parseFloat(results[0].lon);
        } else {
          throw new Error('Enter a valid street address in West Jordan.');
        }
      } catch (error) {
        console.error('Error geocoding address:', error);
        if (
          error instanceof Error &&
          error.message === 'Enter a valid street address in West Jordan.'
        ) {
          throw error;
        }
        throw new Error('Could not look up the address. Please try again.');
      }
    }

    await savePhoto(data.file, {
      uploaderName: data.uploaderName.trim(),
      caption: data.caption.trim(),
      videoUrl: data.videoUrl.trim(),
      isSteal: data.isSteal,
      address: fullAddress,
      latitude,
      longitude,
    });
  };

  return (
    <>
      <section className="winter">
        <MoonAdmin token={adminToken} setToken={setAdminToken} />
        <div className="wrap">
          <div className="hero-copy">
            <p className="eyebrow">
              <Snowflake size={17} /> Bloomfield Heights Holiday Heist
            </p>
            <h1>
              Peppermint
              <br />
              <em>the Penguin</em>
            </h1>
            <p className="intro">
              Follow Peppermint around the neighborhood. Share a photo, a video, or log your latest steal!
            </p>
            <div className="actions">
              <button className="primary" onClick={openUpload}>
                <Camera size={19} />
                Create post
              </button>
              <Link href="/map">
                <MapPinned size={19} />
                View timeline
              </Link>
            </div>
          </div>
          <div className="mascot" aria-hidden="true" />
        </div>
      </section>
      <section className="wrap sightings" aria-labelledby="gallery-title">
        <div className="gallery-heading">
          <h2 id="gallery-title">Recent sightings</h2>
          <div className="view" role="group" aria-label="Gallery layout">
            <button
              aria-label="Grid view"
              aria-pressed={!compact}
              onClick={() => setCompact(false)}
            >
              <LayoutGrid size={18} />
            </button>
            <button aria-label="List view" aria-pressed={compact} onClick={() => setCompact(true)}>
              <Rows2 size={18} />
            </button>
          </div>
        </div>
        {error ? (
          <p className="empty" role="alert">
            Could not load sightings. Please refresh to try again.
          </p>
        ) : isLoading ? (
          <div className="empty" role="status">
            <Snowflake className="spin" />
            Loading sightings…
          </div>
        ) : !photos.length ? (
          <div className="empty">
            <div className="prints" aria-hidden="true">
              <Images size={35} />
            </div>
            <div>
              <h3>No sightings yet</h3>
              <p>Be the first to catch Peppermint on camera this season.</p>
            </div>
            <button onClick={openUpload}>
              <Plus size={17} />
              Create the first post
            </button>
          </div>
        ) : (
          <InfiniteScroll
            dataLength={Math.min(photos.length, displayedCount)}
            next={loadMore}
            hasMore={hasMore}
            loader={
              <div className="text-center py-4">
                <p className="text-white/40 text-sm">Loading more...</p>
              </div>
            }
            endMessage={
              photos.length > PHOTOS_PER_PAGE ? (
                <div className="text-center py-8">
                  <p className="text-white/60 text-sm">All photos loaded! 🎄</p>
                </div>
              ) : null
            }
          >
            <PhotoGallery adminToken={adminToken} onExpired={() => setAdminToken(null)} compact={compact} photos={photos.slice(0, displayedCount)} />
          </InfiniteScroll>
        )}
      </section>

      {isUploadOpen && (
        <UploadModal onClose={() => setIsUploadOpen(false)} onUpload={handleUpload} />
      )}
    </>
  );
}
