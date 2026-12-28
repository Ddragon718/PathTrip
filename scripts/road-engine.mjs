// Download public routing inputs only. The engine runs on loopback and does not need an API key.
import { existsSync, createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rename } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { pipeline } from 'node:stream/promises';

const dir = 'temp/routing';
const jar = dir + '/graphhopper.jar';
const pbf = dir + '/south-korea.osm.pbf';
const source = 'https://download.geofabrik.de/asia/south-korea-latest.osm.pbf';
const engine =
  'https://repo.maven.apache.org/maven2/com/graphhopper/graphhopper-web/11.1/graphhopper-web-11.1.jar';
const checksum =
  '8462f758d9ea49edaded557cec5c687a0a24f004ec371cd4daaeb0534824ea33';
async function verify(path, algorithm, expected) {
  const hash = createHash(algorithm);
  for await (const data of createReadStream(path)) hash.update(data);
  if (hash.digest('hex') !== expected)
    throw new Error('파일 무결성 검사 실패 ' + path);
}
async function download(url, path, algorithm, expected) {
  const temp = path + '.part';
  const response = await fetch(url);
  if (!response.ok || !response.body)
    throw new Error('길찾기 파일 다운로드 실패 ' + response.status);
  await pipeline(response.body, createWriteStream(temp));
  await verify(temp, algorithm, expected);
  await rename(temp, path);
}
if (process.argv.includes('--prepare')) {
  await mkdir(dir, { recursive: true });
  if (!existsSync(jar)) await download(engine, jar, 'sha256', checksum);
  if (!existsSync(pbf)) {
    const digest = (await (await fetch(source + '.md5')).text())
      .trim()
      .split(/\s+/)[0];
    if (!/^[a-f0-9]{32}$/.test(digest))
      throw new Error('도로망 체크섬 확인 실패');
    await download(source, pbf, 'md5', digest);
  }
  await verify(jar, 'sha256', checksum);
  console.log('길찾기 파일 준비 완료');
} else {
  if (!existsSync(jar) || !existsSync(pbf))
    throw new Error('먼저 npm run routes:prepare 를 실행해 주세요.');
  await verify(jar, 'sha256', checksum);
  const local = dir + '/jre/Contents/Home/bin/java';
  const java = process.env.JAVA_HOME
    ? process.env.JAVA_HOME + '/bin/java'
    : existsSync(local)
      ? local
      : 'java';
  const child = spawn(
    java,
    [
      '-Xmx6100m',
      '-XX:ActiveProcessorCount=5',
      '-jar',
      jar,
      'server',
      'routing/graphhopper.yml',
    ],
    { stdio: 'inherit' }
  );
  child.on('exit', (code) => {
    process.exitCode = code ?? 0;
  });
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.once(signal, () => child.kill(signal));
}
