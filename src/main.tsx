import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { EffectsShowcasePreview } from './components/preview/EffectsShowcasePreview';
import { AppErrorBoundary } from './components/safety/AppErrorBoundary';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      // Ignore registration failures on unsupported contexts
    });
  });
}

const isFxPreview =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('preview') === 'fx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      {isFxPreview ? <EffectsShowcasePreview /> : <App />}
    </AppErrorBoundary>
  </StrictMode>
);
