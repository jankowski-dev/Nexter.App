import { SectionTabs } from '@/components/section-tabs';
import { useNavigate } from '@tanstack/react-router';
import { NotesPage } from '../notes/notes-page';
import { TasksPage } from '../tasks/tasks-page';
import { workspaceTabs, type WorkspaceTab } from './workspace-tabs';

export function WorkspacePage({ tab }: { tab: WorkspaceTab }) {
  const navigate = useNavigate();

  return (
    <div className="space-y-6">
      <SectionTabs
        title="Рабочее пространство"
        ariaLabel="Разделы рабочего пространства"
        value={tab}
        tabs={workspaceTabs}
        onChange={(next) =>
          void navigate({ to: next === 'tasks' ? '/workspace/tasks' : '/workspace/notes' })
        }
      />
      {tab === 'tasks' ? <TasksPage embedded /> : null}
      {tab === 'notes' ? <NotesPage embedded /> : null}
    </div>
  );
}
