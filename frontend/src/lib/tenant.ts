export const ROOT_DOMAIN = 'amanira.id';

export type TenantMode = 'local' | 'central' | 'mosque';

export interface TenantState {
  mode: TenantMode;
  /** Mosque slug when mode === 'mosque'. */
  slug: string | null;
  /** Root domain used to build mosque subdomain URLs. */
  rootDomain: string;
  hostname: string;
}

export function detectTenant(hostname: string = window.location.hostname): TenantState {
  const host = hostname.trim().toLowerCase().replace(/\.$/, '');
  const isLoopback =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '[::1]' ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(host);

  // Production domain: apex + www are the central directory/Admin Sistem host.
  if (host === ROOT_DOMAIN || host === `www.${ROOT_DOMAIN}`) {
    return { mode: 'central', slug: null, rootDomain: ROOT_DOMAIN, hostname: host };
  }
  if (host.endsWith(`.${ROOT_DOMAIN}`)) {
    const slug = host.slice(0, -(ROOT_DOMAIN.length + 1));
    return { mode: 'mosque', slug, rootDomain: ROOT_DOMAIN, hostname: host };
  }

  // Local development convenience: <slug>.localhost behaves like a mosque subdomain
  // (backend only enforces tenancy when Tenant__Enforce=true).
  if (host.endsWith('.localhost')) {
    const slug = host.slice(0, -'.localhost'.length);
    return { mode: 'mosque', slug, rootDomain: 'localhost', hostname: host };
  }

  // Plain localhost / IP / any other dev host keeps the original multi-mosque portal.
  if (isLoopback) {
    return { mode: 'local', slug: null, rootDomain: 'localhost', hostname: host };
  }

  return { mode: 'local', slug: null, rootDomain: ROOT_DOMAIN, hostname: host };
}

export function tenantSiteUrl(tenant: TenantState, slug: string): string {
  const protocol = window.location.protocol === 'http:' ? 'http:' : 'https:';
  const port = window.location.port ? `:${window.location.port}` : '';
  return `${protocol}//${slug}.${tenant.rootDomain}${port}`;
}

export function tenantPortalLabel(tenant: TenantState, slug: string): string {
  return tenant.mode === 'central' ? `${slug}.${tenant.rootDomain}` : `/${slug}`;
}

/**
 * Badge shown next to public financial data. Only the public demo tenant is illustrative;
 * real mosque portals publish real data, even when running in local/path-based mode
 * (e.g. Cloudflare Pages without a custom domain).
 */
export function dataStatusLabel(_mode: TenantMode, isDemo = false): string {
  return isDemo ? 'Data Ilustratif' : 'Data Terpublikasi';
}

/** Public URL of the read-only demo mosque tenant. */
export function demoSiteUrl(tenant: TenantState): string {
  const slug = 'demo';
  return tenant.mode === 'central' || tenant.mode === 'mosque'
    ? tenantSiteUrl(tenant, slug)
    : `/?mosque=${slug}`;
}

/** Auto-login URL for the demo tenant as Bendahara DKM or Ketua DKM. */
export function demoLoginUrl(tenant: TenantState, role: 'bendahara' | 'ketua'): string {
  if (tenant.mode === 'central' || tenant.mode === 'mosque') {
    return `${tenantSiteUrl(tenant, 'demo')}/pengurus/demo-login?role=${role}`;
  }
  return `/pengurus/demo-login?role=${role}&mosque=demo`;
}
