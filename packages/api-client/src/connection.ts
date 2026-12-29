import { ApiError } from './session.js';

export function connectionFailure(baseUrl: string, timeout = false) {
  const local =
    /^http:\/\/(?:localhost|127\.0\.0\.1|[\w.-]+\.local)(?::\d+)?(?:\/|$)/i.test(
      baseUrl
    );
  const reason = timeout
    ? '서버 응답이 늦어지고 있어요.'
    : '서버에 연결할 수 없어요.';
  const hint = local
    ? '테스트용 Mac에서 서버가 실행 중인지, 같은 네트워크에 연결되어 있는지 확인해 주세요.'
    : '네트워크 연결을 확인하고 다시 시도해 주세요.';
  return new ApiError(
    reason + ' ' + hint,
    0,
    timeout ? 'REQUEST_TIMEOUT' : 'NETWORK_UNAVAILABLE'
  );
}

export function canRetryRead(error: unknown) {
  return (
    error instanceof ApiError &&
    (error.code === 'NETWORK_UNAVAILABLE' ||
      error.code === 'REQUEST_TIMEOUT' ||
      [502, 503, 504].includes(error.status))
  );
}

// Only for the selected view reads. Never replay writes or token refreshes on a network failure.
export async function loadView<T>(
  baseUrl: string,
  run: (signal: AbortSignal) => Promise<T>
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      return await run(controller.signal);
    } catch (err) {
      const failure = controller.signal.aborted
        ? connectionFailure(baseUrl, true)
        : err;
      if (attempt > 0 || !canRetryRead(failure)) throw failure;
    } finally {
      clearTimeout(timer);
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
}
