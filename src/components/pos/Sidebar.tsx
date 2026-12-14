'use client';

import {
  LayoutDashboard,
  ClipboardList,
  Receipt,
  BarChart3,
  UtensilsCrossed,
  Tag,
  Boxes,
  Settings,
  ShieldCheck,
  HelpCircle,
  ChevronRight,
  Store,
  X,
} from 'lucide-react';

export type NavSection =
  | 'dashboard'
  | 'order'
  | 'transactions'
  | 'statistics'
  | 'products'
  | 'categories'
  | 'inventory'
  | 'settings'
  | 'security'
  | 'help';

export const NAV_LABELS: Record<NavSection, { group: string; label: string }> = {
  dashboard: { group: 'MAIN MENU', label: 'DASHBOARD' },
  order: { group: 'MAIN MENU', label: 'ORDER' },
  transactions: { group: 'MAIN MENU', label: 'TRANSACTIONS' },
  statistics: { group: 'MAIN MENU', label: 'STATISTICS' },
  products: { group: 'MANAGEMENT', label: 'PRODUCTS' },
  categories: { group: 'MANAGEMENT', label: 'CATEGORIES' },
  inventory: { group: 'MANAGEMENT', label: 'INVENTORY' },
  settings: { group: 'SUPPORT', label: 'SETTINGS' },
  security: { group: 'SUPPORT', label: 'SECURITY' },
  help: { group: 'SUPPORT', label: 'HELP CENTER' },
};

interface SidebarProps {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  outletName: string;
  cashierName: string;
  isShiftOpen: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeNav,
  onSelectNav,
  outletName,
  cashierName,
  isShiftOpen,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const navItemClass = (section: NavSection) =>
    `flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
      activeNav === section
        ? 'bg-blue-50 text-blue-600 shadow-xs ring-1 ring-blue-100'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  const handleSelect = (section: NavSection) => {
    onSelectNav(section);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={onCloseMobile}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 shrink-0 flex-col justify-between border-r border-slate-200 bg-white px-4 py-5 transition-transform lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="space-y-6 overflow-y-auto">
          {/* Brand: Zora */}
          <div className="flex items-center justify-between px-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
                <Store className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-lg font-bold tracking-tight text-slate-900">
                  {outletName}
                </h1>
                <p className="truncate text-[10px] font-medium text-slate-500">
                  Zhisyahtu Order, Recipe, &amp; Analytics
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onCloseMobile}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* MAIN MENU */}
          <div>
            <p className="mb-2 px-3 text-[11px] font-semibold tracking-wider text-slate-400">
              MAIN MENU
            </p>
            <nav className="space-y-1">
              <button
                type="button"
                onClick={() => handleSelect('dashboard')}
                className={navItemClass('dashboard')}
              >
                <LayoutDashboard className="h-4 w-4" />
                <span>Dashboard</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelect('order')}
                className={navItemClass('order')}
              >
                <ClipboardList className="h-4 w-4" />
                <span>Order</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelect('transactions')}
                className={navItemClass('transactions')}
              >
                <Receipt className="h-4 w-4" />
                <span>Transactions</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelect('statistics')}
                className={navItemClass('statistics')}
              >
                <BarChart3 className="h-4 w-4" />
                <span>Statistics</span>
              </button>
            </nav>
          </div>

          {/* MANAGEMENT */}
          <div>
            <p className="mb-2 px-3 text-[11px] font-semibold tracking-wider text-slate-400">
              MANAGEMENT
            </p>
            <nav className="space-y-1">
              <button
                type="button"
                onClick={() => handleSelect('products')}
                className={navItemClass('products')}
              >
                <UtensilsCrossed className="h-4 w-4" />
                <span>Products</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelect('categories')}
                className={navItemClass('categories')}
              >
                <Tag className="h-4 w-4" />
                <span>Categories</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelect('inventory')}
                className={navItemClass('inventory')}
              >
                <Boxes className="h-4 w-4" />
                <span>Inventory</span>
              </button>
            </nav>
          </div>

          {/* SUPPORT */}
          <div>
            <p className="mb-2 px-3 text-[11px] font-semibold tracking-wider text-slate-400">
              SUPPORT
            </p>
            <nav className="space-y-1">
              <button
                type="button"
                onClick={() => handleSelect('settings')}
                className={navItemClass('settings')}
              >
                <Settings className="h-4 w-4" />
                <span>Settings</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelect('security')}
                className={navItemClass('security')}
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Security</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelect('help')}
                className={navItemClass('help')}
              >
                <HelpCircle className="h-4 w-4" />
                <span>Help Center</span>
              </button>
            </nav>
          </div>
        </div>

        {/* Bottom Cashier Card */}
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="mt-4 flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 p-2.5 text-left transition hover:border-blue-200 hover:bg-blue-50/50"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
              {cashierName.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-900">
                {cashierName}
              </p>
              <p className="text-[11px] text-slate-500">
                {isShiftOpen ? 'Shift Aktif' : 'Shift Tutup'}
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-slate-400" />
        </button>
      </aside>
    </>
  );
}
