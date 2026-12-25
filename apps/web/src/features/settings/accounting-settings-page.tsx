import { Link } from '@tanstack/react-router';
import { useSignalDesign } from '@/lib/design';
import { SettingsCard, SettingsPageShell } from './settings-form';
import { SetRow, SignalNote } from './signal-settings-ui';

export function AccountingSettingsPage() {
  const signal = useSignalDesign();

  if (signal) {
    return (
      <>
        <h2>Учёт и отчёты</h2>
        <SetRow noBorder title="Базовая валюта" desc="Отчёты, PL и экспорт считаются в USD">
          <span className="fa-badge info">USD</span>
        </SetRow>
        <SetRow title="Метод списания" desc="Налоговый метод учёта — списание по первым покупкам">
          <span className="fa-badge neutral">FIFO</span>
        </SetRow>
        <SetRow
          title="Статистика"
          desc="Всегда открывается за всё время; период можно сменить на самой странице."
        >
          <span className="fa-badge neutral">Всё время</span>
        </SetRow>
        <SetRow title="Часовой пояс и газ" desc="Настраиваются в «Общих настройках».">
          <Link to="/settings/general" className="fa-btn sm">
            Общие настройки
          </Link>
          <Link to="/settings/export" className="fa-btn sm">
            Экспорт
          </Link>
        </SetRow>
        <div style={{ marginTop: 8 }}>
          <SignalNote>
            Базовая валюта и метод списания не редактируются: отчёты, PL и экспорт считаются в USD
            по FIFO. Часовой пояс и включение газа в стоимость покупки настраиваются в «Общих
            настройках».
          </SignalNote>
        </div>
      </>
    );
  }

  return (
    <SettingsPageShell
      title="Учёт и отчёты"
      description="Фиксированные правила учёта и ссылки на общие настройки."
    >
      <SettingsCard title="Правила учёта">
        <p className="text-sm text-zinc-600">
          Базовая валюта — USD, налоговый метод — FIFO. Статистика всегда открывается за всё время;
          период можно сменить на самой странице. Часовой пояс и включение газа в стоимость
          настраиваются в «Общих настройках».
        </p>
        <div className="flex flex-wrap gap-2">
          <Link
            className="inline-flex h-9 items-center rounded-lg border border-zinc-200 px-3 text-sm text-emerald-800 hover:border-emerald-300"
            to="/settings/general"
          >
            Общие настройки
          </Link>
          <Link
            className="inline-flex h-9 items-center rounded-lg border border-zinc-200 px-3 text-sm text-emerald-800 hover:border-emerald-300"
            to="/settings/export"
          >
            Экспорт
          </Link>
        </div>
      </SettingsCard>
    </SettingsPageShell>
  );
}
