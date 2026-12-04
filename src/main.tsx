import './data/destinationJsonLoader';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

// Tier 1 Google Maps Platform Demo Key quota & auth monitoring
(window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  origConsoleError.apply(console, args);
  const msg = args.map((a) => String(a)).join(' ');
  if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
};

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const canonicalHref = `${window.location.origin}${window.location.pathname}`;
  const canonicalEl = document.querySelector('link[rel="canonical"]');
  if (canonicalEl) {
    canonicalEl.setAttribute('href', canonicalHref);
  }
  const ogUrlEl = document.querySelector('meta[property="og:url"]');
  if (ogUrlEl) {
    ogUrlEl.setAttribute('content', canonicalHref);
  }
  const absoluteLogoUrl = `${window.location.origin}/naviaglobal-logo.svg`;
  const ogImageEl = document.querySelector('meta[property="og:image"]');
  if (ogImageEl) {
    ogImageEl.setAttribute('content', absoluteLogoUrl);
  }
  const twitterImageEl = document.querySelector('meta[name="twitter:image"]');
  if (twitterImageEl) {
    twitterImageEl.setAttribute('content', absoluteLogoUrl);
  }
  const jsonLdEl = document.getElementById('naviaglobal-jsonld');
  if (jsonLdEl?.textContent) {
    try {
      const parsed = JSON.parse(jsonLdEl.textContent) as {
        '@graph'?: Array<Record<string, unknown>>;
      };
      if (Array.isArray(parsed['@graph'])) {
        parsed['@graph'] = parsed['@graph'].map((entry) => ({
          ...entry,
          url: canonicalHref,
        }));
        jsonLdEl.textContent = JSON.stringify(parsed);
      }
    } catch {
      // Ignore JSON-LD parse error
    }
  }
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    if (import.meta.env.PROD) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Ignore service worker registration errors in restricted preview iframes
      });
    } else {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((reg) => reg.unregister())))
        .catch(() => {
          // Ignore cleanup errors
        });
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);

