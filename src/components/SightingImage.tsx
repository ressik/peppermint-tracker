import { useEffect, useState } from 'react';
import Image from 'next/image';
import { getDownloadURL } from 'firebase/storage';
import { imageRef } from '@/lib/photos';
import type { Photo } from '@/lib/types';

const funPostImageCount = 50;

function funPostImage(id: string) {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) {
    hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  }
  const number = (hash >>> 0) % funPostImageCount + 1;
  return `/fun-posts/peppermint-${String(number).padStart(2, '0')}.webp`;
}

export default function SightingImage({
  photo,
  variant = 'detail',
}: {
  photo: Photo;
  variant?: 'grid' | 'list' | 'detail';
}) {
  const thumbnail = variant === 'list';
  const [url, setUrl] = useState('');
  const { id, uid, hasImage } = photo;
  useEffect(() => {
    if (!hasImage) return;
    let active = true;
    getDownloadURL(imageRef({ id, uid }, thumbnail))
      .then((value) => {
        if (active) setUrl(value);
      })
      .catch(() => {
        if (active) setUrl('');
      });
    return () => {
      active = false;
    };
  }, [id, uid, hasImage, thumbnail]);

  const useFunPostArt = !hasImage && !photo.isSteal && !photo.isStartingPoint;
  const fallback = useFunPostArt ? funPostImage(id) : '/penguin-placeholder.jpg';
  const size = useFunPostArt ? 384 : 2400;

  return (
    <Image
      src={(hasImage && url) || fallback}
      alt={useFunPostArt ? '' : 'Peppermint sighting by ' + photo.uploaderName}
      width={size}
      height={size}
      loading={variant === 'detail' ? 'eager' : 'lazy'}
      className={variant === 'detail'
        ? 'w-full h-auto max-h-[65dvh] object-contain bg-black'
        : 'absolute inset-0 size-full object-cover'}
      unoptimized
    />
  );
}
