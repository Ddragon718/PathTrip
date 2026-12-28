import { photoSize, squareCrop } from '../../../shared/photoCrop';

export async function readProfilePhoto(file: File) {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml')
    throw new Error('Not a photo');
  const uri = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = uri;
    await img.decode();
    const crop = squareCrop(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = photoSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, photoSize, photoSize);
    ctx.drawImage(
      img,
      crop.originX,
      crop.originY,
      crop.width,
      crop.height,
      0,
      0,
      photoSize,
      photoSize
    );
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(uri);
  }
}
