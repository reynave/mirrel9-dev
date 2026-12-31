import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NgbModalConfig } from '@ng-bootstrap/ng-bootstrap';
import { environment } from '../../../environments/environment';
import { FileEntry, FileFolder } from '../../core/models/file.model';
import { FileManagerModalService } from './file-manager-modal.service';

const FILES_URL = `${environment.apiUrl}/files`;

/** Folders the API returns (sorted by path, root excluded). */
const FOLDERS: FileFolder[] = [
  { name: 'images', path: 'images' },
  { name: 'documents', path: 'documents' },
];

function entry(folder: string, name: string, size: number): FileEntry {
  const path = folder ? `${folder}/${name}` : name;

  return {
    name,
    path,
    folder,
    extension: name.slice(name.lastIndexOf('.') + 1).toLowerCase(),
    mime: null,
    size,
    modified: '2026-12-31 10:20:00',
    url: `/upload/${path}`,
  };
}

const IMAGE_FILES: FileEntry[] = [
  entry('images', 'banner.jpg', 862208),
  entry('images', 'logo.png', 98304),
];

describe('FileManagerModalService', () => {
  let service: FileManagerModalService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FileManagerModalService);
    httpMock = TestBed.inject(HttpTestingController);
    // Modal tanpa animasi supaya buka/tutup dialog sinkron di test.
    TestBed.inject(NgbModalConfig).animation = false;
  });

  afterEach(() => {
    httpMock.verify();
    // Dialog ng-bootstrap dirender di document.body: bersihkan sisa DOM.
    document
      .querySelectorAll('ngb-modal-window, ngb-modal-backdrop')
      .forEach((element) => element.remove());
  });

  /** Aplikasi zoneless: change detection dialog (di luar fixture) dijalankan manual. */
  async function settle(): Promise<void> {
    await Promise.resolve();
    TestBed.inject(ApplicationRef).tick();
    await Promise.resolve();
    TestBed.inject(ApplicationRef).tick();
  }

  function modalRoot(): HTMLElement {
    const modal = document.querySelector('ngb-modal-window');
    if (!modal) throw new Error('No dialog is open');

    return modal as HTMLElement;
  }

  function byId<T extends HTMLElement>(scope: ParentNode, id: string): T {
    const element = scope.querySelector<T>(`[id="${id}"]`);
    if (!element) throw new Error(`Element with id "${id}" not found`);

    return element;
  }

  /**
   * Buka dialog lewat service lalu flush `GET /files/folders` + `GET /files`
   * milik panel di dalamnya (`uploads/images` dibuka lebih dulu).
   */
  async function openDialog(): Promise<{ result: Promise<FileEntry | null>; dialog: HTMLElement }> {
    const result = service.open();
    await settle();

    httpMock
      .expectOne(`${FILES_URL}/folders`)
      .flush({ success: true, message: 'Folder list', data: FOLDERS });
    await settle();

    httpMock.expectOne(`${FILES_URL}?folder=images`).flush({
      success: true,
      message: 'File list',
      data: IMAGE_FILES,
      meta: { folder: 'images', total: IMAGE_FILES.length },
    });
    await settle();

    return { result, dialog: modalRoot() };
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

  it('opens the file manager panel in a dialog and resolves with the chosen file', async () => {
    const { result, dialog } = await openDialog();

    // Header dialog menggantikan judul halaman `/file-manager`, dan tiap baris
    // punya tombol Choose.
    expect(dialog.querySelector('app-file-manager h1')).toBeNull();
    expect(dialog.querySelectorAll('[id^="fm-choose-"]')).toHaveLength(2);

    byId<HTMLButtonElement>(dialog, 'fm-choose-banner.jpg').click();
    await settle();

    await expect(result).resolves.toMatchObject({
      name: 'banner.jpg',
      url: '/upload/images/banner.jpg',
    });
    expect(document.querySelector('ngb-modal-window')).toBeNull();
  });

  it('resolves null when the dialog is closed without choosing', async () => {
    const { result, dialog } = await openDialog();

    byId<HTMLButtonElement>(dialog, 'fm-dialog-close').click();
    await settle();

    await expect(result).resolves.toBeNull();
    expect(document.querySelector('ngb-modal-window')).toBeNull();
  });

  it('still uploads a pasted file into the open folder while the dialog is open', async () => {
    const { dialog } = await openDialog();

    const pasted = new File(['x'], 'pasted.png', { type: 'image/png' });
    const event = pasteEvent([pasted]);
    document.dispatchEvent(event);
    await settle();

    expect(event.defaultPrevented).toBe(true);
    const req = httpMock.expectOne(FILES_URL);
    expect(req.request.method).toBe('POST');
    req.flush({
      success: true,
      message: 'Files uploaded',
      data: [entry('images', 'pasted.png', 1)],
    });
    await settle();

    expect(dialog.textContent).toContain('"pasted.png" pasted into uploads/images.');
    expect(dialog.querySelector('[id="fm-choose-pasted.png"]')).not.toBeNull();
  });
});
