import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  InjectionToken,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgbActiveModal, NgbAlert } from '@ng-bootstrap/ng-bootstrap';
import { QuillEditorComponent } from 'ngx-quill';
import type { QuillModules, QuillToolbarConfig } from 'ngx-quill';
import type Quill from 'quill';
import type Toolbar from 'quill/modules/toolbar';
import { firstValueFrom } from 'rxjs';
import { apiErrorMessage } from '../../../core/helpers/api-error';
import { formatDateTime } from '../../../core/helpers/date';
import { FileEntry } from '../../../core/models/file.model';
import { Widget, WidgetStatus, WidgetUpdateRequest } from '../../../core/models/widget.model';
import { SitePreviewService } from '../../../core/services/site-preview.service';
import { UploadService } from '../../../core/services/upload.service';
import { WidgetService } from '../../../core/services/widget.service';
import { FileManagerModalService } from '../../file-manager/file-manager-modal.service';

/**
 * Data token for the Home widget modal: the widget id (`widget.id`) loaded through
 * `GET /widgets/:id`. Provided by the caller via `NgbModal.open(HomeWidgetModal, { injector })`
 * with a provider for this token, because ng-bootstrap v20 has no `inputs` option.
 */
export const HOME_WIDGET_MODAL_ID = new InjectionToken<number>('HOME_WIDGET_MODAL_ID');

/** Widget status labels (1 = active/shown on the site, 0 = inactive) for the status badge. */
const WIDGET_STATUS_LABELS: Record<WidgetStatus, string> = {
  1: 'Active',
  0: 'Inactive',
};

/** Widget heading fields editable in the modal form (`h1`..`h6`). */
const HEADING_FIELDS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const;

/**
 * Quill formats kept by the server `cleanHtml()` (server/system/helper/sanitize.js):
 * `p/strong/em/u/s/h1..h6/ul/ol/li/blockquote/code/pre/a/img`. Same as
 * `widget-detail.ts` so the markup sent from the modal is identical to the widget edit screen.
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

/** Editor toolbar mirroring the server CMS `TOOLBAR_FULL`, limited to `QUILL_FORMATS`. */
const QUILL_TOOLBAR: QuillToolbarConfig = [
  [{ header: [1, 2, 3, 4, 5, 6, false] }],
  ['bold', 'italic', 'underline', 'strike'],
  [{ list: 'ordered' }, { list: 'bullet' }],
  ['blockquote', 'code-block'],
  ['link', 'image'],
  ['clean'],
];

/** Image URLs accepted by the server `allowedSchemes`: absolute http(s) or a relative path `/...`. */
const IMAGE_URL_PATTERN = /^(https?:\/\/|\/(?!\/))/i;

/**
 * Image `src` values stripped by `cleanHtml()` when the HTML is saved, so `data:`/`blob:`
 * images must be uploaded first and their `src` replaced with the `/upload/clipboard/...` URL.
 */
const EMBEDDED_IMAGE_SRC_PATTERN = /^(data:image\/|blob:)/i;

