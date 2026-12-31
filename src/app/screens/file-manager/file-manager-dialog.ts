import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { FileEntry } from '../../core/models/file.model';
import { FileManager } from './file-manager';

/**
 * File Manager di dalam modal: panel yang sama dengan layar `/file-manager`
 * (`FileManager` dengan `pickMode` aktif) dibungkus header + tombol Close.
 *
 * Dibuka lewat `FileManagerModalService.open()`, bukan langsung: service itu
 * yang mengembalikan `FileEntry` pilihan pemakai (atau `null` saat dialog
 * ditutup tanpa memilih), sehingga layar mana pun cukup menulis
 *
 * ```ts
 * const picked = await this.fileManagerModal.open();
 * if (picked) this.form.controls.img.setValue(picked.url);
 * ```
 *
 * Modal Preview / Upload / New Folder / Rename / Delete milik panel tetap
 * berfungsi di dalam dialog ini (ng-bootstrap menumpuk modal).
 */
@Component({
  selector: 'app-file-manager-dialog',
  imports: [FileManager],
  templateUrl: './file-manager-dialog.html',
  styleUrl: './file-manager-dialog.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FileManagerDialog {
  private readonly activeModal = inject(NgbActiveModal);

  /** Tombol `Choose` di tabel: tutup dialog dengan file yang dipilih. */
  protected choose(file: FileEntry): void {
    void this.activeModal.close(file);
  }

  /** Tombol Close / batal: tutup dialog tanpa memilih (`open()` -> `null`). */
  protected dismiss(): void {
    void this.activeModal.dismiss('cancel');
  }
}
