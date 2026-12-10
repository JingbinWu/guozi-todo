import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/app.css';
import { QuickAddWindow } from './features/QuickAddWindow';
import { ErrorBoundary } from './components/ErrorBoundary';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <QuickAddWindow />
    </ErrorBoundary>
  </StrictMode>,
);
