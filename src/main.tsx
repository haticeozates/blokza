/**
 * Application entry point for Blokza.
 *
 * Loads self-hosted `@fontsource/outfit` weights (400, 600, 800) prior to
 * global design tokens (`./index.css`) and mounts `<App />` inside a root
 * `<ErrorBoundary>` for graceful runtime recovery.
 */
import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/outfit/400.css';
import '@fontsource/outfit/600.css';
import '@fontsource/outfit/800.css';
import './index.css';
import App from './App.tsx';
import { Capacitor } from '@capacitor/core';
import { ErrorBoundary } from './components/ErrorBoundary';

const rootElement = document.getElementById('root');

if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <ErrorBoundary reloadOnRetry>
        <App />
      </ErrorBoundary>
    </React.StrictMode>,
  );
}

if (
  import.meta.env.PROD &&
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  window.location.protocol !== 'capacitor:' &&
  !Capacitor.isNativePlatform()
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Offline caching is a progressive enhancement; ignore registration failures.
    });
  });
}
