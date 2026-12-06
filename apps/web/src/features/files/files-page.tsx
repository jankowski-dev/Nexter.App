import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Drawer } from '@/components/ui/drawer';
import { FileIcon } from '@/components/ui/icons';
import { useState, type ReactNode } from 'react';
import { WorkspaceToolbar, type WorkspaceView } from '../workspace/workspace-toolbar';

type FileSort = 'updated' | 'created';

export function FilesPage({ search, sectionTabs }: { search: string; sectionTabs: ReactNode }) {
  const [sort, setSort] = useState<FileSort>('updated');
  const [view, setView] = useState<WorkspaceView>('list');
  const [dialogOpen, setDialogOpen] = useState(false);

  return (
    <div className="space-y-4">
      <WorkspaceToolbar
        sectionTabs={sectionTabs}
        sorts={[
          { value: 'updated', label: 'По изменению' },
          { value: 'created', label: 'По созданию' },
        ]}
        sort={sort}
        onSort={setSort}
        view={view}
        onView={setView}
        action={<Button onClick={() => setDialogOpen(true)}>Новый файл</Button>}
      />

      <Card className="financial-files-card">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
            <FileIcon className="h-5 w-5" />
          </span>
          <div>
            <CardTitle>Файлы</CardTitle>
            <CardDescription>
              {search
                ? `По запросу «${search}» файлов нет: хранилище документов ещё не подключено.`
                : 'Здесь будут документы из заметок, отчёты прогонов и телеметрия роботов.'}
            </CardDescription>
          </div>
        </div>
      </Card>

      <Drawer
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title="Новый файл"
        description="Загрузка документов появится вместе с серверным хранилищем."
        size="md"
        footer={
          <Button variant="secondary" onClick={() => setDialogOpen(false)}>
            Понятно
          </Button>
        }
      >
        <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50/70 p-6 text-center">
          <FileIcon className="mx-auto h-8 w-8 text-zinc-400" />
          <p className="mt-3 text-sm font-medium text-zinc-800">
            Хранилище файлов ещё не подключено
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Сохранение документов, шифрование и прогресс загрузки появятся в следующем этапе.
          </p>
        </div>
      </Drawer>
    </div>
  );
}
