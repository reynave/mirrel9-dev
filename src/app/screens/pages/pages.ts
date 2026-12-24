import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { NgbAlert, NgbModal, NgbPagination } from '@ng-bootstrap/ng-bootstrap';
import { firstValueFrom } from 'rxjs';
import { apiErrorMessage } from '../../core/helpers/api-error';
import { formatDateTime } from '../../core/helpers/date';
import { Page, PageListMeta, PageStatus, PageStatusFilter } from '../../core/models/page.model';
import { PageService } from '../../core/services/page.service';
import { PagesCreate } from './pages-create/pages-create';

/** Rows per page in the pages table. */
const PAGE_SIZE = 10;
/** Maximum `limit` accepted by the REST API; used to load parent page names. */
const PARENT_OPTION_LIMIT = 100;

/** Label status halaman (1 = Visible, 0 = Disable, 2 = Unlisted) untuk badge di tabel. */
const STATUS_LABELS: Record<PageStatus, string> = {
  1: 'Visible',
  0: 'Disable',
  2: 'Unlisted',
};

/** Urutan toggle status di tabel: Visible -> Disable -> Unlisted -> Visible. */
const NEXT_STATUS: Record<PageStatus, PageStatus> = {
  1: 0,
  0: 2,
  2: 1,
};

/**
 * Daftar halaman (tabel `pages`). Tombol Add Page membuka modal ng-bootstrap
 * (`PagesCreate`) berisi form ringkas: Name, parent page, themes, status.
 * Tombol Edit membuka halaman terpisah `pages-detail` di `/pages/:id/edit`.
 */
