import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { AdminContentQueryDto, ModerateContentDto } from './dto/engagement.dto';
import { EngagementService } from './engagement.service';

@ApiTags('Admin content moderation')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard, PermissionsGuard)
@RequirePermissions('content.moderate')
@Controller('admin')
export class AdminEngagementController {
  constructor(private readonly engagement: EngagementService) {}

  @Get('reviews')
  @ApiOperation({ summary: 'List reviews for content moderation' })
  listReviews(@Query() query: AdminContentQueryDto) {
    return this.engagement.listAdminReviews(query);
  }

  @Patch('reviews/:reviewId/moderation')
  @ApiOperation({ summary: 'Change a review visibility status' })
  @ApiParam({ name: 'reviewId', format: 'uuid' })
  moderateReview(
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
    @Body() input: ModerateContentDto,
  ) {
    return this.engagement.moderateReview(reviewId, input);
  }

  @Get('questions')
  @ApiOperation({ summary: 'List questions for content moderation' })
  listQuestions(@Query() query: AdminContentQueryDto) {
    return this.engagement.listAdminQuestions(query);
  }

  @Patch('questions/:questionId/moderation')
  @ApiOperation({ summary: 'Change a question visibility status' })
  @ApiParam({ name: 'questionId', format: 'uuid' })
  moderateQuestion(
    @Param('questionId', ParseUUIDPipe) questionId: string,
    @Body() input: ModerateContentDto,
  ) {
    return this.engagement.moderateQuestion(questionId, input);
  }
}
