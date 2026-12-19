import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useConnection } from '../context/ConnectionContext';
import { ThemeControl } from '../layouts/WorkspaceShell';
import { EvaliumLogo } from './EvaliumLogo';

export const PUBLIC_CONTAINER = 'w-full max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-8';

const NAV_ITEMS = [
  { to: '/capabilities', label: 'Capabilities' },
  { to: '/sdk-pipelines', label: 'SDK & Pipelines' },
  { to: '/governance', label: 'Governance' },
  { to: '/documentation', label: 'Documentation' },
];

export function PublicLayout({ children }: { children: ReactNode }) {
  const { connected } = useConnection();
  const { pathname } = useLocation();

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#0B1A2F] text-black dark:text-white">
      {/* Top Institutional Navigation */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#0B1A2F]/95 backdrop-blur-sm border-b border-[#E5E7EB] dark:border-[#1E3554]">
        <div className={`${PUBLIC_CONTAINER} h-[72px] flex items-center justify-between gap-6`}>
          <Link to="/" className="inline-flex items-center gap-3 shrink-0">
            <EvaliumLogo size={32} variant="tile" />
            <span className="text-[18px] font-medium tracking-[-0.01em] text-black dark:text-white">
              Evalium
            </span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 lg:gap-9 text-[14px] font-medium text-[#5B6472] dark:text-slate-300"
          >
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={
                    active
                      ? 'text-[#2075CC] dark:text-[#60A5FA] transition-colors'
                      : 'hover:text-[#2075CC] dark:hover:text-[#60A5FA] transition-colors'
                  }
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:block">
              <ThemeControl />
            </div>
            <Link
              to={connected ? '/overview' : '/login'}
              className="h-10 px-5 bg-[#2075CC] hover:bg-[#115AA4] text-white text-[14px] font-medium rounded-[4px] inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <span>{connected ? 'Open workspace' : 'Sign in'}</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>

        {/* Mobile navigation row */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-[#E5E7EB] dark:border-[#1E3554] px-4 py-2.5 flex items-center gap-5 overflow-x-auto text-[13px] font-medium text-[#5B6472] dark:text-slate-300"
        >
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={
                  active
                    ? 'text-[#2075CC] dark:text-[#60A5FA] whitespace-nowrap'
                    : 'hover:text-[#2075CC] dark:hover:text-[#60A5FA] whitespace-nowrap'
                }
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="flex-1">{children}</main>

      {/* Institutional Footer */}
      <footer className="border-t border-[#E5E7EB] dark:border-[#1E3554] bg-white dark:bg-[#0B1A2F] py-10">
        <div
          className={`${PUBLIC_CONTAINER} flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6`}
        >
          <div className="flex items-center gap-3">
            <EvaliumLogo size={28} variant="tile" />
            <span className="text-[14px] font-medium text-black dark:text-white">Evalium</span>
            <span className="text-[13px] text-[#5B6472] dark:text-slate-400">
              · Institutional AI Evaluation Infrastructure
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-[13px] text-[#5B6472] dark:text-slate-400">
            <Link
              to="/capabilities"
              className="hover:text-[#2075CC] dark:hover:text-[#60A5FA] transition-colors"
            >
              Capabilities
            </Link>
            <Link
              to="/sdk-pipelines"
              className="hover:text-[#2075CC] dark:hover:text-[#60A5FA] transition-colors"
            >
              SDK &amp; Pipelines
            </Link>
            <Link
              to="/governance"
              className="hover:text-[#2075CC] dark:hover:text-[#60A5FA] transition-colors"
            >
              Governance
            </Link>
            <Link
              to="/documentation"
              className="hover:text-[#2075CC] dark:hover:text-[#60A5FA] transition-colors"
            >
              Documentation
            </Link>
            <Link
              to={connected ? '/overview' : '/login'}
              className="hover:text-[#2075CC] dark:hover:text-[#60A5FA] transition-colors"
            >
              {connected ? 'Workspace' : 'Sign in'}
            </Link>
            <a
              href="https://github.com/hardikkaurani/Evalium"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#2075CC] dark:hover:text-[#60A5FA] transition-colors"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