/** Rich HTML paste (Word, Google Docs, web pages) carrying `data:`/`blob:` images. */
const EMBEDDED_IMAGE_HTML_PATTERN = /<img\b[^>]*\bsrc\s*=\s*["']?(?:data:image\/|blob:)/i;

/**
 * Delay (ms) before replacing `data:`/`blob:` images: the paste event must finish first
 * so Quill has already inserted the HTML into the editor delta.
 */
const EMBEDDED_IMAGE_REPLACE_DELAY = 80;

/**
 * Content of the "Widget" modal opened by the button on the Home screen
 * (`Home.openWidgetModal()`): an edit form for one `widget` table row (sample id `22`)
 * whose data is loaded through `WidgetService.detail(id)` (`GET /widgets/:id`, admin/editor).
 *
 * Editable fields: `title`, `href`, `img`, headings `h1`..`h6`, and `content`.
 * `Save` sends `PUT /widgets/:id` (`WidgetService.update()`) with only those fields —
 * `category`, `publishedDate`, `sorting`, `status`, and `pagesId` are not sent so the
 * stored values are not overwritten (the server does a partial update via
 * `collectUpdates()`). After a save the form is refilled from the server response
 * because `content` has been cleaned by the server (`cleanHtml()`), then a success alert
 * appears. A successful save also calls `SitePreviewService.reload()` so the website
 * preview iframe on the Home screen reloads the page currently shown — the widget change
 * is immediately visible on the website.
 *
 * `content` is edited with Quill (`ngx-quill`, lazy chunk), same as `widget-detail`.
 * Images pasted from the clipboard are uploaded to `POST /api/v1/uploads/clipboard`
 * (`UploadService`) with `tableName: 'widget'`, then the relative URL
 * `/upload/clipboard/...` is inserted into the editor — `cleanHtml()` strips
 * `data:`/`blob:`.
 *
 * `Close` / the X button call `activeModal.dismiss('close')`; the modal returns no result
 * to Home (the Home screen does not display widget data) — the only effect on the Home
 * screen is `SitePreviewService.reload()` after a successful save.
 *
 * The `img` field has a `📁 Open File manager` button (`#home-widget-img-upload`) that opens
 * `FileManagerModalService` on top of this modal and writes the chosen file's relative URL
 * (`/upload/images/banner.jpg`) into `img`; a dismissed dialog (`null`) leaves the input as
 * it is. While the dialog is open (`fileManagerOpen()`) the `Ctrl+S` shortcut is ignored so
 * browsing files cannot save the widget by accident.
 */
@Component({
  selector: 'app-home-widget-modal',
  imports: [ReactiveFormsModule, NgbAlert, QuillEditorComponent],
  templateUrl: './home-widget-modal.html',
  styleUrl: './home-widget-modal.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomeWidgetModal implements OnInit {
  private readonly widgetService = inject(WidgetService);
  private readonly uploadService = inject(UploadService);
  /** File Manager dialog opened on top of this modal by the `img` picker button. */
  private readonly fileManagerModal = inject(FileManagerModalService);
  /** Preview iframe on the Home screen; asked to reload the page after the widget is saved. */
  private readonly preview = inject(SitePreviewService);
  private readonly activeModal = inject(NgbActiveModal);
  private readonly formBuilder = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  /** Widget id requested by the modal opener (token `HOME_WIDGET_MODAL_ID`). */
  protected readonly widgetId = inject(HOME_WIDGET_MODAL_ID);

  /** Detaches the active editor's `paste` listener; set when the editor is created. */
  private detachPasteListener: (() => void) | null = null;

  /**
   * Save shortcut `Ctrl+S` (Windows/Linux) or `Cmd+S` (macOS), same as `widget-detail`:
   * the listener is attached to `document` in the capture phase so it still works while
   * focus is in an input or the Quill editor, and it is only active once the modal holds
   * data (`widget()`). `preventDefault()` blocks the browser "Save Page" dialog.
   *
   * The shortcut is ignored while the File Manager dialog is open on top of this modal
   * (`fileManagerOpen()`), so browsing files cannot save the widget by accident.
   */
  private readonly onSaveShortcut = (event: KeyboardEvent): void => {
    if (!this.widget() || this.submitting() || this.fileManagerOpen()) return;

    const isSaveKey =
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.shiftKey &&
      (event.key.toLowerCase() === 's' || event.code === 'KeyS');
    if (!isSaveKey) return;

    event.preventDefault();
    void this.submit();
  };

  constructor() {
    // The paste listener is attached to `document` (capture phase), so it must be detached
    // when the modal closes to avoid keeping the discarded editor alive.
    this.destroyRef.onDestroy(() => this.detachPasteListener?.());

    document.addEventListener('keydown', this.onSaveShortcut, true);
    this.destroyRef.onDestroy(() => {
      document.removeEventListener('keydown', this.onSaveShortcut, true);
    });
  }

  protected readonly loading = signal(false);
  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  /** Success message after `PUT /widgets/:id` succeeds. */
  protected readonly savedMessage = signal<string | null>(null);
  /** A clipboard image upload is running; further pastes are ignored until it finishes. */
  protected readonly uploadingImages = signal(false);
  /** Success message for clipboard image uploads below the editor. */
  protected readonly uploadMessage = signal<string | null>(null);
  /**
   * The File Manager dialog is open on top of this modal; disables the `img` picker button
   * and the `Ctrl+S` save shortcut until a file is chosen or the dialog is closed.
   */
  protected readonly fileManagerOpen = signal(false);
  protected readonly widget = signal<Widget | null>(null);

  /** MySQL datetime -> local label; the implementation lives in `core/helpers/date.ts`. */
  protected readonly formatDateTime = formatDateTime;

  /** Heading fields for the h1..h6 inputs in the form. */
  protected readonly headingFields = HEADING_FIELDS;

  /** Quill modules used by the `content` editor (toolbar limited to server formats). */
  protected readonly quillModules: QuillModules = { toolbar: QUILL_TOOLBAR };

  /** Allowed Quill formats; other formats cannot be created through the toolbar. */
  protected readonly quillFormats = QUILL_FORMATS;

  /**
   * Edit form: only the fields this modal may change through `PUT /widgets/:id`.
   * `title` and `href` are limited to 250 characters like the server `varchar(250)` columns.
   */
  protected readonly form = this.formBuilder.nonNullable.group({
    title: ['', [Validators.maxLength(250)]],
    href: ['', [Validators.maxLength(250)]],
    img: [''],
    h1: [''],
    h2: [''],
    h3: [''],
    h4: [''],
    h5: [''],
    h6: [''],
    content: [''],
  });

  ngOnInit(): void {
    void this.load();
  }

  /** Widget status label for the badge (1 = Active, 0 = Inactive). */
  protected statusLabel(status: WidgetStatus): string {
    return WIDGET_STATUS_LABELS[status] ?? 'Unknown';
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

  /** Reload the widget data from `GET /widgets/:id` (unsaved changes are lost). */
  protected reload(): void {
    if (this.submitting()) return;

    void this.load();
  }

  /** Discard unsaved changes: refill the form from the stored widget. */
  protected reset(): void {
    const widget = this.widget();
    if (!widget || this.submitting()) return;

    this.fillForm(widget);
    this.clearMessages();
  }

  /**
   * Save the form through `PUT /widgets/:id`. The modal stays open: a success alert is
   * shown above the form and the form is refilled from the widget in the server response.
   */
  protected async submit(): Promise<void> {
    this.clearMessages();

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    if (this.submitting() || !this.widget()) return;

    this.submitting.set(true);

    try {
      const updated = await firstValueFrom(
        this.widgetService.update(this.widgetId, this.buildPayload()),
      );
      this.widget.set(updated);
      // The server `content` has been cleaned by `cleanHtml()`, so refill the form from the response.
      this.fillForm(updated);
      this.savedMessage.set(`Widget "${updated.title || updated.category}" updated.`);
      // The website content changed: the preview iframe on the Home screen reloads the page
      // currently shown so the widget change is immediately visible.
      this.preview.reload();
    } catch (error) {
      // Save failed: keep the form values so they can be fixed and saved again.
      this.errorMessage.set(apiErrorMessage(error, 'Failed to save the widget.'));
    } finally {
      this.submitting.set(false);
    }
  }

  /** Close / X button: close the modal without returning a result to Home. */
  protected close(): void {
    if (this.submitting()) return;

    this.activeModal.dismiss('close');
  }

  /**
   * Button `📁 Open File manager` under the `img` input: open the File Manager as a
   * modal popup on top of this modal (`FileManagerModalService`, the same `FileManager`
   * used by the `/file-manager` screen), then write the chosen file's relative URL
   * (`/upload/images/banner.jpg`) into `img`. Closing the dialog without choosing
   * (`null`) leaves the input untouched.
   */
  protected async openFileManager(): Promise<void> {
    if (this.submitting() || this.fileManagerOpen()) return;

    this.fileManagerOpen.set(true);

    let picked: FileEntry | null = null;
    try {
      picked = await this.fileManagerModal.open();
    } finally {
      this.fileManagerOpen.set(false);
    }

    if (!picked) return;

    this.form.controls.img.setValue(picked.url);
    this.form.controls.img.markAsDirty();
  }

  /**
   * Attach the toolbar handler + clipboard paste handler once Quill is created: the image
   * button asks for a URL, binary/rich-HTML image pastes are uploaded to `/uploads/clipboard`
   * with `tableName=widget` (same as `widget-detail`).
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

  /** Clear all messages (used on reload, reset, and before saving). */
  private clearMessages(): void {
    this.errorMessage.set(null);
    this.savedMessage.set(null);
    this.uploadMessage.set(null);
  }

  /**
   * Capture-phase `paste` listener on `document`: only events whose target is inside this
   * editor's `.ql-editor` are handled, and the old listener is detached when the editor
   * is recreated.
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
        // Binary paste (screenshot / "Copy image"): Quill must not paste the file itself;
        // the image is inserted separately once the upload finishes.
        event.preventDefault();
        event.stopPropagation();

        const range = editor.getSelection(true);
        const index = range ? range.index : editor.getLength();
        void this.insertUploadedImages(editor, files, index);
        return;
      }

      // Rich HTML paste: Quill inserts the HTML first, the `data:`/`blob:` images inside
      // it are uploaded afterwards and their `src` replaced with the `/upload/clipboard/...` URL.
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
   * Upload clipboard image files one by one (the endpoint accepts only one `image` field
   * per request), then insert the server's relative URL as a Quill image embed starting
   * at `index`. One failed file does not stop the others.
   */
  private async insertUploadedImages(editor: Quill, files: File[], index: number): Promise<void> {
    if (this.uploadingImages()) return;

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
              tableId: this.widgetId,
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
   * Replace `data:`/`blob:` images from an HTML paste with the `/upload/clipboard/...` URL.
   * The delta is modified from the last image to the first so the indexes of earlier
   * images stay valid.
   */
  private async replaceEmbeddedImages(editor: Quill): Promise<void> {
    if (this.uploadingImages()) return;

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
      // Op length as in Delta: text = character count, embed = 1.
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
              tableId: this.widgetId,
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

  /** Result of one clipboard upload batch: success below the editor, failure in the top alert. */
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

  /** Load the widget data from `GET /widgets/:id` then fill the form. */
  private async load(): Promise<void> {
    this.loading.set(true);
    this.clearMessages();

    try {
      const widget = await firstValueFrom(this.widgetService.detail(this.widgetId));
      this.widget.set(widget);
      this.fillForm(widget);
    } catch (error) {
      this.widget.set(null);
      this.errorMessage.set(apiErrorMessage(error, 'Failed to load the widget.'));
    } finally {
      this.loading.set(false);
    }
  }

  /** Refill the form from the stored widget data (used on load, reset, and after saving). */
  private fillForm(widget: Widget): void {
    this.form.reset({
      title: widget.title,
      href: widget.href,
      img: widget.img,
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
   * PUT body: only the fields edited in the modal. `category`, `publishedDate`,
   * `sorting`, `status`, and `pagesId` are not sent so the server keeps the stored
   * values (partial update).
   */
  private buildPayload(): WidgetUpdateRequest {
    const raw = this.form.getRawValue();

    return {
      title: raw.title.trim(),
      href: raw.href.trim(),
      img: raw.img.trim(),
      h1: raw.h1.trim(),
      h2: raw.h2.trim(),
      h3: raw.h3.trim(),
      h4: raw.h4.trim(),
      h5: raw.h5.trim(),
      h6: raw.h6.trim(),
      // `content` HTML is not trimmed: whitespace outside tags can matter to the editor content.
      content: raw.content,
    };
  }
}

/**
 * Collect image files from a `ClipboardEvent`, mirroring `clipboardImageFiles()` in
 * `cms-editor.js`: `clipboardData.items` is preferred (modern browsers), then
 * `clipboardData.files` as a fallback. Text/HTML-only paste -> empty array.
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
 * Contents of a `data:`/`blob:` image as a Blob. Browsers return a Blob with an empty
 * type for some data URLs, so the MIME is taken from the `data:image/...` prefix.
 */
async function embeddedImageBlob(src: string): Promise<Blob> {
  const blob = await (await fetch(src)).blob();
  if (blob.type.toLowerCase().startsWith('image/')) return blob;

  const mime = /^data:(image\/[a-z0-9.+-]+)[;,]/i.exec(src);
  return blob.slice(0, blob.size, mime ? mime[1].toLowerCase() : 'image/png');
}
