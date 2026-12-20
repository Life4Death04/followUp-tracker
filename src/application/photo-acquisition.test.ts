import { AcquiredPhoto, GalleryExporter, PhotoAcquisitionBoundary } from './photo-acquisition';

class FakeGalleryExporter implements GalleryExporter {
  readonly exportedUris: string[] = [];

  constructor(private readonly failure: Error | null = null) {}

  async export(uri: string): Promise<void> {
    this.exportedUris.push(uri);
    if (this.failure) throw this.failure;
  }
}

describe('PhotoAcquisitionBoundary', () => {
  it('exports a camera capture once', async () => {
    const gallery = new FakeGalleryExporter();
    const boundary = new PhotoAcquisitionBoundary(gallery);

    const result = await boundary.handle({ uri: 'file:///camera.jpg', source: 'camera' });

    expect(result).toEqual({ accepted: true, galleryExportWarning: false });
    expect(gallery.exportedUris).toEqual(['file:///camera.jpg']);
  });

  it('does not export a library selection', async () => {
    const gallery = new FakeGalleryExporter();
    const boundary = new PhotoAcquisitionBoundary(gallery);

    const result = await boundary.handle({ uri: 'file:///library.jpg', source: 'library' });

    expect(result).toEqual({ accepted: true, galleryExportWarning: false });
    expect(gallery.exportedUris).toEqual([]);
  });

  it('accepts and exports repeated handling only once', async () => {
    const gallery = new FakeGalleryExporter();
    const boundary = new PhotoAcquisitionBoundary(gallery);
    const capture: AcquiredPhoto = { uri: 'file:///same-camera.jpg', source: 'camera' };

    const [first, second] = await Promise.all([
      boundary.handle(capture),
      boundary.handle(capture),
    ]);

    expect(first.accepted).toBe(true);
    expect(second.accepted).toBe(false);
    expect(gallery.exportedUris).toEqual(['file:///same-camera.jpg']);
  });

  it('exports a secure handoff once by its capture signal', async () => {
    const gallery = new FakeGalleryExporter();
    const boundary = new PhotoAcquisitionBoundary(gallery);
    const secureCapture: AcquiredPhoto = {
      uri: 'file:///secure-camera.jpg',
      source: 'camera',
      captureKey: 'secure-capture-signal',
    };

    await boundary.handle(secureCapture);
    const repeated = await boundary.handle(secureCapture);

    expect(repeated.accepted).toBe(false);
    expect(gallery.exportedUris).toEqual(['file:///secure-camera.jpg']);
  });

  it('keeps a camera capture usable when gallery export fails', async () => {
    const gallery = new FakeGalleryExporter(new Error('Permission denied'));
    const boundary = new PhotoAcquisitionBoundary(gallery);

    const result = await boundary.handle({ uri: 'file:///camera.jpg', source: 'camera' });

    expect(result).toEqual({ accepted: true, galleryExportWarning: true });
    expect(gallery.exportedUris).toEqual(['file:///camera.jpg']);
  });
});
