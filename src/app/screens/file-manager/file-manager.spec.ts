import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbModalConfig } from '@ng-bootstrap/ng-bootstrap';
import { environment } from '../../../environments/environment';
import { FileEntry, FileFolder } from '../../core/models/file.model';
import { FileManager } from './file-manager';

const FILES_URL = `${environment.apiUrl}/files`;
/** Same derivation as `FileService`: '' in production, the API origin in dev. */
const SERVER_ORIGIN = environment.apiUrl.replace(/\/api\/v1\/?$/, '');

/** Folders the API returns (sorted by path, root excluded). */
const DEMO_FOLDERS: FileFolder[] = [
  { name: 'clipboard', path: 'clipboard' },
  { name: 'documents', path: 'documents' },
  { name: 'images', path: 'images' },
];

function entry(folder: string, name: string, size: number, modified: string): FileEntry {
  const path = folder ? `${folder}/${name}` : name;

  return {
    name,
    path,
    folder,
    extension: name.slice(name.lastIndexOf('.') + 1).toLowerCase(),
    mime: null,
    size,
    modified,
    url: `/upload/${path}`,
  };
}

const IMAGE_FILES: FileEntry[] = [
  entry('images', 'banner.jpg', 862208, '2026-12-31 10:20:00'),
  entry('images', 'logo.png', 98304, '2026-12-28 08:45:00'),
  entry('images', 'catalog.pdf', 2516582, '2026-12-20 16:05:00'),
];

const DOCUMENT_FILES: FileEntry[] = [
  entry('documents', 'laporan-2026.docx', 188416, '2026-12-22 11:00:00'),
  entry('documents', 'data-pelanggan.xlsx', 73728, '2026-12-27 13:15:00'),
  entry('documents', 'kontrak.pdf', 1153433, '2026-12-29 15:40:00'),
];

const ROOT_FILES: FileEntry[] = [
  entry('', 'favicon.ico', 15360, '2026-12-01 09:12:00'),
  entry('', 'robots.txt', 320, '2026-12-05 14:30:00'),
];

