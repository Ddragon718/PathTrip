import { useEffect, useRef, useState } from 'react';
import type { CreatorApi } from '../../shared/creator';
import { AppState } from 'react-native';
import {
  bookmarkIds,
  published,
  lookupJourneys,
  type Journey,
} from './journeys';
import * as storage from './token-store';
import { Alert } from './dialogs';

export function useBookmarks(account: number | null) {
  const key = account === null ? null : 'pathtrip.bookmarks.' + account;
  const [ids, setIds] = useState<number[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const ready = key === loadedKey;
  const writing = useRef(false);
  useEffect(() => {
    setIds([]);
    setLoadedKey(null);
    if (!key) return;
    let active = true;
    void storage
      .getItemAsync(key)
      .then((raw) => {
        if (active) {
          setIds(bookmarkIds(raw));
          setLoadedKey(key);
        }
      })
      .catch(() => {
        if (active)
          Alert.alert(
            '저장한 동선을 읽지 못했어요',
            '기기 잠금을 해제하고 다시 열어 주세요.'
          );
      });
    return () => {
      active = false;
    };
  }, [key]);
  async function toggle(id: number) {
    if (!ready || writing.current) return;
    const next = ids.includes(id) ? ids.filter((n) => n !== id) : [id, ...ids];
    writing.current = true;
    setIds(next);
    try {
      if (key) await storage.setItemAsync(key, JSON.stringify(next));
    } catch {
      setIds(ids);
      Alert.alert('책갈피를 변경하지 못했어요', '잠시 후 다시 시도해 주세요.');
    } finally {
      writing.current = false;
    }
  }
  return { ids: ready ? ids : [], ready, toggle };
}

// Only the IDs persist. Re-read the public feed on return from the channel
// so an edited or deleted post cannot survive as a private local copy.
export function usePublished(
  api: CreatorApi,
  visible: boolean,
  savedIds: number[] | null,
  activeId: number,
  query: string,
  oldest: boolean
) {
  const [request, setRequest] = useState({ page: 1 });
  const [revision, reload] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        // Keep an open import receipt mounted while the fresh read is pending.
        setRequest({ page: 1 });
        reload((n) => n + 1);
      }
    });
    return () => sub.remove();
  }, []);
  const shown = visible;
  const saved = savedIds !== null;
  const [specific, setSpecific] = useState<Journey[]>([]);
  const [resolved, setResolved] = useState('');
  const [checking, setChecking] = useState(false);
  const [lookupFailed, setLookupFailed] = useState(false);
  const ids = [
    ...new Set([...(savedIds ?? []), activeId].filter((id) => id > 0)),
  ].join(',');
  const lookup = api.creatorPostLookup;
  useEffect(() => {
    setLookupFailed(false);
    if (!shown || !ids || !lookup) {
      setResolved('');
      setSpecific([]);
      setChecking(false);
      return;
    }
    let current = true;
    setChecking(true);
    void lookupJourneys(ids.split(',').map(Number), lookup, () => current)
      .then((posts) => {
        if (current) {
          setSpecific(posts);
          const keys = new Set(ids.split(',').map(Number));
          const latest = new Map(posts.map((p) => [p.id, p]));
          setItems((items) =>
            items.flatMap((row) =>
              keys.has(row.id) ? (latest.get(row.id) ?? []) : row
            )
          );
        }
      })
      .catch(() => {
        if (current) {
          setSpecific([]);
          setLookupFailed(true);
        }
      })
      .finally(() => {
        if (current) {
          setResolved(ids);
          setChecking(false);
        }
      });
    return () => {
      current = false;
    };
  }, [shown, ids, lookup, revision]);

  const [items, setItems] = useState<Journey[]>([]);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pages, setPages] = useState(1);
  const filter = useRef({ query, oldest });

  useEffect(() => {
    if (!shown || (saved && lookup)) {
      setItems([]);
      setLoading(false);
      setError(false);
      setPages(1);
      setRequest((r) => (r.page === 1 ? r : { page: 1 }));
      return;
    }
    let active = true;
    const page = request.page;
    if (filter.current.query !== query || filter.current.oldest !== oldest) {
      filter.current = { query, oldest };
      setItems([]);
      setPages(1);
      if (page !== 1) {
        setRequest({ page: 1 });
        return;
      }
    }
    setLoading(true);
    setError(false);
    const timer = setTimeout(
      () => {
        void api
          .creatorPosts('all', page, { query, oldest })
          .then((result) => {
            if (!active) return;
            const rows = result.items
              .filter((p) => p.stops.length)
              .map(published);
            setItems((previous) =>
              page === 1
                ? rows
                : [
                    ...new Map(
                      [...previous, ...rows].map((r) => [r.id, r])
                    ).values(),
                  ]
            );
            setPages(result.meta.totalPages);
          })
          .catch(() => {
            if (active) {
              if (page === 1) setItems([]);
              setError(true);
            }
          })
          .finally(() => {
            if (active) setLoading(false);
          });
      },
      query && page === 1 ? 260 : 0
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [api, request, shown, saved, lookup, revision, query, oldest]);
  function refresh() {
    setItems([]);
    setSpecific([]);
    setRequest({ page: 1 });
    reload((n) => n + 1);
  }
  // Never fall back to a cached item once the server says it is unavailable.
  const merged = new Map(items.map((row) => [row.id, row]));
  if (lookup && ids && resolved === ids) {
    for (const id of ids.split(','))
      if (!specific.some((row) => row.id === Number(id)))
        merged.delete(Number(id));
    for (const row of specific) merged.set(row.id, row);
  }
  return {
    items: shown ? [...merged.values()] : [],
    error: error || lookupFailed,
    loading: loading || checking || !!(lookup && ids && resolved !== ids),
    more: !saved && request.page < pages,
    refresh,
    load: () =>
      lookupFailed
        ? refresh()
        : setRequest({ page: error ? request.page : request.page + 1 }),
  };
}
