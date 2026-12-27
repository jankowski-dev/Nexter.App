import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { router } from './app/router';
import { preloadActiveDesign } from './designs/bootstrap';
import { DesignsProvider } from './designs/provider';
import { queryClient } from './lib/query-client';
import {
  applyAccentColors,
  applySignalPreferences,
  readAccentColors,
  readSignalPreferences,
} from './lib/ui-preferences';
import './styles.css';
import './signal-shared.css';
import './features/sandbox/sandbox-v2.css';
import './signal.css';
import './signal-mock.css';
import './signal-mock-overrides.css';
import './signal-preferences.css';

async function start(): Promise<void> {
  const initial = await preloadActiveDesign();
  applyAccentColors(readAccentColors());
  if (initial.id === 'signal') applySignalPreferences(readSignalPreferences());

  const rootElement = document.getElementById('root');
  if (!rootElement) {
    throw new Error('Root element not found');
  }

  createRoot(rootElement).render(
    <StrictMode>
      <DesignsProvider initial={initial}>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </DesignsProvider>
    </StrictMode>,
  );
}

void start().catch((error: unknown) => {
  console.error('[app] Failed to bootstrap Nexter', error);
  const rootElement = document.getElementById('root');
  if (rootElement) {
    rootElement.textContent = 'Не удалось загрузить приложение. Обновите страницу.';
  }
});
