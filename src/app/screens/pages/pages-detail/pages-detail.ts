import {
  ChangeDetectionStrategy,
  Component,
  InjectionToken,
  Injector,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NgbAlert, NgbModal, NgbPagination } from '@ng-bootstrap/ng-bootstrap';
import { firstValueFrom } from 'rxjs';
import { apiErrorMessage } from '../../../core/helpers/api-error';
import { formatDateTime } from '../../../core/helpers/date';
import { goBack } from '../../../core/helpers/navigation';
import { Page, PageFlag, PageRequest, PageStatus } from '../../../core/models/page.model';
import { Post, PostListMeta, PostStatus } from '../../../core/models/post.model';
import { Widget, WidgetListMeta, WidgetStatus } from '../../../core/models/widget.model';
import { PageService } from '../../../core/services/page.service';
import { PostCreate, POST_CREATE_PAGES_ID } from '../../post/post-create/post-create';
import { WidgetCreate, WIDGET_CREATE_PAGES_ID } from '../../widget/widget-create/widget-create';

/** Maximum `limit` accepted by the REST API; used to load parent page options. */
const PARENT_OPTION_LIMIT = 100;
/** Rows per page in the "Posts on this page" table. */
const POST_PAGE_SIZE = 10;
/** Rows per page in the "Widgets on this page" table. */
const WIDGET_PAGE_SIZE = 10;
/** Same pattern as server/system/validation/page.validation.js. */
const SLUG_PATTERN = /^[a-zA-Z0-9\s\-_]+$/;
const URL_PATTERN = /^[a-zA-Z0-9\s\-_/]+$/;

/** Label status post (1 = published, 0 = draft) untuk badge di tabel posts. */
const POST_STATUS_LABELS: Record<PostStatus, string> = {
  1: 'Published',
  0: 'Draft',
};

/** Label status widget (1 = aktif/tampil di situs, 0 = nonaktif) untuk badge tabel widgets. */
const WIDGET_STATUS_LABELS: Record<WidgetStatus, string> = {
  1: 'Active',
  0: 'Inactive',
};

type FlagOption = '0' | '1';
type StatusOption = '0' | '1' | '2';

/**
 * Halaman detail modul Pages: `/pages/:id/edit` (ubah). Form dipisah dari tabel
 * daftar (`pages`) supaya daftar tetap ringkas; tambah halaman baru memakai modal
 * `PagesCreate` di halaman daftar. Setelah simpan halaman kembali ke `/pages`
 * membawa pesan hasil lewat navigation state.
 *
 * Tabel "Posts on this page" dan "Widgets on this page" masing-masing punya tombol
 * Add yang membuka modal `PostCreate` / `WidgetCreate`; kedua modal hanya meminta
 * Title dan otomatis memakai halaman ini sebagai induk (`lockedPagesId` / `pagesId`).
 */
