import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { ClipboardUpload } from '../models/upload.model';
import { UploadService } from './upload.service';

const UPLOADS_URL = `${environment.apiUrl}/uploads/clipboard`;

const demoUpload: ClipboardUpload = {
  id: 7,
  url: '/upload/clipboard/9d1c0f9e-1a2b-4c3d-8e4f-5a6b7c8d9e0f.png',
  filename: '9d1c0f9e-1a2b-4c3d-8e4f-5a6b7c8d9e0f.png',
  mime: 'image/png',
  size: 68,
};

describe('UploadService', () => {
  let httpMock: HttpTestingController;
  let service: UploadService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
    service = TestBed.inject(UploadService);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('uploadClipboardImage() posts multipart form data to /uploads/clipboard', () => {
    const image = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'screenshot.png', {
      type: 'image/png',
    });
    let result: ClipboardUpload | undefined;

    service
      .uploadClipboardImage(image, { tableName: 'post', tableId: 21 })
      .subscribe((value) => (result = value));

    const req = httpMock.expectOne(UPLOADS_URL);
    expect(req.request.method).toBe('POST');
    // Content-Type tidak di-set manual supaya boundary multipart ditulis HttpClient.
    expect(req.request.headers.has('Content-Type')).toBe(false);

    const body = req.request.body as FormData;
    expect(body.get('tableName')).toBe('post');
    expect(body.get('tableField')).toBe('content');
    expect(body.get('tableId')).toBe('21');
    const sent = body.get('image') as File;
    expect(sent.name).toBe('screenshot.png');
    expect(sent.type).toBe('image/png');

    req.flush(
      { success: true, message: 'Gambar berhasil diunggah', data: demoUpload },
      { status: 201, statusText: 'Created' },
    );

    expect(result).toEqual(demoUpload);
  });

  it('uploadClipboardImage() names a pure Blob clipboard-image.png and surfaces API errors', () => {
    const image = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' });
    let error: unknown;

    service
      .uploadClipboardImage(image, { tableName: 'post', tableField: 'content', tableId: 21 })
      .subscribe({ error: (value) => (error = value) });

    const req = httpMock.expectOne(UPLOADS_URL);
    const body = req.request.body as FormData;
    expect((body.get('image') as File).name).toBe('clipboard-image.png');

    req.flush(
      { success: false, message: 'Ukuran gambar maksimal 5 MB' },
      { status: 413, statusText: 'Payload Too Large' },
    );

    expect(error).toBeDefined();
  });

  it('uploadClipboardImage() fails when the response carries no image URL', () => {
    const image = new File([new Uint8Array([0x89])], 'screenshot.png', { type: 'image/png' });
    let error: unknown;

    service
      .uploadClipboardImage(image, { tableName: 'post', tableId: 21 })
      .subscribe({ error: (value) => (error = value) });

    const req = httpMock.expectOne(UPLOADS_URL);
    req.flush({
      success: true,
      message: 'Gambar berhasil diunggah',
      data: { ...demoUpload, url: '' },
    });

    expect((error as Error).message).toBe('Server did not return an image URL.');
  });
});
