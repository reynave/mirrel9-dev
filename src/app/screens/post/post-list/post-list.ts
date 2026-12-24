import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgbAlert, NgbModal, NgbPagination } from '@ng-bootstrap/ng-bootstrap';
import { firstValueFrom } from 'rxjs';
import { apiErrorMessage } from '../../../core/helpers/api-error';
import { formatDateTime } from '../../../core/helpers/date';
import { Post, PostListMeta, PostStatus, PostStatusFilter } from '../../../core/models/post.model';
import { PostService } from '../../../core/services/post.service';
import { PostCreate } from '../post-create/post-create';

/** Rows per page in the posts table. */
const PAGE_SIZE = 10;

/** Label status post (1 = published, 0 = draft) untuk badge status. */
const POST_STATUS_LABELS: Record<PostStatus, string> = {
  1: 'Published',
  0: 'Draft',
};

/**
 * Daftar semua post (tabel `post`) untuk layar `/posts`: satu tabel lintas
 * halaman dengan filter status + pencarian judul/slug dan pagination.
 *
 * Data diambil dari `GET /posts` (`PostService.list()`). Route itu
 * `optionalAuthenticate`: user CMS melihat draft + published, tamu hanya
 * `status = 1`. Tombol Add Post membuka modal ng-bootstrap (`PostCreate`) yang
 * hanya meminta Title + Page. Judul post dan tombol `Open` menuju halaman detail
 * yang sudah ada di `/posts/:id` (`screens/post/post-detail`), sedangkan nama
 * halaman di kolom Page menuju form edit halamannya (`/pages/:pagesId/edit`).
 */
@Component({
  selector: 'app-post-list',
  imports: [RouterLink, NgbAlert, NgbPagination],
  templateUrl: './post-list.html',
  styleUrl: './post-list.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostList implements OnInit {
  private readonly postService = inject(PostService);
  private readonly modalService = inject(NgbModal);

  protected readonly rows = signal<Post[]>([]);
  protected readonly meta = signal<PostListMeta | null>(null);
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);

  protected readonly search = signal('');
  protected readonly statusFilter = signal<PostStatusFilter>('all');
  protected readonly currentPage = signal(1);

  protected readonly rangeLabel = computed(() => {
    const meta = this.meta();
    if (!meta || meta.total === 0) return 'No data';

    const start = (meta.page - 1) * meta.limit + 1;
    const end = Math.min(meta.total, start + this.rows().length - 1);
    return `Showing ${start}-${end} of ${meta.total} posts`;
  });

  ngOnInit(): void {
    void this.loadPosts();
  }

  /** MySQL datetime -> label lokal; implementasinya di `core/helpers/date.ts`. */
  protected readonly formatDateTime = formatDateTime;

  /** Status label shown inside the table badge (1 = Published, 0 = Draft). */
  protected postStatusLabel(status: PostStatus): string {
    return POST_STATUS_LABELS[status] ?? 'Unknown';
  }

  /** Path publik kanonik `/<pageSlug>/<postSlug>` (hanya info, bukan link). */
  protected canonicalPath(post: Post): string {
    const pageSlug = (post.pageSlug ?? '').trim();
    return pageSlug ? `/${pageSlug}/${post.slug}` : `/${post.slug}`;
  }

  /**
   * Add Post: buka modal `PostCreate` (ng-bootstrap). Modal ditutup dengan post
   * baru saat POST berhasil; kalau ditutup tanpa menyimpan (Cancel / Esc / klik
   * backdrop) `ref.result` ditolak dan tidak ada yang berubah.
   */
  protected async openCreate(): Promise<void> {
    this.errorMessage.set(null);
    this.successMessage.set(null);

    const ref = this.modalService.open(PostCreate, {
      centered: true,
      ariaLabelledBy: 'post-create-heading',
    });

    try {
      const created = (await ref.result) as Post;
      this.successMessage.set(`Post "${created.title}" created.`);
      await this.loadPosts();
    } catch {
      // Modal ditutup tanpa menyimpan: biarkan daftar seperti apa adanya.
    }
  }

  protected onSearchInput(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  protected onSearchSubmit(): void {
    this.currentPage.set(1);
    void this.loadPosts();
  }

  protected onStatusFilterChange(event: Event): void {
    this.statusFilter.set(readStatusFilter(event));
    this.currentPage.set(1);
    void this.loadPosts();
  }

  protected onPageChange(page: number): void {
    this.currentPage.set(page);
    void this.loadPosts();
  }

  protected resetFilters(): void {
    this.search.set('');
    this.statusFilter.set('all');
    this.currentPage.set(1);
    void this.loadPosts();
  }

  private async loadPosts(): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set(null);

    try {
      const result = await firstValueFrom(
        this.postService.list({
          page: this.currentPage(),
          limit: PAGE_SIZE,
          search: this.search().trim() || undefined,
          status: this.statusFilter(),
        }),
      );

      this.rows.set(result.rows);
      this.meta.set(result.meta);

      // Data can shrink after filtering: move to the last available page.
      const targetPage =
        result.meta && result.meta.totalPages > 0
          ? Math.min(this.currentPage(), result.meta.totalPages)
          : 1;

      if (targetPage !== this.currentPage()) {
        this.currentPage.set(targetPage);
        await this.loadPosts();
      }
    } catch (error) {
      this.rows.set([]);
      this.meta.set(null);
      this.errorMessage.set(apiErrorMessage(error, 'Failed to load the posts.'));
    } finally {
      this.loading.set(false);
    }
  }
}

function readStatusFilter(event: Event): PostStatusFilter {
  const value = (event.target as HTMLSelectElement).value;
  return value === '0' || value === '1' ? value : 'all';
}