describe('FileManager', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
    // Modal (preview/upload/folder/rename/delete) tanpa animasi supaya buka/tutup sinkron di test.
    TestBed.inject(NgbModalConfig).animation = false;
  });

  afterEach(() => {
    httpMock.verify();
    // Modal ng-bootstrap dirender di document.body, di luar fixture: bersihkan sisa DOM.
    document
      .querySelectorAll('ngb-modal-window, ngb-modal-backdrop')
      .forEach((element) => element.remove());
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  /** Flush the pending `GET /files?folder=` request of the open folder. */
  function flushFolder(files: FileEntry[], folder = 'images'): void {
    const req = httpMock.expectOne(`${FILES_URL}?folder=${folder}`);
    expect(req.request.method).toBe('GET');
    req.flush({
      success: true,
      message: 'File list',
      data: files,
      meta: { folder, total: files.length },
    });
  }

  /** Flush the pending `GET /files` request of the storage root (no `folder` param). */
  function flushRoot(files: FileEntry[] = ROOT_FILES): void {
    const req = httpMock.expectOne(FILES_URL);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.has('folder')).toBe(false);
    req.flush({
      success: true,
      message: 'File list',
      data: files,
      meta: { folder: '', total: files.length },
    });
  }

  /**
   * Render the screen: `GET /files/folders` -> open `uploads/images` ->
   * `GET /files?folder=images`, then flush the file list. `pickMode` meniru
   * panel yang dibuka `FileManagerDialog` di dalam modal.
   */
  async function render(
    folders: FileFolder[] = DEMO_FOLDERS,
    pickMode = false,
  ): Promise<{ fixture: ComponentFixture<FileManager>; root: HTMLElement }> {
    const fixture = TestBed.createComponent(FileManager);
    if (pickMode) fixture.componentRef.setInput('pickMode', true);
    fixture.detectChanges();

    const folderReq = httpMock.expectOne(`${FILES_URL}/folders`);
    expect(folderReq.request.method).toBe('GET');
    folderReq.flush({ success: true, message: 'Folder list', data: folders });
    await settle(fixture);

    if (folders.some((folder) => folder.path === 'images')) flushFolder(IMAGE_FILES);
    else flushRoot();
    await settle(fixture);

    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  /**
   * Aplikasi zoneless dan modal ng-bootstrap menempel di document.body (di luar
   * fixture), jadi change detection dijalankan manual untuk fixture dan root view.
   */
  async function settle(fixture: ComponentFixture<FileManager>): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
    TestBed.inject(ApplicationRef).tick();
    await fixture.whenStable();
    fixture.detectChanges();
    TestBed.inject(ApplicationRef).tick();
  }

  function byId<T extends HTMLElement>(scope: ParentNode, id: string): T {
    const element = scope.querySelector<T>(`[id="${id}"]`);
    if (!element) throw new Error(`Element with id "${id}" not found`);

    return element;
  }

  /** Nama file yang tampil di tabel; baris "empty" (tanpa tombol nama) dihitung ''. */
  function rowNames(root: HTMLElement): string[] {
    return Array.from(root.querySelectorAll('tbody tr')).map(
      (row) => row.querySelector('td button')?.textContent?.trim() ?? '',
    );
  }

  /** Folder yang tampil di sidebar. */
  function sidebarFolders(root: HTMLElement): string[] {
    return Array.from(root.querySelectorAll('aside .list-group-item')).map(
      (item) => item.textContent?.trim() ?? '',
    );
  }

  /** Modal yang sedang terbuka (ng-bootstrap merender di document.body). */
  function modalRoot(): HTMLElement {
    const modal = document.querySelector('ngb-modal-window');
    if (!modal) throw new Error('No modal is open');

    return modal as HTMLElement;
  }

  function check(checkbox: HTMLInputElement, checked = true): void {
    checkbox.checked = checked;
    checkbox.dispatchEvent(new Event('change'));
  }

  function type(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  /** Input file di jsdom tidak bisa diisi lewat `.value`, jadi `files` di-define langsung. */
  function chooseFiles(input: HTMLInputElement, files: File[]): void {
    Object.defineProperty(input, 'files', { value: fileList(files), configurable: true });
    input.dispatchEvent(new Event('change'));
  }

  function fileList(files: File[]): FileList {
    return {
      ...files,
      length: files.length,
      item: (index: number) => files[index] ?? null,
    } as unknown as FileList;
  }

  /** Paste event dengan file di `clipboardData` (jsdom tidak punya DataTransfer). */
  function pasteEvent(files: File[]): Event {
    const event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', {
      value: { files: fileList(files), items: [] },
    });

    return event;
  }

  function makeFile(name: string, size: number): File {
    const file = new File(['x'], name, { lastModified: Date.parse('2026-12-30T10:00:00Z') });
    // `size` read-only: untuk menguji batas 10 MB tanpa membuat buffer 10 MB sungguhan.
    Object.defineProperty(file, 'size', { value: size });

    return file;
  }

  it('shows the folder tree, the breadcrumb and the files of the opened folder', async () => {
    const { root } = await render();

    expect(sidebarFolders(root)).toEqual(['uploads', 'clipboard', 'documents', 'images']);
    expect(root.querySelectorAll('aside .list-group-item.active').length).toBe(1);
    expect(root.querySelector('aside .list-group-item.active')?.textContent?.trim()).toBe('images');

    // Folder aktif memakai ikon folder terbuka, folder lain ikon folder tertutup.
    const activeIcon = root.querySelector('aside .list-group-item.active i');
    expect(activeIcon?.classList.contains('bi-folder2-open')).toBe(true);
    expect(activeIcon?.classList.contains('bi-folder2')).toBe(false);
    const closedIcons = Array.from(root.querySelectorAll('aside .list-group-item:not(.active) i'));
    expect(closedIcons.length).toBe(3);
    expect(closedIcons.every((icon) => icon.classList.contains('bi-folder2'))).toBe(true);

    const crumbs = Array.from(root.querySelectorAll('.breadcrumb-item')).map(
      (item) => item.textContent?.trim() ?? '',
    );
    expect(crumbs).toEqual(['uploads', 'images']);

    expect(rowNames(root)).toEqual(['banner.jpg', 'logo.png', 'catalog.pdf']);
    // Sel: checkbox, nama, ukuran, modified, actions.
    const firstRow = root.querySelectorAll('tbody tr')[0];
    const cells = Array.from(firstRow.querySelectorAll('td')).map((cell) =>
      cell.textContent?.trim(),
    );
    expect(cells[1]).toContain('JPG');
    expect(cells[2]).toBe('842 KB');
    expect(cells[3]).toContain('2026');
    // Halaman `/file-manager` tidak memakai `pickMode`: tanpa tombol Choose.
    expect(root.querySelector('h1')?.textContent?.trim()).toBe('File Manager');
    expect(root.querySelectorAll('[id^="fm-choose-"]')).toHaveLength(0);
  });

  it('adds a Choose button per row in pick mode, hides the page title and emits the picked file', async () => {
    const { fixture, root } = await render(DEMO_FOLDERS, true);

    // Dipakai `FileManagerDialog`: judul halaman diganti header modal.
    expect(root.querySelector('h1')).toBeNull();
    // Aksi lain tetap ada supaya file masih bisa dipreview / di-rename / dihapus.
    expect(byId<HTMLButtonElement>(root, 'fm-preview-banner.jpg')).toBeTruthy();
    expect(byId<HTMLButtonElement>(root, 'fm-rename-banner.jpg')).toBeTruthy();
    expect(byId<HTMLButtonElement>(root, 'fm-choose-banner.jpg').textContent?.trim()).toBe(
      'Choose',
    );

    const picked: FileEntry[] = [];
    fixture.componentRef.instance.picked.subscribe((file) => picked.push(file));
    byId<HTMLButtonElement>(root, 'fm-choose-logo.png').click();
    await settle(fixture);

    expect(picked).toEqual([IMAGE_FILES[1]]);
    // Tombol Choose hanya memancarkan file, panel tetap di folder yang sama.
    expect(rowNames(root)).toEqual(['banner.jpg', 'logo.png', 'catalog.pdf']);
  });

  it('opens the storage root when the uploads/images folder does not exist', async () => {
    const { root } = await render([{ name: 'clipboard', path: 'clipboard' }]);

    expect(sidebarFolders(root)).toEqual(['uploads', 'clipboard']);
    expect(root.querySelector('aside .list-group-item.active')?.textContent?.trim()).toBe(
      'uploads',
    );
    expect(root.querySelectorAll('.breadcrumb-item').length).toBe(1);
    expect(rowNames(root)).toEqual(['favicon.ico', 'robots.txt']);
  });

  it('filters the files with the search input and shows the empty row when nothing matches', async () => {
    const { fixture, root } = await render();

    type(byId<HTMLInputElement>(root, 'fm-search'), 'logo');
    await settle(fixture);

    expect(rowNames(root)).toEqual(['logo.png']);

    type(byId<HTMLInputElement>(root, 'fm-search'), 'tidak-ada');
    await settle(fixture);

    expect(rowNames(root)).toEqual(['']);
    expect(root.textContent).toContain('No files found.');
  });

  it('opens another folder from the sidebar and from the breadcrumb', async () => {
    const { fixture, root } = await render();

    const documents = Array.from(
      root.querySelectorAll<HTMLButtonElement>('aside .list-group-item'),
    ).find((item) => item.textContent?.trim() === 'documents');
    documents!.click();
    await settle(fixture);
    flushFolder(DOCUMENT_FILES, 'documents');
    await settle(fixture);

    expect(rowNames(root)).toEqual(['laporan-2026.docx', 'data-pelanggan.xlsx', 'kontrak.pdf']);
    expect(root.querySelector('.breadcrumb-item.active')?.textContent?.trim()).toBe('documents');

    // Klik `uploads` di breadcrumb: kembali ke root storage.
    const uploadsCrumb = root.querySelector<HTMLButtonElement>('.breadcrumb-item button');
    uploadsCrumb!.click();
    await settle(fixture);
    flushRoot();
    await settle(fixture);

    expect(rowNames(root)).toEqual(['favicon.ico', 'robots.txt']);
    expect(root.querySelectorAll('.breadcrumb-item').length).toBe(1);
  });

  it('selects rows, toggles the header checkbox and clears the selection on folder change', async () => {
    const { fixture, root } = await render();

    expect(root.textContent).not.toContain('selected');

    check(byId<HTMLInputElement>(root, 'fm-check-banner.jpg'));
    await settle(fixture);

    expect(root.textContent).toContain('1 selected');
    const checkAll = byId<HTMLInputElement>(root, 'fm-check-all');
    expect(checkAll.checked).toBe(false);
    expect(checkAll.indeterminate).toBe(true);

    // Checkbox header: centang semua file yang tampil.
    check(checkAll);
    await settle(fixture);

    expect(root.textContent).toContain('3 selected');
    expect(byId<HTMLInputElement>(root, 'fm-check-all').indeterminate).toBe(false);

    // Pindah folder: pilihan direset, toolbar massal hilang.
    const uploads = Array.from(
      root.querySelectorAll<HTMLButtonElement>('aside .list-group-item'),
    ).find((item) => item.textContent?.trim() === 'uploads');
    uploads!.click();
    await settle(fixture);
    flushRoot();
    await settle(fixture);

    expect(root.textContent).not.toContain('selected');
    expect(root.querySelector('#fm-delete-selected')).toBeNull();
  });

  it('previews a file in a modal and copies its public URL to the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const { fixture, root } = await render();
    const url = `${SERVER_ORIGIN}/upload/images/banner.jpg`;

    byId<HTMLButtonElement>(root, 'fm-preview-banner.jpg').click();
    await settle(fixture);

    const modal = modalRoot();
    expect(modal.textContent).toContain('banner.jpg');
    expect(modal.textContent).toContain('842 KB');
    expect(modal.textContent).toContain(url);

    byId<HTMLButtonElement>(modal, 'fm-preview-copy').click();
    await settle(fixture);

    expect(writeText).toHaveBeenCalledWith(url);
    expect(root.textContent).toContain('URL of "banner.jpg" copied to the clipboard.');
  });

  it('shows an error alert when the browser has no clipboard', async () => {
    const { fixture, root } = await render();

    byId<HTMLButtonElement>(root, 'fm-open-logo.png').click();
    await settle(fixture);

    byId<HTMLButtonElement>(modalRoot(), 'fm-preview-copy').click();
    await settle(fixture);

    expect(root.textContent).toContain(
      'Cannot copy the URL: the clipboard is not available in this browser.',
    );
    expect(root.textContent).not.toContain('copied to the clipboard');
  });

  it('explains that downloading several files needs the download API', async () => {
    const { fixture, root } = await render();

    check(byId<HTMLInputElement>(root, 'fm-check-banner.jpg'));
    await settle(fixture);

    byId<HTMLButtonElement>(root, 'fm-download-selected').click();
    await settle(fixture);

    expect(root.textContent).toContain('Downloading 1 file(s) at once is not available yet');
  });

  it('creates a new folder under the current folder and validates the name', async () => {
    const { fixture, root } = await render();

    byId<HTMLButtonElement>(root, 'fm-new-folder').click();
    await settle(fixture);

    // Nama kosong: modal tetap terbuka dan menampilkan pesan validasi.
    byId<HTMLButtonElement>(modalRoot(), 'fm-folder-create').click();
    await settle(fixture);
    expect(modalRoot().textContent).toContain('Folder name is required.');
    expect(sidebarFolders(root)).toEqual(['uploads', 'clipboard', 'documents', 'images']);

    type(byId<HTMLInputElement>(modalRoot(), 'fm-folder-input'), 'banners');
    byId<HTMLButtonElement>(modalRoot(), 'fm-folder-create').click();
    await settle(fixture);

    const req = httpMock.expectOne(`${FILES_URL}/folders`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ folder: 'images', name: 'banners' });
    req.flush(
      {
        success: true,
        message: 'Folder created successfully',
        data: { name: 'banners', path: 'images/banners' },
      },
      { status: 201, statusText: 'Created' },
    );
    await settle(fixture);

    expect(document.querySelector('ngb-modal-window')).toBeNull();
    // Folder baru dibuat di bawah `images` -> `uploads/images/banners` (anak folder aktif).
    expect(sidebarFolders(root)).toEqual([
      'uploads',
      'clipboard',
      'documents',
      'images',
      'banners',
    ]);
    expect(root.textContent).toContain('Folder "banners" created.');
  });

  it('renames a file from the rename modal and rejects a duplicate name', async () => {
    const { fixture, root } = await render();

    byId<HTMLButtonElement>(root, 'fm-rename-banner.jpg').click();
    await settle(fixture);

    const input = byId<HTMLInputElement>(modalRoot(), 'fm-rename-input');
    expect(input.value).toBe('banner.jpg');

    // Nama yang sudah dipakai file lain di folder yang sama ditolak.
    type(input, 'logo.png');
    byId<HTMLButtonElement>(modalRoot(), 'fm-rename-save').click();
    await settle(fixture);
    expect(modalRoot().textContent).toContain('"logo.png" already exists in this folder.');

    type(modalRoot().querySelector<HTMLInputElement>('#fm-rename-input')!, 'banner-baru.jpg');
    byId<HTMLButtonElement>(modalRoot(), 'fm-rename-save').click();
    await settle(fixture);

    const req = httpMock.expectOne(FILES_URL);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      folder: 'images',
      name: 'banner.jpg',
      newName: 'banner-baru.jpg',
    });
    req.flush({
      success: true,
      message: 'File renamed successfully',
      data: entry('images', 'banner-baru.jpg', 862208, '2026-12-31 10:21:00'),
    });
    await settle(fixture);

    expect(document.querySelector('ngb-modal-window')).toBeNull();
    expect(rowNames(root)).toEqual(['banner-baru.jpg', 'catalog.pdf', 'logo.png']);
    expect(root.textContent).toContain('"banner.jpg" renamed to "banner-baru.jpg".');
  });

  it('deletes the selected files after the confirmation modal', async () => {
    const { fixture, root } = await render();

    check(byId<HTMLInputElement>(root, 'fm-check-banner.jpg'));
    check(byId<HTMLInputElement>(root, 'fm-check-catalog.pdf'));
    await settle(fixture);
    expect(root.textContent).toContain('2 selected');

    byId<HTMLButtonElement>(root, 'fm-delete-selected').click();
    await settle(fixture);

    const modal = modalRoot();
    expect(modal.textContent).toContain('banner.jpg');
    expect(modal.textContent).toContain('catalog.pdf');

    byId<HTMLButtonElement>(modal, 'fm-delete-confirm').click();
    await settle(fixture);

    const req = httpMock.expectOne(FILES_URL);
    expect(req.request.method).toBe('DELETE');
    expect(req.request.body).toEqual({ folder: 'images', names: ['banner.jpg', 'catalog.pdf'] });
    req.flush({
      success: true,
      message: '2 file(s) deleted successfully',
      data: { deleted: ['banner.jpg', 'catalog.pdf'], missing: [] },
    });
    await settle(fixture);

    expect(document.querySelector('ngb-modal-window')).toBeNull();
    expect(rowNames(root)).toEqual(['logo.png']);
    expect(root.textContent).toContain('2 files deleted.');
    expect(root.textContent).not.toContain('selected');
  });

  it('uploads the chosen files into the current folder', async () => {
    const { fixture, root } = await render();

    byId<HTMLButtonElement>(root, 'fm-upload').click();
    await settle(fixture);

    // Belum ada file dipilih: tombol Upload di modal masih disabled.
    expect(byId<HTMLButtonElement>(modalRoot(), 'fm-upload-submit').disabled).toBe(true);

    chooseFiles(byId<HTMLInputElement>(modalRoot(), 'fm-upload-input'), [
      makeFile('promo.jpg', 2048),
      makeFile('brosur.pdf', 4096),
    ]);
    await settle(fixture);

    const submit = byId<HTMLButtonElement>(modalRoot(), 'fm-upload-submit');
    expect(submit.disabled).toBe(false);
    submit.click();
    await settle(fixture);

    const req = httpMock.expectOne(FILES_URL);
    expect(req.request.method).toBe('POST');
    const body = req.request.body as FormData;
    expect(body.get('folder')).toBe('images');
    expect(body.getAll('files').map((file) => (file as File).name)).toEqual([
      'promo.jpg',
      'brosur.pdf',
    ]);
    req.flush(
      {
        success: true,
        message: '2 file(s) uploaded successfully',
        data: [
          entry('images', 'promo.jpg', 2048, '2026-12-31 10:30:00'),
          entry('images', 'brosur.pdf', 4096, '2026-12-31 10:30:01'),
        ],
      },
      { status: 201, statusText: 'Created' },
    );
    await settle(fixture);

    expect(document.querySelector('ngb-modal-window')).toBeNull();
    expect(rowNames(root)).toEqual([
      'banner.jpg',
      'brosur.pdf',
      'catalog.pdf',
      'logo.png',
      'promo.jpg',
    ]);
    expect(root.textContent).toContain('2 file(s) uploaded to uploads/images.');
  });

  it('keeps the upload modal open when a chosen file is too large or of the wrong type', async () => {
    const { fixture, root } = await render();

    byId<HTMLButtonElement>(root, 'fm-upload').click();
    await settle(fixture);

    chooseFiles(byId<HTMLInputElement>(modalRoot(), 'fm-upload-input'), [
      makeFile('video.mp4', 1024),
    ]);
    await settle(fixture);

    byId<HTMLButtonElement>(modalRoot(), 'fm-upload-submit').click();
    await settle(fixture);

    // Ditolak di klien: tidak ada request HTTP yang dikirim.
    expect(modalRoot().textContent).toContain('"video.mp4" is not an allowed type');
    expect(rowNames(root)).toEqual(['banner.jpg', 'logo.png', 'catalog.pdf']);

    chooseFiles(byId<HTMLInputElement>(modalRoot(), 'fm-upload-input'), [
      makeFile('besar.jpg', 11 * 1024 * 1024),
    ]);
    await settle(fixture);

    byId<HTMLButtonElement>(modalRoot(), 'fm-upload-submit').click();
    await settle(fixture);

    expect(modalRoot().textContent).toContain('"besar.jpg" is larger than 10 MB.');
    expect(rowNames(root)).toEqual(['banner.jpg', 'logo.png', 'catalog.pdf']);
    expect(root.textContent).not.toContain('uploaded to');
  });

  it('uploads an image pasted from the clipboard straight into the open folder', async () => {
    const { fixture, root } = await render();
    const file = makeFile('image.png', 4096);

    const event = pasteEvent([file]);
    document.dispatchEvent(event);
    await settle(fixture);

    const req = httpMock.expectOne(FILES_URL);
    expect(req.request.method).toBe('POST');
    const body = req.request.body as FormData;
    expect(body.get('folder')).toBe('images');
    expect(body.getAll('files').map((item) => (item as File).name)).toEqual(['image.png']);
    req.flush(
      {
        success: true,
        message: '1 file(s) uploaded successfully',
        data: [entry('images', 'image.png', 4096, '2026-12-31 10:40:00')],
      },
      { status: 201, statusText: 'Created' },
    );
    await settle(fixture);

    // Paste ditangani sendiri: browser tidak ikut mem-paste apa pun.
    expect(event.defaultPrevented).toBe(true);
    expect(rowNames(root)).toEqual(['banner.jpg', 'catalog.pdf', 'image.png', 'logo.png']);
    expect(root.textContent).toContain('"image.png" pasted into uploads/images.');
  });

  it('pastes into the storage root without a folder part', async () => {
    const { fixture, root } = await render([{ name: 'clipboard', path: 'clipboard' }]);

    document.dispatchEvent(pasteEvent([makeFile('logo.png', 1024), makeFile('peta.jpg', 2048)]));
    await settle(fixture);

    const req = httpMock.expectOne(FILES_URL);
    expect(req.request.method).toBe('POST');
    const body = req.request.body as FormData;
    expect(body.has('folder')).toBe(false);
    expect(body.getAll('files').map((item) => (item as File).name)).toEqual([
      'logo.png',
      'peta.jpg',
    ]);
    req.flush(
      {
        success: true,
        message: '2 file(s) uploaded successfully',
        data: [
          entry('', 'logo.png', 1024, '2026-12-31 10:41:00'),
          entry('', 'peta.jpg', 2048, '2026-12-31 10:41:01'),
        ],
      },
      { status: 201, statusText: 'Created' },
    );
    await settle(fixture);

    expect(rowNames(root)).toEqual(['favicon.ico', 'logo.png', 'peta.jpg', 'robots.txt']);
    expect(root.textContent).toContain('2 files pasted into uploads.');
  });

  it('leaves a text paste alone so the search box keeps working', async () => {
    const { fixture } = await render();

    const event = pasteEvent([]);
    document.dispatchEvent(event);
    await settle(fixture);

    // Tidak ada request upload dan event tidak dibatalkan.
    expect(event.defaultPrevented).toBe(false);
  });

  it('rejects a pasted file with a type or size the server does not allow', async () => {
    const { fixture, root } = await render();

    document.dispatchEvent(pasteEvent([makeFile('rekaman.mp4', 1024)]));
    await settle(fixture);

    expect(root.textContent).toContain('"rekaman.mp4" is not an allowed type');
    expect(rowNames(root)).toEqual(['banner.jpg', 'logo.png', 'catalog.pdf']);

    document.dispatchEvent(pasteEvent([makeFile('besar.png', 11 * 1024 * 1024)]));
    await settle(fixture);

    expect(root.textContent).toContain('"besar.png" is larger than 10 MB.');
    expect(root.textContent).not.toContain('pasted into');
  });

  it('shows the server message when the pasted file cannot be stored', async () => {
    const { fixture, root } = await render();

    document.dispatchEvent(pasteEvent([makeFile('image.png', 4096)]));
    await settle(fixture);

    httpMock
      .expectOne(FILES_URL)
      .flush(
        { success: false, message: '"image.png" content does not match its .png extension' },
        { status: 400, statusText: 'Bad Request' },
      );
    await settle(fixture);

    expect(root.textContent).toContain('"image.png" content does not match its .png extension');
    expect(rowNames(root)).toEqual(['banner.jpg', 'logo.png', 'catalog.pdf']);
  });

  it('ignores the paste shortcut while a modal is open', async () => {
    const { fixture, root } = await render();

    byId<HTMLButtonElement>(root, 'fm-rename-banner.jpg').click();
    await settle(fixture);

    const event = pasteEvent([makeFile('image.png', 4096)]);
    document.dispatchEvent(event);
    await settle(fixture);

    // Modal Rename tetap terbuka dan tidak ada upload yang dikirim.
    expect(event.defaultPrevented).toBe(false);
    expect(modalRoot().textContent).toContain('Rename file');
  });

  it('shows the server message when the file list cannot be loaded', async () => {
    const fixture = TestBed.createComponent(FileManager);
    fixture.detectChanges();

    httpMock
      .expectOne(`${FILES_URL}/folders`)
      .flush({ success: true, message: 'Folder list', data: DEMO_FOLDERS });
    await settle(fixture);

    httpMock
      .expectOne(`${FILES_URL}?folder=images`)
      .flush(
        { success: false, message: 'Folder "images" not found' },
        { status: 404, statusText: 'Not Found' },
      );
    await settle(fixture);

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Folder "images" not found');
    expect(root.textContent).toContain('No files found.');
  });

  it('keeps the upload modal open with the server message when the upload fails', async () => {
    const { fixture, root } = await render();

    byId<HTMLButtonElement>(root, 'fm-upload').click();
    await settle(fixture);
    chooseFiles(byId<HTMLInputElement>(modalRoot(), 'fm-upload-input'), [
      makeFile('promo.jpg', 2048),
    ]);
    await settle(fixture);
    byId<HTMLButtonElement>(modalRoot(), 'fm-upload-submit').click();
    await settle(fixture);

    httpMock
      .expectOne(FILES_URL)
      .flush(
        { success: false, message: 'Each file must not exceed 10 MB' },
        { status: 413, statusText: 'Payload Too Large' },
      );
    await settle(fixture);

    expect(modalRoot().textContent).toContain('Each file must not exceed 10 MB');
    expect(rowNames(root)).toEqual(['banner.jpg', 'logo.png', 'catalog.pdf']);
  });

  it('keeps the delete modal open with the server message when the delete fails', async () => {
    const { fixture, root } = await render();

    byId<HTMLButtonElement>(root, 'fm-delete-banner.jpg').click();
    await settle(fixture);
    byId<HTMLButtonElement>(modalRoot(), 'fm-delete-confirm').click();
    await settle(fixture);

    httpMock
      .expectOne(FILES_URL)
      .flush(
        { success: false, message: 'No matching files found in this folder' },
        { status: 404, statusText: 'Not Found' },
      );
    await settle(fixture);

    expect(modalRoot().textContent).toContain('No matching files found in this folder');
    expect(rowNames(root)).toEqual(['banner.jpg', 'logo.png', 'catalog.pdf']);
  });
});
