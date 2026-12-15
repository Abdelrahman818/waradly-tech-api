import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountStatus,
  BrandStatus,
  ContentStatus,
  OrderStatus,
  Prisma,
  ProductStatus,
  SupplierStatus,
} from '@prisma/client';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { PaginationQueryDto } from '../catalog/dto/pagination-query.dto';
import { PrismaService } from '../prisma/prisma.service';
import {
  AdminContentQueryDto,
  CreateContentBodyDto,
  CreateReviewDto,
  ModerateContentDto,
} from './dto/engagement.dto';

const reviewPublicSelect = {
  id: true,
  rating: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ProductReviewSelect;

const questionPublicInclude = {
  replies: {
    where: { status: ContentStatus.VISIBLE },
    select: {
      id: true,
      body: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.ProductQuestionInclude;

const wishlistProductSelect = {
  id: true,
  slug: true,
  nameEn: true,
  nameAr: true,
  price: true,
  currency: true,
  status: true,
  images: {
    where: { isPrimary: true },
    select: { secureUrl: true, altTextEn: true, altTextAr: true },
    take: 1,
  },
  supplier: {
    select: { username: true, businessName: true },
  },
} satisfies Prisma.ProductSelect;

const publicProductWhere: Prisma.ProductWhereInput = {
  status: ProductStatus.PUBLISHED,
  supplier: {
    is: {
      status: SupplierStatus.APPROVED,
      owner: { is: { status: AccountStatus.ACTIVE, deletedAt: null } },
    },
  },
  category: { is: { isActive: true } },
  OR: [{ brandId: null }, { brand: { is: { status: BrandStatus.APPROVED } } }],
};

@Injectable()
export class EngagementService {
  constructor(private readonly prisma: PrismaService) {}

  async listCustomerReviews(userId: string, query: PaginationQueryDto) {
    const where: Prisma.ProductReviewWhereInput = { userId };
    const [reviews, total] = await this.prisma.$transaction([
      this.prisma.productReview.findMany({
        where,
        select: {
          ...reviewPublicSelect,
          userId: true,
          status: true,
          product: {
            select: { nameEn: true, nameAr: true, slug: true },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.productReview.count({ where }),
    ]);
    return this.paginated('Customer ratings retrieved', reviews, query, total);
  }

  async listCustomerQuestions(userId: string, query: PaginationQueryDto) {
    const where: Prisma.ProductQuestionWhereInput = { userId };
    const [questions, total] = await this.prisma.$transaction([
      this.prisma.productQuestion.findMany({
        where,
        include: {
          ...questionPublicInclude,
          product: {
            select: { nameEn: true, nameAr: true, slug: true },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.productQuestion.count({ where }),
    ]);
    return this.paginated(
      'Customer questions retrieved',
      questions,
      query,
      total,
    );
  }

  async listSupplierReviews(userId: string, query: PaginationQueryDto) {
    const supplier = await this.requireApprovedSupplier(userId);
    const where: Prisma.ProductReviewWhereInput = {
      product: { is: { supplierId: supplier.id } },
    };
    const [reviews, total] = await this.prisma.$transaction([
      this.prisma.productReview.findMany({
        where,
        select: {
          ...reviewPublicSelect,
          userId: true,
          status: true,
          product: {
            select: { nameEn: true, nameAr: true, slug: true },
          },
          user: { select: { fullName: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.productReview.count({ where }),
    ]);
    return this.paginated('Supplier ratings retrieved', reviews, query, total);
  }

  async listSupplierQuestions(userId: string, query: PaginationQueryDto) {
    const supplier = await this.requireApprovedSupplier(userId);
    const where: Prisma.ProductQuestionWhereInput = {
      product: { is: { supplierId: supplier.id } },
    };
    const [questions, total] = await this.prisma.$transaction([
      this.prisma.productQuestion.findMany({
        where,
        include: {
          replies: {
            select: {
              id: true,
              body: true,
              status: true,
              createdAt: true,
              updatedAt: true,
            },
            orderBy: { createdAt: 'asc' },
          },
          product: {
            select: { nameEn: true, nameAr: true, slug: true },
          },
          user: { select: { fullName: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.productQuestion.count({ where }),
    ]);
    return this.paginated(
      'Supplier questions retrieved',
      questions,
      query,
      total,
    );
  }

  async listPublicReviews(productId: string, query: PaginationQueryDto) {
    await this.requirePublishedProduct(productId);
    const where: Prisma.ProductReviewWhereInput = {
      productId,
      status: ContentStatus.VISIBLE,
    };
    const [reviews, total] = await this.prisma.$transaction([
      this.prisma.productReview.findMany({
        where,
        select: reviewPublicSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.productReview.count({ where }),
    ]);

    return this.paginated('Product ratings retrieved', reviews, query, total);
  }

  async getReviewEligibility(userId: string, productId: string) {
    await this.requirePublishedProduct(productId);
    const [purchase, existingReview] = await Promise.all([
      this.prisma.orderItem.findFirst({
        where: {
          productId,
          order: { customerId: userId, status: OrderStatus.DELIVERED },
        },
        select: { id: true },
      }),
      this.prisma.productReview.findUnique({
        where: { productId_userId: { productId, userId } },
        select: { id: true },
      }),
    ]);
    const hasDeliveredPurchase = Boolean(purchase);
    const alreadyReviewed = Boolean(existingReview);
    return this.response('Review eligibility checked', {
      eligible: hasDeliveredPurchase && !alreadyReviewed,
      hasDeliveredPurchase,
      alreadyReviewed,
    });
  }

  async listPublicQuestions(productId: string, query: PaginationQueryDto) {
    await this.requirePublishedProduct(productId);
    const where: Prisma.ProductQuestionWhereInput = {
      productId,
      status: ContentStatus.VISIBLE,
    };
    const [questions, total] = await this.prisma.$transaction([
      this.prisma.productQuestion.findMany({
        where,
        include: questionPublicInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.productQuestion.count({ where }),
    ]);

    return this.paginated(
      'Product questions retrieved',
      questions,
      query,
      total,
    );
  }

  async createReview(
    userId: string,
    productId: string,
    input: CreateReviewDto,
  ) {
    await this.requirePublishedProduct(productId);
    const purchase = await this.prisma.orderItem.findFirst({
      where: {
        productId,
        order: { customerId: userId, status: OrderStatus.DELIVERED },
      },
      select: { id: true },
    });
    if (!purchase) {
      throw new ForbiddenException(
        'A delivered purchase of this product is required to rate it',
      );
    }

    try {
      const review = await this.prisma.productReview.create({
        data: {
          productId,
          userId,
          rating: input.rating,
          title: null,
          body: '',
        },
        select: reviewPublicSelect,
      });
      return this.response('Product rating created', review);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('You have already reviewed this product');
      }
      throw error;
    }
  }

  async deleteReview(user: AuthenticatedUser, reviewId: string) {
    const review = await this.prisma.productReview.findUnique({
      where: { id: reviewId },
      select: { id: true, userId: true },
    });
    if (!review) {
      throw new NotFoundException('Review not found');
    }
    if (review.userId === user.id) {
      throw new ForbiddenException(
        'Product ratings cannot be deleted after submission',
      );
    }
    const moderator = await this.hasContentModeration(user);
    if (!moderator) {
      throw new ForbiddenException(
        'Content moderation permission is required to remove a rating',
      );
    }

    const removed = await this.prisma.productReview.update({
      where: { id: reviewId },
      data: { status: ContentStatus.REMOVED },
      select: { id: true, status: true },
    });
    return this.response('Product review removed', removed);
  }

  async createQuestion(
    userId: string,
    productId: string,
    input: CreateContentBodyDto,
  ) {
    await this.requirePublishedProduct(productId);
    const question = await this.prisma.productQuestion.create({
      data: { productId, userId, body: input.body.trim() },
      include: questionPublicInclude,
    });
    return this.response('Product question created', question);
  }

  async updateQuestion(
    userId: string,
    questionId: string,
    input: CreateContentBodyDto,
  ) {
    const question = await this.prisma.productQuestion.findUnique({
      where: { id: questionId },
      select: { id: true, userId: true, status: true },
    });
    if (!question) {
      throw new NotFoundException('Question not found');
    }
    if (question.userId !== userId) {
      throw new ForbiddenException('You can only edit your own question');
    }
    if (question.status !== ContentStatus.VISIBLE) {
      throw new ConflictException('Only visible questions can be edited');
    }

    const updated = await this.prisma.productQuestion.update({
      where: { id: questionId },
      data: { body: input.body.trim() },
      include: questionPublicInclude,
    });
    return this.response('Product question updated', updated);
  }

  async deleteQuestion(user: AuthenticatedUser, questionId: string) {
    const question = await this.prisma.productQuestion.findUnique({
      where: { id: questionId },
      select: { id: true, userId: true },
    });
    if (!question) {
      throw new NotFoundException('Question not found');
    }
    const moderator = await this.hasContentModeration(user);
    if (question.userId !== user.id && !moderator) {
      throw new ForbiddenException(
        'You can only delete your own question or moderate content',
      );
    }

    const removed = await this.prisma.productQuestion.update({
      where: { id: questionId },
      data: { status: ContentStatus.REMOVED },
      select: { id: true, status: true },
    });
    return this.response(
      question.userId === user.id
        ? 'Product question deleted'
        : 'Product question removed',
      removed,
    );
  }

  async createReply(
    userId: string,
    questionId: string,
    input: CreateContentBodyDto,
  ) {
    const question = await this.prisma.productQuestion.findUnique({
      where: { id: questionId },
      select: {
        status: true,
        product: {
          select: {
            status: true,
            supplier: { select: { ownerUserId: true, status: true } },
          },
        },
      },
    });
    if (!question) {
      throw new NotFoundException('Question not found');
    }
    if (question.product.supplier.ownerUserId !== userId) {
      throw new ForbiddenException(
        'Only the supplier who owns this product can reply',
      );
    }
    if (
      question.product.supplier.status !== SupplierStatus.APPROVED ||
      question.product.status !== ProductStatus.PUBLISHED ||
      question.status !== ContentStatus.VISIBLE
    ) {
      throw new ConflictException(
        'Replies are only allowed for visible questions on published products',
      );
    }

    try {
      const reply = await this.prisma.questionReply.create({
        data: { questionId, authorUserId: userId, body: input.body.trim() },
        select: {
          id: true,
          questionId: true,
          body: true,
          createdAt: true,
          updatedAt: true,
        },
      });
      return this.response('Supplier reply created', reply);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A reply from this supplier already exists for the question',
        );
      }
      throw error;
    }
  }

  async updateReply(
    userId: string,
    replyId: string,
    input: CreateContentBodyDto,
  ) {
    const reply = await this.prisma.questionReply.findUnique({
      where: { id: replyId },
      select: { id: true, authorUserId: true, status: true },
    });
    if (!reply) {
      throw new NotFoundException('Reply not found');
    }
    if (reply.authorUserId !== userId) {
      throw new ForbiddenException('You can only edit your own reply');
    }
    if (reply.status !== ContentStatus.VISIBLE) {
      throw new ConflictException('Only visible replies can be edited');
    }
    const updated = await this.prisma.questionReply.update({
      where: { id: replyId },
      data: { body: input.body.trim() },
      select: { id: true, questionId: true, body: true, updatedAt: true },
    });
    return this.response('Supplier reply updated', updated);
  }

  async deleteReply(user: AuthenticatedUser, replyId: string) {
    const reply = await this.prisma.questionReply.findUnique({
      where: { id: replyId },
      select: { id: true, authorUserId: true },
    });
    if (!reply) {
      throw new NotFoundException('Reply not found');
    }
    const moderator = await this.hasContentModeration(user);
    if (reply.authorUserId !== user.id && !moderator) {
      throw new ForbiddenException(
        'You can only delete your own reply or moderate content',
      );
    }

    if (reply.authorUserId === user.id) {
      await this.prisma.questionReply.delete({ where: { id: replyId } });
      return this.response('Supplier reply deleted', { id: replyId });
    }
    const removed = await this.prisma.questionReply.update({
      where: { id: replyId },
      data: { status: ContentStatus.REMOVED },
      select: { id: true, status: true },
    });
    return this.response('Supplier reply removed', removed);
  }

  async listWishlist(userId: string, query: PaginationQueryDto) {
    const where: Prisma.WishlistItemWhereInput = {
      userId,
      product: { is: publicProductWhere },
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.wishlistItem.findMany({
        where,
        include: { product: { select: wishlistProductSelect } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.wishlistItem.count({ where }),
    ]);
    return this.paginated('Wishlist retrieved', items, query, total);
  }

  async addWishlistItem(userId: string, productId: string) {
    await this.requirePublishedProduct(productId);
    const item = await this.prisma.wishlistItem.upsert({
      where: { userId_productId: { userId, productId } },
      create: { userId, productId },
      update: {},
      include: { product: { select: wishlistProductSelect } },
    });
    return this.response('Wishlist item added', item);
  }

  async removeWishlistItem(userId: string, productId: string) {
    const removed = await this.prisma.wishlistItem.deleteMany({
      where: { userId, productId },
    });
    if (removed.count === 0) {
      throw new NotFoundException('Wishlist item not found');
    }
    return this.response('Wishlist item removed', { productId });
  }

  async listAdminReviews(query: AdminContentQueryDto) {
    const where: Prisma.ProductReviewWhereInput = query.status
      ? { status: query.status }
      : {};
    const [reviews, total] = await this.prisma.$transaction([
      this.prisma.productReview.findMany({
        where,
        select: {
          ...reviewPublicSelect,
          userId: true,
          status: true,
          user: { select: { id: true, fullName: true, email: true } },
          product: { select: { id: true, nameEn: true, nameAr: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.productReview.count({ where }),
    ]);
    return this.paginated('Ratings retrieved', reviews, query, total);
  }

  async moderateReview(reviewId: string, input: ModerateContentDto) {
    const review = await this.prisma.productReview
      .update({
        where: { id: reviewId },
        data: { status: input.status },
        select: { id: true, status: true, updatedAt: true },
      })
      .catch((error: unknown) => this.throwIfNotFound(error, 'Review'));
    return this.response('Rating moderation updated', review);
  }

  async listAdminQuestions(query: AdminContentQueryDto) {
    const where: Prisma.ProductQuestionWhereInput = query.status
      ? { status: query.status }
      : {};
    const [questions, total] = await this.prisma.$transaction([
      this.prisma.productQuestion.findMany({
        where,
        include: {
          ...questionPublicInclude,
          user: { select: { id: true, fullName: true, email: true } },
          product: { select: { id: true, nameEn: true, nameAr: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.productQuestion.count({ where }),
    ]);
    return this.paginated('Questions retrieved', questions, query, total);
  }

  async moderateQuestion(questionId: string, input: ModerateContentDto) {
    const question = await this.prisma.productQuestion
      .update({
        where: { id: questionId },
        data: { status: input.status },
        select: { id: true, status: true, updatedAt: true },
      })
      .catch((error: unknown) => this.throwIfNotFound(error, 'Question'));
    return this.response('Question moderation updated', question);
  }

  private async requirePublishedProduct(productId: string) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, ...publicProductWhere },
      select: { id: true },
    });
    if (!product) {
      throw new NotFoundException('Published product not found');
    }
  }

  private async requireApprovedSupplier(userId: string) {
    const supplier = await this.prisma.supplier.findFirst({
      where: {
        ownerUserId: userId,
        status: SupplierStatus.APPROVED,
        owner: { status: AccountStatus.ACTIVE, deletedAt: null },
      },
      select: { id: true },
    });
    if (!supplier) {
      throw new ForbiddenException('An approved supplier profile is required');
    }
    return supplier;
  }

  private async hasContentModeration(user: AuthenticatedUser) {
    if (user.isSuperAdmin) {
      return true;
    }
    const assignments = await this.prisma.adminUserRole.findMany({
      where: { userId: user.id },
      select: {
        role: {
          select: {
            permissions: {
              select: { permission: { select: { key: true } } },
            },
          },
        },
      },
    });
    return assignments.some((assignment) =>
      assignment.role.permissions.some(
        ({ permission }) => permission.key === 'content.moderate',
      ),
    );
  }

  private throwIfNotFound(error: unknown, entity: string): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2025'
    ) {
      throw new NotFoundException(`${entity} not found`);
    }
    throw error;
  }

  private response<T>(message: string, data: T) {
    return { success: true, message, data, meta: null };
  }

  private paginated<T>(
    message: string,
    data: T[],
    query: Pick<PaginationQueryDto, 'page' | 'pageSize'>,
    total: number,
  ) {
    return {
      success: true,
      message,
      data,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  }
}
