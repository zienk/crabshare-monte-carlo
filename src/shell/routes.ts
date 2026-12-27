import { startTransition, useEffect, useState } from 'react';

export const TABS = [
  { hash: '#/lo', label: 'Một lô cua' },
  { hash: '#/tung-ngay', label: 'Từng ngày' },
  { hash: '#/on-khong', label: 'Có ổn không' },
  { hash: '#/quy-tac', label: 'So sánh quy tắc' },
  { hash: '#/nen-tang', label: 'Cả nền tảng' },
  { hash: '#/gia-dinh', label: 'Giả định và nguồn' },
  { hash: '#/tin-cay', label: 'Độ tin cậy' },
] as const;
export const PRESENT = '#/trinh-bay';
export type PageHash = (typeof TABS)[number]['hash'] | typeof PRESENT;

const FIRST: PageHash = '#/lo';
const isPage = (hash: string): hash is PageHash => hash === PRESENT || TABS.some((tab) => tab.hash === hash);

let lastTab: PageHash = FIRST;

/** The page of the address. An address that does not exist becomes the first tab. */
function readPage(): PageHash {
  const { hash } = location;
  const page = isPage(hash) ? hash : FIRST;
  if (page !== hash) history.replaceState(null, '', page);
  if (page !== PRESENT) lastTab = page;
  return page;
}

export function openPage(page: PageHash): void {
  location.hash = page;
}

/** From the presenter screens back to the tab that was open before them. */
export function leavePresenter(): void {
  openPage(lastTab);
}

export function usePage(): PageHash {
  const [page, setPage] = useState(readPage);
  useEffect(() => {
    // In a transition the old page stays until the code of the new one is loaded.
    const follow = () => startTransition(() => setPage(readPage()));
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);
  return page;
}
