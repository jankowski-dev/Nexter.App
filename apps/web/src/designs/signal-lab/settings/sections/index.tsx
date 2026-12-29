import type { ComponentType } from 'react';
import type { SettingsV3SectionId } from '../settings-model';
import { AccessSection } from './access-section';
import { AiSection } from './ai-section';
import { DataSection } from './data-section';
import { FinanceSection } from './finance-section';
import { GeneralSection } from './general-section';
import { InterfaceSection } from './interface-section';
import { NotesSection } from './notes-section';
import { NotificationsSection } from './notifications-section';
import { TasksSection } from './tasks-section';
import { TradingSection } from './trading-section';

export const SECTION_COMPONENTS: Record<SettingsV3SectionId, ComponentType> = {
  general: GeneralSection,
  interface: InterfaceSection,
  tasks: TasksSection,
  notes: NotesSection,
  trading: TradingSection,
  finance: FinanceSection,
  notifications: NotificationsSection,
  ai: AiSection,
  data: DataSection,
  access: AccessSection,
};
