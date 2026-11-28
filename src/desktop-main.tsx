import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/app.css';
import { DesktopTiles } from './features/DesktopTiles';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DesktopTiles />
  </StrictMode>,
);
