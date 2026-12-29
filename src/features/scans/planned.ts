import type { EngineCatalog, Scan } from '@/types/api';
import { DIMENSION_SPECS, type Dimension } from '@/config/surface';

export function plannedStages(scan: Scan, catalog: EngineCatalog['stages']) {
  const cfg = scan.execution_config?.stages ?? {};
  const type = scan.execution_config?.target_type;
  return catalog.filter(
    (stage) => (!type || stage.applies_to.includes(type)) && (cfg[stage.name]?.enabled ?? true) !== false,
  );
}

/** True when this run planned the dimension, or already holds rows for it. */
export function dimensionOn(scan: Scan, dimension: Dimension, catalog: EngineCatalog['stages']): boolean {
  const spec = DIMENSION_SPECS[dimension];
  if (spec.countKeys.some((key) => (scan[key] ?? 0) > 0)) return true;
  const kinds = new Set(plannedStages(scan, catalog).flatMap((stage) => stage.produces ?? []));
  return spec.kinds.some((kind) => kinds.has(kind));
}

/** Exposures and Correlation follow the web-assets scan, matching the web scan page. */
export function webAssetsOn(scan: Scan, catalog: EngineCatalog['stages']): boolean {
  return dimensionOn(scan, 'web_assets', catalog);
}
