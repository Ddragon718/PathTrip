import { z } from 'zod';
import { env } from '../../config/env.js';
import { ERROR_CODE } from '../../constants/error-code.js';
import { AppError } from '../../utils/AppError.js';
import { apiUsageService } from '../api-usage/api-usage.service.js';

const administrativeArea = z.object({
  region_1depth_name: z.string(),
  region_2depth_name: z.string(),
  region_3depth_name: z.string(),
});
const addressResponse = z.object({
  meta: z.object({ is_end: z.boolean() }),
  documents: z.array(
    z.object({
      address_type: z.string(),
      address: administrativeArea
        .extend({
          address_name: z.string(),
          b_code: z.string(),
        })
        .nullable(),
    })
  ),
});
const coordinateResponse = z.object({
  documents: z.array(
    administrativeArea.extend({ region_type: z.string(), code: z.string() })
  ),
});

// Province names differ between Kakao's two endpoints. Use the legal province
// code with the exact city/district hierarchy, without conflating namesakes.
function regionId(code: string, district: string): string {
  const suffix = district.trim().replace(/\s+/g, ' ').normalize('NFC');
  return `kr_${code.slice(0, 2)}${suffix ? `_${Buffer.from(suffix).toString('base64url')}` : ''}`;
}

async function kakaoRequest(
  path: string,
  query: Record<string, string>
): Promise<unknown> {
  if (!env.KAKAO_MAP_REST_API_KEY)
    throw new AppError(
      503,
      ERROR_CODE.MAP_API_ERROR,
      '방문 인증용 카카오 연결을 준비 중이에요.'
    );
  await apiUsageService.reserve('KAKAO_LOCAL');
  try {
    const response = await fetch(
      `https://dapi.kakao.com/v2/local/${path}?${new URLSearchParams(query)}`,
      {
        headers: { Authorization: `KakaoAK ${env.KAKAO_MAP_REST_API_KEY}` },
        signal: AbortSignal.timeout(7000),
      }
    );
    if (!response.ok) throw new Error('Provider failed');
    return await response.json();
  } catch {
    throw new AppError(
      502,
      ERROR_CODE.MAP_API_ERROR,
      '지역을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.'
    );
  }
}

export const regionClient = {
  async resolve(query: string): Promise<{ id: string; label: string }> {
    const parsed = addressResponse.safeParse(
      await kakaoRequest('search/address.json', { query, size: '30' })
    );
    if (!parsed.success)
      throw new AppError(
        502,
        ERROR_CODE.MAP_API_ERROR,
        '지역 응답을 확인하지 못했어요.'
      );
    const regions = new Map<string, { id: string; label: string }>();
    for (const item of parsed.data.documents) {
      const area = item.address;
      // Never silently turn a street address or attraction into a larger area.
      // The domestic launch certifies provinces and cities/counties/districts.
      if (
        item.address_type !== 'REGION' ||
        !area?.region_1depth_name ||
        area.region_3depth_name ||
        !/^\d{10}$/.test(area.b_code)
      )
        continue;
      const id = regionId(area.b_code, area.region_2depth_name);
      regions.set(id, { id, label: area.address_name });
    }
    const result = [...regions.values()][0];
    if (!parsed.data.meta.is_end || regions.size !== 1 || !result)
      throw new AppError(
        404,
        ERROR_CODE.REGION_NOT_FOUND,
        '국내 시·도 또는 시·군·구를 구체적으로 입력해 주세요. 예: 제주, 경북 경주시, 서울 종로구'
      );
    return result;
  },
  async reverse(latitude: number, longitude: number): Promise<string[]> {
    const parsed = coordinateResponse.safeParse(
      await kakaoRequest('geo/coord2regioncode.json', {
        x: String(longitude),
        y: String(latitude),
        input_coord: 'WGS84',
        output_coord: 'WGS84',
      })
    );
    if (!parsed.success)
      throw new AppError(
        502,
        ERROR_CODE.MAP_API_ERROR,
        '현재 위치의 지역을 확인하지 못했어요.'
      );
    const ids = new Set<string>();
    for (const area of parsed.data.documents) {
      if (
        area.region_type !== 'B' ||
        !area.region_1depth_name ||
        !/^\d{10}$/.test(area.code)
      )
        continue;
      ids.add(regionId(area.code, ''));
      const districts = area.region_2depth_name
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      for (let index = 1; index <= districts.length; index++)
        ids.add(regionId(area.code, districts.slice(0, index).join(' ')));
    }
    return [...ids];
  },
};
