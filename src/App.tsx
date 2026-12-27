import { lazy, Suspense, useLayoutEffect, type ComponentType } from 'react';
import { MessageBox } from './shell/message';
import { PageError } from './shell/PageError';
import { PRESENT, usePage, type PageHash } from './shell/routes';
import { TopBar } from './shell/TopBar';
import { store, useApp } from './state/store';
import { FieldRevision, UnreadableFields } from './ui';

const PAGES: Record<PageHash, ComponentType> = {
  '#/lo': lazy(() => import('./pages/lot')),
  '#/tung-ngay': lazy(() => import('./pages/days')),
  '#/on-khong': lazy(() => import('./pages/viability')),
  '#/quy-tac': lazy(() => import('./pages/rules')),
  '#/nen-tang': lazy(() => import('./pages/platform')),
  '#/gia-dinh': lazy(() => import('./pages/assumptions')),
  '#/tin-cay': lazy(() => import('./pages/trust')),
  '#/trinh-bay': lazy(() => import('./pages/present')),
};

export function App() {
  const page = usePage();
  const { revision } = useApp();
  const Page = PAGES[page];
  useLayoutEffect(() => {
    // In braces: new browsers return a promise here, which React would take for a clean-up function.
    window.scrollTo(0, 0);
  }, [page]);
  return (
    <FieldRevision value={revision}>
      <UnreadableFields value={store.reportUnreadable}>
        {page !== PRESENT && <TopBar page={page} />}
        {page !== PRESENT && <MessageBox />}
        <Suspense fallback={null}>
          <PageError key={page} revision={revision}>
            <Page />
          </PageError>
        </Suspense>
      </UnreadableFields>
    </FieldRevision>
  );
}
