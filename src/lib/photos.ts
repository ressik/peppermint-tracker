import { gameEnded } from '../../functions/gameTime.js';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { ref, uploadBytes, deleteObject } from 'firebase/storage';
import { identity, records, season, storage } from './season';
import type { Photo } from './types';

export function imageRef(photo: Pick<Photo, 'id' | 'uid'>, thumbnail: boolean) {
  const file = thumbnail ? 'thumb.jpg' : 'photo.jpg';
  return ref(storage, [season, 'photos', photo.uid, photo.id, file].join('/'));
}

// Each JPEG must fit the per-file limit in storage.rules.
const maxPhotoBytes = 5 * 1024 * 1024;

async function resize(image: ImageBitmap, max: number, quality: number): Promise<Blob> {
  const ratio = Math.min(1, max / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * ratio));
  canvas.height = Math.max(1, Math.round(image.height * ratio));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Image resizing is unavailable.');
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const encoded = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Image conversion failed.'))),
      'image/jpeg',
      quality,
    );
  });
  if (encoded.size <= maxPhotoBytes) return encoded;
  if (max > 1200) return resize(image, Math.floor(max * 0.75), 0.82);
  throw new Error('This photo is too large to upload. Please choose a smaller image.');
}

export async function savePhoto(
  file: File | null,
  data: {
    uploaderName: string;
    caption: string;
    videoUrl: string;
    isSteal: boolean;
    address: string;
    latitude: number | null;
    longitude: number | null;
  },
) {
  function checkDeadline() {
    if (data.isSteal && gameEnded()) throw new Error('The heist has ended. Steals are closed.');
  }
  checkDeadline();
  if (data.videoUrl && !/^https?:\/\//i.test(data.videoUrl))
    throw new Error('Use an HTTP or HTTPS video link.');
  const uid = await identity();
  const target = doc(records('photos'));
  const uploaded = [];
  try {
    if (file) {
      if (!file.type.startsWith('image/') || file.size > 25 * 1024 * 1024)
        throw new Error('Choose a photo under 25 MB.');
      const image = await createImageBitmap(file);
      try {
        for (const thumb of [true, false]) {
          const blob = await resize(image, thumb ? 960 : 2400, thumb ? 0.86 : 0.9);
          const path = imageRef({ id: target.id, uid }, thumb);
          await uploadBytes(path, blob, {
            contentType: 'image/jpeg',
            cacheControl: 'private,max-age=31536000,immutable',
          });
          uploaded.push(path);
        }
      } finally {
        image.close();
      }
    }
    checkDeadline();
    await setDoc(target, { ...data, uid, hasImage: !!file, createdAt: serverTimestamp() });
  } catch (error) {
    await Promise.allSettled(uploaded.map((path) => deleteObject(path)));
    throw error;
  }
}
