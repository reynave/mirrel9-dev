import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  OnInit,
  TemplateRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { NgbActiveModal, NgbAlert, NgbModal, NgbModalOptions } from '@ng-bootstrap/ng-bootstrap';
import { firstValueFrom } from 'rxjs';
import { apiErrorMessage } from '../../core/helpers/api-error';
import { formatDateTime } from '../../core/helpers/date';
import { FileEntry } from '../../core/models/file.model';
import { FileService } from '../../core/services/file.service';

/** Root folder of the sidebar; on the server it maps to `server/public/upload`. */
const ROOT_FOLDER = 'uploads';

/** Folder opened first when it exists (same as the design: `uploads/images`). */
const DEFAULT_FOLDER = `${ROOT_FOLDER}/images`;

/** Extensions accepted by the Upload modal (the server enforces the same list). */
const ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'pdf', 'docx', 'xlsx'];

/** Size limit of one file in the Upload modal (10 MB), matching the server limit. */
const MAX_FILE_SIZE = 10 * 1024 * 1024;

/** Files per upload request (`files` array in the multipart body), matching the server limit. */
const MAX_UPLOAD_FILES = 10;

/**
 * File Manager (`/file-manager`): sidebar folder + breadcrumb + file table,
 * following the `AGENT/file-manager.html` design.
 *
 * Data comes from the file manager REST API (`/api/v1/files`, `FileService`),
 * which works directly on `server/public/upload`. Folder paths on this screen
 * carry the root label `uploads` (`uploads/images`); `toApiFolder()` strips it
 * for the API and `toUiFolder()` adds it back.
 *
 * Modals (preview, upload, new folder, rename, delete) use ng-bootstrap with
 * `<ng-template>` in the same template, so no separate modal component is needed.
 *
 * Pasting (Ctrl+V) while this screen is open uploads the copied image / file
 * straight into the open folder, without going through the Upload modal.
 *
 * The same panel is reused inside a modal dialog by `FileManagerDialog`, opened
 * from any screen through `FileManagerModalService.open()`: with `pickMode` on,
 * every row gets a `Choose` button that emits `picked` so the caller can fill a
 * file field (e.g. the `img` field of a post) with the public URL.
 */
