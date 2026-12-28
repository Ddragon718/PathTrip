import sharp from 'sharp';
import { ERROR_CODE } from '../../constants/error-code.js';
import { AppError } from '../../utils/AppError.js';

const jpeg = 'data:image/jpeg;base64,';

export async function preparePhoto(value: string): Promise<string> {
  const invalid = new AppError(
    400,
    ERROR_CODE.INVALID_INPUT,
    '사진을 읽지 못했어요. 다른 사진을 선택해 주세요.'
  );
  if (!value.startsWith(jpeg)) throw invalid;
  const body = value.slice(jpeg.length);
  if (body.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(body)) throw invalid;
  const bytes = Buffer.from(body, 'base64');
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff)
    throw invalid;
  try {
    // Decode a bounded image and keep only the pixels, never the original file or EXIF.
    const output = await sharp(bytes, {
      limitInputPixels: 1024 * 1024,
      failOn: 'warning',
    })
      .rotate()
      .resize(320, 320, { fit: 'cover' })
      .jpeg({ quality: 85 })
      .toBuffer();
    return jpeg + output.toString('base64');
  } catch {
    throw invalid;
  }
}
