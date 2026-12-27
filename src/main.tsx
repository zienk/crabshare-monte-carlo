import './styles.css';
import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { say } from './shell/message';
import { browserStorage, isSaveUnreadable } from './state/persist';

const GALLERY = '#/mau';

if (isSaveUnreadable(browserStorage())) {
  say({ kind: 'info', text: 'Không đọc được các số đã nhập lần trước, nên mọi số đang ở mức mặc định.' });
}

let app: ReactNode = <App />;
if (import.meta.env.DEV) {
  // The gallery replaces the whole app, so going to it or leaving it starts the page again.
  window.addEventListener('hashchange', ({ oldURL, newURL }) => {
    if ([oldURL, newURL].some((url) => url.endsWith(GALLERY))) location.reload();
  });
  if (location.hash === GALLERY) {
    const { Gallery } = await import('./dev/Gallery');
    app = <Gallery />;
  }
}

createRoot(document.getElementById('root')!).render(<StrictMode>{app}</StrictMode>);
