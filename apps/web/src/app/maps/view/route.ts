import { NextRequest } from 'next/server';
import { buildMapConfig } from '@/lib/map-config';

export const dynamic = 'force-dynamic';

export function GET(request: NextRequest) {
  const provider =
    request.nextUrl.searchParams.get('provider') === 'GOOGLE'
      ? 'GOOGLE'
      : 'KAKAO';
  const destination =
    request.nextUrl.searchParams.get('destination') === 'INTERNATIONAL'
      ? 'INTERNATIONAL'
      : 'DOMESTIC';
  const config = JSON.stringify(
    buildMapConfig(provider, destination, process.env)
  ).replace(/</g, '\\u003c');
  return new Response(
    `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>PathTrip 지도</title>
<style>html,body,#map{width:100%;height:100%;margin:0}body{background:#F5F1E8;font-family:system-ui,sans-serif;color:#173E35}#status{position:absolute;inset:0;display:grid;place-content:center;text-align:center;padding:28px;background:#F5F1E8;z-index:10;font-size:14px;line-height:1.7}#status[hidden]{display:none}#status button{font:inherit;font-weight:700;margin:12px auto 0;background:white;color:#173E35;cursor:pointer;border:1px solid #D3DAD0;border-radius:24px;min-height:44px;padding:0 18px}.selected-pin{width:26px;height:34px;pointer-events:none;filter:drop-shadow(0 2px 3px #0005)}.selected-pin:before{content:"";display:block;background:#ef6134;width:21px;height:21px;border:3px solid white;border-radius:50% 50% 0 50%;transform:rotate(45deg)}.selected-pin:after{content:"";display:block;position:absolute;left:9px;top:9px;width:9px;height:9px;background:white;border-radius:100%}.gps{width:16px;height:16px;background:#1974e5;border:3px solid white;border-radius:50%;box-shadow:0 0 0 8px #1974e536,0 1px 5px #0004}.pin{border:3px solid #fff;background:#173E35;color:#fff;border-radius:50%;width:30px;height:30px;display:grid;place-items:center;font-size:13px;font-weight:800;box-shadow:0 3px 9px #0003}</style></head><body><div id="map" aria-label="여행 장소 지도"></div><div id="status" role="status">지도를 불러오는 중이에요…</div><script id="map-config" type="application/json">${config}</script><script src="/map-runtime.js"></script></body></html>`,
    {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
      },
    }
  );
}
