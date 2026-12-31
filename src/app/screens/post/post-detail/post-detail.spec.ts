import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideRouter } from '@angular/router';
import { QuillEditorComponent } from 'ngx-quill';
import type Quill from 'quill';
import { environment } from '../../../../environments/environment';
import { FileEntry } from '../../../core/models/file.model';
import { Post } from '../../../core/models/post.model';
import { ClipboardUpload } from '../../../core/models/upload.model';
import { FileManagerModalService } from '../../file-manager/file-manager-modal.service';
import { PostDetail } from './post-detail';

const POSTS_URL = `${environment.apiUrl}/posts`;
const CLIPBOARD_URL = `${environment.apiUrl}/uploads/clipboard`;

/** `data` response sukses `POST /uploads/clipboard`. */
function makeUpload(url = '/upload/clipboard/9d1c0f9e.png'): ClipboardUpload {
  return { id: 7, url, filename: '9d1c0f9e.png', mime: 'image/png', size: 68 };
}

/** File gambar kecil untuk paste clipboard. */
function makeImageFile(name = 'screenshot.png'): File {
  return new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], name, { type: 'image/png' });
}

/**
 * `ClipboardEvent` sintetis: jsdom tidak punya `DataTransfer`, jadi `clipboardData`
 * diisi objek biasa berisi `items`, `files`, dan `getData()` seperti browser.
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

/** Stand-in for the pages screens: the detail only links to them. */
@Component({ selector: 'app-pages-stub', template: '<p>pages</p>' })
class PagesStub {}

/** File yang dikembalikan `FileManagerModalService.open()` setelah pemakai memilih. */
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

@Component({ selector: 'app-pages-detail-stub', template: '<p>page detail</p>' })
class PagesDetailStub {}

function makePost(overrides: Partial<Post> = {}): Post {
  return {
    id: 21,
    usersGroupId: 0,
    pagesId: 12,
    category: 'pengumuman',
    slug: 'selamat-datang',
    title: 'Selamat Datang',
    h1: 'Selamat Datang',
    h2: '',
    h3: '',
    h4: '',
    h5: '',
    h6: '',
    img: '',
    publishedDate: '2026-12-08 19:40:56',
    content: '<p>Halo</p>',
    sorting: 1,
    status: 1,
    inputDate: '2026-12-08 19:40:56',
    updateDate: '2026-12-08 19:40:56',
    inputBy: 1,
    updateBy: 1,
    pageSlug: 'about-us',
    ...overrides,
  };
}

