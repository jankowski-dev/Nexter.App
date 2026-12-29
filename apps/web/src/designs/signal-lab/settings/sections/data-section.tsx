import { Button } from '@/components/ui/button';
import { toRussianError } from '@/lib/error-messages';
import {
  useSettingsV3Export,
  type SettingsV3ExportDataset,
  type SettingsV3ExportFormat,
} from '@/features/settings/settings-v3-data';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useSettingsV3 } from '../settings-context';
import type { SettingsV3GroupId, SettingsV3IconName } from '../settings-model';
import { SettingsV3Icon } from '../settings-icons';
import { SettingsV3Band, SettingsV3Status } from '../settings-ui';
import { groupOf } from './section-helpers';

const DATASETS: ReadonlyArray<{
  dataset: SettingsV3ExportDataset;
  title: string;
  desc: string;
  icon: SettingsV3IconName;
}> = [
  {
    dataset: 'transactions',
    title: 'Транзакции',
    desc: 'Все покупки, продажи, переводы и корректировки.',
    icon: 'copy',
  },
  {
    dataset: 'positions',
    title: 'Позиции',
    desc: 'Открытые лоты и остатки по активам.',
    icon: 'layers',
  },
  {
    dataset: 'trade-groups',
    title: 'Сделки',
    desc: 'Группы сделок с реализованным и нереализованным PL.',
    icon: 'trading',
  },
];

export interface DataSectionViewProps {
  onExport: (dataset: SettingsV3ExportDataset, format: SettingsV3ExportFormat) => void;
  exportPending: boolean;
  exportNotice: string | null;
  exportError: string | null;
  onOpenImport: () => void;
  openGroups: ReadonlySet<SettingsV3GroupId>;
  onToggleGroup: (groupId: SettingsV3GroupId) => void;
}

export function DataSectionView({
  onExport,
  exportPending,
  exportNotice,
  exportError,
  onOpenImport,
  openGroups,
  onToggleGroup,
}: DataSectionViewProps) {
  const exportGroup = groupOf('data', 'export');
  const importGroup = groupOf('data', 'import');

  return (
    <>
      <SettingsV3Band
        group={exportGroup}
        open={openGroups.has('export')}
        onToggle={() => onToggleGroup('export')}
      >
        <div className="sl-v3-export">
          {DATASETS.map((item) => (
            <div className="sl-v3-export-item" key={item.dataset}>
              <div className="sl-v3-export-head">
                <span className="sl-v3-export-ico">
                  <SettingsV3Icon name={item.icon} size={14} />
                </span>
                <b>{item.title}</b>
              </div>
              <p>{item.desc}</p>
              <div className="sl-v3-export-btns">
                <Button
                  variant="secondary"
                  aria-label={`Скачать ${item.title} в CSV`}
                  disabled={exportPending}
                  onClick={() => onExport(item.dataset, 'csv')}
                >
                  CSV
                </Button>
                <Button
                  variant="secondary"
                  aria-label={`Скачать ${item.title} в JSON`}
                  disabled={exportPending}
                  onClick={() => onExport(item.dataset, 'json')}
                >
                  JSON
                </Button>
              </div>
            </div>
          ))}
        </div>
        {exportNotice ? <SettingsV3Status tone="success">{exportNotice}</SettingsV3Status> : null}
        {exportError ? <SettingsV3Status tone="error">{exportError}</SettingsV3Status> : null}
      </SettingsV3Band>

      <SettingsV3Band
        group={importGroup}
        open={openGroups.has('import')}
        onToggle={() => onToggleGroup('import')}
      >
        <div className="sl-v3-actions">
          <Button variant="secondary" onClick={onOpenImport}>
            <SettingsV3Icon name="upload" size={14} />
            Открыть импорт из Notion
          </Button>
          <span className="sl-v3-note">Предпросмотр и откат — перед записью в базу.</span>
        </div>
      </SettingsV3Band>
    </>
  );
}

export function DataSection() {
  const exportMutation = useSettingsV3Export();
  const navigate = useNavigate();
  const { openGroups, toggleGroup } = useSettingsV3();
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function runExport(
    dataset: SettingsV3ExportDataset,
    format: SettingsV3ExportFormat,
  ): Promise<void> {
    setNotice(null);
    setError(null);
    try {
      await exportMutation.mutateAsync({ dataset, format });
      setNotice(`Экспорт ${dataset}.${format} скачан.`);
    } catch (err) {
      setError(toRussianError(err, 'Не удалось скачать экспорт'));
    }
  }

  return (
    <DataSectionView
      onExport={(dataset, format) => void runExport(dataset, format)}
      exportPending={exportMutation.isPending}
      exportNotice={notice}
      exportError={error}
      onOpenImport={() => void navigate({ to: '/import' })}
      openGroups={openGroups}
      onToggleGroup={toggleGroup}
    />
  );
}
