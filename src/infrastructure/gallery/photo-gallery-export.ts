import { Asset, requestPermissionsAsync } from 'expo-media-library';

import { GalleryExporter, PhotoAcquisitionBoundary } from '@/application/photo-acquisition';

class MediaLibraryGalleryExporter implements GalleryExporter {
  async export(uri: string): Promise<void> {
    const permission = await requestPermissionsAsync(true, []);
    if (!permission.granted) throw new Error('Photo library write permission denied');
    await Asset.create(uri);
  }
}

export const photoAcquisitionBoundary = new PhotoAcquisitionBoundary(
  new MediaLibraryGalleryExporter(),
);
