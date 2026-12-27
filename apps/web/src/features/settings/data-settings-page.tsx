import { Link } from '@tanstack/react-router';
import { SetRow, SignalNote } from './signal-settings-ui';

export function DataSettingsPage() {
  return (
    <>
      <h2>Данные</h2>
      <p>Счета, справочники и импорт истории.</p>
      <SetRow noBorder title="Справочники" desc="Счета, категории и импорт истории из Notion.">
        <Link to="/settings/accounts" className="fa-btn sm">
          Счета
        </Link>
        <Link to="/import" className="fa-btn sm">
          Импорт Notion
        </Link>
        <Link to="/settings/export" className="fa-btn sm">
          Экспорт CSV/JSON
        </Link>
      </SetRow>
      <SetRow
        title="Экспорт"
        desc="Выгрузки транзакций, позиций и сделок перенесены в отдельный раздел «Экспорт»: CSV для таблиц и JSON для полного набора полей."
      >
        <Link to="/settings/export" className="fa-btn sm">
          Открыть экспорт
        </Link>
      </SetRow>
      <div style={{ marginTop: 8 }}>
        <SignalNote>
          Импорт выполняется в отдельном разделе с предпросмотром и откатом. Экспорт доступен в CSV
          и JSON.
        </SignalNote>
      </div>
    </>
  );
}
