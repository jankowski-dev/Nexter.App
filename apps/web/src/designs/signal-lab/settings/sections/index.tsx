import type { ComponentType } from 'react';
import type { SettingsV3SectionId } from '../settings-model';
import { SettingsV3Loading } from '../settings-ui';
import { GeneralSection } from './general-section';
import { InterfaceSection } from './interface-section';
import { NotesSection } from './notes-section';
import { TasksSection } from './tasks-section';

function SectionPlaceholder() {
  return <SettingsV3Loading label="Загружаю…" />;
}

export const SECTION_COMPONENTS: Record<SettingsV3SectionId, ComponentType> = {
  general: GeneralSection,
  interface: InterfaceSection,
  tasks: TasksSection,
  notes: NotesSection,
  trading: SectionPlaceholder,
  finance: SectionPlaceholder,
  notifications: SectionPlaceholder,
  ai: SectionPlaceholder,
  data: SectionPlaceholder,
  access: SectionPlaceholder,
};
