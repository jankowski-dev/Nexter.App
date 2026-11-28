import { Link } from '@tanstack/react-router';
import { SettingsCard, SettingsPageShell } from './settings-form';

export function AccountingSettingsPage() {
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
