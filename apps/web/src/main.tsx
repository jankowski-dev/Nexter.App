import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { router } from './app/router';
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

applyAccentColors(readAccentColors());
applySignalPreferences(readSignalPreferences());

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element not found');
}

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
