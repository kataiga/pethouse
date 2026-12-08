import {
  Body, Controller, Delete, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Put, UseGuards,
} from '@nestjs/common';
import {
  ApiBadGatewayResponse, ApiBadRequestResponse, ApiBearerAuth, ApiConflictResponse, ApiCreatedResponse,
  ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { CatalogueImageUploadResponseDto } from '@common/dto/catalogue-image-upload-response.dto';
import { RequestCatalogueImageUploadDto } from '@common/dto/request-catalogue-image-upload.dto';
import { SetCatalogueImageDto } from '@common/dto/set-catalogue-image.dto';
import { WikidataLinkDto } from '@common/dto/wikidata-link.dto';
import { ErrorResponseDto } from '@common/dto/error-response.dto';
import { AdminGuard } from '@core/auth/admin.guard';
import { CatalogueImagesService } from '@core/storage/catalogue-images.service';
import { User } from '@modules/users/entity/user.entity';
import { CreateAnimalSpeciesDto } from '../dto/create-animal-species.dto';
import { ImportAnimalSpeciesDto } from '../dto/import-animal-species.dto';
import { AnimalSpeciesResponseDto } from '../dto/animal-species-response.dto';
import { UpdateAnimalSpeciesDto } from '../dto/update-animal-species.dto';
import { AnimalSpecies } from '../entity/animal-species.entity';
import { AdminAnimalSpeciesService } from '../service/admin-animal-species.service';

/** Writes to the animal catalogue. Reading goes through the public `/animal-species` routes. */
@ApiTags('admin')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({
  type: ErrorResponseDto,
  description: 'The account is not an administrator.',
})
@UseGuards(AdminGuard)
@Controller('admin/animal-species')
export class AdminAnimalSpeciesController {
  constructor (
    private readonly admin: AdminAnimalSpeciesService,
    private readonly images: CatalogueImagesService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Add an animal to the catalogue.' })
  @ApiCreatedResponse({ type: AnimalSpeciesResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'Another animal has this scientific name.',
  })
  async create (@CurrentUser() user: User, @Body() dto: CreateAnimalSpeciesDto): Promise<AnimalSpeciesResponseDto> {
    return this.respond(await this.admin.create(dto), user);
  }

  @Post('import')
  @ApiOperation({ summary: 'Add an animal from a Wikidata taxon, with its common names and main image.' })
  @ApiCreatedResponse({ type: AnimalSpeciesResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'No taxon with this Wikidata id.',
  })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'The item, or its scientific name, is already in the catalogue.',
  })
  @ApiBadGatewayResponse({
    type: ErrorResponseDto,
    description: 'Wikidata or Commons could not be reached.',
  })
  async importFromWikidata (
    @CurrentUser() user: User,
    @Body() dto: ImportAnimalSpeciesDto,
  ): Promise<AnimalSpeciesResponseDto> {
    return this.respond(await this.admin.importFromWikidata(dto), user);
  }

  @Post(':id/wikidata')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Link the animal to a Wikidata taxon and fill its missing names and image, overwriting nothing.',
  })
  @ApiOkResponse({ type: AnimalSpeciesResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'Unknown animal, or no taxon with this Wikidata id.',
  })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'Another entry is linked to this item.',
  })
  @ApiBadGatewayResponse({
    type: ErrorResponseDto,
    description: 'Wikidata or Commons could not be reached.',
  })
  async completeFromWikidata (
    @CurrentUser() user: User,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: WikidataLinkDto,
  ): Promise<AnimalSpeciesResponseDto> {
    return this.respond(await this.admin.completeFromWikidata(id, dto), user);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit an animal: omitted fields are kept, null clears a trait or a name.' })
  @ApiOkResponse({ type: AnimalSpeciesResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async update (
    @CurrentUser() user: User,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAnimalSpeciesDto,
  ): Promise<AnimalSpeciesResponseDto> {
    return this.respond(await this.admin.update(id, dto), user);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove an animal from the catalogue, with its image.' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'A tank refers to this animal.',
  })
  async delete (@Param('id', ParseIntPipe) id: number): Promise<void> {
    await this.admin.delete(id);
  }

  @Post(':id/image-upload')
  @ApiOperation({ summary: 'Pre-signed URL to upload the animal\'s image straight to storage.' })
  @ApiCreatedResponse({ type: CatalogueImageUploadResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async prepareImageUpload (
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RequestCatalogueImageUploadDto,
  ): Promise<CatalogueImageUploadResponseDto> {
    const upload = await this.admin.prepareImageUpload(id, dto);

    return new CatalogueImageUploadResponseDto(upload.url, upload.storageKey, upload.expiresAt);
  }

  @Put(':id/image')
  @ApiOperation({ summary: 'Use an uploaded file as the animal\'s image, with its credit; replaces the previous one.' })
  @ApiOkResponse({ type: AnimalSpeciesResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'Unknown animal, or nothing was uploaded under this key.',
  })
  async setImage (
    @CurrentUser() user: User,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SetCatalogueImageDto,
  ): Promise<AnimalSpeciesResponseDto> {
    return this.respond(await this.admin.setImage(id, dto), user);
  }

  @Delete(':id/image')
  @ApiOperation({ summary: 'Remove the animal\'s image and its credit.' })
  @ApiOkResponse({ type: AnimalSpeciesResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async removeImage (
    @CurrentUser() user: User,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<AnimalSpeciesResponseDto> {
    return this.respond(await this.admin.removeImage(id), user);
  }

  private respond (species: AnimalSpecies, user: User): AnimalSpeciesResponseDto {
    return AnimalSpeciesResponseDto.fromEntity(species, user.preferredLanguage, (key) => this.images.publicUrl(key));
  }
}
