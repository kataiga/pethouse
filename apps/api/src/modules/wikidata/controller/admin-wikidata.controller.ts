import {
  Controller, Get, Query, UseGuards,
} from '@nestjs/common';
import {
  ApiBadGatewayResponse, ApiBadRequestResponse, ApiBearerAuth, ApiForbiddenResponse, ApiOkResponse,
  ApiOperation, ApiTags, ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { ErrorResponseDto } from '@common/dto/error-response.dto';
import { AdminGuard } from '@core/auth/admin.guard';
import { User } from '@modules/users/entity/user.entity';
import { SearchWikidataQueryDto } from '../dto/search-wikidata-query.dto';
import { WikidataTaxonCandidateDto } from '../dto/wikidata-taxon-candidate.dto';
import { WikidataService } from '../service/wikidata.service';

/** Finds taxa to import; the import itself is on the species routes. */
@ApiTags('admin')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({
  type: ErrorResponseDto,
  description: 'The account is not an administrator.',
})
@UseGuards(AdminGuard)
@Controller('admin/wikidata')
export class AdminWikidataController {
  constructor (private readonly wikidata: WikidataService) {}

  @Get('search')
  @ApiOperation({ summary: 'Search Wikidata for taxa, by scientific or common name.' })
  @ApiOkResponse({ type: () => [WikidataTaxonCandidateDto] })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiBadGatewayResponse({
    type: ErrorResponseDto,
    description: 'Wikidata could not be reached.',
  })
  async search (
    @CurrentUser() user: User,
    @Query() query: SearchWikidataQueryDto,
  ): Promise<WikidataTaxonCandidateDto[]> {
    const candidates = await this.wikidata.search(query.query, user.preferredLanguage, query.limit);

    return candidates.map((candidate) => new WikidataTaxonCandidateDto(candidate));
  }
}
