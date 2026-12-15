import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { PaginationQueryDto } from '../catalog/dto/pagination-query.dto';
import { CreateContentBodyDto, CreateReviewDto } from './dto/engagement.dto';
import { EngagementService } from './engagement.service';

@ApiTags('Product engagement')
@Controller()
export class EngagementController {
  constructor(private readonly engagement: EngagementService) {}

  @Get('customers/me/reviews')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "List the authenticated customer's reviews" })
  listCustomerReviews(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ) {
    return this.engagement.listCustomerReviews(user.id, query);
  }

  @Get('customers/me/questions')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "List the authenticated customer's questions" })
  listCustomerQuestions(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ) {
    return this.engagement.listCustomerQuestions(user.id, query);
  }

  @Get('supplier/reviews')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List reviews on the authenticated supplier products',
  })
  listSupplierReviews(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ) {
    return this.engagement.listSupplierReviews(user.id, query);
  }

  @Get('supplier/questions')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List questions on the authenticated supplier products',
  })
  listSupplierQuestions(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ) {
    return this.engagement.listSupplierQuestions(user.id, query);
  }

  @Get('products/:productId/reviews')
  @ApiOperation({
    summary: 'List visible star ratings for a published product',
  })
  @ApiParam({ name: 'productId', format: 'uuid' })
  listReviews(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.engagement.listPublicReviews(productId, query);
  }

  @Get('products/:productId/reviews/eligibility')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Check delivered-purchase eligibility and existing rating',
  })
  @ApiParam({ name: 'productId', format: 'uuid' })
  getReviewEligibility(
    @Param('productId', ParseUUIDPipe) productId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engagement.getReviewEligibility(user.id, productId);
  }

  @Post('products/:productId/reviews')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Create one star rating after a delivered purchase',
  })
  @ApiParam({ name: 'productId', format: 'uuid' })
  createReview(
    @Param('productId', ParseUUIDPipe) productId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateReviewDto,
  ) {
    return this.engagement.createReview(user.id, productId, input);
  }

  @Get('products/:productId/questions')
  @ApiOperation({ summary: 'List visible questions for a published product' })
  @ApiParam({ name: 'productId', format: 'uuid' })
  listQuestions(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.engagement.listPublicQuestions(productId, query);
  }

  @Post('products/:productId/questions')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Ask a question about a published product' })
  @ApiParam({ name: 'productId', format: 'uuid' })
  createQuestion(
    @Param('productId', ParseUUIDPipe) productId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateContentBodyDto,
  ) {
    return this.engagement.createQuestion(user.id, productId, input);
  }

  @Delete('reviews/:reviewId')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Remove a review through content moderation' })
  @ApiParam({ name: 'reviewId', format: 'uuid' })
  deleteReview(
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engagement.deleteReview(user, reviewId);
  }

  @Patch('questions/:questionId')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Edit an owned product question' })
  @ApiParam({ name: 'questionId', format: 'uuid' })
  updateQuestion(
    @Param('questionId', ParseUUIDPipe) questionId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateContentBodyDto,
  ) {
    return this.engagement.updateQuestion(user.id, questionId, input);
  }

  @Delete('questions/:questionId')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete an owned question or moderate a question' })
  @ApiParam({ name: 'questionId', format: 'uuid' })
  deleteQuestion(
    @Param('questionId', ParseUUIDPipe) questionId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engagement.deleteQuestion(user, questionId);
  }

  @Post('questions/:questionId/replies')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Reply to a question on an owned product' })
  @ApiParam({ name: 'questionId', format: 'uuid' })
  createReply(
    @Param('questionId', ParseUUIDPipe) questionId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateContentBodyDto,
  ) {
    return this.engagement.createReply(user.id, questionId, input);
  }

  @Patch('replies/:replyId')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Edit an owned reply' })
  @ApiParam({ name: 'replyId', format: 'uuid' })
  updateReply(
    @Param('replyId', ParseUUIDPipe) replyId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateContentBodyDto,
  ) {
    return this.engagement.updateReply(user.id, replyId, input);
  }

  @Delete('replies/:replyId')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete an owned reply or moderate a reply' })
  @ApiParam({ name: 'replyId', format: 'uuid' })
  deleteReply(
    @Param('replyId', ParseUUIDPipe) replyId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engagement.deleteReply(user, replyId);
  }

  @Get('wishlist')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List the current customer wishlist' })
  listWishlist(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ) {
    return this.engagement.listWishlist(user.id, query);
  }

  @Post('wishlist/items')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Add a published product to the wishlist' })
  addWishlistItem(
    @CurrentUser() user: AuthenticatedUser,
    @Body('productId', ParseUUIDPipe) productId: string,
  ) {
    return this.engagement.addWishlistItem(user.id, productId);
  }

  @Delete('wishlist/items/:productId')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Remove a product from the current wishlist' })
  @ApiParam({ name: 'productId', format: 'uuid' })
  removeWishlistItem(
    @CurrentUser() user: AuthenticatedUser,
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    return this.engagement.removeWishlistItem(user.id, productId);
  }
}
