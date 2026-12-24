import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgbActiveModal, NgbAlert } from '@ng-bootstrap/ng-bootstrap';
import { firstValueFrom } from 'rxjs';
import { apiErrorMessage } from '../../../core/helpers/api-error';
import { Page, PageCreateRequest, PageStatus } from '../../../core/models/page.model';
import { PageService } from '../../../core/services/page.service';

/** Maximum `limit` accepted by the REST API; used to load parent page options. */
const PARENT_OPTION_LIMIT = 100;

type StatusOption = '0' | '1' | '2';

/**
 * Isi modal "Add Page" (ng-bootstrap, dibuka oleh halaman `pages`): form sengaja
 * dibuat simple, hanya Name (wajib), Parent page, Themes, dan Status. Field lain
 * memakai default server (`POST /pages`): slug/url dibuat dari name, sorting 999,
 * landingPage 0, presence 1.
 *
 * Setelah POST berhasil modal ditutup dengan halaman baru (`activeModal.close(page)`)
 * sehingga halaman daftar bisa menampilkan pesan sukses dan memuat ulang tabel.
 */
@Component({
  selector: 'app-pages-create',
  imports: [ReactiveFormsModule, NgbAlert],
  templateUrl: './pages-create.html',
  styleUrl: './pages-create.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PagesCreate implements OnInit {
  private readonly pageService = inject(PageService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly activeModal = inject(NgbActiveModal);

  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  /** Semua halaman (maks. 100) untuk pilihan halaman induk. */
  private readonly allPages = signal<Page[]>([]);

  protected readonly parentOptions = computed(() => this.allPages());

  /** Nama file template dari `GET /themes` (nilai sah untuk `pages.themes`). */
  protected readonly themeOptions = signal<string[]>([]);

  protected readonly form = this.formBuilder.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(250)]],
    pagesId: [0, [Validators.min(0)]],
    themes: [''],
    status: ['1' as StatusOption],
  });

  ngOnInit(): void {
    void this.loadParents();
    void this.loadThemes();
  }

  protected get name(): AbstractControl {
    return this.form.controls.name;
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
      const payload: PageCreateRequest = {
        name: raw.name.trim(),
        pagesId: truncate(raw.pagesId, 0),
        themes: raw.themes.trim(),
        status: toStatus(raw.status),
      };

      const created = await firstValueFrom(this.pageService.create(payload));
      // Pesan sukses + reload tabel diurus oleh `Pages` setelah modal ditutup.
      this.activeModal.close(created);
    } catch (error) {
      this.errorMessage.set(apiErrorMessage(error, 'Failed to save the page.'));
    } finally {
      this.submitting.set(false);
    }
  }

  /** Cancel / tombol X: tutup modal tanpa menyimpan apa pun. */
  protected cancel(): void {
    this.activeModal.dismiss('cancel');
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
      // Pilihan themes bersifat pelengkap: saat gagal, select tetap berisi opsi Default (pages.ejs).
    }
  }
}

function toStatus(value: StatusOption): PageStatus {
  return value === '2' ? 2 : value === '1' ? 1 : 0;
}

/** Keep `pagesId` a non-negative integer; empty/invalid values fall back to the root (0). */
function truncate(value: number, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(0, Math.trunc(parsed));
}
