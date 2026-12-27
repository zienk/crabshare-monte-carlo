import { PresentationChart } from '@phosphor-icons/react';
import { useEffect, useRef } from 'react';
import { Menu } from './Menu';
import { PRESENT, TABS, type PageHash } from './routes';

export function TopBar({ page }: { page: PageHash }) {
  const tabs = useRef<HTMLElement>(null);
  // On narrow screens the tabs scroll sideways inside the bar; keep the open one in sight.
  useEffect(() => {
    const strip = tabs.current!;
    const open = strip.querySelector<HTMLElement>('[aria-current]');
    if (open) strip.scrollLeft = open.offsetLeft - (strip.clientWidth - open.offsetWidth) / 2;
  }, [page]);
  return (
    <header className="bar">
      <span className="bar__name">Mô phỏng CrabShare</span>
      <nav ref={tabs} className="bar__tabs" aria-label="Các trang">
        {TABS.map(({ hash, label }) => (
          <a key={hash} href={hash} className="bar__tab" aria-current={hash === page ? 'page' : undefined}>
            {label}
          </a>
        ))}
      </nav>
      <div className="bar__tools">
        <a href={PRESENT} className="bar-button" aria-label="Trình bày">
          <PresentationChart size={20} aria-hidden />
          <span className="max-sm:hidden">Trình bày</span>
        </a>
        <Menu />
      </div>
    </header>
  );
}
