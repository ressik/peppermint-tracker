import { useEffect, useState } from 'react';
import Image from 'next/image';
import { getDownloadURL } from 'firebase/storage';
import { imageRef } from '@/lib/photos';
import type { Photo } from '@/lib/types';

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
  return (
    <Image
      src={url || '/penguin-placeholder.jpg'}
      alt={'Peppermint sighting by ' + photo.uploaderName}
      width={2400}
      height={2400}
      loading={variant === 'detail' ? 'eager' : 'lazy'}
      className={variant === 'detail'
        ? 'w-full h-auto max-h-[65dvh] object-contain bg-black'
        : 'absolute inset-0 size-full object-cover'}
      unoptimized
    />
  );
}
