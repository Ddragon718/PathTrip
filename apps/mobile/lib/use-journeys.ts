import { useEffect, useRef, useState } from 'react';
import type { CreatorApi } from '../../shared/creator';
import { bookmarkIds, published, type Journey } from './journeys';
import * as storage from './token-store';
import { Alert } from './dialogs';

export function useBookmarks(account: number | null) {
  const key = account === null ? null : 'pathtrip.bookmarks.' + account;
  const [ids, setIds] = useState<number[]>([]);
  const [ready, setReady] = useState(!key);
  const writing = useRef(false);
  useEffect(() => {
    if (!key) return;
    let active = true;
    void storage
      .getItemAsync(key)
      .then((raw) => {
        if (active) {
          setIds(bookmarkIds(raw));
          setReady(true);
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
  return { ids, ready, toggle };
}

// Only the IDs persist. Re-read the public feed on return from the channel
// so an edited or deleted post cannot survive as a private local copy.
export function usePublished(api: CreatorApi, visible: boolean) {
  const [items, setItems] = useState<Journey[]>([]);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pages, setPages] = useState(1);
  const [request, setRequest] = useState({ page: 1 });
  useEffect(() => {
    if (!visible) {
      setRequest({ page: 1 });
      return;
    }
    let active = true;
    const page = request.page;
    setLoading(true);
    setError(false);
    void api
      .creatorPosts('all', page)
      .then((result) => {
        if (!active) return;
        const rows = result.items.filter((p) => p.stops.length).map(published);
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
    return () => {
      active = false;
    };
  }, [api, request, visible]);
  return {
    items,
    error,
    loading,
    more: request.page < pages,
    load: () => setRequest({ page: error ? request.page : request.page + 1 }),
  };
}
