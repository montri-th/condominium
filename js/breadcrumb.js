/**
 * Breadcrumb — ประเทศไทย › จังหวัด › เขต/อำเภอ — the CityMETER production hierarchy, through the shared shell
 * (js/shell/breadcrumb.js, citymeter-shell). The province and the district are the areas the page shows a record in
 * (the measure's finest area with a frame; a subdistrict is named in the panel). Every administrative crumb carries the
 * production deep link of the condominium appraisal layer. An appraisal record is the panel heading, never a crumb.
 */
import {provinceByCode, PRODUCTION_DATASET} from './model.js';
import {areaWord} from './areas.js';
import {buildBreadcrumb as shellBreadcrumb, renderBreadcrumb, breadcrumbText, deepestHref} from './shell/breadcrumb.js';

/** Production dataset code (`?d=`): the condominium appraisal layer of CityMETER production. */
export const DATASET = PRODUCTION_DATASET;

/** Pure model. province = production code or ''; area = district record {id, name, province} or null. */
export const buildBreadcrumb = (sel = {}) => shellBreadcrumb(sel, {dataset: DATASET, provinceByCode, areaWord});
export {renderBreadcrumb, breadcrumbText};

/** Production deep link of the deepest administrative crumb (for “ดูใน CityMETER”). */
export const productionHref = crumbs => deepestHref(crumbs, DATASET);
