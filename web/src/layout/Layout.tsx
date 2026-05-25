import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

export function Layout() {
  return (
    <div className="min-h-screen flex bg-ink-50">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:bg-white focus:text-ink-900 focus:border focus:border-ink-200 focus:rounded focus:px-3 focus:py-1.5 focus:text-sm"
      >
        Skip to main content
      </a>
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <Topbar />
        <main id="main" tabIndex={-1} className="flex-1 px-6 py-6 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
