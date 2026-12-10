import { createPaginatedDto } from '@common/dto/paginated-response.dto';
import { PhotoCreditDto } from './photo-credit.dto';

export const PhotoCreditPageDto = createPaginatedDto(PhotoCreditDto, 'PhotoCreditPageDto');
