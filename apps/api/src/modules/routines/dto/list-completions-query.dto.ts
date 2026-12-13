import { ApiProperty } from '@nestjs/swagger';
import { IsDateString } from 'class-validator';

export class ListCompletionsQueryDto {
  @ApiProperty({
    example: '2026-11-30T23:00:00.000Z',
    description: 'Start of the range, included. The range spans at most 92 days.',
  })
  @IsDateString()
  from!: string;

  @ApiProperty({
    example: '2026-12-31T23:00:00.000Z',
    description: 'End of the range, excluded.',
  })
  @IsDateString()
  to!: string;
}
