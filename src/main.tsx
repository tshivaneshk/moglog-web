import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './styles/ios.css';

// Purge any legacy opaque/broken service worker poster caches from mobile clients
if (typeof window !== 'undefined' && 'caches' in window) {
  caches.delete('tmdb-posters-cache').catch(() => {});
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
