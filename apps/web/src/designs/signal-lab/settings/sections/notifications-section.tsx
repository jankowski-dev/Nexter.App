import { Button } from '@/components/ui/button';
import { toRussianError } from '@/lib/error-messages';
import { useSettings } from '@/features/settings/use-settings';
import { useSettingsV3ViberTest } from '@/features/settings/settings-v3-data';
import { useState } from 'react';
import { useSettingsV3, useSettingsV3SectionDraft } from '../settings-context';
import { buildNotificationsPatch, type NotificationsDraft } from '../settings-payloads';
import { normalizeNotificationsDraft } from '../settings-drafts';
import type { SettingsV3GroupId } from '../settings-model';
import { SettingsV3Icon } from '../settings-icons';
import {
  SettingsV3Band,
  SettingsV3Error,
  SettingsV3Loading,
  SettingsV3StandardFields,
  SettingsV3Status,
} from '../settings-ui';
import { groupOf, usePatchSettingsSave } from './section-helpers';

export interface NotificationsFormValues {
  [key: string]: string | boolean | undefined;
  notifyBotStopped: boolean;
  notifyPositionsClosed: boolean;
  notifyTradesClosed: boolean;
  notificationsPollSeconds: string;
  viberNotificationsEnabled: boolean;
  viberTradeClosedEnabled: boolean;
  viberBotStoppedEnabled: boolean;
  viberCapitalChangeEnabled: boolean;
  viberFrequency: 'instant' | 'hourly' | 'daily';
  viberDigestTime: string;
}

export interface NotificationsSectionViewProps {
  values: NotificationsFormValues;
  onChange: (patch: Partial<NotificationsDraft>) => void;
  onSendTest: () => void;
  testPending: boolean;
  testNotice: string | null;
  testError: string | null;
  openGroups: ReadonlySet<SettingsV3GroupId>;
  onToggleGroup: (groupId: SettingsV3GroupId) => void;
}

export function NotificationsSectionView({
  values,
  onChange,
  onSendTest,
  testPending,
  testNotice,
  testError,
  openGroups,
  onToggleGroup,
}: NotificationsSectionViewProps) {
  const inappGroup = groupOf('notifications', 'inapp');
  const viberGroup = groupOf('notifications', 'viber');

  return (
    <>
      <SettingsV3Band
        group={inappGroup}
        open={openGroups.has('inapp')}
        onToggle={() => onToggleGroup('inapp')}
      >
        <SettingsV3StandardFields
          fields={inappGroup.fields}
          values={values}
          onChange={(field, value) => {
            if (field.key === 'notificationsPollSeconds') {
              onChange({ notificationsPollSeconds: String(value) });
            } else {
              onChange({ [field.key]: Boolean(value) } as Partial<NotificationsDraft>);
            }
          }}
        />
      </SettingsV3Band>
      <SettingsV3Band
        group={viberGroup}
        open={openGroups.has('viber')}
        onToggle={() => onToggleGroup('viber')}
      >
        <SettingsV3StandardFields
          fields={viberGroup.fields}
          values={values}
          fieldDisabled={{ 'viber-digest': values.viberFrequency !== 'daily' }}
          extras={{
            'viber-digest': (
              <Button variant="secondary" onClick={onSendTest} disabled={testPending}>
                <SettingsV3Icon name="bell" size={14} />
                {testPending ? 'Отправляю…' : 'Отправить тест'}
              </Button>
            ),
          }}
          onChange={(field, value) => {
            if (field.key === 'notificationsPollSeconds') {
              onChange({ notificationsPollSeconds: String(value) });
            } else if (field.key === 'viberFrequency') {
              onChange({
                viberFrequency: value as NotificationsDraft['viberFrequency'],
              });
            } else if (field.key === 'viberDigestTime') {
              onChange({ viberDigestTime: String(value) });
            } else {
              onChange({ [field.key]: Boolean(value) } as Partial<NotificationsDraft>);
            }
          }}
        />
        {testNotice ? <SettingsV3Status tone="success">{testNotice}</SettingsV3Status> : null}
        {testError ? <SettingsV3Status tone="error">{testError}</SettingsV3Status> : null}
      </SettingsV3Band>
    </>
  );
}

export function NotificationsSection() {
  const settings = useSettings();
  const data = settings.data;
  const { draft, patch, clear } = useSettingsV3SectionDraft<NotificationsDraft>(
    'notifications',
    (current) => normalizeNotificationsDraft(current, data),
  );
  const { openGroups, toggleGroup } = useSettingsV3();
  const viberTest = useSettingsV3ViberTest();
  const [testNotice, setTestNotice] = useState<string | null>(null);
  const [testError, setTestError] = useState<string | null>(null);

  const saveState = usePatchSettingsSave({
    section: 'notifications',
    settingsData: data,
    draft,
    clear,
    buildPatch: buildNotificationsPatch,
    errorFallback: 'Не удалось сохранить настройки оповещений',
  });

  if (settings.isPending) return <SettingsV3Loading label="Загружаю настройки…" />;
  if (settings.isError || !data) {
    return (
      <SettingsV3Error
        message={toRussianError(settings.error, 'Не удалось загрузить настройки оповещений')}
        onRetry={() => void settings.refetch()}
      />
    );
  }

  const values: NotificationsFormValues = {
    notifyBotStopped: draft.notifyBotStopped ?? data.notifyBotStopped,
    notifyPositionsClosed: draft.notifyPositionsClosed ?? data.notifyPositionsClosed,
    notifyTradesClosed: draft.notifyTradesClosed ?? data.notifyTradesClosed,
    notificationsPollSeconds:
      draft.notificationsPollSeconds ?? String(data.notificationsPollSeconds),
    viberNotificationsEnabled: draft.viberNotificationsEnabled ?? data.viberNotificationsEnabled,
    viberTradeClosedEnabled: draft.viberTradeClosedEnabled ?? data.viberTradeClosedEnabled,
    viberBotStoppedEnabled: draft.viberBotStoppedEnabled ?? data.viberBotStoppedEnabled,
    viberCapitalChangeEnabled: draft.viberCapitalChangeEnabled ?? data.viberCapitalChangeEnabled,
    viberFrequency: draft.viberFrequency ?? data.viberFrequency,
    viberDigestTime: draft.viberDigestTime ?? data.viberDigestTime,
  };

  async function sendTest(): Promise<void> {
    setTestNotice(null);
    setTestError(null);
    try {
      await viberTest.mutateAsync();
      setTestNotice('Тестовое сообщение поставлено в очередь.');
    } catch (err) {
      setTestError(toRussianError(err, 'Не удалось поставить тест в очередь'));
    }
  }

  return (
    <NotificationsSectionView
      values={values}
      onChange={(next) => {
        saveState.markEdited();
        patch(next);
      }}
      onSendTest={() => void sendTest()}
      testPending={viberTest.isPending}
      testNotice={testNotice}
      testError={testError}
      openGroups={openGroups}
      onToggleGroup={toggleGroup}
    />
  );
}
