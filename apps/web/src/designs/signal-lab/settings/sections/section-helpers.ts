import { toRussianError } from '@/lib/error-messages';
import type { Settings, UpdateSettingsRequest } from '@nexter/contracts';
import { useCallback, useRef, useState } from 'react';
import { useSettingsV3SaveAction } from '../settings-context';
import {
  findSettingsV3Section,
  type SettingsV3Group,
  type SettingsV3GroupId,
  type SettingsV3SectionId,
} from '../settings-model';
import { useUpdateSettings } from '@/features/settings/use-settings';

export function groupOf(
  sectionId: SettingsV3SectionId,
  groupId: SettingsV3GroupId,
): SettingsV3Group {
  const section = findSettingsV3Section(sectionId);
  const group = section.groups.find((item) => item.id === groupId);
  if (!group) throw new Error(`Unknown settings V3 group "${groupId}" in "${sectionId}"`);
  return group;
}

export interface PatchSettingsSaveState {
  dirty: boolean;
  pending: boolean;
  saved: boolean;
  error: string | null;
  update: ReturnType<typeof useUpdateSettings>;
  save: () => Promise<void>;
  markEdited: () => void;
}

/** Shared draft → PATCH /settings save flow for single-endpoint V3 sections. */
export function usePatchSettingsSave<TDraft>({
  section,
  settingsData,
  draft,
  clear,
  buildPatch,
  errorFallback = 'Не удалось сохранить настройки',
}: {
  section: SettingsV3SectionId;
  settingsData: Settings | undefined;
  draft: TDraft;
  clear: () => void;
  buildPatch: (settings: Settings, draft: TDraft) => UpdateSettingsRequest | null;
  errorFallback?: string;
}): PatchSettingsSaveState {
  const update = useUpdateSettings();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const savingRef = useRef(false);

  const payload = settingsData ? buildPatch(settingsData, draft) : null;
  const dirty = payload !== null;
  const pending = update.isPending;

  const markEdited = useCallback(() => {
    setSaved(false);
    setError(null);
  }, []);

  const save = useCallback(async () => {
    if (!settingsData || savingRef.current) return;
    const current = buildPatch(settingsData, draft);
    if (!current) return;
    savingRef.current = true;
    setError(null);
    try {
      await update.mutateAsync(current);
      clear();
      setSaved(true);
    } catch (err) {
      setSaved(false);
      setError(toRussianError(err, errorFallback));
    } finally {
      savingRef.current = false;
    }
  }, [buildPatch, clear, draft, errorFallback, settingsData, update]);

  useSettingsV3SaveAction(section, { dirty, pending, saved, error, onSave: save });

  return { dirty, pending, saved, error, update, save, markEdited };
}
