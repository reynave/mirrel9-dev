/**
 * Data contract for the Pages module (`pages` table), following the REST API in `server`.
 * Source: server/system/controller/api/page.controller.js and page.validation.js.
 */

import { ApiResponse } from './auth.model';

/** 0/1 column flag: ilock, landingPage, presence, hrefTargetBlank. */
export type PageFlag = 0 | 1;

/** Query filter value for flag columns: '0', '1', or 'all' (no filter). */
export type PageFlagFilter = 'all' | '0' | '1';

/**
 * Status halaman (`pages.status`), 3 keadaan:
 * 0 = Disable (tidak bisa diakses publik), 1 = Visible (tampil di daftar & navigasi),
 * 2 = Unlisted (tidak masuk daftar/navigasi, tetapi tetap bisa dibuka lewat URL langsung).
 */
export type PageStatus = 0 | 1 | 2;

/** Query filter for `status`: '0' (Disable), '1' (Visible), '2' (Unlisted), or 'all'. */
export type PageStatusFilter = 'all' | '0' | '1' | '2';

export interface Page {
  id: number;
  pagesId: number;
  ilock: PageFlag;
  landingPage: PageFlag;
  status: PageStatus;
  post: number;
  /**
   * Total post (`post.pagesId = pages.id`) dan total widget
   * (`widget.pagesId = pages.id`) milik halaman ini. Dihitung server lewat
   * subquery di `page.model.findAll`, jadi hanya ada pada response `GET /pages`
   * (daftar); `detail`/`create`/`update` tidak mengirimnya.
   */
  postsCount?: number;
  widgetsCount?: number;
  name: string;
  slug: string;
  url: string;
  themes: string;
  metadataDescription: string;
  metadataKeywords: string;
  metadataImage: string;
  sorting: number;
  href: string;
  hrefTargetBlank: PageFlag;
  presence: PageFlag;
  inputDate: string;
  updateDate: string;
  inputBy: number;
  updateBy: number;
}

/** Contents of `meta` for GET /api/v1/pages (see server/system/helper/pagination.js). */
export interface PageListMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasPrevPage: boolean;
  hasNextPage: boolean;
}

/** Query string for GET /api/v1/pages. A filter left empty means "all". */
export interface PageListQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: PageStatusFilter;
  presence?: PageFlagFilter;
  landingPage?: PageFlagFilter;
  pagesId?: number;
}

/** Body for POST /api/v1/pages and PUT /api/v1/pages/:id (partial update). */
export interface PageRequest {
  name?: string;
  slug?: string;
  url?: string;
  pagesId?: number;
  ilock?: PageFlag;
  landingPage?: PageFlag;
  status?: PageStatus;
  post?: number;
  presence?: PageFlag;
  href?: string;
  hrefTargetBlank?: PageFlag;
  themes?: string;
  metadataDescription?: string;
  metadataKeywords?: string;
  metadataImage?: string;
  sorting?: number;
}

/** Body for POST /api/v1/pages: `name` is required, other fields are optional. */
export type PageCreateRequest = PageRequest & { name: string };

/** Response for GET /api/v1/pages: envelope + typed pagination meta. */
export interface PageListResponse extends Omit<ApiResponse<Page[]>, 'meta'> {
  meta?: PageListMeta;
}

/** Ready-to-use result of PageService.list(): data rows + pagination meta. */
export interface PageListResult {
  rows: Page[];
  meta: PageListMeta | null;
}
