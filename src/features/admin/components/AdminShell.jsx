'use client';

import { LogOut, Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

import { Logo } from '@/components/layout/Logo';
import { Button } from '@/components/ui/button';
import { ADMIN_NAV } from '@/features/admin/config/resources';
import { adminService } from '@/features/admin/services/admin';
import { cn } from '@/lib/utils';

function isActive(pathname, href) {
  return href === '/admin' ? pathname === '/admin' : pathname === href || pathname.startsWith(`${href}/`);
}

function SidebarNav({ pathname, onNavigate }) {
  return (
    <nav aria-label="Admin" className="space-y-6">
      {ADMIN_NAV.map((section) => (
        <div key={section.group}>
          <p className="px-3 text-xs font-bold text-[#C3DCEB]/60">{section.group}</p>
          <ul className="mt-2 space-y-0.5">
            {section.items.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={isActive(pathname, item.href) ? 'page' : undefined}
                  className={cn(
                    'block rounded-lg px-3 py-2 text-sm font-bold transition-colors',
                    isActive(pathname, item.href) ? 'bg-white/15 text-white' : 'text-[#C3DCEB] hover:bg-white/10 hover:text-white',
                  )}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function AdminShell({ admin, children }) {
  const pathname = usePathname();
  const router = useRouter();
  // The menu belongs to the page it was opened on, so navigating closes it.
  const [openOn, setOpenOn] = useState(null);
  const open = openOn === pathname;

  async function signOut() {
    await adminService.logout();
    toast.success('Signed out');
    router.replace('/admin/login');
    router.refresh();
  }

  const account = (
    <div className="border-t border-white/10 pt-4">
      <p className="truncate px-3 text-sm font-extrabold text-white">{admin.fullName}</p>
      <p className="truncate px-3 text-xs text-[#C3DCEB]">{admin.email}</p>
      <Button variant="ghost" size="sm" onClick={signOut} className="mt-3 w-full justify-start text-[#C3DCEB] hover:bg-white/10 hover:text-white">
        <LogOut /> Sign out
      </Button>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F9FB] lg:grid lg:grid-cols-[16rem_1fr]">
      <aside className="hidden flex-col gap-8 bg-[#012438] p-5 lg:sticky lg:top-0 lg:flex lg:h-screen lg:overflow-y-auto">
        <Link href="/admin" className="text-white" aria-label="Admin dashboard">
          <Logo />
        </Link>
        <div className="flex-1">
          <SidebarNav pathname={pathname} />
        </div>
        {account}
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-[#012438] px-4 text-white lg:hidden">
          <Link href="/admin" aria-label="Admin dashboard">
            <Logo className="h-8" />
          </Link>
          <button
            type="button"
            onClick={() => setOpenOn(open ? null : pathname)}
            aria-expanded={open}
            aria-label={open ? 'Close menu' : 'Open menu'}
            className="inline-flex size-10 items-center justify-center rounded-lg hover:bg-white/10"
          >
            {open ? <X className="size-6" /> : <Menu className="size-6" />}
          </button>
        </header>
        {open ? (
          <div className="space-y-6 bg-[#012438] p-5 lg:hidden">
            <SidebarNav pathname={pathname} onNavigate={() => setOpenOn(null)} />
            {account}
          </div>
        ) : null}

        <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
