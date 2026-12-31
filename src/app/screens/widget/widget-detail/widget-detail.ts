import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NgbAlert, NgbDateStruct, NgbInputDatepicker } from '@ng-bootstrap/ng-bootstrap';
import { QuillEditorComponent } from 'ngx-quill';
import type { QuillModules, QuillToolbarConfig } from 'ngx-quill';
import type Quill from 'quill';
import type Toolbar from 'quill/modules/toolbar';
import { firstValueFrom } from 'rxjs';
import { apiErrorMessage } from '../../../core/helpers/api-error';
import { formatDateTime } from '../../../core/helpers/date';
import { goBack } from '../../../core/helpers/navigation';
import { Widget, WidgetStatus, WidgetUpdateRequest } from '../../../core/models/widget.model';
import { UploadService } from '../../../core/services/upload.service';
import { WidgetService } from '../../../core/services/widget.service';
import { FileManagerModalService } from '../../file-manager/file-manager-modal.service';

/** Label status widget (1 = aktif/tampil di situs, 0 = nonaktif) untuk badge status. */
const WIDGET_STATUS_LABELS: Record<WidgetStatus, string> = {
  1: 'Active',
  0: 'Inactive',
};

/** Field heading widget yang bisa diubah dan ditampilkan pada kartu "Headings". */
const HEADING_FIELDS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const;

/** Jam default untuk `publishedDate` saat data tersimpan tidak punya bagian waktu. */
const DEFAULT_TIME = '00:00:00';

/**
 * Format Quill yang dipertahankan `cleanHtml()` server (server/system/helper/sanitize.js):
 * `p/strong/em/u/s/h1..h6/ul/ol/li/blockquote/code/pre/a/img`. Format lain (warna,
 * align, font, script, video, formula, checklist) dibuang server saat disimpan jadi
 * tidak ditawarkan di toolbar.
 */
const QUILL_FORMATS = [
  'bold',
  'italic',
  'underline',
  'strike',
  'blockquote',
  'code',
  'code-block',
  'header',
  'list',
  'link',
  'image',
];

/** Toolbar editor mengikuti `TOOLBAR_FULL` CMS server, dibatasi `QUILL_FORMATS`. */
const QUILL_TOOLBAR: QuillToolbarConfig = [
  [{ header: [1, 2, 3, 4, 5, 6, false] }],
  ['bold', 'italic', 'underline', 'strike'],
  [{ list: 'ordered' }, { list: 'bullet' }],
  ['blockquote', 'code-block'],
  ['link', 'image'],
  ['clean'],
];

/** URL gambar yang lolos `allowedSchemes` server: http(s) absolut atau path relatif `/...`. */
const IMAGE_URL_PATTERN = /^(https?:\/\/|\/(?!\/))/i;

/**
 * `src` gambar yang dibuang `cleanHtml()` saat HTML disimpan, jadi gambar
 * `data:`/`blob:` harus diunggah dulu dan `src`-nya diganti URL `/upload/clipboard/...`.
 */
const EMBEDDED_IMAGE_SRC_PATTERN = /^(data:image\/|blob:)/i;

