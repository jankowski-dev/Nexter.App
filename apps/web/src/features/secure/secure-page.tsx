import { SectionTabs } from '@/components/section-tabs';
import { VaultPage } from '../vault/vault-page';
import { secureTabs, type SecureTab } from './secure-tabs';

export function SecurePage({ tab }: { tab: SecureTab }) {
  return (
    <div className="space-y-6">
      <SectionTabs
        title="Хранилище"
        ariaLabel="Разделы хранилища"
        value={tab}
        tabs={secureTabs}
        onChange={() => undefined}
      />
      {tab === 'passwords' ? <VaultPage embedded /> : null}
    </div>
  );
}
