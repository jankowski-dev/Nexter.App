import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { toRussianError } from '@/lib/error-messages';
import { useAutoDismissNotice } from '@/lib/use-auto-dismiss-notice';
import { useSignalDesign } from '@/lib/design';
import { useMemo, useState, type ReactNode } from 'react';
import type { BotStrategyTemplate, SandboxPreset, SandboxReplayDetail } from '@nexter/contracts';
import { TradingSectionLayout } from '../trading/trading-section-layout';
import { SignalIcon, SignalPageFrame } from '../trading/signal-trading-ui';
import {
  useSandboxPresets,
  useSandboxStatus,
  useSandboxStrategies,
  useSandboxTokens,
} from './sandbox-hooks';
import { sandboxReplayFormDefaults, type SandboxReplayFormValues } from './sandbox-replay-form';
import { SandboxV2Journal } from './sandbox-v2-journal';
import { SandboxV2Library } from './sandbox-v2-presets';
import { SandboxV2Report } from './sandbox-v2-report';
import { SandboxV2Tokens } from './sandbox-v2-tokens';
import { SandboxV2Wizard } from './sandbox-v2-wizard';
import {
  sandboxV2PresetValues,
  sandboxV2RepeatPreset,
  sandboxV2RepeatValues,
  type SandboxV2PresetLink,
} from './sandbox-v2-helpers';
import { SandboxV2Notice } from './sandbox-v2-ui';

type SandboxV2Screen = 'journal' | 'wizard' | 'report' | 'tokens' | 'library';

const EMPTY_TEMPLATES: BotStrategyTemplate[] = [];