@Component({
  selector: 'app-pages-detail',
  imports: [ReactiveFormsModule, RouterLink, NgbAlert, NgbPagination],
  templateUrl: './pages-detail.html',
  styleUrl: './pages-detail.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PagesDetail implements OnInit {
  private readonly pageService = inject(PageService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly modalService = inject(NgbModal);
  /** Parent injector untuk `NgbModalOptions.injector` (mengirim id halaman ke modal). */
  private readonly injector = inject(Injector);

  /** Route param `:id` dari `/pages/:id/edit`. */
  private readonly rawId = this.route.snapshot.paramMap.get('id');

  /** ID halaman, atau `null` saat param bukan angka (tidak ada yang bisa dimuat). */
  protected readonly pageId: number | null = toPageId(this.rawId);
  /** `/pages/:id/edit` dengan id bukan angka: tidak ada yang bisa dimuat atau disimpan. */
  protected readonly invalidId = this.pageId === null;

  /**
   * Tombol Back (`#page-back`): kembali ke layar asal lewat riwayat browser
   * (`goBack()` di `core/helpers/navigation.ts`), bukan `routerLink` tetap, karena
   * layar edit dibuka dari daftar `/pages` maupun dari kolom Page di `/posts`.
   */
  protected readonly goBack = goBack;

  protected readonly loading = signal(false);

  protected readonly submitting = signal(false);
  /** `ilock = 1` dari server: semua perubahan ditolak (423), jadi tombol Save dimatikan. */
  protected readonly locked = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  /** Pesan sukses setelah Add Post / Add Widget lewat modal. */
  protected readonly successMessage = signal<string | null>(null);
  /** Halaman yang dimuat pada mode ubah (subjudul + status kunci). */
  protected readonly page = signal<Page | null>(null);

  /** Semua halaman (maks. 100) untuk pilihan halaman induk. */
  private readonly allPages = signal<Page[]>([]);

  /** Nama file template dari `GET /themes` (nilai sah untuk `pages.themes`). */
  private readonly themeOptions = signal<string[]>([]);

  /** Post milik halaman ini: relasi `post.pagesId = pages.id` lewat `GET /pages/:id/posts`. */
  protected readonly posts = signal<Post[]>([]);
  protected readonly postsMeta = signal<PostListMeta | null>(null);
  protected readonly postsLoading = signal(false);
  protected readonly postsError = signal<string | null>(null);
  /** Halaman tabel posts yang sedang dibuka (1-based). */
  protected readonly postsPage = signal(1);

  /** Label rentang baris tabel posts ("Showing 1-10 of 25 posts"). */
  protected readonly postsRangeLabel = computed(() => {
    const meta = this.postsMeta();
    if (!meta || meta.total === 0) return 'No posts';

    const start = (meta.page - 1) * meta.limit + 1;
    const end = Math.min(meta.total, start + this.posts().length - 1);
    return `Showing ${start}-${end} of ${meta.total} posts`;
  });

  /** Widget milik halaman ini: relasi `widget.pagesId = pages.id` lewat `GET /pages/:id/widgets`. */
  protected readonly widgets = signal<Widget[]>([]);
  protected readonly widgetsMeta = signal<WidgetListMeta | null>(null);
  protected readonly widgetsLoading = signal(false);
  protected readonly widgetsError = signal<string | null>(null);
  /** Halaman tabel widgets yang sedang dibuka (1-based). */
  protected readonly widgetsPage = signal(1);

  /** Label rentang baris tabel widgets ("Showing 1-10 of 25 widgets"). */
  protected readonly widgetsRangeLabel = computed(() => {
    const meta = this.widgetsMeta();
    if (!meta || meta.total === 0) return 'No widgets';

    const start = (meta.page - 1) * meta.limit + 1;
    const end = Math.min(meta.total, start + this.widgets().length - 1);
    return `Showing ${start}-${end} of ${meta.total} widgets`;
  });

  /** Pilihan halaman induk; halaman yang sedang diubah tidak boleh menjadi induk dirinya sendiri. */
  protected readonly parentOptions = computed(() =>
    this.allPages().filter((item) => item.id !== this.pageId),
  );

  /**
   * Opsi select Themes: file `themes/view/*.ejs` dari `GET /themes`, ditambah
   * nilai `themes` halaman yang sedang diubah bila tidak ada di daftar (mis.
   * nilai lama `default` atau template yang filenya sudah dihapus) supaya
   * pilihan lama tidak hilang dari form.
   */
  protected readonly themeChoices = computed(() => {
    const options = this.themeOptions();
    const stored = (this.page()?.themes ?? '').trim().toLowerCase();
    if (stored && !options.includes(stored)) return [...options, stored].sort();
    return options;
  });

  protected readonly form = this.formBuilder.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(250)]],
    slug: ['', [Validators.maxLength(250), Validators.pattern(SLUG_PATTERN)]],
    url: ['', [Validators.maxLength(250), Validators.pattern(URL_PATTERN)]],
    pagesId: [0, [Validators.min(0)]],
    themes: [''],
    sorting: [999, [Validators.min(0), Validators.max(32767)]],
    status: ['1' as StatusOption],
    landingPage: ['0' as FlagOption],
    href: ['', [Validators.maxLength(250)]],
    hrefTargetBlank: [false],
    metadataDescription: ['', [Validators.maxLength(250)]],
    metadataKeywords: ['', [Validators.maxLength(250)]],
    metadataImage: ['', [Validators.maxLength(250)]],
  });

  ngOnInit(): void {
    if (this.invalidId) {
      this.errorMessage.set(`Invalid page id "${this.rawId}".`);
      return;
    }

    void this.loadParents();
    void this.loadThemes();
    void this.loadPage();
    void this.loadPosts();
    void this.loadWidgets();
  }

  /** MySQL datetime -> label lokal; implementasinya di `core/helpers/date.ts`. */
  protected readonly formatDateTime = formatDateTime;

  /** Label status post untuk badge tabel (1 = Published, 0 = Draft). */
  protected postStatusLabel(status: PostStatus): string {
    return POST_STATUS_LABELS[status] ?? 'Unknown';
  }

  /** Label status widget untuk badge tabel (1 = Active, 0 = Inactive). */
  protected widgetStatusLabel(status: WidgetStatus): string {
    return WIDGET_STATUS_LABELS[status] ?? 'Unknown';
  }

  protected reloadPosts(): void {
    void this.loadPosts();
  }

  protected onPostsPageChange(page: number): void {
    this.postsPage.set(page);
    void this.loadPosts();
  }

  protected reloadWidgets(): void {
    void this.loadWidgets();
  }

  protected onWidgetsPageChange(page: number): void {
    this.widgetsPage.set(page);
    void this.loadWidgets();
  }

  /**
   * Add Post: buka modal `PostCreate` (ng-bootstrap) dengan `lockedPagesId` = halaman
   * ini. Form hanya meminta Title; slug/status/sorting/publishedDate memakai default
   * server. Modal ditutup dengan post baru saat POST berhasil, lalu tabel post dimuat
   * ulang; kalau ditutup tanpa menyimpan (Cancel / Esc / klik backdrop) `ref.result`
   * ditolak dan tidak ada yang berubah.
   */
  protected async openAddPost(): Promise<void> {
    const id = this.pageId;
    if (id === null) return;

    this.errorMessage.set(null);
    this.successMessage.set(null);

    const ref = this.modalService.open(PostCreate, {
      centered: true,
      ariaLabelledBy: 'post-create-heading',
      injector: this.pageIdInjector(POST_CREATE_PAGES_ID, id),
    });

    try {
      const created = (await ref.result) as Post;
      this.successMessage.set(`Post "${created.title}" created.`);
      await this.loadPosts();
    } catch {
      // Modal ditutup tanpa menyimpan: biarkan tabel seperti apa adanya.
    }
  }

  /**
   * Add Widget: buka modal `WidgetCreate` (ng-bootstrap) dengan `pagesId` = halaman
   * ini. Form hanya meminta Title; category diisi dari title, h1 = title, dan
   * sorting/status/publishedDate memakai default server.
   */
  protected async openAddWidget(): Promise<void> {
    const id = this.pageId;
    if (id === null) return;

    this.errorMessage.set(null);
    this.successMessage.set(null);

    const ref = this.modalService.open(WidgetCreate, {
      centered: true,
      ariaLabelledBy: 'widget-create-heading',
      injector: this.pageIdInjector(WIDGET_CREATE_PAGES_ID, id),
    });

    try {
      const created = (await ref.result) as Widget;
      this.successMessage.set(`Widget "${created.title}" created.`);
      await this.loadWidgets();
    } catch {
      // Modal ditutup tanpa menyimpan: biarkan tabel seperti apa adanya.
    }
  }

  protected get name(): AbstractControl {
    return this.form.controls.name;
  }

  protected get slug(): AbstractControl {
    return this.form.controls.slug;
  }

  protected get url(): AbstractControl {
    return this.form.controls.url;
  }

  protected get sorting(): AbstractControl {
    return this.form.controls.sorting;
  }

  protected get href(): AbstractControl {
    return this.form.controls.href;
  }

  protected get metadataDescription(): AbstractControl {
    return this.form.controls.metadataDescription;
  }

  protected get metadataKeywords(): AbstractControl {
    return this.form.controls.metadataKeywords;
  }

  protected get metadataImage(): AbstractControl {
    return this.form.controls.metadataImage;
  }

  protected isInvalid(control: AbstractControl): boolean {
    return control.invalid && (control.touched || control.dirty);
  }

  protected async submit(): Promise<void> {
    const id = this.pageId;
    if (id === null) return;

    this.errorMessage.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.submitting.set(true);

    try {
      const payload = this.buildPayload();
      await firstValueFrom(this.pageService.update(id, payload));

      // Pesan sukses ditampilkan oleh halaman daftar lewat navigation state.
      const message = `Page "${payload.name}" updated.`;
      await this.router.navigate(['/pages'], { state: { pagesMessage: message } });
    } catch (error) {
      this.errorMessage.set(apiErrorMessage(error, 'Failed to save the page.'));
    } finally {
      this.submitting.set(false);
    }
  }

  /**
   * Cancel (`#page-cancel`): batalkan perubahan dan buka daftar `/pages` tanpa
   * pesan (berbeda dengan `Back` yang memakai riwayat browser).
   */
  protected cancel(): void {
    void this.router.navigate(['/pages']);
  }

  /**
   * Injector untuk modal Add Post / Add Widget: menyediakan token id halaman
   * (`POST_CREATE_PAGES_ID` / `WIDGET_CREATE_PAGES_ID`) karena ng-bootstrap v20
   * tidak lagi punya opsi `inputs` saat `NgbModal.open()`.
   */
  private pageIdInjector(token: InjectionToken<number>, pagesId: number): Injector {
    return Injector.create({
      providers: [{ provide: token, useValue: pagesId }],
      parent: this.injector,
    });
  }

  private async loadParents(): Promise<void> {
    try {
      // `presence: '1'`: halaman yang sudah di-soft delete tidak boleh muncul sebagai induk.
      const result = await firstValueFrom(
        this.pageService.list({ limit: PARENT_OPTION_LIMIT, presence: '1' }),
      );
      this.allPages.set(result.rows);
    } catch {
      // Pilihan halaman induk bersifat pelengkap; gagal di sini tidak boleh memblokir form.
    }
  }

  private async loadThemes(): Promise<void> {
    try {
      this.themeOptions.set(await firstValueFrom(this.pageService.themes()));
    } catch {
      // Pilihan themes bersifat pelengkap: nilai halaman tetap tampil lewat themeChoices().
    }
  }

  /**
   * Tabel "Posts on this page": `GET /pages/:id/posts` memaksa `pagesId` dari path
   * sehingga hanya post dengan `post.pagesId = pages.id` yang tampil. Gagal memuat
   * post tidak boleh memblokir form edit, jadi error disimpan di `postsError`.
   */
  private async loadPosts(): Promise<void> {
    const id = this.pageId;
    if (id === null) return;

    this.postsLoading.set(true);
    this.postsError.set(null);

    try {
      const result = await firstValueFrom(
        this.pageService.posts(id, { page: this.postsPage(), limit: POST_PAGE_SIZE }),
      );
      this.posts.set(result.rows);
      this.postsMeta.set(result.meta);
    } catch (error) {
      this.posts.set([]);
      this.postsMeta.set(null);
      this.postsError.set(apiErrorMessage(error, 'Failed to load the posts of this page.'));
    } finally {
      this.postsLoading.set(false);
    }
  }

  /**
   * Tabel "Widgets on this page": `GET /pages/:id/widgets` memaksa `pagesId` dari path
   * sehingga hanya widget dengan `widget.pagesId = pages.id` yang tampil (widget global
   * dengan `pagesId IS NULL` tidak ikut). Gagal memuat widget tidak boleh memblokir form
   * edit, jadi error disimpan di `widgetsError`.
   */
  private async loadWidgets(): Promise<void> {
    const id = this.pageId;
    if (id === null) return;

    this.widgetsLoading.set(true);
    this.widgetsError.set(null);

    try {
      const result = await firstValueFrom(
        this.pageService.widgets(id, { page: this.widgetsPage(), limit: WIDGET_PAGE_SIZE }),
      );
      this.widgets.set(result.rows);
      this.widgetsMeta.set(result.meta);
    } catch (error) {
      this.widgets.set([]);
      this.widgetsMeta.set(null);
      this.widgetsError.set(apiErrorMessage(error, 'Failed to load the widgets of this page.'));
    } finally {
      this.widgetsLoading.set(false);
    }
  }

  private async loadPage(): Promise<void> {
    const id = this.pageId;
    if (id === null) return;

    this.loading.set(true);

    try {
      const page = await firstValueFrom(this.pageService.detail(id));
      this.page.set(page);
      this.locked.set(page.ilock === 1);
      this.form.reset({
        name: page.name,
        slug: page.slug,
        url: page.url,
        pagesId: page.pagesId,
        themes: page.themes.trim().toLowerCase(),
        sorting: page.sorting,
        status: statusOption(page.status),
        landingPage: flagOption(page.landingPage),
        href: page.href,
        hrefTargetBlank: page.hrefTargetBlank === 1,
        metadataDescription: page.metadataDescription,
        metadataKeywords: page.metadataKeywords,
        metadataImage: page.metadataImage,
      });
    } catch (error) {
      this.errorMessage.set(apiErrorMessage(error, 'Failed to load the page.'));
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Request body follows page.validation.js.
   * Empty slug/url are omitted: the server keeps the existing values.
   */
  private buildPayload(): PageRequest {
    const raw = this.form.getRawValue();
    const payload: PageRequest = {
      name: raw.name.trim(),
      pagesId: Math.max(0, truncate(raw.pagesId, 0)),
      themes: raw.themes.trim(),
      sorting: truncate(raw.sorting, 999),
      status: toStatus(raw.status),
      landingPage: toFlag(raw.landingPage),
      href: raw.href.trim(),
      hrefTargetBlank: raw.hrefTargetBlank ? 1 : 0,
      metadataDescription: raw.metadataDescription.trim(),
      metadataKeywords: raw.metadataKeywords.trim(),
      metadataImage: raw.metadataImage.trim(),
    };

    const slug = raw.slug.trim();
    if (slug) payload.slug = slug;

    const url = raw.url.trim();
    if (url) payload.url = url;

    return payload;
  }
}

/** `null` when the `:id` param is missing or not a positive integer (reported as invalid). */
function toPageId(value: string | null): number | null {
  if (value === null) return null;

  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function toFlag(value: FlagOption): PageFlag {
  return value === '1' ? 1 : 0;
}

function flagOption(value: PageFlag): FlagOption {
  return value === 1 ? '1' : '0';
}

function toStatus(value: StatusOption): PageStatus {
  return value === '2' ? 2 : value === '1' ? 1 : 0;
}

function statusOption(value: PageStatus): StatusOption {
  return value === 2 ? '2' : value === 1 ? '1' : '0';
}

/** Clamp a number to the server sorting range (0-32767); empty values use the fallback. */
function truncate(value: number, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(32767, Math.max(0, Math.trunc(parsed)));
}
