import { SettingsV3Loading } from '../settings-ui';
import type { SettingsV3SectionId } from '../settings-model';
import type { ComponentType } from 'react';

function SectionPlaceholder() {
  return <SettingsV3Loading label="Загружаю…" />;
}

export const SECTION_COMPONENTS: Record<SettingsV3SectionId, ComponentType> = {
  general: SectionPlaceholder,
  interface: SectionPlaceholder,
  tasks: SectionPlaceholder,
  notes: SectionPlaceholder,
  trading: SectionPlaceholder,
  finance: SectionPlaceholder,
  notifications: SectionPlaceholder,
  ai: SectionPlaceholder,
  data: SectionPlaceholder,
  access: SectionPlaceholder,
};