describe('PostDetail', () => {
  let httpMock: HttpTestingController;
  /** Host yang ditempel ke `document` supaya listener paste capture ikut menerima event. */
  let attachedHost: HTMLElement | null = null;

  beforeAll(async () => {
    // jsdom has no Range.getBoundingClientRect(), which Quill calls through
    // scrollSelectionIntoView() when `editor.getSelection(true)` focuses the editor.
    if (!Range.prototype.getBoundingClientRect) {
      Range.prototype.getBoundingClientRect = () => new DOMRect();
    }

    // ngx-quill loads `quill` with a dynamic import(); warm the module here so the
    // first test that opens edit mode does not pay for the chunk load inside its
    // 5 s timeout when the whole suite runs in parallel.
    await import('quill');
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'posts/:id', component: PostDetail },
          { path: 'pages', component: PagesStub },
          { path: 'pages/:id/edit', component: PagesDetailStub },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    attachedHost?.remove();
    attachedHost = null;
    httpMock.verify();
  });

  /** Open the post detail screen and return its root element. */
  async function openPost(harness: RouterTestingHarness, url: string): Promise<HTMLElement> {
    await harness.navigateByUrl(url, PostDetail);
    return harness.routeDebugElement!.nativeElement as HTMLElement;
  }

  /** Flush the `GET /posts/:id` request made when the screen opens. */
  function flushPost(post: Post = makePost()): void {
    const req = httpMock.expectOne(`${POSTS_URL}/${post.id}`);
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, message: 'Detail post', data: post });
  }

  /** Type into a form control the way a user would (input event -> value accessor). */
  function setInput(root: HTMLElement, selector: string, value: string): void {
    const field = root.querySelector(selector) as HTMLInputElement | HTMLTextAreaElement;
    field.value = value;
    field.dispatchEvent(new Event('input'));
  }

  /** Read back the current value of a form control. */
  function readInput(root: HTMLElement, selector: string): string {
    return (root.querySelector(selector) as HTMLInputElement | HTMLTextAreaElement).value;
  }

  /** Trigger `(ngSubmit)` on the edit form. */
  function submitForm(root: HTMLElement): void {
    root.querySelector('#post-form')!.dispatchEvent(new Event('submit'));
  }

  /**
   * Tekan shortcut simpan di mana pun (listener `keydown` capture dipasang di
   * `document`), jadi event dikirim langsung ke `document` seperti di browser.
   */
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

  /** Open edit mode through the Edit button; the form only exists while editing. */
  async function startEditing(harness: RouterTestingHarness, root: HTMLElement): Promise<void> {
    (root.querySelector('#post-edit') as HTMLButtonElement).click();
    await settle(harness);
  }

  /**
   * The app is zoneless: signal updates from HTTP callbacks are not rendered
   * immediately, so change detection is forced manually after waiting for stability.
   */
  async function settle(harness: RouterTestingHarness): Promise<void> {
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();
  }

  /** The `quill-editor` component instance rendered inside the edit form. */
  function quillEditorOf(harness: RouterTestingHarness): QuillEditorComponent {
    const debugElement = harness.fixture.debugElement.query(By.directive(QuillEditorComponent));
    return debugElement.componentInstance as QuillEditorComponent;
  }

  /**
   * ngx-quill loads `quill` through a dynamic `import()`, which Angular's stability
   * does not track, so poll until the editor instance exists.
   */
  async function editorOf(harness: RouterTestingHarness): Promise<Quill> {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      harness.fixture.detectChanges();
      const editor = quillEditorOf(harness).quillEditor as Quill | undefined;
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
   * Tempel clipboard ke editor. `.ql-editor` harus berada di `document` karena
   * listener paste dipasang di `document` (fase capture), sama seperti browser.
   */
  function pasteInto(
    root: HTMLElement,
    editor: Quill,
    payload: { files?: File[]; html?: string },
  ): void {
    if (attachedHost !== root) {
      attachedHost = root;
      document.body.appendChild(root);
    }
    editor.root.dispatchEvent(makePasteEvent(payload));
  }

  it('loads the post and renders its fields, headings, and content', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPost(harness, '/posts/21');
    flushPost(makePost({ h2: 'Sub judul', img: '/uploads/foto.jpg' }));
    await settle(harness);

    // The screen opens read-only: the form is only rendered after clicking Edit.
    expect(root.querySelector('h1')?.textContent?.trim()).toBe('Post Detail');
    expect(root.querySelector('#post-form')).toBeNull();
    expect(root.querySelector('#post-edit')).not.toBeNull();
    expect(root.querySelector('#post-slug')?.textContent?.trim()).toBe('selamat-datang');
    expect(root.querySelector('#post-path')?.textContent?.trim()).toBe('/about-us/selamat-datang');
    expect(root.querySelector('#post-status')?.textContent?.trim()).toBe('Published');
    expect(root.querySelector('#post-published')?.textContent?.trim()).toContain('2026');
    expect(root.textContent).toContain('pengumuman');
    expect(root.textContent).toContain('/uploads/foto.jpg');

    // Only the filled headings (h1..h6) are listed.
    const headings = Array.from(root.querySelectorAll('#post-headings tbody tr')).map((row) =>
      Array.from(row.querySelectorAll('td')).map((cell) => (cell.textContent ?? '').trim()),
    );
    expect(headings).toEqual([
      ['h1', 'Selamat Datang'],
      ['h2', 'Sub judul'],
    ]);

    // `content` is server-sanitised HTML rendered through [innerHTML].
    expect(root.querySelector('#post-content-preview p')?.textContent).toBe('Halo');

    expect((root.querySelector('#post-page-link') as HTMLAnchorElement).getAttribute('href')).toBe(
      '/pages/12/edit',
    );

    // Back returns through the browser history, not through a fixed routerLink.
    const backButton = root.querySelector('#post-back') as HTMLButtonElement;
    expect(backButton.tagName).toBe('BUTTON');
    expect(backButton.textContent?.trim()).toBe('Back');

    const backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    backButton.click();
    expect(backSpy).toHaveBeenCalledTimes(1);
    backSpy.mockRestore();
  });

  it('renders a draft post without headings, content, or a page link', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPost(harness, '/posts/21');
    flushPost(
      makePost({
        status: 0,
        h1: '',
        category: '',
        img: '',
        publishedDate: '',
        content: '',
        pagesId: 0,
        pageSlug: null,
      }),
    );
    await settle(harness);

    expect(root.querySelector('#post-status')?.textContent?.trim()).toBe('Draft');
    expect(root.querySelector('#post-edit')).not.toBeNull();
    expect(root.querySelector('#post-published')?.textContent?.trim()).toBe('-');
    expect(root.querySelector('#post-headings')).toBeNull();
    expect(root.querySelector('#post-content-preview')).toBeNull();
    expect(root.textContent).toContain('This post has no content yet.');
    expect(root.querySelector('#post-page-link')).toBeNull();
    // Back does not depend on `pagesId`: it always walks the browser history.
    expect(root.querySelector('#post-back')?.textContent?.trim()).toBe('Back');
  });

  it('shows the API error and reloads the post with Reload', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPost(harness, '/posts/21');

    const failed = httpMock.expectOne(`${POSTS_URL}/21`);
    failed.flush(
      { success: false, message: 'Post tidak ditemukan' },
      { status: 404, statusText: 'Not Found' },
    );
    await settle(harness);

    expect(root.textContent).toContain('Post tidak ditemukan');
    expect(root.querySelector('#post-content-preview')).toBeNull();

    (root.querySelector('#post-reload') as HTMLButtonElement).click();
    await settle(harness);

    flushPost();
    await settle(harness);

    expect(root.querySelector('#post-slug')?.textContent?.trim()).toBe('selamat-datang');
    expect(root.textContent).not.toContain('Post tidak ditemukan');
  });

  it('reports a non-numeric post id without loading anything', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPost(harness, '/posts/abc');
    await settle(harness);

    expect(root.textContent).toContain('Invalid post id "abc".');
    expect(root.querySelector('#post-reload')).toBeNull();
    httpMock.expectNone((request) => request.url.startsWith(POSTS_URL));
  });

  it('prefills the edit form from the loaded post', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPost(harness, '/posts/21');
    flushPost(makePost({ h2: 'Sub judul', img: '/uploads/foto.jpg' }));
    await settle(harness);

    // Read-only first: the form (and Quill) only exist in edit mode.
    expect(root.querySelector('#post-form')).toBeNull();
    await startEditing(harness, root);

    expect(root.querySelector('h1')?.textContent?.trim()).toBe('Edit Post');
    expect(root.querySelector('#post-edit')).toBeNull();
    expect(readInput(root, '#post-title')).toBe('Selamat Datang');
    expect(readInput(root, '#post-category')).toBe('pengumuman');
    expect(readInput(root, '#post-img')).toBe('/uploads/foto.jpg');
    // MySQL DATETIME is split into the datepicker date plus the time control.
    expect(readInput(root, '#post-published-date')).toBe('2026-12-08');
    expect(readInput(root, '#post-published-time')).toBe('19:40:56');
    expect(readInput(root, '#post-h1')).toBe('Selamat Datang');
    expect(readInput(root, '#post-h2')).toBe('Sub judul');
    // `content` is edited in the Quill editor: stored HTML is loaded into `.ql-editor`.
    const editor = await editorOf(harness);
    expect(root.querySelector('#post-content .ql-editor')).not.toBeNull();
    expect(root.querySelector('#post-content .ql-toolbar .ql-bold')).not.toBeNull();
    expect(readContent(editor)).toBe('<p>Halo</p>');
    expect((root.querySelector('#post-save') as HTMLButtonElement).disabled).toBe(false);
  });

  it('fills the image field with the URL of the file chosen in the file manager', async () => {
    const fileManager = TestBed.inject(FileManagerModalService);
    const open = vi.spyOn(fileManager, 'open').mockResolvedValue(pickedFile());

    const harness = await RouterTestingHarness.create();
    const root = await openPost(harness, '/posts/21');
    flushPost();
    await settle(harness);
    await startEditing(harness, root);

    (root.querySelector('#post-img-upload') as HTMLButtonElement).click();
    await settle(harness);

    expect(open).toHaveBeenCalledTimes(1);
    // URL relatif dari FileEntry (`/upload/...`), format yang sama dengan placeholder input.
    expect(readInput(root, '#post-img')).toBe('/upload/images/banner.jpg');
  });

  it('keeps the current image when the file manager is closed without choosing', async () => {
    const fileManager = TestBed.inject(FileManagerModalService);
    vi.spyOn(fileManager, 'open').mockResolvedValue(null);

    const harness = await RouterTestingHarness.create();
    const root = await openPost(harness, '/posts/21');
    flushPost(makePost({ img: '/uploads/foto.jpg' }));
    await settle(harness);
    await startEditing(harness, root);

    (root.querySelector('#post-img-upload') as HTMLButtonElement).click();
    await settle(harness);

    expect(readInput(root, '#post-img')).toBe('/uploads/foto.jpg');
  });

  it('opens edit mode with the chosen image when picking from the read-only card', async () => {
    const fileManager = TestBed.inject(FileManagerModalService);
    const open = vi.spyOn(fileManager, 'open').mockResolvedValue(pickedFile());

    const harness = await RouterTestingHarness.create();
    const root = await openPost(harness, '/posts/21');
    flushPost();
    await settle(harness);
    // Tampilan baca: form belum dirender, jadi pilihan harus membuka mode edit dulu.
    expect(root.querySelector('#post-form')).toBeNull();

    (root.querySelector('#post-img-pick') as HTMLButtonElement).click();
    await settle(harness);

    expect(open).toHaveBeenCalledTimes(1);
    expect(root.querySelector('#post-form')).not.toBeNull();
    expect(readInput(root, '#post-img')).toBe('/upload/images/banner.jpg');
  });

  it('requires a title and skips the PUT when it is blank', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPost(harness, '/posts/21');
    flushPost();
    await settle(harness);
    await startEditing(harness, root);

    setInput(root, '#post-title', '');
    await settle(harness);
    submitForm(root);
    await settle(harness);

    expect(root.querySelector('#post-title')?.classList).toContain('is-invalid');
    expect(root.textContent).toContain('Post title is required.');
    httpMock.expectNone((request) => request.method === 'PUT');
  });

  it('sends the edited fields with a MySQL publishedDate and shows the saved post', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPost(harness, '/posts/21');
    flushPost();
    await settle(harness);
    await startEditing(harness, root);

    setInput(root, '#post-title', 'Judul Baru');
    setInput(root, '#post-category', 'berita');
    setInput(root, '#post-h1', 'H1 Baru');
    setInput(root, '#post-published-date', '2026-12-09');
    setInput(root, '#post-published-time', '08:30:00');
    setContent(await editorOf(harness), '<p>Baru</p>');
    await settle(harness);
    submitForm(root);
    await settle(harness);

    const req = httpMock.expectOne(`${POSTS_URL}/21`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      title: 'Judul Baru',
      category: 'berita',
      img: '',
      h1: 'H1 Baru',
      h2: '',
      h3: '',
      h4: '',
      h5: '',
      h6: '',
      content: '<p>Baru</p>',
      publishedDate: '2026-12-09 08:30:00',
    });

    req.flush({
      success: true,
      message: 'Post updated',
      data: makePost({
        title: 'Judul Baru',
        category: 'berita',
        content: '<p>Baru</p>',
        publishedDate: '2026-12-09 08:30:00',
      }),
    });
    await settle(harness);

    expect(root.querySelector('#post-saved')?.textContent).toContain('Post "Judul Baru" updated.');
    expect(root.querySelector('#post-content-preview p')?.textContent).toBe('Baru');
    expect(root.textContent).not.toContain('Failed to save the post.');
    // A successful save closes the form and returns to the read-only view.
    expect(root.querySelector('#post-form')).toBeNull();
    expect(root.querySelector('#post-edit')).not.toBeNull();
    expect(root.querySelector('h1')?.textContent?.trim()).toBe('Post Detail');
  });

  it('omits publishedDate from the PUT body when the date is cleared', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPost(harness, '/posts/21');
    flushPost();
    await settle(harness);
    await startEditing(harness, root);

    setInput(root, '#post-published-date', '');
    await settle(harness);
    submitForm(root);
    await settle(harness);

    const req = httpMock.expectOne(`${POSTS_URL}/21`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.publishedDate).toBeUndefined();

    req.flush({ success: true, message: 'Post updated', data: makePost() });
    await settle(harness);

    // The stored value comes back from the server response and is shown read-only.
    expect(root.querySelector('#post-form')).toBeNull();
    expect(root.querySelector('#post-published')?.textContent).toContain('2026');

    // Reopening the form shows the date the server stored.
    await startEditing(harness, root);
    await editorOf(harness);
    expect(readInput(root, '#post-published-date')).toBe('2026-12-08');
  });

  it('saves the edit form with Ctrl+S and blocks the browser save dialog', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPost(harness, '/posts/21');
    flushPost();
    await settle(harness);
    await startEditing(harness, root);
    await editorOf(harness);

    setInput(root, '#post-title', 'Judul Ctrl S');
    await settle(harness);

    const shortcut = pressSaveShortcut();
    await settle(harness);

    // The browser "Save Page" dialog is suppressed and the PUT runs like Save.
    expect(shortcut.defaultPrevented).toBe(true);
    const req = httpMock.expectOne(`${POSTS_URL}/21`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.title).toBe('Judul Ctrl S');
    req.flush({
      success: true,
      message: 'Post updated',
      data: makePost({ title: 'Judul Ctrl S' }),
    });
    await settle(harness);

    expect(root.querySelector('#post-saved')?.textContent).toContain(
      'Post "Judul Ctrl S" updated.',
    );
    expect(root.querySelector('#post-form')).toBeNull();

    // Meta+S (macOS) triggers the same save: reopen the form and edit again.
    await startEditing(harness, root);
    await editorOf(harness);
    setInput(root, '#post-title', 'Judul Cmd S');
    await settle(harness);

    const cmdShortcut = pressSaveShortcut({ key: 's', ctrlKey: false, metaKey: true });
    await settle(harness);

    expect(cmdShortcut.defaultPrevented).toBe(true);
    const cmdReq = httpMock.expectOne(`${POSTS_URL}/21`);
    expect(cmdReq.request.method).toBe('PUT');
    expect(cmdReq.request.body.title).toBe('Judul Cmd S');
    cmdReq.flush({
      success: true,
      message: 'Post updated',
      data: makePost({ title: 'Judul Cmd S' }),
    });
    await settle(harness);
    expect(root.querySelector('#post-form')).toBeNull();
  });

  it('ignores Ctrl+S outside edit mode and when Ctrl is not held', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPost(harness, '/posts/21');
    flushPost();
    await settle(harness);

    // Read-only view: the shortcut is not claimed and nothing is sent.
    const readOnlyShortcut = pressSaveShortcut();
    await settle(harness);
    expect(readOnlyShortcut.defaultPrevented).toBe(false);
    httpMock.expectNone((request) => request.method === 'PUT');

    await startEditing(harness, root);
    await editorOf(harness);

    // A plain `s` key is typing, not a save.
    const plainKey = pressSaveShortcut({ ctrlKey: false });
    await settle(harness);
    expect(plainKey.defaultPrevented).toBe(false);

    // Ctrl+Shift+S is the browser "Save As" shortcut, so it is left alone too.
    const saveAs = pressSaveShortcut({ shiftKey: true });
    await settle(harness);
    expect(saveAs.defaultPrevented).toBe(false);

    httpMock.expectNone((request) => request.method === 'PUT');
    // Still in edit mode with the form open.
    expect(root.querySelector('#post-form')).not.toBeNull();
  });

  it('shows the API error when the update fails', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPost(harness, '/posts/21');
    flushPost();
    await settle(harness);
    await startEditing(harness, root);

    setInput(root, '#post-title', 'Judul Baru');
    await settle(harness);
    submitForm(root);
    await settle(harness);

    const req = httpMock.expectOne(`${POSTS_URL}/21`);
    expect(req.request.method).toBe('PUT');
    req.flush(
      { success: false, message: 'Title sudah dipakai' },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    await settle(harness);

    expect(root.textContent).toContain('Title sudah dipakai');
    expect(root.querySelector('#post-saved')).toBeNull();
    // A failed save keeps edit mode open so the edit can be retried.
    expect(root.querySelector('#post-edit')).toBeNull();
    // Nothing was saved, so the edited value stays in the form for another try.
    expect(readInput(root, '#post-title')).toBe('Judul Baru');
    expect((root.querySelector('#post-save') as HTMLButtonElement).disabled).toBe(false);
  });

  it('discards unsaved edits when Reset is clicked', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPost(harness, '/posts/21');
    flushPost();
    await settle(harness);
    await startEditing(harness, root);

    const editor = await editorOf(harness);
    setInput(root, '#post-title', 'Belum disimpan');
    setInput(root, '#post-h1', 'H1 sementara');
    setContent(editor, '<p>Belum disimpan</p>');
    await settle(harness);

    (root.querySelector('#post-reset') as HTMLButtonElement).click();
    await settle(harness);

    expect(readInput(root, '#post-title')).toBe('Selamat Datang');
    expect(readInput(root, '#post-h1')).toBe('Selamat Datang');
    expect(readContent(editor)).toBe('<p>Halo</p>');
    httpMock.expectNone((request) => request.method === 'PUT');
    // Reset only refills the form; the screen stays in edit mode.
    expect(root.querySelector('#post-form')).not.toBeNull();
  });

  it('uploads a pasted clipboard image and embeds the returned URL', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPost(harness, '/posts/21');
    flushPost();
    await settle(harness);
    await startEditing(harness, root);

    const editor = await editorOf(harness);
    pasteInto(root, editor, { files: [makeImageFile()] });
    await settle(harness);

    // While the upload runs the status line shows a spinner.
    expect(root.querySelector('#post-upload-status')?.textContent).toContain(
      'Uploading clipboard image...',
    );

    const uploadReq = httpMock.expectOne(CLIPBOARD_URL);
    expect(uploadReq.request.method).toBe('POST');
    const body = uploadReq.request.body as FormData;
    expect(body.get('tableName')).toBe('post');
    expect(body.get('tableField')).toBe('content');
    expect(body.get('tableId')).toBe('21');
    expect((body.get('image') as File).name).toBe('screenshot.png');

    uploadReq.flush(
      { success: true, message: 'Gambar berhasil diunggah', data: makeUpload() },
      { status: 201, statusText: 'Created' },
    );
    await settle(harness);

    // The server URL (not a data:/blob: URL) is what ends up in the editor.
    expect(readContent(editor)).toContain('<img src="/upload/clipboard/9d1c0f9e.png">');
    expect(readContent(editor)).not.toContain('data:image');
    expect(root.querySelector('#post-upload-status')?.textContent).toContain(
      'Clipboard image uploaded.',
    );

    // The uploaded URL travels with the PUT that saves the post.
    submitForm(root);
    await settle(harness);
    const putReq = httpMock.expectOne(`${POSTS_URL}/21`);
    expect(putReq.request.body.content).toContain('/upload/clipboard/9d1c0f9e.png');
    putReq.flush({ success: true, message: 'Post updated', data: makePost() });
    await settle(harness);
  });

  it('shows the API error when the clipboard upload fails', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPost(harness, '/posts/21');
    flushPost();
    await settle(harness);
    await startEditing(harness, root);

    const editor = await editorOf(harness);
    pasteInto(root, editor, { files: [makeImageFile()] });
    await settle(harness);

    httpMock
      .expectOne(CLIPBOARD_URL)
      .flush(
        { success: false, message: 'Ukuran gambar maksimal 5 MB' },
        { status: 413, statusText: 'Payload Too Large' },
      );
    await settle(harness);

    expect(root.textContent).toContain(
      'Failed to upload the clipboard image: Ukuran gambar maksimal 5 MB',
    );
    // Nothing was inserted, so the editor keeps the stored content.
    expect(readContent(editor)).toBe('<p>Halo</p>');
    expect(root.querySelector('#post-upload-status')).toBeNull();
  });

  it('ignores a second paste while a clipboard upload is still running', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPost(harness, '/posts/21');
    flushPost();
    await settle(harness);
    await startEditing(harness, root);

    const editor = await editorOf(harness);
    pasteInto(root, editor, { files: [makeImageFile()] });
    await settle(harness);
    pasteInto(root, editor, { files: [makeImageFile('second.png')] });
    await settle(harness);

    const uploadReq = httpMock.expectOne(CLIPBOARD_URL);
    uploadReq.flush(
      { success: true, message: 'Gambar berhasil diunggah', data: makeUpload() },
      { status: 201, statusText: 'Created' },
    );
    await settle(harness);

    expect(readContent(editor).match(/<img/g)).toHaveLength(1);
    httpMock.expectNone(CLIPBOARD_URL);
  });

  it('uploads a data: image pasted as rich HTML and swaps in the server URL', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPost(harness, '/posts/21');
    flushPost();
    await settle(harness);
    await startEditing(harness, root);

    const editor = await editorOf(harness);
    // A rich paste (Word, Google Docs, web page) arrives as HTML with data: images.
    setContent(editor, '<p><img src="data:image/png;base64,iVBORw0KGgo="></p>');
    await settle(harness);

    const pasteEvent = makePasteEvent({
      html: '<img src="data:image/png;base64,iVBORw0KGgo=">',
    });
    // Quill must not handle this paste itself: the HTML is already in the editor.
    pasteEvent.preventDefault();
    if (attachedHost !== root) {
      attachedHost = root;
      document.body.appendChild(root);
    }
    editor.root.dispatchEvent(pasteEvent);

    // The replacement runs after the paste event; the data: URL is fetched as a Blob.
    const uploadReq = await vi.waitFor(() => httpMock.expectOne(CLIPBOARD_URL));
    const body = uploadReq.request.body as FormData;
    expect(body.get('tableName')).toBe('post');
    expect(body.get('tableField')).toBe('content');
    expect(body.get('tableId')).toBe('21');
    expect((body.get('image') as File).name).toBe('clipboard-image.png');

    uploadReq.flush(
      {
        success: true,
        message: 'Gambar berhasil diunggah',
        data: makeUpload('/upload/clipboard/embedded.png'),
      },
      { status: 201, statusText: 'Created' },
    );
    await settle(harness);

    expect(readContent(editor)).toBe('<p><img src="/upload/clipboard/embedded.png"></p>');
    expect(root.querySelector('#post-upload-status')?.textContent).toContain(
      'Clipboard image uploaded.',
    );
  });

  it('closes edit mode without saving when Cancel is clicked and discards the edits', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPost(harness, '/posts/21');
    flushPost();
    await settle(harness);

    expect(root.querySelector('#post-form')).toBeNull();
    await startEditing(harness, root);
    await editorOf(harness);

    setInput(root, '#post-title', 'Judul Sementara');
    await settle(harness);

    (root.querySelector('#post-cancel') as HTMLButtonElement).click();
    await settle(harness);

    // Back to the read-only view: the form is gone and the stored title is shown.
    expect(root.querySelector('#post-form')).toBeNull();
    expect(root.querySelector('#post-edit')).not.toBeNull();
    expect(root.querySelector('h1')?.textContent?.trim()).toBe('Post Detail');
    expect(root.querySelector('.card-header')?.textContent).toContain('Selamat Datang');
    expect(root.textContent).not.toContain('Judul Sementara');
    httpMock.expectNone((request) => request.method === 'PUT');

    // Opening edit again starts from the stored post, not the discarded edits.
    await startEditing(harness, root);
    await editorOf(harness);
    expect(readInput(root, '#post-title')).toBe('Selamat Datang');
  });
});
