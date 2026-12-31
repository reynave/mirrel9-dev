import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { QuillEditorComponent } from 'ngx-quill';
import type Quill from 'quill';
import { environment } from '../../../../environments/environment';
import { FileEntry } from '../../../core/models/file.model';
import { ClipboardUpload } from '../../../core/models/upload.model';
import { Widget } from '../../../core/models/widget.model';
import { SitePreviewService } from '../../../core/services/site-preview.service';
import { FileManagerModalService } from '../../file-manager/file-manager-modal.service';
import { HOME_WIDGET_MODAL_ID, HomeWidgetModal } from './home-widget-modal';

const WIDGETS_URL = `${environment.apiUrl}/widgets`;
const CLIPBOARD_URL = `${environment.apiUrl}/uploads/clipboard`;

/** `data` of a successful `POST /uploads/clipboard` response. */
function makeUpload(url = '/upload/clipboard/9d1c0f9e.png'): ClipboardUpload {
  return { id: 7, url, filename: '9d1c0f9e.png', mime: 'image/png', size: 68 };
}

/** Small image file for clipboard pastes. */
function makeImageFile(name = 'screenshot.png'): File {
  return new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], name, { type: 'image/png' });
}

/**
 * Synthetic `ClipboardEvent`: jsdom has no `DataTransfer`, so `clipboardData` is filled
 * with a plain object holding `items`, `files`, and `getData()` like a browser.
 */
function makePasteEvent(payload: { files?: File[]; html?: string }): Event {
  const files = payload.files ?? [];
  const items = files.map((file) => ({ kind: 'file', type: file.type, getAsFile: () => file }));
  const event = new Event('paste', { bubbles: true, cancelable: true });

  Object.defineProperty(event, 'clipboardData', {
    value: {
      items,
      files,
      getData: (type: string) => (type === 'text/html' ? (payload.html ?? '') : ''),
    },
  });

  return event;
}

/** File returned by `FileManagerModalService.open()` after the user picks one. */
function pickedFile(): FileEntry {
  return {
    name: 'banner.jpg',
    path: 'images/banner.jpg',
    folder: 'images',
    extension: 'jpg',
    mime: 'image/jpeg',
    size: 862208,
    modified: '2026-12-31 10:20:00',
    url: '/upload/images/banner.jpg',
  };
}

function makeWidget(overrides: Partial<Widget> = {}): Widget {
  return {
    id: 22,
    pagesId: 12,
    category: 'pagesWidgets',
    title: 'Widget Banner',
    h1: 'Widget Banner',
    h2: 'Sub banner',
    h3: '',
    h4: '',
    h5: '',
    h6: '',
    img: '/uploads/foto.jpg',
    href: 'https://example.com',
    content: '<p>Halo</p>',
    publishedDate: '2026-12-17 16:36:32',
    sorting: 999,
    status: 1,
    inputDate: '2026-12-17 16:36:32',
    updateDate: '2026-12-17 16:36:32',
    inputBy: 1,
    updateBy: 1,
    pageSlug: 'about-us',
    ...overrides,
  };
}

