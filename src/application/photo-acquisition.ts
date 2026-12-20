export type PhotoSource = 'camera' | 'library';

export interface AcquiredPhoto {
  readonly uri: string;
  readonly source: PhotoSource;
  readonly captureKey?: string;
}

export interface GalleryExporter {
  export(uri: string): Promise<void>;
}

export interface PhotoAcquisitionResult {
  readonly accepted: boolean;
  readonly galleryExportWarning: boolean;
}

export class PhotoAcquisitionBoundary {
  private readonly handled = new Set<string>();

  constructor(private readonly gallery: GalleryExporter) {}

  async handle(photo: AcquiredPhoto): Promise<PhotoAcquisitionResult> {
    const key = `${photo.source}:${photo.captureKey ?? photo.uri}`;
    if (this.handled.has(key)) {
      return { accepted: false, galleryExportWarning: false };
    }
    this.handled.add(key);

    if (photo.source === 'library') {
      return { accepted: true, galleryExportWarning: false };
    }

    try {
      await this.gallery.export(photo.uri);
      return { accepted: true, galleryExportWarning: false };
    } catch {
      return { accepted: true, galleryExportWarning: true };
    }
  }
}
