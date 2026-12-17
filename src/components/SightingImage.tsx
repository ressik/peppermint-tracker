import { useEffect, useState } from 'react';
import Image from 'next/image';
import { LoaderCircle } from 'lucide-react';
import { getDownloadURL } from 'firebase/storage';
import { imageRef } from '@/lib/photos';
import type { Photo } from '@/lib/types';

type SightingImageProps = {
  photo: Photo;
  funPostImage?: string;
  variant?: 'grid' | 'list' | 'detail';
};

export default function SightingImage(props: SightingImageProps) {
  const { uid, id, hasImage } = props.photo;
  return <PhotoContent key={`${uid}/${id}/${hasImage}/${props.variant}`} {...props} />;
}

function PhotoContent({ photo, funPostImage, variant = 'detail' }: SightingImageProps) {
  const { id, uid, hasImage } = photo;
  const detail = variant === 'detail';
  const thumbnail = variant === 'list';
  const [url, setUrl] = useState<string | null>('');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!hasImage) return;
    let active = true;
    getDownloadURL(imageRef({ id, uid }, thumbnail))
      .then((value) => {
        if (active) setUrl(value);
      })
      .catch(() => {
        if (active) setUrl(null);
      });
    return () => {
      active = false;
    };
  }, [id, uid, hasImage, thumbnail]);

  const src = hasImage ? url : funPostImage ?? '/penguin-placeholder.jpg';
  const size = funPostImage ? 384 : 2400;
  const imageClass = detail
    ? 'w-full h-auto max-h-[65dvh] object-contain bg-black'
    : 'absolute inset-0 size-full object-cover';

  return (
    <>
      {(hasImage && (!loaded || url === null)) && (
        <div role="status" className={`grid place-items-center bg-black text-white ${
          detail ? 'w-full aspect-square max-h-[65dvh]' : 'absolute inset-0'
        }`}>
          {url === null ? 'Photo unavailable' : (
            <>
              <LoaderCircle aria-hidden="true" className="size-8 animate-spin" />
              <span className="sr-only">Loading photo</span>
            </>
          )}
        </div>
      )}
      {src && (
        <Image
          src={src}
          alt={funPostImage ? '' : 'Peppermint sighting by ' + photo.uploaderName}
          width={size}
          height={size}
          loading={detail ? 'eager' : 'lazy'}
          className={hasImage && !loaded ? 'absolute inset-0 size-full opacity-0' : imageClass}
          onLoad={() => setLoaded(true)}
          onError={() => setUrl(null)}
          unoptimized
        />
      )}
    </>
  );
}