describe('HomeWidgetModal', () => {
  let httpMock: HttpTestingController;
  /** Stand-in stub for `NgbActiveModal`; the real modal is provided by `NgbModal.open()`. */
  let activeModal: { close: ReturnType<typeof vi.fn>; dismiss: ReturnType<typeof vi.fn> };
  /** Host appended to `document` so the capture-phase paste listener receives the events. */
  let attachedHost: HTMLElement | null = null;

  beforeAll(async () => {
    // jsdom has no Range.getBoundingClientRect(), which Quill calls through
    // scrollSelectionIntoView() when `editor.getSelection(true)` focuses the editor.
    if (!Range.prototype.getBoundingClientRect) {
      Range.prototype.getBoundingClientRect = () => new DOMRect();
    }

    // ngx-quill loads `quill` with a dynamic import(); warm the module here so the
    // first test does not pay for the chunk load inside its 5 s timeout.
    await import('quill');
  });

  beforeEach(() => {
    activeModal = { close: vi.fn(), dismiss: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: NgbActiveModal, useValue: activeModal },
        // `Home.openWidgetModal()` opens this modal with widget id 22 (injector token).
        { provide: HOME_WIDGET_MODAL_ID, useValue: 22 },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    attachedHost?.remove();
    attachedHost = null;
    httpMock.verify();
  });

  /**
   * The app is zoneless: signal updates from HTTP callbacks are not rendered
   * immediately, so change detection is forced manually after waiting for stability.
   */
  async function settle(fixture: ComponentFixture<HomeWidgetModal>): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function render(): Promise<{
    fixture: ComponentFixture<HomeWidgetModal>;
    root: HTMLElement;
  }> {
    const fixture = TestBed.createComponent(HomeWidgetModal);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    await settle(fixture);
    return { fixture, root };
  }

  /** Flush the `GET /widgets/:id` request made when the modal opens (or Reload is clicked). */
  function flushWidget(widget: Widget = makeWidget()): void {
    const req = httpMock.expectOne(`${WIDGETS_URL}/${widget.id}`);
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, message: 'Detail widget', data: widget });
  }

  /** Open the modal and flush the widget it loads. */
  async function renderLoaded(): Promise<{
    fixture: ComponentFixture<HomeWidgetModal>;
    root: HTMLElement;
  }> {
    const { fixture, root } = await render();
    flushWidget();
    await settle(fixture);
    return { fixture, root };
  }

  /** Type into a form control the way a user would (input event -> value accessor). */
  function setInput(root: HTMLElement, selector: string, value: string): void {
    const field = root.querySelector(selector) as HTMLInputElement;
    field.value = value;
    field.dispatchEvent(new Event('input'));
  }

  /** Read back the current value of a form control. */
  function readInput(root: HTMLElement, selector: string): string {
    return (root.querySelector(selector) as HTMLInputElement).value;
  }

  /**
   * ngx-quill loads `quill` through a dynamic `import()`, which Angular's stability
   * does not track, so poll until the editor instance exists.
   */
  async function editorOf(fixture: ComponentFixture<HomeWidgetModal>): Promise<Quill> {
    const debugElement = fixture.debugElement.query(By.directive(QuillEditorComponent));
    const quillEditor = debugElement.componentInstance as QuillEditorComponent;

    for (let attempt = 0; attempt < 100; attempt += 1) {
      fixture.detectChanges();
      const editor = quillEditor.quillEditor as Quill | undefined;
      if (editor) return editor;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error('The Quill editor did not initialise.');
  }

  /** Replace the editor content the way a user edit does (source `user` feeds the form). */
  function setContent(editor: Quill, html: string): void {
    editor.setContents(editor.clipboard.convert({ html }), 'user');
  }

  /** HTML the editor reports back to the form control. */
  function readContent(editor: Quill): string {
    return editor.getSemanticHTML();
  }

  /**
   * Paste the clipboard into the editor. `.ql-editor` must be inside `document` because
   * the paste listener is attached to `document` (capture phase), same as in a browser.
   */
  function pasteInto(root: HTMLElement, editor: Quill, payload: { files?: File[] }): void {
    if (attachedHost !== root) {
      attachedHost = root;
      document.body.appendChild(root);
    }
    editor.root.dispatchEvent(makePasteEvent(payload));
  }

  /** Press the save shortcut on `document` (capture-phase `keydown` listener). */
  function pressSaveShortcut(init: KeyboardEventInit = {}): KeyboardEvent {
    const event = new KeyboardEvent('keydown', {
      key: 's',
      code: 'KeyS',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
      ...init,
    });
    document.dispatchEvent(event);
    return event;
  }

  it('loads widget #22 from the API and prefills the edit form', async () => {
    const { fixture, root } = await render();

    // Before the response arrives, the modal shows the loading state.
    expect(root.textContent).toContain('Loading widget...');

    flushWidget();
    await settle(fixture);

    expect(root.querySelector('#home-widget-modal-heading')?.textContent).toContain('Widget #22');
    expect(root.querySelector('#home-widget-id')?.textContent).toContain('22');
    expect(root.querySelector('#home-widget-category')?.textContent).toContain('pagesWidgets');
    expect(root.querySelector('#home-widget-status')?.textContent).toContain('Active');
    expect(root.querySelector('#home-widget-sorting')?.textContent).toContain('999');
    expect(root.querySelector('#home-widget-page')?.textContent).toContain('/about-us');

    // The editable fields are filled from the stored data.
    expect(readInput(root, '#home-widget-title')).toBe('Widget Banner');
    expect(readInput(root, '#home-widget-href')).toBe('https://example.com');
    expect(readInput(root, '#home-widget-img')).toBe('/uploads/foto.jpg');
    expect(readInput(root, '#home-widget-h1')).toBe('Widget Banner');
    expect(readInput(root, '#home-widget-h2')).toBe('Sub banner');
    expect(readInput(root, '#home-widget-h3')).toBe('');

    // `content` is edited in Quill: the stored HTML is loaded into `.ql-editor`.
    const editor = await editorOf(fixture);
    expect(root.querySelector('#home-widget-content .ql-editor')).not.toBeNull();
    expect(root.querySelector('#home-widget-content .ql-toolbar .ql-bold')).not.toBeNull();
    expect(readContent(editor)).toBe('<p>Halo</p>');

    expect((root.querySelector('#home-widget-save') as HTMLButtonElement).disabled).toBe(false);
  });

  it('sends the edited fields with PUT and shows the saved widget', async () => {
    const { fixture, root } = await renderLoaded();
    const editor = await editorOf(fixture);

    setInput(root, '#home-widget-title', 'Widget Baru');
    setInput(root, '#home-widget-href', 'https://mirrel9.local/promo');
    setInput(root, '#home-widget-img', '/uploads/baru.jpg');
    setInput(root, '#home-widget-h1', 'H1 Baru');
    setInput(root, '#home-widget-h6', 'H6 Baru');
    setContent(editor, '<p>Baru</p>');
    await settle(fixture);

    (root.querySelector('#home-widget-save') as HTMLButtonElement).click();
    await settle(fixture);

    const req = httpMock.expectOne(`${WIDGETS_URL}/22`);
    expect(req.request.method).toBe('PUT');
    // Only the fields edited in the modal; category/publishedDate/sorting/status are not overwritten.
    expect(req.request.body).toEqual({
      title: 'Widget Baru',
      href: 'https://mirrel9.local/promo',
      img: '/uploads/baru.jpg',
      h1: 'H1 Baru',
      h2: 'Sub banner',
      h3: '',
      h4: '',
      h5: '',
      h6: 'H6 Baru',
      content: '<p>Baru</p>',
    });

    req.flush({
      success: true,
      message: 'Widget berhasil diperbarui',
      data: makeWidget({
        title: 'Widget Baru',
        href: 'https://mirrel9.local/promo',
        img: '/uploads/baru.jpg',
        h1: 'H1 Baru',
        h6: 'H6 Baru',
        content: '<p>Baru</p>',
      }),
    });
    await settle(fixture);

    expect(root.querySelector('#home-widget-saved')?.textContent).toContain(
      'Widget "Widget Baru" updated.',
    );
    expect(root.textContent).not.toContain('Failed to save the widget.');
    // The modal stays open with the form filled from the server response.
    expect(root.querySelector('#home-widget-form')).not.toBeNull();
    expect(readInput(root, '#home-widget-title')).toBe('Widget Baru');
    expect(readInput(root, '#home-widget-h6')).toBe('H6 Baru');
    expect(readContent(editor)).toBe('<p>Baru</p>');
  });

  it('asks the Home preview to reload after a successful save', async () => {
    const preview = TestBed.inject(SitePreviewService);
    const reloadSpy = vi.spyOn(preview, 'reload');
    const { fixture, root } = await renderLoaded();

    setInput(root, '#home-widget-title', 'Widget Baru');
    await settle(fixture);

    (root.querySelector('#home-widget-save') as HTMLButtonElement).click();
    await settle(fixture);

    // The PUT request has not been answered yet: the preview iframe has not been asked to reload.
    expect(reloadSpy).not.toHaveBeenCalled();

    httpMock.expectOne(`${WIDGETS_URL}/22`).flush({
      success: true,
      message: 'Widget berhasil diperbarui',
      data: makeWidget({ title: 'Widget Baru' }),
    });
    await settle(fixture);

    expect(reloadSpy).toHaveBeenCalledTimes(1);
    reloadSpy.mockRestore();
  });

  it('blocks the PUT when a field is longer than 250 characters', async () => {
    const { fixture, root } = await renderLoaded();

    setInput(root, '#home-widget-title', 'x'.repeat(251));
    await settle(fixture);

    (root.querySelector('#home-widget-save') as HTMLButtonElement).click();
    await settle(fixture);

    expect(root.querySelector('#home-widget-title')?.classList).toContain('is-invalid');
    expect(root.textContent).toContain('Title can be at most 250 characters.');
    httpMock.expectNone((request) => request.method === 'PUT');
  });

  it('shows the API error when the update fails and keeps the edited value', async () => {
    const preview = TestBed.inject(SitePreviewService);
    const reloadSpy = vi.spyOn(preview, 'reload');
    const { fixture, root } = await renderLoaded();

    setInput(root, '#home-widget-title', 'Widget Baru');
    await settle(fixture);

    (root.querySelector('#home-widget-save') as HTMLButtonElement).click();
    await settle(fixture);

    const req = httpMock.expectOne(`${WIDGETS_URL}/22`);
    expect(req.request.method).toBe('PUT');
    req.flush(
      { success: false, message: 'Anda tidak memiliki akses' },
      { status: 403, statusText: 'Forbidden' },
    );
    await settle(fixture);

    expect(root.textContent).toContain('Anda tidak memiliki akses');
    expect(root.querySelector('#home-widget-saved')).toBeNull();
    expect(readInput(root, '#home-widget-title')).toBe('Widget Baru');
    expect((root.querySelector('#home-widget-save') as HTMLButtonElement).disabled).toBe(false);
    // Save failed: the preview iframe is not asked to reload.
    expect(reloadSpy).not.toHaveBeenCalled();
    reloadSpy.mockRestore();
  });

  it('discards unsaved edits when Reset is clicked', async () => {
    const { fixture, root } = await renderLoaded();
    const editor = await editorOf(fixture);

    setInput(root, '#home-widget-title', 'Belum disimpan');
    setInput(root, '#home-widget-h1', 'H1 sementara');
    setContent(editor, '<p>Belum disimpan</p>');
    await settle(fixture);

    (root.querySelector('#home-widget-reset') as HTMLButtonElement).click();
    await settle(fixture);

    expect(readInput(root, '#home-widget-title')).toBe('Widget Banner');
    expect(readInput(root, '#home-widget-h1')).toBe('Widget Banner');
    expect(readContent(editor)).toBe('<p>Halo</p>');
    httpMock.expectNone((request) => request.method === 'PUT');
  });

  it('saves with Ctrl+S and blocks the browser save dialog', async () => {
    const { fixture, root } = await renderLoaded();
    await editorOf(fixture);

    setInput(root, '#home-widget-title', 'Judul Ctrl S');
    await settle(fixture);

    const shortcut = pressSaveShortcut();
    await settle(fixture);

    expect(shortcut.defaultPrevented).toBe(true);
    const req = httpMock.expectOne(`${WIDGETS_URL}/22`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.title).toBe('Judul Ctrl S');
    req.flush({
      success: true,
      message: 'Widget berhasil diperbarui',
      data: makeWidget({ title: 'Judul Ctrl S' }),
    });
    await settle(fixture);

    expect(root.querySelector('#home-widget-saved')?.textContent).toContain(
      'Widget "Judul Ctrl S" updated.',
    );
  });

  it('uploads a pasted clipboard image for widget #22 and embeds the returned URL', async () => {
    const { fixture, root } = await renderLoaded();
    const editor = await editorOf(fixture);

    pasteInto(root, editor, { files: [makeImageFile()] });
    await settle(fixture);

    expect(root.querySelector('#home-widget-upload-status')?.textContent).toContain(
      'Uploading clipboard image...',
    );

    const uploadReq = httpMock.expectOne(CLIPBOARD_URL);
    expect(uploadReq.request.method).toBe('POST');
    const body = uploadReq.request.body as FormData;
    expect(body.get('tableName')).toBe('widget');
    expect(body.get('tableField')).toBe('content');
    expect(body.get('tableId')).toBe('22');
    expect((body.get('image') as File).name).toBe('screenshot.png');

    uploadReq.flush(
      { success: true, message: 'Gambar berhasil diunggah', data: makeUpload() },
      { status: 201, statusText: 'Created' },
    );
    await settle(fixture);

    expect(readContent(editor)).toContain('<img src="/upload/clipboard/9d1c0f9e.png">');
    expect(readContent(editor)).not.toContain('data:image');
    expect(root.querySelector('#home-widget-upload-status')?.textContent).toContain(
      'Clipboard image uploaded.',
    );

    (root.querySelector('#home-widget-save') as HTMLButtonElement).click();
    await settle(fixture);
    const putReq = httpMock.expectOne(`${WIDGETS_URL}/22`);
    expect(putReq.request.body.content).toContain('/upload/clipboard/9d1c0f9e.png');
    putReq.flush({
      success: true,
      message: 'Widget berhasil diperbarui',
      data: makeWidget(),
    });
    await settle(fixture);
  });

  it('fills the image field with the URL of the file chosen in the file manager', async () => {
    const fileManager = TestBed.inject(FileManagerModalService);
    const open = vi.spyOn(fileManager, 'open').mockResolvedValue(pickedFile());
    const { fixture, root } = await renderLoaded();

    (root.querySelector('#home-widget-img-upload') as HTMLButtonElement).click();
    await settle(fixture);

    expect(open).toHaveBeenCalledTimes(1);
    // Relative URL from FileEntry (`/upload/...`), the format the input placeholder expects.
    expect(readInput(root, '#home-widget-img')).toBe('/upload/images/banner.jpg');
  });

  it('keeps the current image when the file manager is closed without choosing', async () => {
    const fileManager = TestBed.inject(FileManagerModalService);
    vi.spyOn(fileManager, 'open').mockResolvedValue(null);
    const { fixture, root } = await renderLoaded();

    (root.querySelector('#home-widget-img-upload') as HTMLButtonElement).click();
    await settle(fixture);

    expect(readInput(root, '#home-widget-img')).toBe('/uploads/foto.jpg');
  });

  it('ignores Ctrl+S while the file manager dialog is open on top of the modal', async () => {
    const fileManager = TestBed.inject(FileManagerModalService);
    let closeDialog: (value: FileEntry | null) => void = () => {};
    vi.spyOn(fileManager, 'open').mockReturnValue(
      new Promise<FileEntry | null>((resolve) => {
        closeDialog = resolve;
      }),
    );
    const { fixture, root } = await renderLoaded();
    await editorOf(fixture);

    const pickButton = root.querySelector('#home-widget-img-upload') as HTMLButtonElement;
    pickButton.click();
    await settle(fixture);
    // Disabled while the dialog is on top, so a second click cannot open another one.
    expect(pickButton.disabled).toBe(true);

    const shortcut = pressSaveShortcut();
    await settle(fixture);
    expect(shortcut.defaultPrevented).toBe(false);
    httpMock.expectNone((request) => request.method === 'PUT');

    closeDialog(null);
    await settle(fixture);
    expect(pickButton.disabled).toBe(false);
    expect(readInput(root, '#home-widget-img')).toBe('/uploads/foto.jpg');
  });

  it('closes the modal with dismiss() so the opener changes nothing', async () => {
    const { fixture, root } = await renderLoaded();

    (root.querySelector('#home-widget-close') as HTMLButtonElement).click();
    expect(activeModal.dismiss).toHaveBeenCalledWith('close');

    (root.querySelector('#home-widget-modal-x') as HTMLButtonElement).click();
    expect(activeModal.dismiss).toHaveBeenCalledTimes(2);
    expect(activeModal.close).not.toHaveBeenCalled();
  });

  it('shows the API error inside the modal and retries on Reload', async () => {
    const { fixture, root } = await render();

    httpMock
      .expectOne(`${WIDGETS_URL}/22`)
      .flush(
        { success: false, message: 'Widget tidak ditemukan' },
        { status: 404, statusText: 'Not Found' },
      );
    await settle(fixture);

    expect(root.textContent).toContain('Widget tidak ditemukan');
    expect(root.querySelector('#home-widget-id')).toBeNull();
    // Without widget data there is no form to save.
    expect((root.querySelector('#home-widget-save') as HTMLButtonElement).disabled).toBe(true);

    (root.querySelector('#home-widget-reload') as HTMLButtonElement).click();
    await settle(fixture);

    // Reload requests `GET /widgets/22` again; this time it succeeds.
    flushWidget();
    await settle(fixture);

    expect(root.querySelector('#home-widget-id')?.textContent).toContain('22');
    expect(root.textContent).not.toContain('Widget tidak ditemukan');
    expect(readInput(root, '#home-widget-title')).toBe('Widget Banner');
  });
});
