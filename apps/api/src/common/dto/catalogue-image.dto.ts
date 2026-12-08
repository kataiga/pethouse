import { ApiProperty } from '@nestjs/swagger';

/** A catalogue image and the credit its licence requires to show alongside it. */
export class CatalogueImageDto {
  @ApiProperty({ example: 'https://photos.pethouse.example/pethouse-photos/catalogue/plants/12/0f8f….jpg' })
  readonly url: string;

  @ApiProperty({
    nullable: true,
    type: String,
    example: 'Jane Doe',
  })
  readonly author: string | null;

  @ApiProperty({
    nullable: true,
    type: String,
    example: 'CC BY-SA 4.0',
  })
  readonly license: string | null;

  @ApiProperty({
    nullable: true,
    type: String,
    example: 'https://commons.wikimedia.org/wiki/File:Anubias_barteri.jpg',
    description: 'Where the image comes from, for attribution.',
  })
  readonly sourceUrl: string | null;

  constructor (url: string, author: string | null, license: string | null, sourceUrl: string | null) {
    this.url = url;
    this.author = author;
    this.license = license;
    this.sourceUrl = sourceUrl;
  }

  /** `null` when the entry has no image. */
  static of (
    entry: {
      imageKey?: string | null;
      imageAuthor?: string | null;
      imageLicense?: string | null;
      imageSourceUrl?: string | null;
    },
    publicUrl: (key: string) => string,
  ): CatalogueImageDto | null {
    return entry.imageKey
      ? new CatalogueImageDto(
        publicUrl(entry.imageKey),
        entry.imageAuthor ?? null,
        entry.imageLicense ?? null,
        entry.imageSourceUrl ?? null,
      )
      : null;
  }
}
