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
import { CreatePlantSpeciesDto } from '../dto/create-plant-species.dto';
import { PlantSpeciesResponseDto } from '../dto/plant-species-response.dto';
import { UpdatePlantSpeciesDto } from '../dto/update-plant-species.dto';
import { PlantSpecies } from '../entity/plant-species.entity';
import { AdminPlantSpeciesService } from '../service/admin-plant-species.service';

/** Writes to the plant catalogue. Reading goes through the public `/plant-species` routes. */
@ApiTags('admin')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({
  type: ErrorResponseDto,
  description: 'The account is not an administrator.',
})
@UseGuards(AdminGuard)
@Controller('admin/plant-species')
export class AdminPlantSpeciesController {
  constructor (
    private readonly admin: AdminPlantSpeciesService,
    private readonly images: CatalogueImagesService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Add a plant to the catalogue.' })
  @ApiCreatedResponse({ type: PlantSpeciesResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'Another plant has this scientific name.',
  })
  async create (@CurrentUser() user: User, @Body() dto: CreatePlantSpeciesDto): Promise<PlantSpeciesResponseDto> {
    return this.respond(await this.admin.create(dto), user);
  }

  @Post('import')
  @ApiOperation({ summary: 'Add a plant from a Wikidata taxon, with its common names and main image.' })
  @ApiCreatedResponse({ type: PlantSpeciesResponseDto })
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
    @Body() dto: WikidataLinkDto,
  ): Promise<PlantSpeciesResponseDto> {
    return this.respond(await this.admin.importFromWikidata(dto), user);
  }

  @Post(':id/wikidata')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Link the plant to a Wikidata taxon and fill its missing names and image, overwriting nothing.',
  })
  @ApiOkResponse({ type: PlantSpeciesResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'Unknown plant, or no taxon with this Wikidata id.',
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
  ): Promise<PlantSpeciesResponseDto> {
    return this.respond(await this.admin.completeFromWikidata(id, dto), user);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit a plant: omitted fields are kept, null clears a trait or a name.' })
  @ApiOkResponse({ type: PlantSpeciesResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async update (
    @CurrentUser() user: User,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePlantSpeciesDto,
  ): Promise<PlantSpeciesResponseDto> {
    return this.respond(await this.admin.update(id, dto), user);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a plant from the catalogue, with its image.' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'A tank refers to this plant.',
  })
  async delete (@Param('id', ParseIntPipe) id: number): Promise<void> {
    await this.admin.delete(id);
  }

  @Post(':id/image-upload')
  @ApiOperation({ summary: 'Pre-signed URL to upload the plant\'s image straight to storage.' })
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
  @ApiOperation({ summary: 'Use an uploaded file as the plant\'s image, with its credit; replaces the previous one.' })
  @ApiOkResponse({ type: PlantSpeciesResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'Unknown plant, or nothing was uploaded under this key.',
  })
  async setImage (
    @CurrentUser() user: User,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SetCatalogueImageDto,
  ): Promise<PlantSpeciesResponseDto> {
    return this.respond(await this.admin.setImage(id, dto), user);
  }

  @Delete(':id/image')
  @ApiOperation({ summary: 'Remove the plant\'s image and its credit.' })
  @ApiOkResponse({ type: PlantSpeciesResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async removeImage (
    @CurrentUser() user: User,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<PlantSpeciesResponseDto> {
    return this.respond(await this.admin.removeImage(id), user);
  }

  private respond (species: PlantSpecies, user: User): PlantSpeciesResponseDto {
    return PlantSpeciesResponseDto.fromEntity(species, user.preferredLanguage, (key) => this.images.publicUrl(key));
  }
}
