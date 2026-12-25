import { TabGroup } from '@/components/ui/list-toolbar';
import { PageHeader } from '@/components/ui/page-header';
import { useSignalDesign } from '@/lib/design';
import { useState } from 'react';
import { DataQualityPage } from './data-quality-page';
import { SystemStatusPage } from './system-status-page';

type DiagnosticsTab = 'system' | 'quality';

export function DiagnosticsSettingsPage() {
  const signal = useSignalDesign();
  const [tab, setTab] = useState<DiagnosticsTab>('system');

  if (signal) {
    return (
      <>
        <h2>Диагностика</h2>
        <p>Состояние источников, роботов, свапов и качество данных. Только чтение.</p>
        <div
          className="fa-tabs"
          role="tablist"
          aria-label="Раздел диагностики"
          style={{ marginBottom: 12 }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'system'}
            className={`fa-tab${tab === 'system' ? ' active' : ''}`}
            onClick={() => setTab('system')}
          >
            Система
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'quality'}
            className={`fa-tab${tab === 'quality' ? ' active' : ''}`}
            onClick={() => setTab('quality')}
          >
            Качество данных
          </button>
        </div>
        {tab === 'system' ? (
          <SystemStatusPage signalEmbedded />
        ) : (
          <DataQualityPage signalEmbedded />
        )}
      </>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Диагностика"
        subtitle="Состояние источников, роботов, свапов и качество данных. Только чтение."
      />
      <TabGroup
        value={tab}
        onChange={setTab}
        ariaLabel="Раздел диагностики"
        options={[
          { value: 'system', label: 'Система' },
          { value: 'quality', label: 'Качество данных' },
        ]}
      />
      {tab === 'system' ? <SystemStatusPage /> : <DataQualityPage />}
    </div>
  );
}
