import { ChangeDetectionStrategy, Component, InjectionToken, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgbActiveModal, NgbAlert } from '@ng-bootstrap/ng-bootstrap';
import { firstValueFrom } from 'rxjs';
import { apiErrorMessage } from '../../../core/helpers/api-error';
import { Widget, WidgetCreateRequest } from '../../../core/models/widget.model';
import { WidgetService } from '../../../core/services/widget.service';

/**
 * Token data modal "Add Widget": id halaman induk widget. Diisi pemanggil lewat
 * `NgbModal.open(WidgetCreate, { injector })` (mis. `PagesDetail`), sehingga modal
 * tidak perlu meminta pilihan halaman.
 */
export const WIDGET_CREATE_PAGES_ID = new InjectionToken<number>('WIDGET_CREATE_PAGES_ID');

/**
 * Isi modal "Add Widget" (ng-bootstrap, dibuka oleh `PagesDetail`): form sengaja
 * dibuat simple, hanya Title (wajib). Field lain mengikuti aturan/default server
 * (`POST /widgets`): `category` diisi dari title (server mewajibkan category),
 * `pagesId` = halaman yang sedang dibuka, `h1` = title, `sorting` 999,
 * `status` 1 (aktif), `publishedDate` sekarang, `href`/`content`/`img` kosong.
 *
 * Setelah POST berhasil modal ditutup dengan widget baru (`activeModal.close(widget)`)
 * sehingga halaman detail bisa menampilkan pesan sukses dan memuat ulang tabel.
 */
@Component({
  selector: 'app-widget-create',
  imports: [ReactiveFormsModule, NgbAlert],
  templateUrl: './widget-create.html',
  styleUrl: './widget-create.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WidgetCreate {
  private readonly widgetService = inject(WidgetService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly activeModal = inject(NgbActiveModal);

  /**
   * Halaman induk widget (`pages.id`), diisi pemanggil lewat
   * `NgbModal.open(WidgetCreate, { injector })` dengan provider
   * `WIDGET_CREATE_PAGES_ID`.
   */
  private readonly pagesId = inject(WIDGET_CREATE_PAGES_ID);

  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly form = this.formBuilder.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(250)]],
  });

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
      const title = this.form.getRawValue().title.trim();
      const payload: WidgetCreateRequest = {
        title,
        // `category` wajib di server; widget baru tanpa kategori memakai title-nya.
        category: title,
        pagesId: toPagesId(this.pagesId),
      };

      const created = await firstValueFrom(this.widgetService.create(payload));
      // Pesan sukses + reload tabel diurus oleh `PagesDetail` setelah modal ditutup.
      this.activeModal.close(created);
    } catch (error) {
      this.errorMessage.set(apiErrorMessage(error, 'Failed to save the widget.'));
    } finally {
      this.submitting.set(false);
    }
  }

  /** Cancel / tombol X: tutup modal tanpa menyimpan apa pun. */
  protected cancel(): void {
    this.activeModal.dismiss('cancel');
  }
}

/** Keep `pagesId` a non-negative integer; empty/invalid values fall back to 0 (global widget). */
function toPagesId(value: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, Math.trunc(parsed)) : 0;
}
