import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import {
  ApiError,
  type ReportTarget,
  type PathTripClient,
} from '@pathtrip/api-client';
import type { CreatorApi } from '../../shared/creator';
import { Alert } from '../lib/dialogs';
import { field, textStyle } from '../lib/appearance';
import { SpringButton as Button } from './spring-button';

export function ReportPost({
  api,
  id,
  kind = 'POST',
}: {
  api: Pick<CreatorApi, 'reportContent'>;
  id: number;
  kind?: ReportTarget;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  if (!api.reportContent) return null;
  async function submit() {
    if (busy || !reason.trim() || !api.reportContent) return;
    setBusy(true);
    try {
      await api.reportContent(kind, id, reason.trim());
      setReason('');
      setOpen(false);
      Alert.alert('신고를 접수했어요');
    } catch (e) {
      Alert.alert(
        '신고하지 못했어요',
        e instanceof ApiError
          ? e.message
          : '연결을 확인하고 다시 시도해 주세요.'
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <View>
      {open && (
        <TextInput
          style={[field, { paddingVertical: 10 }]}
          multiline
          maxLength={300}
          value={reason}
          onChangeText={setReason}
          editable={!busy}
          accessibilityLabel="신고 사유"
          placeholder="개인정보를 제외하고 사유를 적어 주세요."
        />
      )}
      <View
        style={{ flexDirection: 'row', gap: 22, justifyContent: 'flex-end' }}
      >
        <Button
          style={{ minHeight: 44, justifyContent: 'center' }}
          accessibilityRole="button"
          disabled={busy}
          onPress={() => setOpen(!open)}
        >
          <Text style={textStyle.meta}>{open ? '취소' : '게시물 신고'}</Text>
        </Button>
        {open && (
          <Button
            style={{ minHeight: 44, justifyContent: 'center' }}
            accessibilityRole="button"
            disabled={busy || !reason.trim()}
            onPress={() => void submit()}
          >
            <Text style={textStyle.label}>
              {busy ? '접수 중…' : '신고 보내기'}
            </Text>
          </Button>
        )}
      </View>
    </View>
  );
}

export function CommunityActions({
  api,
  item,
  kind,
  onBlocked,
}: {
  api: PathTripClient;
  item: { id: number; userId: number; mine: boolean; author: string };
  kind: Exclude<ReportTarget, 'POST'>;
  onBlocked: (userId: number) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  if (item.mine) return null;
  async function block() {
    if (busy) return;
    setBusy(true);
    try {
      await api.setBlocked(item.userId, true);
      onBlocked(item.userId);
    } catch (e) {
      Alert.alert(
        '차단하지 못했어요',
        e instanceof ApiError
          ? e.message
          : '연결을 확인하고 다시 시도해 주세요.'
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <View>
      <Button
        style={{
          minHeight: 44,
          justifyContent: 'center',
          alignSelf: 'flex-end',
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
      >
        <Text style={textStyle.meta}>{expanded ? '닫기' : '신고 · 차단'}</Text>
      </Button>
      {expanded && (
        <>
          <ReportPost api={api} id={item.id} kind={kind} />
          <Button
            style={{
              minHeight: 44,
              justifyContent: 'center',
              alignSelf: 'flex-end',
            }}
            accessibilityRole="button"
            disabled={busy}
            onPress={() =>
              Alert.alert(
                item.author + '님을 차단할까요?',
                '서로의 채널, 동네 글과 추천이 보이지 않고 팔로우가 해제돼요.',
                [
                  { text: '취소', style: 'cancel' },
                  {
                    text: '차단',
                    style: 'destructive',
                    onPress: () => void block(),
                  },
                ]
              )
            }
          >
            <Text style={textStyle.label}>작성자 차단</Text>
          </Button>
        </>
      )}
    </View>
  );
}
