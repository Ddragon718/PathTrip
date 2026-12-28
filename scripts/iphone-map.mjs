// Local iPhone testing only. Keep the site, API and database on their own listeners.
import { spawn } from 'node:child_process';
import { createServer, get } from 'node:http';
import { networkInterfaces } from 'node:os';

const domain = 'pathtrip.local';
const port = 3000;
const origin = `http://${domain}:${port}`;
const mapPath = '/maps/view?provider=KAKAO&destination=DOMESTIC';

export function localAddress(interfaces, name) {
  if (!/^en\d+$/.test(name)) return;
  const entries = (interfaces[name] ?? []).filter((item) => !item.internal);
  const ipv4 = entries.find(({ address }) =>
    /^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|169\.254\.)/.test(address)
  );
  if (ipv4) return { bind: ipv4.address, announce: ipv4.address };
  const ipv6 = entries.find(({ address }) => address.startsWith('fe80:'));
  if (ipv6) return { bind: ipv6.address + '%' + name, announce: ipv6.address };
}

export function createMapServer(webPort = port) {
  return createServer((req, res) => {
    if (
      req.headers.host?.toLowerCase() !== `${domain}:${port}` ||
      req.method !== 'GET'
    ) {
      res.writeHead(404).end();
      return;
    }
    if (req.url === '/') {
      res.writeHead(302, { Location: mapPath }).end();
      return;
    }
    // Forward only fixed map resources. No cookies, credentials or arbitrary paths.
    const path = req.url === '/maps/view' ? mapPath : req.url;
    if (path !== mapPath && path !== '/map-runtime.js') {
      res.writeHead(404).end();
      return;
    }
    const upstream = get(
      { hostname: '127.0.0.1', port: webPort, path, timeout: 10000 },
      (response) => {
        res.writeHead(response.statusCode, {
          'Content-Type':
            response.headers['content-type'] ?? 'application/octet-stream',
          'Referrer-Policy': 'strict-origin-when-cross-origin',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        response.pipe(res);
        console.log(
          path === mapPath ? '지도 화면' : '지도 스크립트',
          response.statusCode
        );
      }
    );
    upstream.on('timeout', () => upstream.destroy());
    upstream.on('error', () => {
      if (!res.headersSent) res.writeHead(502);
      res.end();
    });
    res.on('close', () => upstream.destroy());
  });
}

function start(name) {
  if (process.platform !== 'darwin') throw new Error('Mac에서 실행해 주세요.');
  const address = localAddress(networkInterfaces(), name);
  if (!address)
    throw new Error(
      '로컬 연결을 찾을 수 없습니다. Wi-Fi 또는 지정한 인터페이스를 확인하세요.'
    );
  const server = createMapServer();
  server.on('error', (err) => {
    console.error('지도 포트를 열 수 없습니다.', err.code);
    process.exitCode = 1;
  });
  server.listen(port, address.bind, () => {
    const advertiser = spawn(
      '/usr/bin/dns-sd',
      [
        '-i',
        name,
        '-P',
        'PathTrip',
        '_http._tcp',
        'local.',
        String(port),
        domain + '.',
        address.announce,
        'path=/maps/view',
      ],
      { stdio: 'inherit' }
    );
    console.log(`iPhone 지도 웹 주소 ${origin} (${name})`);
    const stop = () => {
      advertiser.kill();
      server.close();
      server.closeAllConnections();
    };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    advertiser.on('exit', (code) => {
      if (code) process.exitCode = 1;
      server.close();
    });
  });
}

if (import.meta.main) start(process.argv[2] ?? 'en0');
