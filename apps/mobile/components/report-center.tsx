import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import {
  ApiError,
  type ReportDecision,
  type SocialReport,
} from '@pathtrip/api-client';
import type { CreatorApi } from '../../shared/creator';
import { Alert } from '../lib/dialogs';
import { colors, textStyle } from '../lib/appearance';
import { SpringButton as Button } from './spring-button';

const labels = {
  POST: '동선 게시물',
  QUESTION: '동네 질문',
  ANSWER: '동네 답변',
  RECOMMENDATION: '방문자 추천',
};
const status = {
  PENDING: '검토 대기',
  DISMISSED: '검토 완료 · 조치 없음',
  REMOVED: '검토 완료 · 글 숨김',
};
const hint = (e: unknown) =>
  e instanceof ApiError ? e.message : '연결을 확인한 뒤 다시 시도해 주세요.';

export function ReportCenter({
  api,
  admin,
}: {
  api: CreatorApi;
  admin: boolean;
}) {
  const [scope, setScope] = useState<'mine' | 'pending' | null>(null);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [rows, setRows] = useState<SocialReport[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [version, reload] = useState(0);
  const refresh = () => reload((n) => n + 1);
  useEffect(() => {
    if (!scope || !api.reports) return;
    let active = true;
    setRows([]);
    setError('');
    setBusy(true);
    setPages(0);
    void api
      .reports(scope, page)
      .then(({ items, meta }) => {
        if (!active) return;
        if (!items.length && page > 1) setPage(page - 1);
        else {
          setRows(items);
          setPages(meta.totalPages);
        }
      })
      .catch((err) => {
        if (active) setError(hint(err));
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [api, scope, page, version]);
  if (!api.reports) return null;
  function action(title: string, run: () => void, danger = false) {
    return (
      <Button
        accessibilityRole="button"
        disabled={busy}
        onPress={run}
        style={s.action}
      >
        <Text style={[textStyle.label, danger && { color: colors.danger }]}>
          {title}
        </Text>
      </Button>
    );
  }
  async function resolve(id: number, decision: ReportDecision) {
    if (!api.resolveReport || busy) return;
    setBusy(true);
    try {
      await api.resolveReport(id, decision);
      refresh();
    } catch (err) {
      Alert.alert('신고 처리 실패', hint(err));
      setBusy(false);
    }
  }
  function decide(row: SocialReport, decision: ReportDecision) {
    const remove = decision === 'REMOVED';
    Alert.alert(
      remove ? '신고된 글을 숨길까요?' : '조치 없이 검토를 마칠까요?',
      remove
        ? '이 글과 연결된 다른 신고도 처리돼요. 앱에서는 숨김을 되돌릴 수 없어요.'
        : '신고한 회원이 처리 결과를 볼 수 있어요.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: remove ? '숨기기' : '검토 완료',
          style: remove ? 'destructive' : 'default',
          onPress: () => void resolve(row.id, decision),
        },
      ]
    );
  }
  function select(next: 'mine' | 'pending') {
    setRows([]);
    setPage(1);
    setScope(scope === next ? null : next);
  }
  return (
    <View style={s.root}>
      <View style={s.line}>
        {action(scope === 'mine' ? '내 신고 접기' : '내 신고 내역', () =>
          select('mine')
        )}
        {admin &&
          action(scope === 'pending' ? '검토 접기' : '관리자 신고 검토', () =>
            select('pending')
          )}
      </View>
      {scope && (
        <>
          {busy ? (
            <ActivityIndicator />
          ) : error ? (
            <Text accessibilityRole="alert" style={textStyle.meta}>
              {error}
            </Text>
          ) : !rows.length ? (
            <Text style={textStyle.meta}>표시할 신고가 없어요.</Text>
          ) : null}
          {rows.map((row) => (
            <View key={row.id} style={s.row}>
              <Text style={textStyle.label}>
                {labels[row.targetType]} #{row.targetId} · {status[row.status]}
              </Text>
              <Text style={textStyle.meta}>
                {new Date(row.createdAt).toLocaleDateString('ko-KR')} 접수{' '}
                {row.resolvedAt
                  ? ' · ' +
                    new Date(row.resolvedAt).toLocaleDateString('ko-KR') +
                    ' 처리'
                  : ''}
              </Text>
              <Text style={textStyle.meta}>신고 사유 · {row.reason}</Text>
              {scope === 'pending' && (
                <>
                  <Text selectable style={s.content}>
                    {row.content ?? '삭제되었거나 볼 수 없는 글이에요.'}
                  </Text>
                  <View style={s.line}>
                    {action('조치 없음', () => decide(row, 'DISMISSED'))}
                    {!!row.content &&
                      action('글 숨기기', () => decide(row, 'REMOVED'), true)}
                  </View>
                </>
              )}
            </View>
          ))}
          <View style={s.line}>
            {page > 1 && action('이전', () => setPage(page - 1))}
            {action('다시 불러오기', refresh)}
            {page < pages && action('다음', () => setPage(page + 1))}
          </View>
        </>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  root: { gap: 8 },
  row: {
    gap: 8,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  line: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  content: { fontSize: 16, lineHeight: 23, color: colors.ink },
  action: {
    justifyContent: 'center',
    minHeight: 44,
    borderRadius: 9,
    paddingHorizontal: 13,
    backgroundColor: colors.subtle,
  },
});
