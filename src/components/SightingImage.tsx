import { useEffect, useState } from 'react';
import Image from 'next/image';
import { getDownloadURL } from 'firebase/storage';
import { imageRef } from '@/lib/photos';
import type { Photo } from '@/lib/types';

export default function SightingImage({
  photo,
  thumbnail = false,
}: {
  photo: Photo;
  thumbnail?: boolean;
}) {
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
      fill
      className={thumbnail ? 'object-cover' : 'object-contain bg-black'}
      unoptimized
    />
  );
}
