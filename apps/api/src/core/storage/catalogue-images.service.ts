import { randomUUID } from 'crypto';
import {
  BadRequestException, Injectable, NotFoundException,
} from '@nestjs/common';
import { CatalogueImageType } from '@common/dto/request-catalogue-image-upload.dto';
import {
  StorageService, UploadTarget,
} from './storage.service';

const EXTENSIONS: Record<CatalogueImageType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export interface PreparedImageUpload extends UploadTarget {
  storageKey: string;
}

/**
 * Images of catalogue entries, each under its entry's prefix (`catalogue/plants/12/`). Same
 * two-step upload as tank photos: a pre-signed PUT, then a confirmation that checks the object
 * really is in the bucket, so an entry never points at nothing.
 */
@Injectable()
export class CatalogueImagesService {
  constructor (private readonly storage: StorageService) {}

  async prepareUpload (
    prefix: string,
    contentType: CatalogueImageType,
    sizeBytes: number,
  ): Promise<PreparedImageUpload> {
    const storageKey = `${prefix}${randomUUID()}.${EXTENSIONS[contentType]}`;
    const target = await this.storage.createUploadUrl(storageKey, contentType, sizeBytes);

    return {
      ...target,
      storageKey,
    };
  }

  /** Throws unless the key belongs to the prefix and the object exists. */
  async confirm (prefix: string, storageKey: string): Promise<void> {
    if (!storageKey.startsWith(prefix)) {
      throw new BadRequestException('The storage key does not belong to this entry');
    }

    if (!await this.storage.headObject(storageKey)) {
      throw new NotFoundException('No upload found for this storage key');
    }
  }

  /** Stores an image the API fetched itself (an import), and returns its key. */
  async store (prefix: string, body: Buffer, contentType: CatalogueImageType): Promise<string> {
    const storageKey = `${prefix}${randomUUID()}.${EXTENSIONS[contentType]}`;
    await this.storage.putObject(storageKey, body, contentType);

    return storageKey;
  }

  delete (storageKey: string): Promise<void> {
    return this.storage.deleteObject(storageKey);
  }

  publicUrl (storageKey: string): string {
    return this.storage.publicUrl(storageKey);
  }
}