/** Paste HTML kaya (Word, Google Docs, halaman web) yang membawa gambar `data:`/`blob:`. */
const EMBEDDED_IMAGE_HTML_PATTERN = /<img\b[^>]*\bsrc\s*=\s*["']?(?:data:image\/|blob:)/i;

/**
 * Jeda (ms) sebelum mengganti gambar `data:`/`blob:`: event paste harus selesai
 * dulu supaya Quill sudah memasukkan HTML-nya ke delta editor (sama dengan
 * `cms-editor.js` server).
 */
const EMBEDDED_IMAGE_REPLACE_DELAY = 80;

/**
 * Halaman detail sekaligus form edit widget: `/widgets/:id`. Dibuka dari judul
 * widget di tabel "Widgets on this page" pada halaman edit Page (`pages-detail`).
 *
 * Field yang bisa diubah mengikuti `PUT /api/v1/widgets/:id`
 * (server/system/validation/widget.validation.js): `category` (wajib), `title`,
 * `href`, `img`, heading `h1`..`h6`, `publishedDate`, dan `content`. `pagesId`,
 * `sorting`, dan `status` tidak dikirim supaya nilai tersimpan tidak tertimpa —
 * ketiganya hanya tampil sebagai info. Setelah simpan, widget di layar diganti
 * hasil response server karena `content` sudah dibersihkan server (`cleanHtml`).
 *
 * `content` diedit dengan Quill (`ngx-quill`, lazy chunk), sama seperti
 * `post-detail`. Nilai form selalu HTML semantik dari `getSemanticHTML()` supaya
 * markup yang dikirim sama dengan format yang dipakai CMS server (EJS) dan lolos
 * `cleanHtml()`.
 *
 * Gambar yang di-paste dari clipboard (screenshot, "Copy image", atau HTML kaya
 * berisi gambar `data:`/`blob:`) diunggah ke `POST /api/v1/uploads/clipboard`
 * (`UploadService`) dengan `tableName: 'widget'`, lalu URL relatif
 * `/upload/clipboard/...` dari server yang disisipkan ke editor — `cleanHtml()`
 * membuang `data:`/`blob:`, jadi gambar tidak boleh ditempel sebagai base64.
 */
@Component({
  selector: 'app-widget-detail',
  imports: [ReactiveFormsModule, RouterLink, NgbAlert, NgbInputDatepicker, QuillEditorComponent],
  templateUrl: './widget-detail.html',
  styleUrl: './widget-detail.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WidgetDetail implements OnInit {
  private readonly widgetService = inject(WidgetService);
  private readonly uploadService = inject(UploadService);
  private readonly fileManagerModal = inject(FileManagerModalService);
  private readonly route = inject(ActivatedRoute);
  private readonly formBuilder = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  /** Lepas listener `paste` milik editor aktif; diisi saat editor dibuat. */
  private detachPasteListener: (() => void) | null = null;

  /**
   * Shortcut simpan `Ctrl+S` (Windows/Linux) atau `Cmd+S` (macOS), sama seperti
   * `post-detail`: listener dipasang di `document` fase capture supaya tetap jalan
   * saat fokus ada di input, datepicker, maupun editor Quill; `editing()` membuatnya
   * hanya aktif di mode edit. `preventDefault()` mencegah dialog "Save Page" browser,
   * lalu penyimpanan memakai alur `submit()` yang sama dengan tombol Save.
   */
  private readonly onSaveShortcut = (event: KeyboardEvent): void => {
    if (!this.editing()) return;

    const isSaveKey =
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.shiftKey &&
      (event.key.toLowerCase() === 's' || event.code === 'KeyS');
    if (!isSaveKey) return;

    event.preventDefault();
    if (this.submitting()) return;

    void this.submit();
  };

  constructor() {
    // Listener paste dipasang di `document` (fase capture), jadi harus dilepas
    // saat layar ditutup supaya tidak menahan editor yang sudah dibuang.
    this.destroyRef.onDestroy(() => this.detachPasteListener?.());

    // Shortcut Ctrl+S ikut dipasang di `document` (fase capture) dan dilepas
    // saat layar ditutup; handler sendiri yang memeriksa mode edit.
    document.addEventListener('keydown', this.onSaveShortcut, true);
    this.destroyRef.onDestroy(() =>
      document.removeEventListener('keydown', this.onSaveShortcut, true),
    );
  }

  /** Route param `:id` dari `/widgets/:id`. */
  private readonly rawId = this.route.snapshot.paramMap.get('id');

  /** ID widget, atau `null` saat param bukan angka (tidak ada yang bisa dimuat). */
  protected readonly widgetId: number | null = toWidgetId(this.rawId);
  /** `/widgets/:id` dengan id bukan angka: tidak ada yang bisa dimuat. */
  protected readonly invalidId = this.widgetId === null;

  protected readonly loading = signal(false);
  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  /** Pesan sukses setelah `PUT /widgets/:id` berhasil. */
  protected readonly savedMessage = signal<string | null>(null);
  /**
   * Mode edit: `false` = tampilan baca (default setelah load / simpan), `true` =
   * form edit terbuka. Form + editor Quill hanya dirender di mode edit.
   */
  protected readonly editing = signal(false);
  /** Sedang mengunggah gambar clipboard; paste lain diabaikan sampai selesai. */
  protected readonly uploadingImages = signal(false);
  /** Pesan sukses unggah gambar clipboard di bawah editor. */
  protected readonly uploadMessage = signal<string | null>(null);
  protected readonly widget = signal<Widget | null>(null);

  /** MySQL datetime -> label lokal; implementasinya di `core/helpers/date.ts`. */
  protected readonly formatDateTime = formatDateTime;

  /** Daftar field heading untuk input h1..h6 di form. */
  protected readonly headingFields = HEADING_FIELDS;

  /** Modul Quill yang dipakai editor `content` (toolbar dibatasi format server). */
  protected readonly quillModules: QuillModules = { toolbar: QUILL_TOOLBAR };

  /** Format Quill yang diizinkan; format lain tidak bisa dibuat lewat toolbar. */
  protected readonly quillFormats = QUILL_FORMATS;

  /**
   * Form edit: hanya field yang boleh diubah di `PUT /widgets/:id`. `publishedDate`
   * memakai `NgbDateStruct` (datepicker ng-bootstrap) dan jam dipisah di
   * `publishedTime` supaya bagian waktu MySQL DATETIME tidak hilang.
   */
  protected readonly form = this.formBuilder.nonNullable.group({
    category: ['', [Validators.required, Validators.maxLength(250)]],
    title: ['', [Validators.maxLength(250)]],
    href: ['', [Validators.maxLength(250)]],
    img: [''],
    publishedDate: this.formBuilder.control<NgbDateStruct | null>(null),
    publishedTime: [DEFAULT_TIME],
    h1: [''],
    h2: [''],
    h3: [''],
    h4: [''],
    h5: [''],
    h6: [''],
    content: [''],
  });

  /** Nilai form terbaru supaya preview heading ikut berubah saat mengetik. */
  private readonly formValue = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  /** Heading h1-h6 yang terisi di form; heading kosong tidak ditampilkan. */
  protected readonly headings = computed(() => {
    const value = this.formValue();

    return HEADING_FIELDS.map((field) => ({
      field,
      value: (value[field] ?? '').trim(),
    })).filter((item) => item.value.length > 0);
  });

  /** `content` tersimpan kosong tidak perlu dirender sebagai HTML. */
  protected readonly hasContent = computed(() => (this.widget()?.content ?? '').trim().length > 0);

  /**
   * Tombol Back (`#widget-back`): kembali ke layar asal lewat riwayat browser
   * (`goBack()` di `core/helpers/navigation.ts`), bukan `routerLink` tetap, karena
   * layar ini dibuka dari tabel widget di `/pages/:id/edit`.
   */
  protected readonly goBack = goBack;

  ngOnInit(): void {
    if (this.invalidId) {
      this.errorMessage.set(`Invalid widget id "${this.rawId}".`);
      return;
    }

    void this.load();
  }

  /** Label status widget untuk badge (1 = Active, 0 = Inactive). */
  protected widgetStatusLabel(status: WidgetStatus): string {
    return WIDGET_STATUS_LABELS[status] ?? 'Unknown';
  }

  protected get category(): AbstractControl {
    return this.form.controls.category;
  }

  protected get title(): AbstractControl {
    return this.form.controls.title;
  }

  protected get href(): AbstractControl {
    return this.form.controls.href;
  }

  protected isInvalid(control: AbstractControl): boolean {
    return control.invalid && (control.touched || control.dirty);
  }

  /**
   * Pasang handler toolbar + paste clipboard setelah Quill dibuat (hanya dipanggil
   * saat mode edit terbuka, karena form + editor tidak dirender di tampilan baca).
   * Perilakunya sama dengan `post-detail`: tombol image meminta URL, paste gambar
   * biner/HTML kaya diunggah ke `/uploads/clipboard` dengan `tableName=widget`.
   */
  protected onEditorCreated(editor: Quill): void {
    this.attachPasteListener(editor);

    const toolbar = editor.getModule('toolbar') as Toolbar | undefined;
    if (!toolbar) return;

    toolbar.addHandler('image', () => {
      const answer = window.prompt('Image URL (https://... or /upload/...)');
      if (answer === null) return;

      const value = answer.trim();
      if (!IMAGE_URL_PATTERN.test(value)) {
        this.errorMessage.set('Image URL must start with http://, https:// or /.');
        return;
      }

      const range = editor.getSelection(true);
      const index = range ? range.index : editor.getLength();
      editor.insertEmbed(index, 'image', value, 'user');
      editor.setSelection(index + 1, 0, 'silent');
    });
  }

  /**
   * Listener `paste` fase capture di `document`, sama seperti `cms-editor.js`
   * server: hanya event yang targetnya di dalam `.ql-editor` milik editor ini
   * yang ditangani, dan listener lama dilepas saat editor dibuat ulang.
   */
  private attachPasteListener(editor: Quill): void {
    this.detachPasteListener?.();

    const onPasteCapture = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Node) || (target !== editor.root && !editor.root.contains(target))) {
        return;
      }

      const clipboardEvent = event as ClipboardEvent;
      const files = clipboardImageFiles(clipboardEvent);
      if (files.length > 0) {
        // Paste biner (screenshot / "Copy image"): Quill tidak boleh ikut mempaste
        // file-nya, gambar disisipkan sendiri setelah upload selesai.
        event.preventDefault();
        event.stopPropagation();

        const range = editor.getSelection(true);
        const index = range ? range.index : editor.getLength();
        void this.insertUploadedImages(editor, files, index);
        return;
      }

      // Paste HTML kaya: Quill mempaste dulu, gambar `data:`/`blob:` di dalamnya
      // diunggah setelah itu lalu `src`-nya diganti URL `/upload/clipboard/...`.
      const html = clipboardEvent.clipboardData?.getData('text/html') ?? '';
      if (EMBEDDED_IMAGE_HTML_PATTERN.test(html)) {
        window.setTimeout(
          () => void this.replaceEmbeddedImages(editor),
          EMBEDDED_IMAGE_REPLACE_DELAY,
        );
      }
    };

    document.addEventListener('paste', onPasteCapture, true);
    this.detachPasteListener = () => document.removeEventListener('paste', onPasteCapture, true);
  }

  /**
   * Unggah file gambar clipboard satu per satu (endpoint hanya menerima satu field
   * `image` per request) lalu sisipkan URL relatif hasil server sebagai embed
   * gambar Quill mulai `index`. Satu file gagal tidak menghentikan file lain.
   */
  private async insertUploadedImages(editor: Quill, files: File[], index: number): Promise<void> {
    const tableId = this.widgetId;
    if (tableId === null || this.uploadingImages()) return;

    this.uploadingImages.set(true);
    this.uploadMessage.set(null);

    let cursor = Number.isInteger(index) ? Math.max(0, index) : editor.getLength();
    let uploaded = 0;
    let lastError: unknown = null;

    try {
      for (const file of files) {
        try {
          const upload = await firstValueFrom(
            this.uploadService.uploadClipboardImage(file, {
              tableName: 'widget',
              tableField: 'content',
              tableId,
            }),
          );
          editor.insertEmbed(cursor, 'image', upload.url, 'user');
          cursor += 1;
          uploaded += 1;
        } catch (error) {
          lastError = error;
        }
      }

      if (uploaded > 0) editor.setSelection(cursor, 0, 'silent');
    } finally {
      this.uploadingImages.set(false);
    }

    this.reportUploadResult(uploaded, lastError);
  }

  /**
   * Ganti gambar `data:`/`blob:` hasil paste HTML dengan URL `/upload/clipboard/...`.
   * Delta diubah dari gambar terakhir ke pertama supaya indeks gambar di depannya
   * tetap valid.
   */
  private async replaceEmbeddedImages(editor: Quill): Promise<void> {
    const tableId = this.widgetId;
    if (tableId === null || this.uploadingImages()) return;

    const targets: { index: number; src: string }[] = [];
    let offset = 0;

    for (const op of editor.getContents().ops) {
      const insert = op.insert;
      if (insert && typeof insert === 'object') {
        const src = insert['image'];
        if (typeof src === 'string' && EMBEDDED_IMAGE_SRC_PATTERN.test(src)) {
          targets.push({ index: offset, src });
        }
      }
      // Panjang op seperti Delta: teks = jumlah karakter, embed = 1.
      offset += typeof insert === 'string' ? insert.length : 1;
    }

    if (targets.length === 0) return;

    this.uploadingImages.set(true);
    this.uploadMessage.set(null);

    let uploaded = 0;
    let lastError: unknown = null;

    try {
      for (let i = targets.length - 1; i >= 0; i -= 1) {
        const target = targets[i];
        try {
          const image = await embeddedImageBlob(target.src);
          const upload = await firstValueFrom(
            this.uploadService.uploadClipboardImage(image, {
              tableName: 'widget',
              tableField: 'content',
              tableId,
            }),
          );
          editor.updateContents(
            [{ retain: target.index }, { delete: 1 }, { insert: { image: upload.url } }],
            'user',
          );
          uploaded += 1;
        } catch (error) {
          lastError = error;
        }
      }
    } finally {
      this.uploadingImages.set(false);
    }

    this.reportUploadResult(uploaded, lastError);
  }

  /** Hasil satu batch unggah clipboard: sukses di bawah editor, gagal di alert atas. */
  private reportUploadResult(uploaded: number, error: unknown): void {
    if (error === null) {
      this.uploadMessage.set(
        uploaded === 1 ? 'Clipboard image uploaded.' : `${uploaded} clipboard images uploaded.`,
      );
      return;
    }

    const reason = apiErrorMessage(error, 'Unknown error.');
    this.errorMessage.set(
      uploaded > 0
        ? `${uploaded} image(s) uploaded, the rest failed: ${reason}`
        : `Failed to upload the clipboard image: ${reason}`,
    );
  }

  /**
   * Tombol `📁 Open File manager` di bawah input `img` (mode edit) maupun di
   * kartu info `Image` (tampilan baca, `#widget-img-pick`): buka File Manager
   * sebagai modal popup (`FileManagerModalService`), lalu isi `img` dengan URL
   * relatif file yang dipilih (`/upload/images/banner.jpg`). Dialog ditutup
   * tanpa memilih -> nilai input tidak berubah.
   *
   * Tampilan baca belum punya form, jadi memilih dari kartu info membuka mode
   * edit dulu (`edit()` mengisi form dari widget tersimpan) supaya URL pilihan
   * ikut terkirim saat Save ditekan.
   */
  protected async openFileManager(): Promise<void> {
    const picked = await this.fileManagerModal.open();
    if (!picked) return;

    if (!this.editing()) this.edit();
    // `edit()` tidak membuka form saat widget belum termuat atau sedang menyimpan.
    if (!this.editing()) return;

    this.form.controls.img.setValue(picked.url);
    this.form.controls.img.markAsDirty();
  }

  protected reload(): void {
    void this.load();
  }

  /**
   * Buka mode edit. Form selalu diisi ulang dari widget tersimpan supaya edit
   * dimulai dari data server (bukan sisa editan yang dibatalkan/gagal).
   */
  protected edit(): void {
    const widget = this.widget();
    if (!widget || this.submitting()) return;

    this.fillForm(widget);
    this.errorMessage.set(null);
    this.savedMessage.set(null);
    this.uploadMessage.set(null);
    this.editing.set(true);
  }

  /** Batalkan mode edit: perubahan yang belum disimpan dibuang, layar kembali read-only. */
  protected cancel(): void {
    this.reset();
    this.closeEditing();
  }

  protected async submit(): Promise<void> {
    const id = this.widgetId;
    if (id === null) return;

    this.errorMessage.set(null);
    this.savedMessage.set(null);
    this.uploadMessage.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.submitting.set(true);

    try {
      const updated = await firstValueFrom(this.widgetService.update(id, this.buildPayload()));
      this.widget.set(updated);
      this.fillForm(updated);
      this.savedMessage.set(`Widget "${updated.title || updated.category}" updated.`);
      // Simpan sukses: form ditutup dan layar kembali ke tampilan baca.
      this.closeEditing();
    } catch (error) {
      // Gagal simpan: mode edit tetap terbuka supaya isian bisa diperbaiki.
      this.errorMessage.set(apiErrorMessage(error, 'Failed to save the widget.'));
    } finally {
      this.submitting.set(false);
    }
  }

  /** Buang perubahan yang belum disimpan: form diisi ulang dari widget tersimpan. */
  protected reset(): void {
    const widget = this.widget();
    if (!widget) return;

    this.fillForm(widget);
    this.errorMessage.set(null);
    this.savedMessage.set(null);
    this.uploadMessage.set(null);
  }

  /**
   * Tutup mode edit: listener `paste` milik editor Quill yang akan dibuang
   * dilepas sekarang (bukan menunggu `onEditorCreated` berikutnya), lalu layar
   * kembali ke tampilan baca.
   */
  private closeEditing(): void {
    this.detachPasteListener?.();
    this.detachPasteListener = null;
    this.editing.set(false);
  }

  private async load(): Promise<void> {
    const id = this.widgetId;
    if (id === null) return;

    this.loading.set(true);
    this.errorMessage.set(null);
    this.savedMessage.set(null);
    this.uploadMessage.set(null);
    // Muat ulang selalu menutup mode edit (perubahan yang belum disimpan hilang).
    this.closeEditing();

    try {
      const widget = await firstValueFrom(this.widgetService.detail(id));
      this.widget.set(widget);
      this.fillForm(widget);
    } catch (error) {
      this.widget.set(null);
      this.errorMessage.set(apiErrorMessage(error, 'Failed to load the widget.'));
    } finally {
      this.loading.set(false);
    }
  }

  /** Isi ulang form dari data widget tersimpan (dipakai saat load, reset, dan setelah simpan). */
  private fillForm(widget: Widget): void {
    this.form.reset({
      category: widget.category,
      title: widget.title,
      href: widget.href,
      img: widget.img,
      publishedDate: toDateStruct(widget.publishedDate),
      publishedTime: toTimeValue(widget.publishedDate),
      h1: widget.h1,
      h2: widget.h2,
      h3: widget.h3,
      h4: widget.h4,
      h5: widget.h5,
      h6: widget.h6,
      content: widget.content,
    });
  }

  /**
   * Body PUT mengikuti `widget.validation.js`. `publishedDate` dikirim sebagai MySQL
   * DATETIME; bila tanggal dikosongkan field itu tidak dikirim sehingga server
   * mempertahankan nilai lama (`collectUpdates` mengabaikan `publishedDate: ''`).
   */
  private buildPayload(): WidgetUpdateRequest {
    const raw = this.form.getRawValue();
    const payload: WidgetUpdateRequest = {
      category: raw.category.trim(),
      title: raw.title.trim(),
      href: raw.href.trim(),
      img: raw.img.trim(),
      h1: raw.h1.trim(),
      h2: raw.h2.trim(),
      h3: raw.h3.trim(),
      h4: raw.h4.trim(),
      h5: raw.h5.trim(),
      h6: raw.h6.trim(),
      // `content` HTML tidak di-trim: spasi di luar tag bisa berarti bagi isi editor.
      content: raw.content,
    };

    const publishedDate = toMysqlDateTime(raw.publishedDate, raw.publishedTime);
    if (publishedDate) payload.publishedDate = publishedDate;

    return payload;
  }
}

