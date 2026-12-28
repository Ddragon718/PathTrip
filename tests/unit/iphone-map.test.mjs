import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, request } from 'node:http';
import test from 'node:test';
import { createMapServer, localAddress } from '../../scripts/iphone-map.mjs';

test('지도 주소는 지정한 로컬 연결에서만 알리고 IPv6 링크 로컬의 인터페이스를 유지한다', () => {
  const interfaces = {
    en0: [{ address: 'fe80::2' }, { address: '192.168.1.25' }],
    en1: [{ address: '2001:db8::1' }, { address: 'fe80::4' }],
    en2: [{ address: '203.0.113.10' }],
    en3: [{ address: '10.1.2.3', internal: true }],
    utun1: [{ address: '10.1.2.3' }],
  };
  assert.deepEqual(localAddress(interfaces, 'en0'), {
    bind: '192.168.1.25',
    announce: '192.168.1.25',
  });
  assert.deepEqual(localAddress(interfaces, 'en1'), {
    bind: 'fe80::4%en1',
    announce: 'fe80::4',
  });
  for (const name of ['en2', 'en3', 'utun1', 'lo0', 'missing'])
    assert.equal(localAddress(interfaces, name), undefined);
});

test('pathtrip.local:3000은 국내 지도와 스크립트만 전달하고 사용자 헤더를 넘기지 않는다', async (t) => {
  async function listen(server) {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => server.close());
    return server.address().port;
  }
  const seen = [];
  const webPort = await listen(
    createServer((req, res) => {
      seen.push({ path: req.url, headers: req.headers });
      res
        .writeHead(200, {
          'Content-Type': 'text/plain',
          'Set-Cookie': 'fixture=1',
        })
        .end('ready');
    })
  );
  const port = await listen(createMapServer(webPort));
  function visit(path, host = 'pathtrip.local:3000', method = 'GET') {
    return new Promise((resolve, reject) => {
      const req = request(
        {
          hostname: '127.0.0.1',
          port,
          path,
          method,
          headers: {
            Host: host,
            Cookie: 'fixture=1',
            Authorization: 'fixture',
          },
        },
        (res) => {
          res.resume();
          res.on('end', () => resolve(res));
        }
      );
      req.on('error', reject);
      req.end();
    });
  }
  const page = '/maps/view?provider=KAKAO&destination=DOMESTIC';
  const home = await visit('/');
  assert.equal(home.statusCode, 302);
  assert.equal(home.headers.location, page);
  for (const path of [page, '/maps/view', '/map-runtime.js']) {
    const response = await visit(path);
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers['set-cookie'], undefined);
    assert.equal(response.headers['cache-control'], 'no-store');
    assert.equal(
      response.headers['referrer-policy'],
      'strict-origin-when-cross-origin'
    );
  }
  for (const path of [
    '/api/v1/trips',
    '/health',
    '/maps/view?provider=GOOGLE',
    '/maps/view/../api',
    '//example.test',
  ]) {
    assert.equal((await visit(path)).statusCode, 404);
  }
  assert.equal((await visit(page, 'other.local:3000')).statusCode, 404);
  assert.equal(
    (await visit(page, 'pathtrip.local:3000', 'POST')).statusCode,
    404
  );
  assert.deepEqual(
    seen.map((r) => r.path),
    [page, page, '/map-runtime.js']
  );
  for (const { headers } of seen) {
    assert.equal(headers.cookie, undefined);
    assert.equal(headers.authorization, undefined);
  }
});
