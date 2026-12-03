import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, LoadingRows } from '@/components/ui/states';
import { PageHeader } from '@/components/ui/page-header';
import { TabGroup } from '@/components/ui/list-toolbar';
import { toRussianError } from '@/lib/error-messages';
import { SandboxReplayTab } from './sandbox-replay-tab';
import { SandboxStrategiesTab } from './sandbox-strategies-tab';
import { useSandboxStatus } from './sandbox-hooks';
import {
  sandboxHashForTab,
  sandboxTabFromHash,
  sandboxTabs,
  type SandboxTab,
} from './sandbox-tabs';
import { useEffect, useState } from 'react';

export function SandboxPage({ embedded = false }: { embedded?: boolean }) {
  const status = useSandboxStatus();
  const enabled = status.data?.enabled === true;
  const [tab, setTab] = useState<SandboxTab>(() =>
    sandboxTabFromHash(typeof window === 'undefined' ? undefined : window.location.hash),
  );

  useEffect(() => {
    function onHashChange(): void {
      setTab(sandboxTabFromHash(window.location.hash));
    }
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  function changeTab(next: SandboxTab): void {
    setTab(next);
    window.history.replaceState(null, '', sandboxHashForTab(next));
  }

  const modeBadge = <Badge tone="info">historical-paper · виртуальные деньги</Badge>;
  const header = embedded ? null : (
    <PageHeader
      title="Песочница"
      subtitle="Один пресет стратегии — один исторический paper-прогон. Виртуальные деньги, без кошелька, подписи и реальных ордеров."
      actions={modeBadge}
    />
  );

  if (status.isPending) {
    return (
      <div className="space-y-6">
        {header}
        <LoadingRows rows={4} />
      </div>
    );
  }

  if (status.isError) {
    return (
      <div className="space-y-6">
        {header}
        <ErrorState
          message={toRussianError(status.error, 'Не удалось проверить доступность песочницы')}
          onRetry={() => void status.refetch()}
        />
      </div>
    );
  }

  if (!enabled) {
    return (
      <div className="space-y-6">
        {header}
        <EmptyState
          title="Песочница выключена"
          description="Функция отключена на сервере (SANDBOX_ENABLED=false). Пресеты и прогоны не удаляются: включите флаг, чтобы вернуться."
        />
        <div>
          <Button variant="secondary" onClick={() => void status.refetch()}>
            Проверить снова
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TabGroup
          value={tab}
          options={sandboxTabs.map((item) => ({ value: item.value, label: item.label }))}
          onChange={changeTab}
          ariaLabel="Разделы песочницы"
        />
        {embedded ? modeBadge : null}
      </div>
      {tab === 'strategies' ? <SandboxStrategiesTab /> : null}
      {tab === 'replay' ? <SandboxReplayTab /> : null}
    </div>
  );
}
