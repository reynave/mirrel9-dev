import { Injectable, inject } from '@angular/core';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { FileEntry } from '../../core/models/file.model';
import { FileManagerDialog } from './file-manager-dialog';

/**
 * File Manager sebagai modal popup yang bisa dibuka dari layar mana pun.
 *
 * ```ts
 * private readonly fileManagerModal = inject(FileManagerModalService);
 *
 * protected async pickImage(): Promise<void> {
 *   const picked = await this.fileManagerModal.open();
 *   if (picked) this.form.controls.img.setValue(picked.url);
 * }
 * ```
 *
 * `open()` mengembalikan `FileEntry` yang dipilih (`picked.url` =
 * `/upload/images/banner.jpg`, siap disimpan ke field `img`), atau `null` saat
 * dialog ditutup tanpa memilih (Esc, tombol Close, klik backdrop) sehingga
 * pemanggil tidak perlu mengubah nilai apa pun. Dialog memakai `FileManager`
 * yang sama dengan layar `/file-manager` (`FileManagerDialog`), jadi folder,
 * upload, paste, rename, dan delete tetap bekerja di dalamnya.
 */
@Injectable({ providedIn: 'root' })
export class FileManagerModalService {
  private readonly modalService = inject(NgbModal);

  /**
   * Buka dialog File Manager dan tunggu pilihan pemakai. `size: 'xl'` +
   * `scrollable` supaya tabel file punya ruang; `ariaLabelledBy` menunjuk judul
   * dialog (`#fm-dialog-title`) untuk pembaca layar.
   */
  async open(): Promise<FileEntry | null> {
    const ref = this.modalService.open(FileManagerDialog, {
      size: 'xl',
      centered: true,
      scrollable: true,
      ariaLabelledBy: 'fm-dialog-title',
    });

    try {
      return (await ref.result) as FileEntry;
    } catch {
      // Dismissed: Esc, tombol Close, atau klik backdrop.
      return null;
    }
  }
}
