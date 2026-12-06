import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PasskeyPage } from './PasskeyPage';

const container = document.getElementById('root');
if (container) {
  createRoot(container).render(
    <StrictMode>
      <PasskeyPage />
    </StrictMode>,
  );
}
