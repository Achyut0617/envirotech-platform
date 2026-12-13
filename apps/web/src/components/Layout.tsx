import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, KeyRound, Leaf, LogOut, Menu, X } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { dateTime } from '../lib/format';
import { useVisibleModules } from '../lib/useModules';
import { ErrorBoundary } from './ErrorBoundary';
import { Spinner } from './ui';

interface Notification { id: string; title: string; body: string; link: string | null; readAt: string | null; createdAt: string }

function Notifications() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api<{ items: Notification[]; unread: number }>('/notifications'),
    refetchInterval: 60_000,
  });
  const readAll = useMutation({
    mutationFn: () => api('/notifications/read-all', { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100" onClick={() => setOpen((o) => !o)} aria-label="Notifications">
        <Bell className="h-5 w-5" />
        {!!data?.unread && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
            {data.unread > 9 ? '9+' : data.unread}
          </span>
        )}
      </button>
      {open && (
        <div className="card absolute right-0 z-40 mt-2 w-80 overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2">
            <span className="text-sm font-semibold">Notifications</span>
            {!!data?.unread && <button className="text-xs text-brand-700 hover:underline" onClick={() => readAll.mutate()}>Mark all read</button>}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {!data?.items.length && <p className="px-4 py-6 text-center text-sm text-slate-500">You're all caught up.</p>}
            {data?.items.map((n) => (
              <Link key={n.id} to={n.link ?? '#'} onClick={() => setOpen(false)} className={`block border-b border-slate-50 px-4 py-3 hover:bg-slate-50 ${n.readAt ? '' : 'bg-brand-50/60'}`}>
                <p className="text-sm font-medium">{n.title}</p>
                <p className="text-xs text-slate-500">{n.body}</p>
                <p className="mt-1 text-[11px] text-slate-400">{dateTime(n.createdAt)}</p>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const modules = useVisibleModules();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setMenuOpen(false), [location.pathname]);

  const link = (m: (typeof modules)[number]) => (
    <NavLink
      key={m.path}
      to={m.path}
      end={m.path === '/'}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${isActive ? 'bg-brand-700 text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`
      }
    >
      <m.icon className="h-4 w-4" /> {m.label}
    </NavLink>
  );

  const main = modules.filter((m) => m.section !== 'admin');
  const admin = modules.filter((m) => m.section === 'admin');

  return (
    <div className="flex min-h-screen">
      <aside className={`fixed inset-y-0 left-0 z-30 flex w-60 flex-col bg-slate-900 transition-transform lg:translate-x-0 ${menuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center gap-2 px-5 py-5 text-white">
          <Leaf className="h-6 w-6 text-brand-500" />
          <div className="leading-tight">
            <p className="font-bold">Envirotech</p>
            <p className="text-xs text-slate-400">Consultants & Engineers</p>
          </div>
          <button className="ml-auto rounded p-1 text-slate-400 lg:hidden" onClick={() => setMenuOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3">
          {main.map(link)}
          {admin.length > 0 && <p className="px-3 pb-1 pt-5 text-xs font-semibold uppercase tracking-wide text-slate-500">Settings</p>}
          {admin.map(link)}
        </nav>
        <div className="border-t border-white/10 p-3 text-sm text-slate-300">
          <p className="truncate px-3 font-medium text-white">{user?.name}</p>
          <p className="truncate px-3 text-xs text-slate-400">{user?.role.toLowerCase()} · {user?.email}</p>
          <Link to="/account" className="mt-2 flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-white/10"><KeyRound className="h-4 w-4" /> Account</Link>
          <button onClick={logout} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 hover:bg-white/10"><LogOut className="h-4 w-4" /> Sign out</button>
        </div>
      </aside>
      {menuOpen && <div className="fixed inset-0 z-20 bg-slate-900/40 lg:hidden" onClick={() => setMenuOpen(false)} />}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-60">
        <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-slate-200 bg-white/90 px-4 py-2 backdrop-blur">
          <button className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <div className="flex-1" />
          <Notifications />
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          <ErrorBoundary resetKey={location.pathname}>
            <Suspense fallback={<Spinner />}>{children}</Suspense>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
