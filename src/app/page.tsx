import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import {
  CashierWorkspace,
  InitialCashierBoot,
} from '@/components/pos/CashierWorkspace';
import {
  API_BASE_URL,
  AUTH_URL,
  SUBSCRIPTION_INACTIVE_CODE,
} from '@/lib/api';
import {
  OrderOptionsData,
  RbacMenuData,
  RestaurantTable,
} from '@/types/pos';

export const dynamic = 'force-dynamic';

function buildAuthRedirectUrl(reason?: string): string {
  const url = new URL(AUTH_URL);
  if (reason) {
    url.searchParams.set('reason', reason);
  }
  return url.toString();
}

export default async function Page() {
  const cookieStore = await cookies();
  const headerStore = await headers();

  const posSession = cookieStore.get('pos_session')?.value;
  const reqHost = (headerStore.get('host') || '').split(':')[0];
  let apiHost = '';
  try {
    apiHost = new URL(API_BASE_URL).hostname;
  } catch {
    // ignore
  }

  // Bila satu domain/host (mis. localhost) dan cookie pos_session belum ada → langsung redirect HTTP 307 ke Auth
  if (!posSession && reqHost && apiHost && reqHost === apiHost) {
    redirect(buildAuthRedirectUrl('SESSION_EXPIRED'));
  }

  let redirectReason: string | null = null;
  let shouldRedirectAuth = false;
  let initialBoot: InitialCashierBoot | null = null;

  if (posSession) {
    const cookieHeader = `pos_session=${posSession}`;
    const fetchedAt = new Date().toISOString();
    try {
      const rbacRes = await fetch(`${API_BASE_URL}/auth/rbac-menu`, {
        headers: { Cookie: cookieHeader },
        cache: 'no-store',
      });
      const rbacBody = await rbacRes.json().catch(() => ({}));

      if (rbacRes.status === 401) {
        shouldRedirectAuth = true;
        redirectReason = 'SESSION_EXPIRED';
      } else if (
        rbacRes.status === 403 &&
        rbacBody?.data?.code === SUBSCRIPTION_INACTIVE_CODE &&
        typeof rbacBody?.data?.reason === 'string'
      ) {
        shouldRedirectAuth = true;
        redirectReason = rbacBody.data.reason;
      } else if (rbacRes.ok && rbacBody?.data) {
        const rbac = rbacBody.data as RbacMenuData;
        const outlets = Array.isArray(rbac.outlets) ? rbac.outlets : [];

        if (outlets.length === 1) {
          const singleOutlet = outlets[0];
          const [optsRes, catRes, tblRes] = await Promise.all([
            fetch(`${API_BASE_URL}/orders/options`, {
              headers: { Cookie: cookieHeader },
              cache: 'no-store',
            }),
            fetch(`${API_BASE_URL}/orders/catalog`, {
              headers: { Cookie: cookieHeader },
              cache: 'no-store',
            }),
            singleOutlet.has_tables
              ? fetch(`${API_BASE_URL}/restaurant-tables`, {
                  headers: { Cookie: cookieHeader },
                  cache: 'no-store',
                }).catch(() => null)
              : Promise.resolve(null),
          ]);

          if (optsRes.ok && catRes.ok) {
            const optsJson = await optsRes.json().catch(() => ({}));
            const catJson = await catRes.json().catch(() => ({}));
            const tblJson = tblRes
              ? await tblRes.json().catch(() => ({}))
              : null;

            const options = (optsJson?.data || optsJson) as OrderOptionsData;
            const rawCatData = catJson?.data ?? catJson;
            const rawCatalog: Record<string, unknown>[] = Array.isArray(
              rawCatData
            )
              ? rawCatData
              : Array.isArray(rawCatData?.items)
                ? rawCatData.items
                : [];

            const rawTblData = tblJson?.data ?? tblJson;
            const allTables: RestaurantTable[] = Array.isArray(rawTblData)
              ? rawTblData
              : Array.isArray(rawTblData?.tables)
                ? rawTblData.tables
                : [];
            const scopedTables = allTables.filter(
              (t) => !t.outlet_id || t.outlet_id === singleOutlet.outlet_id
            );

            initialBoot = {
              fetchedAt,
              rbac,
              preloadedOutlet: {
                outletId: singleOutlet.outlet_id,
                options,
                rawCatalog,
                tables: scopedTables,
              },
            };
          } else {
            initialBoot = { fetchedAt, rbac };
          }
        } else {
          initialBoot = { fetchedAt, rbac };
        }
      }
    } catch {
      // Jika fetch server gagal (mis. API belum nyala), biarkan CashierWorkspace menangani tampilan error/retry di client
    }
  }

  if (shouldRedirectAuth) {
    redirect(buildAuthRedirectUrl(redirectReason || undefined));
  }

  return <CashierWorkspace initialBoot={initialBoot} />;
}
