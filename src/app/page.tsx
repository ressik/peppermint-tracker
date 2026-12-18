'use client';

import { useRef, useState, useSyncExternalStore } from 'react';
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
const galleryLayoutKey = 'peppermint-gallery-layout';

function readLayout() {
  try {
    return localStorage.getItem(galleryLayoutKey) === 'list' ? 'list' : 'grid';
  } catch {
    return 'grid';
  }
}

// Changes on this page are handled by React state.
const subscribe = () => () => {};

export default function Home() {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [displayedCount, setDisplayedCount] = useState(PHOTOS_PER_PAGE);

  const savedLayout = useSyncExternalStore(subscribe, readLayout, () => 'grid');
  const [layout, setLayout] = useState<'grid' | 'list' | null>(null);
  const compact = (layout ?? savedLayout) === 'list';

  function selectLayout(layout: 'grid' | 'list') {
    setLayout(layout);
    try {
      localStorage.setItem(galleryLayoutKey, layout);
    } catch {
      // The selection still applies to the current page.
    }
  }

  const openUpload = () => setIsUploadOpen(true);
  useNotifications();
  const { rows: photos, loading: isLoading, error } = useFeed('photos', displayedCount + 1);
  const loadMore = () => {
    setDisplayedCount((prev) => prev + PHOTOS_PER_PAGE);
  };

  const hasMore = displayedCount < photos.length;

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
          <Peppermint />
        </div>
      </section>
      <section className="wrap sightings" aria-labelledby="gallery-title">
        <div className="gallery-heading">
          <h2 id="gallery-title">Recent sightings</h2>
          <div className="view" role="group" aria-label="Gallery layout">
            <button
              aria-label="Grid view"
              aria-pressed={!compact}
              onClick={() => selectLayout('grid')}
            >
              <LayoutGrid size={18} />
            </button>
            <button aria-label="List view" aria-pressed={compact} onClick={() => selectLayout('list')}>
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
            style={{ overflow: 'visible' }}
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
        <div className="mt-8 text-center">
          <Link href="/peppermint-art" className="text-sm text-[#ffdb98] underline underline-offset-4">
            See all 50 Peppermint illustrations
          </Link>
        </div>
      </section>

      {isUploadOpen && (
        <UploadModal onClose={() => setIsUploadOpen(false)} onUpload={savePhoto} />
      )}
    </>
  );
}

function Peppermint() {
  const taps = useRef(0);
  const greeting = useRef<HTMLDialogElement>(null);

  function tapBeak() {
    taps.current += 1;
    if (taps.current === 10) {
      taps.current = 0;
      greeting.current?.showModal();
    }
  }

  return (
    <div className="mascot">
      <button type="button" aria-label="Peppermint's beak" className="beak" onClick={tapBeak} />
      <dialog
        ref={greeting}
        aria-labelledby="greeting-title"
        className="m-auto w-[min(90vw,320px)] rounded-2xl border border-white/15 bg-[#12243e] p-6 text-center text-white backdrop:bg-black/70"
      >
        <h2 id="greeting-title" className="text-3xl">hi Loni</h2>
        <form method="dialog" className="mt-5">
          <button className="rounded-full bg-[#ff676b] px-5 py-2 font-semibold text-slate-950">
            Close
          </button>
        </form>
      </dialog>
    </div>
  );
}
