import type { ComponentType } from 'react';
import type { SettingsV3SectionId } from '../settings-model';
import { SettingsV3Loading } from '../settings-ui';
import { AiSection } from './ai-section';
import { GeneralSection } from './general-section';
import { InterfaceSection } from './interface-section';
import { NotesSection } from './notes-section';
import { NotificationsSection } from './notifications-section';
import { TasksSection } from './tasks-section';
import { TradingSection } from './trading-section';

function SectionPlaceholder() {
  return <SettingsV3Loading label="Загружаю…" />;
}

export const SECTION_COMPONENTS: Record<SettingsV3SectionId, ComponentType> = {
  general: GeneralSection,
  interface: InterfaceSection,
  tasks: TasksSection,
  notes: NotesSection,
  trading: TradingSection,
  finance: SectionPlaceholder,
  notifications: NotificationsSection,
  ai: AiSection,
  data: SectionPlaceholder,
  access: SectionPlaceholder,
};
