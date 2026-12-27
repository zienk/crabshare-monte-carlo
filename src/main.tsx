import './styles.css';
import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

let app: ReactNode = 'CrabShare Monte Carlo';
if (import.meta.env.DEV && location.hash === '#/mau') {
  const { Gallery } = await import('./dev/Gallery');
  app = <Gallery />;
}

createRoot(document.getElementById('root')!).render(<StrictMode>{app}</StrictMode>);
