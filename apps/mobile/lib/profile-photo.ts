import { launchImageLibraryAsync } from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { photoSize, squareCrop } from '../../shared/photoCrop';

export async function chooseProfilePhoto() {
  const result = await launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
    exif: false,
  });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) return null;
  const context = ImageManipulator.manipulate(asset.uri);
  try {
    if (asset.width !== asset.height)
      context.crop(squareCrop(asset.width, asset.height));
    const resized = await context
      .resize({ width: photoSize, height: photoSize })
      .renderAsync();
    try {
      const jpg = await resized.saveAsync({
        format: SaveFormat.JPEG,
        compress: 0.85,
        base64: true,
      });
      if (!jpg.base64) throw new Error('Missing photo');
      return 'data:image/jpeg;base64,' + jpg.base64;
    } finally {
      resized.release();
    }
  } finally {
    context.release();
  }
}
