import {
  Controller, Get, Query,
} from '@nestjs/common';
import {
  ApiBearerAuth, ApiExtraModels, ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { ErrorResponseDto } from '@common/dto/error-response.dto';
import { PaginationQueryDto } from '@common/dto/pagination-query.dto';
import { User } from '@modules/users/entity/user.entity';
import { PhotoCreditPageDto } from '../dto/photo-credit-page.dto';
import { PhotoCreditDto } from '../dto/photo-credit.dto';
import { PhotoCreditsService } from '../service/photo-credits.service';

@ApiTags('catalogue')
@ApiBearerAuth()
@ApiExtraModels(PhotoCreditDto)
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@Controller('photo-credits')
export class PhotoCreditsController {
  constructor (private readonly photoCredits: PhotoCreditsService) {}

  @Get()
  @ApiOperation({ summary: 'Every catalogue photo with its author, licence and source, by scientific name.' })
  @ApiOkResponse({ type: PhotoCreditPageDto })
  async list (
    @CurrentUser() user: User,
    @Query() query: PaginationQueryDto,
  ): Promise<InstanceType<typeof PhotoCreditPageDto>> {
    return new PhotoCreditPageDto(await this.photoCredits.list(query, user.preferredLanguage));
  }
}
