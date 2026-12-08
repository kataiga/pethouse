import {
  BadRequestException, NotFoundException,
} from '@nestjs/common';
import { CatalogueImagesService } from './catalogue-images.service';
import { StorageService } from './storage.service';

describe('CatalogueImagesService', () => {
  const storage = {
    createUploadUrl: jest.fn(),
    headObject: jest.fn(),
    deleteObject: jest.fn(),
    putObject: jest.fn(),
    publicUrl: jest.fn(),
  };
  let service: CatalogueImagesService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new CatalogueImagesService(storage as unknown as StorageService);
  });

  it('signs a fresh key under the prefix, with the extension of the type', async () => {
    const expiresAt = new Date('2026-01-01T09:05:00Z');
    storage.createUploadUrl.mockResolvedValue({
      url: 'https://photos.example.com/upload',
      expiresAt,
    });

    const upload = await service.prepareUpload('catalogue/plants/12/', 'image/webp', 1234);

    expect(upload.storageKey).toMatch(/^catalogue\/plants\/12\/[0-9a-f-]{36}\.webp$/);
    expect(storage.createUploadUrl).toHaveBeenCalledWith(upload.storageKey, 'image/webp', 1234);
    expect(upload).toMatchObject({
      url: 'https://photos.example.com/upload',
      expiresAt,
    });
  });

  it('stores an imported image under a fresh key of the prefix', async () => {
    const body = Buffer.from('png');

    const key = await service.store('catalogue/animals/4/', body, 'image/png');

    expect(key).toMatch(/^catalogue\/animals\/4\/[0-9a-f-]{36}\.png$/);
    expect(storage.putObject).toHaveBeenCalledWith(key, body, 'image/png');
  });

  it('refuses a key outside the prefix without asking the bucket', async () => {
    await expect(service.confirm('catalogue/plants/12/', 'catalogue/plants/13/a.png'))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(storage.headObject).not.toHaveBeenCalled();
  });

  it('refuses a key nothing was uploaded under', async () => {
    storage.headObject.mockResolvedValue(null);

    await expect(service.confirm('catalogue/plants/12/', 'catalogue/plants/12/a.png'))
      .rejects.toBeInstanceOf(NotFoundException);
  });

  it('accepts an uploaded key under the prefix', async () => {
    storage.headObject.mockResolvedValue({
      contentType: 'image/png',
      sizeBytes: 68,
    });

    await expect(service.confirm('catalogue/plants/12/', 'catalogue/plants/12/a.png')).resolves.toBeUndefined();
  });
});