export function SandboxV2Page({ sectionTabs }: { sectionTabs?: ReactNode }) {
  const status = useSandboxStatus();
  const enabled = status.data?.enabled === true;
  const tokensQuery = useSandboxTokens(enabled);
  const strategies = useSandboxStrategies();
  const presets = useSandboxPresets({ includeArchived: true });

  const [screen, setScreen] = useState<SandboxV2Screen>('journal');
  const [selectedReplayId, setSelectedReplayId] = useState<string | null>(null);
  const [tokensReturn, setTokensReturn] = useState<'journal' | 'wizard'>('journal');
  const [wizardValues, setWizardValues] = useState<SandboxReplayFormValues>(() =>
    sandboxReplayFormDefaults(),
  );
  const [wizardStep, setWizardStep] = useState(1);
  const [wizardPreset, setWizardPreset] = useState<SandboxV2PresetLink | null>(null);
  const [flashNotice, setFlashNotice] = useState<string | null>(null);
  const signal = useSignalDesign();

  useAutoDismissNotice(flashNotice, () => setFlashNotice(null), 8000);

  const templates = strategies.data?.data ?? EMPTY_TEMPLATES;
  const symbolByKey = useMemo(
    () => new Map((tokensQuery.data?.tokens ?? []).map((token) => [token.tokenKey, token.symbol])),
    [tokensQuery.data],
  );

  const modeBadge = <Badge tone="info">historical-paper · виртуальные деньги</Badge>;
  const signalTitle: Record<SandboxV2Screen, string> = {
    journal: 'Песочница',
    library: 'Стратегии и пресеты',
    wizard: 'Новый прогон',
    tokens: 'Токены и покрытие',
    report: 'Прогон',
  };
  const sandboxSubTabs = (
    <nav className="fa-tabs" aria-label="Подразделы">
      <button
        type="button"
        className={`fa-tab${screen === 'journal' ? ' active' : ''}`}
        onClick={() => setScreen('journal')}
      >
        Журнал прогонов
      </button>
      <button
        type="button"
        className={`fa-tab${screen === 'library' ? ' active' : ''}`}
        onClick={() => setScreen('library')}
      >
        Стратегии и пресеты
        <span className="cnt">{presets.data?.presets.length ?? 0}</span>
      </button>
      <button
        type="button"
        className={`fa-tab${screen === 'wizard' ? ' active' : ''}`}
        onClick={openNewWizard}
      >
        Новый прогон
      </button>
      <button
        type="button"
        className={`fa-tab${screen === 'tokens' ? ' active' : ''}`}
        onClick={() => openTokens('journal')}
      >
        Токены и покрытие
        <span className="cnt">{tokensQuery.data?.tokens.length ?? 0}</span>
      </button>
    </nav>
  );
  const signalActions =
    screen === 'journal' ? (
      <>
        <button type="button" className="fa-btn" onClick={() => setScreen('library')}>
          <SignalIcon name="grid" size={14} /> Пресеты
        </button>
        <button type="button" className="fa-btn" onClick={() => openTokens('journal')}>
          <SignalIcon name="chart" size={14} /> Покрытие
        </button>
        <button type="button" className="fa-btn primary" onClick={openNewWizard}>
          <SignalIcon name="plus" size={14} /> Новый прогон
        </button>
      </>
    ) : screen === 'library' ? (
      <button type="button" className="fa-btn" onClick={() => setScreen('journal')}>
        Журнал прогонов
      </button>
    ) : screen === 'wizard' || screen === 'tokens' ? (
      <button type="button" className="fa-btn" onClick={() => setScreen('journal')}>
        Журнал прогонов
      </button>
    ) : null;
  const frame = (content: ReactNode) => {
    if (signal) {
      return (
        <SignalPageFrame
          active="sandbox"
          title={signalTitle[screen]}
          actions={signalActions ?? undefined}
          tabs={sandboxSubTabs}
        >
          {content}
        </SignalPageFrame>
      );
    }
    return (
      <TradingSectionLayout
        pageTitle="Песочница"
        sectionTabs={sectionTabs}
        headerActions={modeBadge}
      >
        <div className="sandbox-v2-page">{content}</div>
      </TradingSectionLayout>
    );
  };

  if (status.isPending) {
    return frame(<LoadingRows rows={4} />);
  }

  if (status.isError) {
    return frame(
      <ErrorState
        message={toRussianError(status.error, 'Не удалось проверить доступность песочницы')}
        onRetry={() => void status.refetch()}
      />,
    );
  }

  if (!enabled) {
    return frame(
      <Card className="sandbox-v2-disabled">
        <CardTitle>Песочница выключена</CardTitle>
        <CardDescription>
          Функция отключена на сервере (SANDBOX_ENABLED=false). Пресеты и прогоны не удаляются:
          включите флаг, чтобы вернуться.
        </CardDescription>
        <Button className="mt-4" variant="secondary" onClick={() => void status.refetch()}>
          Проверить снова
        </Button>
      </Card>,
    );
  }

  function openTokens(returnTo: 'journal' | 'wizard'): void {
    setTokensReturn(returnTo);
    setScreen('tokens');
  }

  function openNewWizard(): void {
    setWizardValues(sandboxReplayFormDefaults());
    setWizardStep(1);
    setWizardPreset(null);
    setFlashNotice(null);
    setScreen('wizard');
  }

  function runPreset(preset: SandboxPreset, template: BotStrategyTemplate): void {
    setWizardValues({
      ...sandboxReplayFormDefaults(),
      ...sandboxV2PresetValues(preset, template),
    });
    setWizardPreset({ id: preset.id, name: preset.name });
    setWizardStep(1);
    setFlashNotice(null);
    setScreen('wizard');
  }

  function repeatReplay(detail: SandboxReplayDetail): void {
    setWizardValues(sandboxV2RepeatValues(detail, templates));
    setWizardPreset(sandboxV2RepeatPreset(detail, presets.data?.presets ?? []));
    setWizardStep(1);
    setFlashNotice(null);
    setScreen('wizard');
  }

  function handleCreated(replay: SandboxReplayDetail): void {
    setSelectedReplayId(replay.id);
    setFlashNotice('Прогон поставлен в очередь. Отчёт появится после завершения.');
    setScreen('report');
  }

  function closeReport(): void {
    setFlashNotice(null);
    setScreen('journal');
  }

  const wizardPresetName = wizardPreset
    ? (wizardPreset.name ??
      presets.data?.presets.find((item) => item.id === wizardPreset.id)?.name ??
      null)
    : null;

  let content: ReactNode;
  if (screen === 'wizard') {
    content = (
      <SandboxV2Wizard
        values={wizardValues}
        onChange={(updater) => setWizardValues((current) => updater(current))}
        step={wizardStep}
        onStepChange={setWizardStep}
        presetId={wizardPreset?.id ?? null}
        presetName={wizardPresetName}
        onPresetChange={(preset) =>
          setWizardPreset(preset ? { id: preset.id, name: preset.name } : null)
        }
        onOpenTokens={() => openTokens('wizard')}
        onCancel={() => setScreen('journal')}
        onCreated={handleCreated}
      />
    );
  } else if (screen === 'tokens') {
    content = (
      <SandboxV2Tokens
        onBack={() => setScreen(tokensReturn)}
        fromWizard={tokensReturn === 'wizard'}
      />
    );
  } else if (screen === 'library') {
    content = <SandboxV2Library onBack={() => setScreen('journal')} onRunPreset={runPreset} />;
  } else if (screen === 'report' && selectedReplayId) {
    content = (
      <SandboxV2Report
        replayId={selectedReplayId}
        symbolByKey={symbolByKey}
        onBack={closeReport}
        onRepeat={repeatReplay}
        notice={flashNotice}
        onDismissNotice={() => setFlashNotice(null)}
      />
    );
  } else {
    content = (
      <>
        {flashNotice ? (
          <SandboxV2Notice
            tone="neutral"
            action={
              <Button variant="ghost" onClick={() => setFlashNotice(null)}>
                Скрыть
              </Button>
            }
          >
            {flashNotice}
          </SandboxV2Notice>
        ) : null}
        <SandboxV2Journal
          onNewReplay={openNewWizard}
          onOpenReplay={(replay) => {
            setSelectedReplayId(replay.id);
            setFlashNotice(null);
            setScreen('report');
          }}
          onOpenTokens={() => openTokens('journal')}
          onOpenLibrary={() => setScreen('library')}
        />
      </>
    );
  }

  return frame(content);
}
