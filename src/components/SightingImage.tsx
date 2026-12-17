import { useEffect, useState } from 'react';
import Image from 'next/image';
import { getDownloadURL } from 'firebase/storage';
import { imageRef } from '@/lib/photos';
import type { Photo } from '@/lib/types';

export default function SightingImage({
  photo,
  funPostImage,
  variant = 'detail',
}: {
  photo: Photo;
  funPostImage?: string;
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

  const fallback = funPostImage ?? '/penguin-placeholder.jpg';
  const size = funPostImage ? 384 : 2400;

  return (
    <Image
      src={(hasImage && url) || fallback}
      alt={funPostImage ? '' : 'Peppermint sighting by ' + photo.uploaderName}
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
