import {
  ChangeDetectionStrategy,
  Component,
  InjectionToken,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgbActiveModal, NgbAlert } from '@ng-bootstrap/ng-bootstrap';
import { firstValueFrom } from 'rxjs';
import { apiErrorMessage } from '../../../core/helpers/api-error';
import { Page } from '../../../core/models/page.model';
import { Post, PostCreateRequest } from '../../../core/models/post.model';
import { PageService } from '../../../core/services/page.service';
import { PostService } from '../../../core/services/post.service';

/** Maximum `limit` accepted by the REST API; used to load the page options. */
const PAGE_OPTION_LIMIT = 100;

/**
 * Token data modal "Add Post": id halaman induk yang dikunci. Diisi pemanggil
 * lewat `NgbModal.open(PostCreate, { injector })` (mis. `PagesDetail`), sehingga
 * pilihan Page disembunyikan dan post otomatis masuk ke halaman tersebut.
 */
export const POST_CREATE_PAGES_ID = new InjectionToken<number>('POST_CREATE_PAGES_ID');

/**
 * Isi modal "Add Post" (ng-bootstrap, dibuka oleh `PostList`): form sengaja
 * dibuat simple, hanya Title (wajib) dan Page. Field lain memakai default
 * server (`POST /posts`): slug dibuat dari title, status 1 (published),
 * sorting 999, publishedDate sekarang, content/h1..h6/img kosong.
 *
 * Saat dibuka dari halaman detail page (`PagesDetail`), `POST_CREATE_PAGES_ID`
 * diisi id halaman yang sedang dibuka: pilihan Page disembunyikan sehingga form
 * hanya berisi Title dan post otomatis masuk ke halaman tersebut.
 *
 * Setelah POST berhasil modal ditutup dengan post baru (`activeModal.close(post)`)
 * sehingga daftar post bisa menampilkan pesan sukses dan memuat ulang tabel.
 */
@Component({
  selector: 'app-post-create',
  imports: [ReactiveFormsModule, NgbAlert],
  templateUrl: './post-create.html',
  styleUrl: './post-create.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostCreate implements OnInit {
  private readonly postService = inject(PostService);
  private readonly pageService = inject(PageService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly activeModal = inject(NgbActiveModal);

  /**
   * Halaman induk yang dikunci (dari `POST_CREATE_PAGES_ID`), null bila modal
   * dibuka tanpa halaman tetap (mis. dari daftar `/posts`).
   */
  private readonly lockedPagesId = inject(POST_CREATE_PAGES_ID, { optional: true });

  /** `true` saat halaman sudah ditentukan pemanggil: pilihan Page disembunyikan. */
  protected readonly pageLocked = this.lockedPagesId !== null;

  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  /** Semua halaman (maks. 100) untuk pilihan halaman post. */
  protected readonly pageOptions = signal<Page[]>([]);

  protected readonly form = this.formBuilder.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(250)]],
    pagesId: [0, [Validators.min(0)]],
  });

  ngOnInit(): void {
    if (!this.pageLocked) {
      void this.loadPages();
      return;
    }

    // Halaman sudah ditentukan pemanggil: tidak perlu memuat daftar halaman.
    this.form.controls.pagesId.setValue(truncate(this.lockedPagesId ?? 0, 0));
  }

  protected get title(): AbstractControl {
    return this.form.controls.title;
  }

  protected isInvalid(control: AbstractControl): boolean {
    return control.invalid && (control.touched || control.dirty);
  }

  protected async submit(): Promise<void> {
    this.errorMessage.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.submitting.set(true);

    try {
      const raw = this.form.getRawValue();
      const payload: PostCreateRequest = {
        title: raw.title.trim(),
        pagesId: truncate(raw.pagesId, 0),
      };

      const created = await firstValueFrom(this.postService.create(payload));
      // Pesan sukses + reload tabel diurus oleh `PostList` setelah modal ditutup.
      this.activeModal.close(created);
    } catch (error) {
      this.errorMessage.set(apiErrorMessage(error, 'Failed to save the post.'));
    } finally {
      this.submitting.set(false);
    }
  }

  /** Cancel / tombol X: tutup modal tanpa menyimpan apa pun. */
  protected cancel(): void {
    this.activeModal.dismiss('cancel');
  }

  private async loadPages(): Promise<void> {
    try {
      // `presence: '1'`: halaman yang sudah di-soft delete tidak boleh dipilih sebagai induk post.
      const result = await firstValueFrom(
        this.pageService.list({ limit: PAGE_OPTION_LIMIT, presence: '1' }),
      );
      this.pageOptions.set(result.rows);
    } catch {
      // Pilihan halaman bersifat pelengkap; gagal di sini tidak boleh memblokir form.
    }
  }
}

/** Keep `pagesId` a non-negative integer; empty/invalid values fall back to "no page" (0). */
function truncate(value: number, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(0, Math.trunc(parsed));
}
