export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    if (code !== undefined) this.code = code;
  }
}

export interface SessionStore {
  client: 'web' | 'mobile';
  read(): Promise<string | null>;
  write(value: string): Promise<void>;
  clear(): Promise<void>;
}

type Credential = { sessionId: string; refreshToken?: string };
type Active = {
  credential: Credential | null;
  access: string | null;
  renewed: number;
  pending: Promise<string> | null;
};
type Transport = {
  refresh(input: Credential): Promise<{ accessToken: string }>;
  revoke(input: Credential): Promise<void>;
};
const rejected = (err: unknown) =>
  err instanceof ApiError && err.status === 401 && err.code === 'UNAUTHORIZED';
const changed = () => new Error('로그인 계정이 변경됐습니다.');
const invalid = () =>
  new ApiError('로그인 정보를 확인하지 못했어요. 다시 시도해 주세요.', 502);

// Each login owns its own in-flight refresh. Never replay an earlier account's request with a new login.
export function createSession(store: SessionStore, transport: Transport) {
  let active: Active | null = null;
  let revision = 0;
  let restoring: Promise<boolean> | null = null;
  let writes = Promise.resolve();
  const listeners = new Set<() => void>();
  function persist(operation: () => Promise<void>) {
    const result = writes.then(operation);
    writes = result.catch(() => {});
    return result;
  }
  function credential(input: {
    sessionId?: string;
    refreshToken?: string;
  }): Credential {
    if (!input.sessionId || typeof input.sessionId !== 'string')
      throw invalid();
    if (store.client === 'web') return { sessionId: input.sessionId };
    if (!input.refreshToken || typeof input.refreshToken !== 'string')
      throw invalid();
    return { sessionId: input.sessionId, refreshToken: input.refreshToken };
  }
  async function restore() {
    if (active) return true;
    if (restoring) return restoring;
    const generation = revision;
    restoring = (async () => {
      await writes;
      const value = await store.read();
      if (generation !== revision || !value) return false;
      // Prior builds stored one JWT. Respect its original deadline without granting a longer session.
      const legacy = value.split('.').length === 3 && !value.startsWith('{');
      active = {
        credential: legacy ? null : credential(JSON.parse(value)),
        access: legacy ? value : null,
        renewed: 0,
        pending: null,
      };
      return true;
    })().finally(() => {
      restoring = null;
    });
    return restoring;
  }
  async function forget(owner: Active, notify: boolean) {
    if (active !== owner) return;
    revision++;
    active = null;
    const clear = persist(() => store.clear());
    if (notify) listeners.forEach((fn) => fn());
    await clear;
  }
  async function renew(owner: Active): Promise<string> {
    if (active !== owner) throw changed();
    if (owner.pending) return owner.pending;
    if (!owner.credential) throw invalid();
    owner.pending = transport
      .refresh(owner.credential)
      .then(({ accessToken }) => {
        if (active !== owner) throw changed();
        if (!accessToken) throw invalid();
        owner.access = accessToken;
        owner.renewed = Date.now();
        return accessToken;
      })
      .catch(async (error) => {
        if (rejected(error)) await forget(owner, true);
        throw error;
      })
      .finally(() => {
        owner.pending = null;
      });
    return owner.pending;
  }

  return {
    restore,
    onExpired(fn: () => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    async login<
      T extends {
        accessToken: string;
        sessionId?: string;
        refreshToken?: string;
      },
    >(send: () => Promise<T>) {
      const generation = ++revision;
      const result = await send();
      if (generation !== revision) throw changed();
      const record = credential(result);
      await persist(() => store.write(JSON.stringify(record)));
      if (generation !== revision) throw changed();
      active = {
        credential: record,
        access: result.accessToken,
        renewed: Date.now(),
        pending: null,
      };
      return result;
    },
    async logout() {
      const owner = active;
      if (!owner) {
        revision++;
        await persist(() => store.clear());
        return;
      }
      const key = owner.credential;
      // Clear local access immediately, even when the logout endpoint is unreachable.
      const clear = forget(owner, false);
      const revoked = key
        ? transport.revoke(key).then(
            () => true,
            () => false
          )
        : Promise.resolve(true);
      await clear;
      return revoked;
    },
    async resume() {
      const owner = active;
      if (owner?.credential && Date.now() - owner.renewed >= 60000)
        await renew(owner);
    },
    async run<T>(send: (token: string | null) => Promise<T>): Promise<T> {
      const owner = active;
      if (!owner) return send(null);
      const token = owner.pending
        ? await owner.pending
        : (owner.access ?? (await renew(owner)));
      const perform = async (value: string) => {
        if (active !== owner) throw changed();
        const result = await send(value);
        if (active !== owner) throw changed();
        return result;
      };
      try {
        return await perform(token);
      } catch (error) {
        if (!rejected(error) || active !== owner) throw error;
        if (!owner.credential) {
          await forget(owner, true);
          throw error;
        }
        const updated =
          owner.access && owner.access !== token
            ? owner.access
            : await renew(owner);
        try {
          return await perform(updated);
        } catch (retryError) {
          if (rejected(retryError)) await forget(owner, true);
          throw retryError;
        }
      }
    },
  };
}
