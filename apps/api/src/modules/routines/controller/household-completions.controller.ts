import {
  Controller, Get, Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse, ApiBearerAuth, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '@common/dto/error-response.dto';
import { CurrentMembership } from '@core/households/current-membership.decorator';
import { HouseholdScoped } from '@core/households/household-scoped.decorator';
import { HouseholdMember } from '@modules/households/entity/household-member.entity';
import { HouseholdOccurrenceResponseDto } from '../dto/household-occurrence-response.dto';
import { ListCompletionsQueryDto } from '../dto/list-completions-query.dto';
import { RoutineOccurrencesService } from '../service/routine-occurrences.service';

@ApiTags('routines')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiNotFoundResponse({
  type: ErrorResponseDto,
  description: 'Unknown household, or the caller is not a member.',
})
@HouseholdScoped()
@Controller('households/:householdId/completions')
export class HouseholdCompletionsController {
  constructor (private readonly occurrencesService: RoutineOccurrencesService) {}

  @Get()
  @ApiOperation({
    summary: 'Routines done in a time range across the household, in completion order.',
    description: 'What the app\'s calendar shows. Only routines with `showInCalendar` count; paused ones keep '
      + 'their past completions. The range is `[from, to)` on the completion instant.',
  })
  @ApiOkResponse({ type: [HouseholdOccurrenceResponseDto] })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  async list (
    @CurrentMembership() membership: HouseholdMember,
    @Query() query: ListCompletionsQueryDto,
  ): Promise<HouseholdOccurrenceResponseDto[]> {
    const occurrences = await this.occurrencesService.listCompletions(membership.household.id, query.from, query.to);

    return occurrences.map((occurrence) => HouseholdOccurrenceResponseDto.fromEntity(occurrence));
  }
}
