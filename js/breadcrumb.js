/**
 * Breadcrumb — ประเทศไทย › จังหวัด › เขต/อำเภอ › แขวง/ตำบล — the CityMETER production hierarchy, through the shared shell
 * (js/shell/breadcrumb.js, citymeter-shell). The province and the district are the areas the page shows a record in; the
 * subdistrict is the one the outlines of CityMETER · Administrative Area hold under the record's own code
 * (js/sublevel.js). Every administrative crumb carries the production deep link of the condominium appraisal layer, as
 * the shell builds it. An appraisal record is the panel heading, never a crumb.
 */
import {provinceByCode, PRODUCTION_DATASET} from './model.js';
import {areaWord} from './areas.js';
import {subdistrictWord} from './words.js';
import {buildBreadcrumb as shellBreadcrumb, renderBreadcrumb, breadcrumbText, deepestHref} from './shell/breadcrumb.js';

/** Production dataset code (`?d=`): the condominium appraisal layer of CityMETER production. */
export const DATASET = PRODUCTION_DATASET;

/** Pure model. province = production code or ''; area = district record {id, name, province} or null; sub = subdistrict record {id, name, province} or null. */
export const buildBreadcrumb = (sel = {}) => shellBreadcrumb(sel, {dataset: DATASET, provinceByCode, areaWord, subWord: p => subdistrictWord(p)});
export {renderBreadcrumb, breadcrumbText};

/** Production deep link of the deepest administrative crumb (for “ดูใน CityMETER”). */
export const productionHref = crumbs => deepestHref(crumbs, DATASET);
