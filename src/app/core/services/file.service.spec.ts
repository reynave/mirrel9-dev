import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { FileEntry, FileFolder } from '../models/file.model';
import { FileService } from './file.service';

const FILES_URL = `${environment.apiUrl}/files`;
/** Same derivation as the service: '' in production, the API origin in dev. */
const SERVER_ORIGIN = environment.apiUrl.replace(/\/api\/v1\/?$/, '');

const demoFile: FileEntry = {
  name: 'banner.jpg',
  path: 'images/banner.jpg',
  folder: 'images',
  extension: 'jpg',
  mime: 'image/jpeg',
  size: 862208,
  modified: '2026-12-31 10:20:00',
  url: '/upload/images/banner.jpg',
};

describe('FileService', () => {
  let httpMock: HttpTestingController;
  let service: FileService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
    service = TestBed.inject(FileService);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('folders() reads GET /files/folders and unwraps the envelope', () => {
    const folders: FileFolder[] = [
      { name: 'clipboard', path: 'clipboard' },
      { name: 'images', path: 'images' },
    ];
    let result: FileFolder[] | undefined;

    service.folders().subscribe((value) => (result = value));

    const req = httpMock.expectOne(`${FILES_URL}/folders`);
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, message: 'Folder list', data: folders });

    expect(result).toEqual(folders);
  });

  it('list() sends the folder as a query param and returns rows with meta', () => {
    let rows: FileEntry[] = [];
    let total = -1;

    service.list('images').subscribe((value) => {
      rows = value.rows;
      total = value.meta?.total ?? -1;
    });

    const req = httpMock.expectOne(`${FILES_URL}?folder=images`);
    expect(req.request.method).toBe('GET');
    req.flush({
      success: true,
      message: 'File list',
      data: [demoFile],
      meta: { folder: 'images', total: 1 },
    });

    expect(rows).toEqual([demoFile]);
    expect(total).toBe(1);
  });

  it('list() omits the folder param for the storage root and reports API errors', () => {
    let error: unknown;

    service.list().subscribe({ error: (value) => (error = value) });

    const req = httpMock.expectOne(FILES_URL);
    expect(req.request.params.has('folder')).toBe(false);
    req.flush(
      { success: false, message: 'Folder "images" not found' },
      { status: 404, statusText: 'Not Found' },
    );

    expect(error).toBeDefined();
  });

  it('upload() posts multipart form data with the folder and every chosen file', () => {
    const first = new File(['a'], 'promo.jpg', { type: 'image/jpeg' });
    const second = new File(['b'], 'brosur.pdf', { type: 'application/pdf' });
    let uploaded: FileEntry[] | undefined;

    service.upload('images', [first, second]).subscribe((value) => (uploaded = value));

    const req = httpMock.expectOne(FILES_URL);
    expect(req.request.method).toBe('POST');
    // Content-Type is left unset so HttpClient writes the multipart boundary itself.
    expect(req.request.headers.has('Content-Type')).toBe(false);

    const body = req.request.body as FormData;
    expect(body.get('folder')).toBe('images');
    expect(body.getAll('files').map((file) => (file as File).name)).toEqual([
      'promo.jpg',
      'brosur.pdf',
    ]);

    req.flush(
      { success: true, message: '2 file(s) uploaded successfully', data: [demoFile] },
      { status: 201, statusText: 'Created' },
    );

    expect(uploaded).toEqual([demoFile]);
  });

  it('upload() leaves the folder part out for the storage root', () => {
    const file = new File(['a'], 'promo.jpg', { type: 'image/jpeg' });

    service.upload('', [file]).subscribe();

    const req = httpMock.expectOne(FILES_URL);
    const body = req.request.body as FormData;
    expect(body.has('folder')).toBe(false);
    expect(body.getAll('files').length).toBe(1);

    req.flush({ success: true, message: '1 file(s) uploaded successfully', data: [demoFile] });
  });

  it('createFolder() posts the parent folder and the new folder name', () => {
    let created: FileFolder | undefined;

    service
      .createFolder({ folder: 'images', name: '2026' })
      .subscribe((value) => (created = value));

    const req = httpMock.expectOne(`${FILES_URL}/folders`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ folder: 'images', name: '2026' });
    req.flush(
      {
        success: true,
        message: 'Folder created successfully',
        data: { name: '2026', path: 'images/2026' },
      },
      { status: 201, statusText: 'Created' },
    );

    expect(created).toEqual({ name: '2026', path: 'images/2026' });
  });

  it('rename() puts the folder, current name and new name', () => {
    let renamed: FileEntry | undefined;

    service
      .rename({ folder: 'images', name: 'banner.jpg', newName: 'hero.jpg' })
      .subscribe((value) => (renamed = value));

    const req = httpMock.expectOne(FILES_URL);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      folder: 'images',
      name: 'banner.jpg',
      newName: 'hero.jpg',
    });
    req.flush({
      success: true,
      message: 'File renamed successfully',
      data: {
        ...demoFile,
        name: 'hero.jpg',
        path: 'images/hero.jpg',
        url: '/upload/images/hero.jpg',
      },
    });

    expect(renamed?.name).toBe('hero.jpg');
  });

  it('remove() sends the folder and the selected names as the DELETE body', () => {
    let result: { deleted: string[]; missing: string[] } | undefined;

    service
      .remove({ folder: 'images', names: ['banner.jpg', 'logo.png'] })
      .subscribe((value) => (result = value));

    const req = httpMock.expectOne(FILES_URL);
    expect(req.request.method).toBe('DELETE');
    expect(req.request.body).toEqual({ folder: 'images', names: ['banner.jpg', 'logo.png'] });
    req.flush({
      success: true,
      message: '1 file(s) deleted successfully',
      data: { deleted: ['banner.jpg'], missing: ['logo.png'] },
    });

    expect(result).toEqual({ deleted: ['banner.jpg'], missing: ['logo.png'] });
  });

  it('fileUrl() resolves the stored URL against the API origin', () => {
    expect(service.fileUrl(demoFile)).toBe(`${SERVER_ORIGIN}/upload/images/banner.jpg`);
  });
});
