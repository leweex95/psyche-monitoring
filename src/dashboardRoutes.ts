export const dashboardRoutes = {
  "Product Overview": "product-overview",
  "Model Evaluation": "model-evaluation",
  "Unit Economics": "unit-economics",
  "Operations": "operations",
} as const;

export type DashboardSection = keyof typeof dashboardRoutes;

export function dashboardBase(pathname: string): string {
  const root = "/psyche-monitoring/";
  if (pathname.startsWith(root + "dev/")) return root + "dev/";
  if (pathname.startsWith(root)) return root;
  return "/";
}

export function sectionFromPath(pathname: string): DashboardSection {
  const base = dashboardBase(pathname);
  const slug = pathname.slice(base.length).replace(/\/$/, "");
  return (Object.keys(dashboardRoutes) as DashboardSection[])
    .find(section => dashboardRoutes[section] === slug) ?? "Product Overview";
}

export function sectionPath(section: DashboardSection, pathname: string): string {
  return dashboardBase(pathname) + dashboardRoutes[section] + "/";
}