@Component({
  selector: 'app-file-manager',
  imports: [NgbAlert],
  templateUrl: './file-manager.html',
  styleUrl: './file-manager.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FileManager implements OnInit {
  private readonly modalService = inject(NgbModal);
  private readonly fileService = inject(FileService);

  /**
   * Pick mode (dipakai `FileManagerDialog` di dalam modal): tiap baris dapat
   * tombol `Choose` yang memancarkan `picked`, menggantikan judul halaman yang
   * sudah diwakili header modal. Di halaman `/file-manager` nilainya `false`.
   */
  readonly pickMode = input(false);

  /** File yang dipilih lewat tombol `Choose` (hanya terisi saat `pickMode()`). */
  readonly picked = output<FileEntry>();

  /** True selama modal milik layar ini (preview/upload/folder/rename/delete) terbuka. */
  private readonly childModalOpen = signal(false);

  /** Folder paths for the sidebar (`uploads`, `uploads/images`, ...). */
  protected readonly folders = signal<readonly string[]>([ROOT_FOLDER]);

  /** Files of the open folder, in server order (name ASC). */
  private readonly files = signal<FileEntry[]>([]);

  /** Folder yang sedang dibuka. */
  protected readonly currentPath = signal(ROOT_FOLDER);

  /** True while the file list of the open folder is being requested. */
  protected readonly loading = signal(false);

  /** True while a modal request (upload / new folder / rename / delete) runs. */
  protected readonly busy = signal(false);

  /** Kata kunci pencarian nama file di folder aktif. */
  protected readonly search = signal('');

  /** Nama file yang dicentang di folder aktif. */
  protected readonly selected = signal<ReadonlySet<string>>(new Set());

  /** Sidebar folder: di layar < lg tersembunyi sampai tombol `Folders` ditekan. */
  protected readonly sidebarOpen = signal(false);

  protected readonly successMessage = signal<string | null>(null);
  protected readonly infoMessage = signal<string | null>(null);
  protected readonly errorMessage = signal<string | null>(null);

  /** Pesan validasi di dalam modal (upload / new folder / rename). */
  protected readonly modalError = signal<string | null>(null);

  /** File yang sedang dipreview (modal Preview). */
  protected readonly previewFile = signal<FileEntry | null>(null);

  /** File yang akan di-rename (modal Rename). */
  protected readonly renameTarget = signal<FileEntry | null>(null);

  /** File yang akan dihapus (modal Delete): satu baris atau hasil pilih massal. */
  protected readonly deleteTargets = signal<FileEntry[]>([]);

  /** File yang dipilih di input modal Upload. */
  protected readonly pendingUploads = signal<File[]>([]);

  /** Segment breadcrumb folder aktif: `uploads/images` -> uploads, images. */
  protected readonly breadcrumb = computed(() => {
    const segments = this.currentPath().split('/');
    return segments.map((label, index) => ({
      label,
      path: segments.slice(0, index + 1).join('/'),
    }));
  });

  /** File di folder aktif yang cocok dengan kata kunci pencarian. */
  protected readonly visibleFiles = computed(() => {
    const keyword = this.search().trim().toLowerCase();
    const files = this.files();
    if (!keyword) return files;

    return files.filter((file) => file.name.toLowerCase().includes(keyword));
  });

  protected readonly selectedCount = computed(() => this.selected().size);

  /** Semua file yang tampil sudah dicentang (checkbox header). */
  protected readonly allSelected = computed(() => {
    const files = this.visibleFiles();
    return files.length > 0 && files.every((file) => this.selected().has(file.name));
  });

  /** Sebagian file dicentang: checkbox header tampil indeterminate. */
  protected readonly partiallySelected = computed(
    () => this.selectedCount() > 0 && !this.allSelected(),
  );

  /** MySQL datetime -> label lokal; implementasinya di `core/helpers/date.ts`. */
  protected readonly formatDateTime = formatDateTime;

  ngOnInit(): void {
    void this.loadInitial();
  }

  /** Ukuran file (byte) -> label singkat, mis. `842 KB` / `2.4 MB`. */
  protected formatSize(bytes: number): string {
    return formatFileSize(bytes);
  }

  /** Badge tipe file; proyek ini tidak memuat font bootstrap-icons. */
  protected extension(file: FileEntry): string {
    return fileExtension(file.name);
  }

  /** Nama folder tanpa path induk untuk sidebar. */
  protected folderLabel(folder: string): string {
    return folder.split('/').pop() ?? folder;
  }

  /** Kedalaman folder untuk indentasi sidebar (root = 0, `uploads/images` = 1). */
  protected folderDepth(folder: string): number {
    return folder.split('/').length - 1;
  }

  /** Public URL of a stored file (`/upload/...` resolved against the API origin). */
  protected fileUrl(file: FileEntry): string {
    return this.fileService.fileUrl(file);
  }

  /**
   * Mode `pickMode` (tombol `Choose` di tabel): file yang dipilih dikembalikan
   * ke layar pemanggil lewat `picked`, mis. `FileManagerDialog` menutup modal
   * dengan `FileEntry` tersebut.
   */
  protected pick(file: FileEntry): void {
    this.picked.emit(file);
  }

  protected toggleSidebar(): void {
    this.sidebarOpen.update((open) => !open);
  }

  /** Open a folder: load its files, reset selection + search, close the sidebar on small screens. */
  protected async openFolder(folder: string): Promise<void> {
    this.currentPath.set(folder);
    this.selected.set(new Set());
    this.search.set('');
    this.sidebarOpen.set(false);
    await this.loadFiles();
  }

  protected onSearchInput(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
    // Pencarian bisa menyembunyikan file yang tadi dicentang, jadi pilihan direset.
    this.selected.set(new Set());
  }

  protected isSelected(name: string): boolean {
    return this.selected().has(name);
  }

  protected toggleSelection(name: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const next = new Set(this.selected());
    if (checked) next.add(name);
    else next.delete(name);

    this.selected.set(next);
  }

  /** Checkbox header: centang / lepas semua file yang tampil. */
  protected toggleAll(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.selected.set(checked ? new Set(this.visibleFiles().map((file) => file.name)) : new Set());
  }

  /** Load the folder tree, then open `uploads/images` when it exists (else the root). */
  private async loadInitial(): Promise<void> {
    await this.loadFolders();
    const preferred = this.folders().includes(DEFAULT_FOLDER) ? DEFAULT_FOLDER : ROOT_FOLDER;
    await this.openFolder(preferred);
  }

  /** GET /files/folders -> sidebar; the root label is added by this screen. */
  private async loadFolders(): Promise<void> {
    try {
      const folders = await firstValueFrom(this.fileService.folders());
      this.folders.set([ROOT_FOLDER, ...folders.map((folder) => toUiFolder(folder.path))]);
    } catch (error) {
      this.errorMessage.set(apiErrorMessage(error, 'Cannot load the folders.'));
    }
  }

  /** GET /files?folder= -> files of the open folder. */
  private async loadFiles(): Promise<void> {
    this.loading.set(true);
    try {
      const result = await firstValueFrom(this.fileService.list(toApiFolder(this.currentPath())));
      this.errorMessage.set(null);
      this.files.set(result.rows);
    } catch (error) {
      this.files.set([]);
      this.errorMessage.set(apiErrorMessage(error, 'Cannot load the files of this folder.'));
    } finally {
      this.loading.set(false);
    }
  }

  /** Preview: open the modal with the stored URL and file details. */
  protected openPreview(file: FileEntry, template: TemplateRef<unknown>): void {
    this.resetModalState();
    this.previewFile.set(file);
    this.openChildModal(template, {
      centered: true,
      scrollable: true,
      ariaLabelledBy: 'fm-preview-title',
    });
  }

  /**
   * Buka salah satu modal layar ini (preview / upload / folder / rename /
   * delete) sambil menandai bahwa modal sedang terbuka: paste (Ctrl+V) layar
   * ini diabaikan selama modal terbuka supaya input di dalam modal tetap
   * mendapat paste normal dari browser. Penanda dilepas saat modal ditutup
   * (`close` maupun `dismiss`).
   */
  private openChildModal(template: TemplateRef<unknown>, options: NgbModalOptions): void {
    this.childModalOpen.set(true);
    const ref = this.modalService.open(template, options);
    const done = () => this.childModalOpen.set(false);
    void ref.result.then(done, done);
  }

  /** Copy URL: copy the public URL of the previewed file to the clipboard. */
  protected async copyUrl(): Promise<void> {
    const file = this.previewFile();
    if (!file) return;

    try {
      await navigator.clipboard.writeText(this.fileUrl(file));
      this.successMessage.set(`URL of "${file.name}" copied to the clipboard.`);
      this.errorMessage.set(null);
    } catch {
      this.errorMessage.set('Cannot copy the URL: the clipboard is not available in this browser.');
    }
  }

  /** Download many files at once (zip) still needs its own endpoint. */
  protected downloadSelected(): void {
    const count = this.selectedCount();
    if (count === 0) return;

    this.infoMessage.set(
      `Downloading ${count} file(s) at once is not available yet: it needs the download API.`,
    );
  }

  /** Upload: open the file picker modal. */
  protected openUpload(template: TemplateRef<unknown>): void {
    this.resetModalState();
    this.openChildModal(template, { centered: true, ariaLabelledBy: 'fm-upload-title' });
  }

  /** File input in the Upload modal: keep the selection until Upload is pressed. */
  protected onUploadChange(input: HTMLInputElement): void {
    this.modalError.set(null);
    this.pendingUploads.set(Array.from(input.files ?? []));
  }

  /**
   * Upload the chosen files into the open folder (POST /files, multipart field
   * `files`). Extensions + size are validated here first so the modal shows the
   * same rules the server enforces (jpg/jpeg/png/pdf/docx/xlsx, max 10 MB each).
   */
  protected async uploadSelected(modal: NgbActiveModal): Promise<void> {
    const files = this.pendingUploads();
    if (files.length === 0) {
      this.modalError.set('Choose at least one file to upload.');
      return;
    }

    const problem = files.map(uploadProblem).find((message) => message !== null);
    if (problem) {
      this.modalError.set(problem);
      return;
    }

    this.modalError.set(null);
    this.busy.set(true);
    try {
      const uploaded = await this.sendUpload(files);
      this.successMessage.set(`${uploaded.length} file(s) uploaded to ${this.currentPath()}.`);
      modal.close('uploaded');
    } catch (error) {
      this.modalError.set(apiErrorMessage(error, 'The files could not be uploaded.'));
    } finally {
      this.busy.set(false);
    }
  }

  /**
   * Paste (Ctrl+V) on this screen: a copied image / file is uploaded straight
   * into the open folder (POST /files), no Upload modal needed.
   *
   * A paste without files (text) is left to the browser so the search box keeps
   * working, and while one of this screen's own modals is open the default
   * behaviour is kept so the modal inputs still paste text / copied files
   * normally. A containing dialog (`FileManagerDialog`) does not count: pasting
   * while picking a file uploads into the open folder as well.
   */
  @HostListener('document:paste', ['$event'])
  protected onPaste(event: ClipboardEvent): void {
    if (this.childModalOpen()) return;

    const files = clipboardFiles(event.clipboardData);
    if (files.length === 0) return;

    event.preventDefault();
    void this.uploadPasted(files);
  }

  /** Upload the files of a paste event into the open folder. */
  private async uploadPasted(files: readonly File[]): Promise<void> {
    if (this.busy()) {
      this.infoMessage.set('An upload is still running: paste the file again when it is done.');
      return;
    }
    if (files.length > MAX_UPLOAD_FILES) {
      this.errorMessage.set(`At most ${MAX_UPLOAD_FILES} files can be uploaded at once.`);
      return;
    }

    const problem = files.map(uploadProblem).find((message) => message !== null);
    if (problem) {
      this.errorMessage.set(problem);
      return;
    }

    this.busy.set(true);
    this.errorMessage.set(null);
    this.infoMessage.set(null);
    try {
      const uploaded = await this.sendUpload(files);
      this.successMessage.set(
        uploaded.length === 1
          ? `"${uploaded[0].name}" pasted into ${this.currentPath()}.`
          : `${uploaded.length} files pasted into ${this.currentPath()}.`,
      );
    } catch (error) {
      this.errorMessage.set(apiErrorMessage(error, 'The pasted file could not be uploaded.'));
    } finally {
      this.busy.set(false);
    }
  }

  /**
   * POST /files -> merge the stored entries into the table (name ASC) and clear
   * the selection. Throws on an API error so the caller sets its own message.
   */
  private async sendUpload(files: readonly File[]): Promise<FileEntry[]> {
    const uploaded = await firstValueFrom(
      this.fileService.upload(toApiFolder(this.currentPath()), files),
    );
    this.files.update((list) => [...list, ...uploaded].sort(byName));
    this.selected.set(new Set());

    return uploaded;
  }

  /** New Folder: open the folder-name modal. */
  protected openFolderModal(template: TemplateRef<unknown>): void {
    this.resetModalState();
    this.openChildModal(template, { centered: true, ariaLabelledBy: 'fm-folder-title' });
  }

  /** Create a folder under the open folder (POST /files/folders). */
  protected async createFolder(name: string, modal: NgbActiveModal): Promise<void> {
    const folderName = name.trim();
    if (!folderName) {
      this.modalError.set('Folder name is required.');
      return;
    }
    if (/[\\/]/.test(folderName)) {
      this.modalError.set('Folder name cannot contain "/" or "\\".');
      return;
    }

    const path = `${this.currentPath()}/${folderName}`;
    if (this.folders().includes(path)) {
      this.modalError.set(`Folder "${folderName}" already exists.`);
      return;
    }

    this.modalError.set(null);
    this.busy.set(true);
    try {
      const created = await firstValueFrom(
        this.fileService.createFolder({
          folder: toApiFolder(this.currentPath()),
          name: folderName,
        }),
      );
      const uiPath = toUiFolder(created.path);
      this.folders.update((folders) => [...folders, uiPath].sort((a, b) => a.localeCompare(b)));
      this.successMessage.set(`Folder "${created.name}" created.`);
      modal.close('created');
    } catch (error) {
      this.modalError.set(apiErrorMessage(error, 'The folder could not be created.'));
    } finally {
      this.busy.set(false);
    }
  }

  /** Rename: open the modal prefilled with the current file name. */
  protected openRename(file: FileEntry, template: TemplateRef<unknown>): void {
    this.resetModalState();
    this.renameTarget.set(file);
    this.openChildModal(template, { centered: true, ariaLabelledBy: 'fm-rename-title' });
  }

  /** Rename the file inside the open folder (PUT /files). */
  protected async renameFile(name: string, modal: NgbActiveModal): Promise<void> {
    const target = this.renameTarget();
    if (!target) return;

    const nextName = name.trim();
    if (!nextName) {
      this.modalError.set('File name is required.');
      return;
    }
    if (nextName === target.name) {
      modal.close('unchanged');
      return;
    }
    if (this.files().some((file) => file.name === nextName)) {
      this.modalError.set(`"${nextName}" already exists in this folder.`);
      return;
    }

    this.modalError.set(null);
    this.busy.set(true);
    try {
      const renamed = await firstValueFrom(
        this.fileService.rename({
          folder: toApiFolder(this.currentPath()),
          name: target.name,
          newName: nextName,
        }),
      );
      this.files.update((list) =>
        list.map((file) => (file.name === target.name ? renamed : file)).sort(byName),
      );
      this.selected.set(new Set());
      this.successMessage.set(`"${target.name}" renamed to "${renamed.name}".`);
      modal.close('renamed');
    } catch (error) {
      this.modalError.set(apiErrorMessage(error, 'The file could not be renamed.'));
    } finally {
      this.busy.set(false);
    }
  }

  /** Delete one row: confirm through the modal. */
  protected openDelete(file: FileEntry, template: TemplateRef<unknown>): void {
    this.resetModalState();
    this.deleteTargets.set([file]);
    this.openChildModal(template, { centered: true, ariaLabelledBy: 'fm-delete-title' });
  }

  /** Delete the checked rows: confirm through the same modal. */
  protected openBulkDelete(template: TemplateRef<unknown>): void {
    const names = this.selected();
    const targets = this.visibleFiles().filter((file) => names.has(file.name));
    if (targets.length === 0) return;

    this.resetModalState();
    this.deleteTargets.set(targets);
    this.openChildModal(template, { centered: true, ariaLabelledBy: 'fm-delete-title' });
  }

  /** Delete the confirmed files (DELETE /files). */
  protected async confirmDelete(modal: NgbActiveModal): Promise<void> {
    const targets = this.deleteTargets();
    if (targets.length === 0) return;

    this.modalError.set(null);
    this.busy.set(true);
    try {
      const result = await firstValueFrom(
        this.fileService.remove({
          folder: toApiFolder(this.currentPath()),
          names: targets.map((file) => file.name),
        }),
      );
      const deleted = new Set(result.deleted);
      this.files.update((list) => list.filter((file) => !deleted.has(file.name)));
      this.selected.set(new Set());
      this.successMessage.set(
        result.deleted.length === 1
          ? `"${result.deleted[0]}" deleted.`
          : `${result.deleted.length} files deleted.`,
      );
      modal.close('deleted');
    } catch (error) {
      this.modalError.set(apiErrorMessage(error, 'The files could not be deleted.'));
    } finally {
      this.busy.set(false);
    }
  }

  /** Clear the modal state so messages / selections from the previous modal do not leak. */
  private resetModalState(): void {
    this.modalError.set(null);
    this.pendingUploads.set([]);
    this.renameTarget.set(null);
    this.deleteTargets.set([]);
  }
}

/** UI folder path -> API folder path: `uploads/images` -> `images`, `uploads` -> `''`. */
function toApiFolder(uiPath: string): string {
  if (uiPath === ROOT_FOLDER) return '';
  const prefix = `${ROOT_FOLDER}/`;

  return uiPath.startsWith(prefix) ? uiPath.slice(prefix.length) : uiPath;
}

/** API folder path -> UI folder path: `images` -> `uploads/images`, `''` -> `uploads`. */
function toUiFolder(apiPath: string): string {
  return apiPath ? `${ROOT_FOLDER}/${apiPath}` : ROOT_FOLDER;
}

/** Table order: file name ASC, case-insensitive (same rule the server uses). */
function byName(first: FileEntry, second: FileEntry): number {
  return first.name.localeCompare(second.name, 'en', { sensitivity: 'base' });
}

/** Ukuran file (byte) -> label singkat: `842 KB`, `2.4 MB`. */
function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;

  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;

  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }

  // KB tanpa desimal (842 KB), MB/GB satu desimal (2.4 MB).
  const rounded = unit === 0 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${rounded} ${units[unit]}`;
}

/** Ekstensi file huruf besar (`banner.jpg` -> `JPG`); `FILE` bila tanpa ekstensi. */
function fileExtension(name: string): string {
  const dot = name.lastIndexOf('.');
  if (dot <= 0 || dot === name.length - 1) return 'FILE';

  return name.slice(dot + 1).toUpperCase();
}

/** Files held by a paste event: `clipboardData.files` when the browser fills it, else `file` items. */
function clipboardFiles(data: DataTransfer | null): File[] {
  if (!data) return [];

  const files = Array.from(data.files ?? []);
  if (files.length > 0) return files.map(withName);

  return Array.from(data.items ?? [])
    .filter((item) => item.kind === 'file')
    .map((item) => item.getAsFile())
    .filter((file): file is File => file !== null)
    .map(withName);
}

/**
 * Some browsers hand a pasted screenshot over without a name; give it
 * `pasted-<date>-<time>.png` so it still passes the upload validation.
 */
function withName(file: File): File {
  if (file.name) return file;

  const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  return new File([file], `pasted-${stamp}.png`, {
    type: file.type || 'image/png',
    lastModified: Date.now(),
  });
}

/**
 * Client-side upload rule, mirroring the server: jpg/jpeg/png/pdf/docx/xlsx,
 * not empty, max 10 MB per file. `null` = the file may be uploaded.
 */
function uploadProblem(file: File): string | null {
  if (file.size <= 0) {
    return `"${file.name}" is empty.`;
  }
  if (file.size > MAX_FILE_SIZE) {
    return `"${file.name}" is larger than ${formatFileSize(MAX_FILE_SIZE)}.`;
  }
  if (!ALLOWED_EXTENSIONS.includes(fileExtension(file.name).toLowerCase())) {
    return `"${file.name}" is not an allowed type (${ALLOWED_EXTENSIONS.join(', ').toUpperCase()}).`;
  }

  return null;
}
