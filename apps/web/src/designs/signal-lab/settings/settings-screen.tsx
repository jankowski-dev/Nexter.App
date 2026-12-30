import { useConfirm } from '@/lib/confirm';
import { useBlocker, useNavigate, useSearch, Navigate } from '@tanstack/react-router';
import { useCallback, useEffect, useRef } from 'react';
import type { DesignScreenProps } from '../../contract';
import { SettingsV3Provider, useSettingsV3 } from './settings-context';
import {
  findSettingsV3Section,
  groupBelongsToSection,
  resolveSettingsV3Section,
  SETTINGS_V3_SECTIONS,
  settingsV3LegacyRedirect,
  shouldBlockSettingsV3Navigation,
  type SettingsV3GroupId,
  type SettingsV3SectionId,
} from './settings-model';
import { SettingsV3Header } from './settings-ui';
import { SECTION_COMPONENTS } from './sections';

function SettingsV3Workspace({ sectionId }: { sectionId: SettingsV3SectionId }) {
  const section = findSettingsV3Section(sectionId);
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as { group?: string };
  const confirm = useConfirm();
  const { openGroups, setAllGroupsOpen, resetOpenGroups, hasDrafts, getSaveAction } =
    useSettingsV3();

  const rawGroup = typeof search.group === 'string' ? search.group : undefined;
  const validGroup =
    rawGroup && groupBelongsToSection(rawGroup, section.id)
      ? (rawGroup as SettingsV3GroupId)
      : undefined;

  useEffect(() => {
    resetOpenGroups(validGroup ? [validGroup] : []);
  }, [section.id, validGroup, resetOpenGroups]);

  const allCollapsed = section.groups.every((group) => !openGroups.has(group.id));
  const handleToggleAll = () => {
    setAllGroupsOpen(
      section.groups.map((group) => group.id),
      allCollapsed,
    );
  };
  const handleNavigate = (nextSection: SettingsV3SectionId) => {
    const target = findSettingsV3Section(nextSection);
    void navigate({ to: target.path });
  };

  const shouldBlockFn = useCallback(
    ({ current, next }: { current: { pathname: string }; next: { pathname: string } }) =>
      shouldBlockSettingsV3Navigation({
        hasDrafts,
        currentPathname: current.pathname,
        nextPathname: next.pathname,
      }),
    [hasDrafts],
  );

  const blocker = useBlocker({
    withResolver: true,
    shouldBlockFn,
    enableBeforeUnload: hasDrafts,
  });

  const promptedRef = useRef(false);
  useEffect(() => {
    if (blocker.status !== 'blocked') {
      promptedRef.current = false;
      return;
    }
    if (promptedRef.current) return;
    promptedRef.current = true;
    void confirm({
      title: 'Уйти без сохранения?',
      description: 'В настройках есть несохранённые изменения. При переходе они будут потеряны.',
      confirmLabel: 'Уйти без сохранения',
      cancelLabel: 'Остаться',
      variant: 'danger',
    }).then((leave) => {
      if (leave) blocker.proceed();
      else blocker.reset();
    });
  }, [blocker, confirm]);

  const SectionComponent = SECTION_COMPONENTS[section.id];
  const saveAction = getSaveAction(section.id);

  return (
    <div className="sl-v3-page">
      <SettingsV3Header
        title={section.label}
        sections={SETTINGS_V3_SECTIONS}
        activeSection={section.id}
        allCollapsed={allCollapsed}
        onToggleAll={handleToggleAll}
        onNavigate={handleNavigate}
        saveAction={saveAction}
      />
      <div className="sl-v3-bands">
        <SectionComponent />
      </div>
    </div>
  );
}

export function SignalLabSettingsScreen({ screenId }: DesignScreenProps) {
  const sectionId = resolveSettingsV3Section(screenId);
  if (!sectionId) return null;
  return (
    <SettingsV3Provider>
      <SettingsV3Workspace sectionId={sectionId} />
    </SettingsV3Provider>
  );
}

export function SignalLabSettingsLegacyRedirect({ screenId }: DesignScreenProps) {
  const target = settingsV3LegacyRedirect(screenId);
  if (!target) return null;
  return (
    <Navigate to={target.to} search={target.group ? { group: target.group } : undefined} replace />
  );
}