@Component({
  selector: 'app-pages',
  imports: [NgbAlert, NgbPagination],
  templateUrl: './pages.html',
  styleUrl: './pages.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Pages implements OnInit {
  private readonly pageService = inject(PageService);
  private readonly router = inject(Router);
  private readonly modalService = inject(NgbModal);

  protected readonly rows = signal<Page[]>([]);
  protected readonly meta = signal<PageListMeta | null>(null);
  /** All pages (max. 100): used for the parent name column. */
  protected readonly allPages = signal<Page[]>([]);
  protected readonly loading = signal(false);
  /** ID of the page currently being processed (status toggle / delete). */
  protected readonly busyId = signal<number | null>(null);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);

  protected readonly search = signal('');
  protected readonly statusFilter = signal<PageStatusFilter>('all');
  protected readonly currentPage = signal(1);

  protected readonly confirmDeleteId = signal<number | null>(null);

  private readonly pageNames = computed(
    () => new Map(this.allPages().map((item) => [item.id, item.name] as const)),
  );

  protected readonly rangeLabel = computed(() => {
    const meta = this.meta();
    if (!meta || meta.total === 0) return 'No data';

    const start = (meta.page - 1) * meta.limit + 1;
    const end = Math.min(meta.total, start + this.rows().length - 1);
    return `Showing ${start}-${end} of ${meta.total} pages`;
  });

  constructor() {
    // Halaman detail (pages-detail) mengirim hasil simpan lewat navigation state
    // (`pagesMessage`) supaya pesan sukses tetap tampil setelah kembali ke daftar.
    const state = this.router.currentNavigation()?.extras.state as
      Record<string, unknown> | undefined;
    const message = state?.['pagesMessage'];

    if (typeof message === 'string' && message) this.successMessage.set(message);
  }

  ngOnInit(): void {
    void this.loadPages();
    void this.loadAllPages();
  }

  protected parentName(pagesId: number): string {
    if (!pagesId) return '-';
    return this.pageNames().get(pagesId) ?? `#${pagesId}`;
  }

  /** MySQL datetime -> label lokal; implementasinya di `core/helpers/date.ts` (dipakai juga di detail). */
  protected readonly formatDateTime = formatDateTime;

  protected onSearchInput(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  protected onSearchSubmit(): void {
    this.currentPage.set(1);
    void this.loadPages();
  }

  protected onStatusFilterChange(event: Event): void {
    this.statusFilter.set(readStatusFilter(event));
    this.currentPage.set(1);
    void this.loadPages();
  }

  protected onPageChange(page: number): void {
    this.currentPage.set(page);
    void this.loadPages();
  }

  protected resetFilters(): void {
    this.search.set('');
    this.statusFilter.set('all');
    this.currentPage.set(1);
    void this.loadPages();
  }

  /**
   * Add Page: buka modal `PagesCreate` (ng-bootstrap). Modal ditutup dengan halaman
   * baru saat POST berhasil; kalau ditutup tanpa menyimpan (Cancel / Esc / klik
   * backdrop) `ref.result` ditolak dan tidak ada yang berubah.
   */
  protected async openCreate(): Promise<void> {
    this.errorMessage.set(null);
    this.successMessage.set(null);

    const ref = this.modalService.open(PagesCreate, {
      centered: true,
      ariaLabelledBy: 'pages-create-title',
    });

    try {
      const created = (await ref.result) as Page;
      this.successMessage.set(`Page "${created.name}" created.`);
      await this.reload();
    } catch {
      // Modal ditutup tanpa menyimpan: biarkan daftar seperti apa adanya.
    }
  }

  /** Edit: buka halaman form (mode ubah) di `/pages/:id/edit`. */
  protected openEdit(page: Page): void {
    if (page.ilock === 1) {
      this.errorMessage.set('This page is locked (ilock = 1). Unlock it before editing.');
      return;
    }

    void this.router.navigate(['/pages', page.id, 'edit']);
  }

  /** Status label shown inside the table badge (1 = Visible, 0 = Disable, 2 = Unlisted). */
  protected statusLabel(status: PageStatus): string {
    return STATUS_LABELS[status] ?? 'Unknown';
  }

  /**
   * 3-state toggle in the table: Visible (1) -> Disable (0) -> Unlisted (2) -> Visible (1)...
   * Sends `PUT /pages/:id { status: next }`; locked pages (ilock = 1) reject updates with 423.
   */
  protected async cycleStatus(page: Page): Promise<void> {
    if (page.ilock === 1 || this.busyId() === page.id) return;

    const next = NEXT_STATUS[page.status] ?? 1;
    this.busyId.set(page.id);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    try {
      await firstValueFrom(this.pageService.update(page.id, { status: next }));
      this.successMessage.set(`Status "${page.name}" changed to ${STATUS_LABELS[next]}.`);
      await this.reload();
    } catch (error) {
      this.errorMessage.set(apiErrorMessage(error, 'Failed to change the page status.'));
    } finally {
      this.busyId.set(null);
    }
  }

  protected askDelete(page: Page): void {
    if (page.ilock === 1) {
      this.errorMessage.set('This page is locked (ilock = 1) so it cannot be deleted.');
      return;
    }

    this.confirmDeleteId.set(page.id);
  }

  protected cancelDelete(): void {
    this.confirmDeleteId.set(null);
  }

  protected async confirmDelete(page: Page): Promise<void> {
    this.busyId.set(page.id);
    this.confirmDeleteId.set(null);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    try {
      await firstValueFrom(this.pageService.remove(page.id));
      this.successMessage.set(`Page "${page.name}" deleted.`);
      await this.reload();
    } catch (error) {
      this.errorMessage.set(apiErrorMessage(error, 'Failed to delete the page.'));
    } finally {
      this.busyId.set(null);
    }
  }

  private async loadPages(): Promise<void> {
    this.loading.set(true);

    try {
      const result = await firstValueFrom(
        this.pageService.list({
          page: this.currentPage(),
          limit: PAGE_SIZE,
          search: this.search().trim() || undefined,
          status: this.statusFilter(),
          // DELETE di server hanya soft delete (`presence = 0`): baris terhapus
          // tetap ada di tabel, jadi daftar CMS selalu meminta halaman presence = 1.
          presence: '1',
        }),
      );

      this.rows.set(result.rows);
      this.meta.set(result.meta);

      // Data can shrink after filtering/deleting: move to the last available page.
      const targetPage =
        result.meta && result.meta.totalPages > 0
          ? Math.min(this.currentPage(), result.meta.totalPages)
          : 1;

      if (targetPage !== this.currentPage()) {
        this.currentPage.set(targetPage);
        await this.loadPages();
      }
    } catch (error) {
      this.errorMessage.set(apiErrorMessage(error, 'Failed to load the pages.'));
    } finally {
      this.loading.set(false);
    }
  }

  private async loadAllPages(): Promise<void> {
    try {
      const result = await firstValueFrom(
        // `presence: '1'` menyembunyikan halaman yang sudah di-soft delete dari kolom nama induk.
        this.pageService.list({ limit: PARENT_OPTION_LIMIT, presence: '1' }),
      );
      this.allPages.set(result.rows);
    } catch {
      // The parent list is supplementary; a failure here must not block the main table.
    }
  }

  private async reload(): Promise<void> {
    await Promise.all([this.loadPages(), this.loadAllPages()]);
  }
}

function readStatusFilter(event: Event): PageStatusFilter {
  const value = (event.target as HTMLSelectElement).value;
  return value === '0' || value === '1' || value === '2' ? value : 'all';
}
