import { useState } from 'react';
import { DataQualityPage } from './data-quality-page';
import { SystemStatusPage } from './system-status-page';

type DiagnosticsTab = 'system' | 'quality';

export function DiagnosticsSettingsPage() {
  const [tab, setTab] = useState<DiagnosticsTab>('system');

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
      {tab === 'system' ? <SystemStatusPage signalEmbedded /> : <DataQualityPage signalEmbedded />}
    </>
  );
}