/** `null` when the `:id` param is missing or not a positive integer (reported as invalid). */
function toWidgetId(value: string | null): number | null {
  if (value === null) return null;

  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

/**
 * MySQL DATETIME ("YYYY-MM-DD HH:mm:ss") atau ISO 8601 -> `NgbDateStruct`.
 * Bagian tanggal dibaca lewat regex (bukan `new Date`) supaya tidak bergeser oleh
 * timezone browser; tanggal yang tidak ada di kalender (mis. 2026-02-31) dianggap kosong.
 */
function toDateStruct(value: string): NgbDateStruct | null {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(value.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(year, month - 1, day);
  const exists =
    probe.getFullYear() === year && probe.getMonth() === month - 1 && probe.getDate() === day;

  return exists ? { year, month, day } : null;
}

/** Bagian waktu "HH:mm:ss" dari MySQL DATETIME / ISO 8601; tanpa jam -> `DEFAULT_TIME`. */
function toTimeValue(value: string): string {
  const match = /[T ](\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(value.trim());
  if (!match) return DEFAULT_TIME;

  return [match[1], match[2], match[3] ?? '00'].map((part) => part.padStart(2, '0')).join(':');
}

/**
 * `NgbDateStruct` + jam -> MySQL DATETIME ("YYYY-MM-DD HH:mm:ss") yang diterima
 * `publishedDateRule` di server. Tanggal kosong menghasilkan `''` (field tidak dikirim).
 */
function toMysqlDateTime(date: NgbDateStruct | null, time: string): string {
  if (!date) return '';

  const [hour = 0, minute = 0, second = 0] = (time ?? '').split(':').map((part) => Number(part));
  const day = `${date.year}-${padNumber(date.month)}-${padNumber(date.day)}`;

  return `${day} ${clockPart(hour, 23)}:${clockPart(minute, 59)}:${clockPart(second, 59)}`;
}

/** Angka jam/menit/detik yang aman (0..max, dibulatkan) dalam dua digit. */
function clockPart(value: number, max: number): string {
  const safe = Number.isFinite(value) ? Math.min(max, Math.max(0, Math.trunc(value))) : 0;
  return padNumber(safe);
}

/** Zero padding dua digit untuk tanggal dan jam. */
function padNumber(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Kumpulkan file gambar dari `ClipboardEvent`, meniru `clipboardImageFiles()` di
 * `cms-editor.js`: `clipboardData.items` diutamakan (browser modern), lalu
 * `clipboardData.files` sebagai cadangan. Paste teks/HTML saja -> array kosong.
 */
function clipboardImageFiles(event: ClipboardEvent): File[] {
  const clipboard = event.clipboardData;
  if (!clipboard) return [];

  const files: File[] = [];
  const addImage = (file: File | null) => {
    if (file && file.type.toLowerCase().startsWith('image/') && !files.includes(file)) {
      files.push(file);
    }
  };

  if (clipboard.items && clipboard.items.length > 0) {
    Array.from(clipboard.items).forEach((item) => {
      if (item.kind === 'file' && item.type.toLowerCase().startsWith('image/')) {
        addImage(item.getAsFile());
      }
    });
  } else if (clipboard.files && clipboard.files.length > 0) {
    Array.from(clipboard.files).forEach(addImage);
  }

  return files;
}

/**
 * Isi gambar `data:`/`blob:` sebagai Blob. Browser mengembalikan Blob bertipe
 * kosong untuk sebagian data URL, jadi MIME diambil dari prefix `data:image/...`.
 */
async function embeddedImageBlob(src: string): Promise<Blob> {
  const blob = await (await fetch(src)).blob();
  if (blob.type.toLowerCase().startsWith('image/')) return blob;

  const mime = /^data:(image\/[a-z0-9.+-]+)[;,]/i.exec(src);
  return blob.slice(0, blob.size, mime ? mime[1].toLowerCase() : 'image/png');
}
