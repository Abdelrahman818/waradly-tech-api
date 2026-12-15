import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BrandSuggestionStatus,
  BrandStatus,
  Prisma,
  SupplierStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  BrandSuggestionDecision,
  BrandSuggestionsQueryDto,
  CreateBrandSuggestionDto,
  DecideBrandSuggestionDto,
} from './dto/brand-suggestion.dto';

const suggestionInclude = {
  supplier: {
    select: { id: true, businessName: true, username: true, status: true },
  },
  reviewedBy: {
    select: { id: true, fullName: true, email: true },
  },
  approvedBrand: {
    select: { id: true, nameEn: true, nameAr: true, slug: true, status: true },
  },
} satisfies Prisma.BrandSuggestionInclude;

@Injectable()
export class BrandSuggestionsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, input: CreateBrandSuggestionDto) {
    const supplier = await this.prisma.supplier.findFirst({
      where: { ownerUserId: userId, status: SupplierStatus.APPROVED },
      select: { id: true },
    });
    if (!supplier) {
      throw new NotFoundException('Approved supplier profile not found');
    }

    const existingBrand = await this.prisma.brand.findUnique({
      where: { slug: input.slug },
      select: { id: true },
    });
    if (existingBrand) {
      throw new ConflictException(
        'A brand with this slug already exists; ask Admin to review that brand',
      );
    }
    const existingSuggestion = await this.prisma.brandSuggestion.findFirst({
      where: {
        supplierId: supplier.id,
        slug: input.slug,
        status: BrandSuggestionStatus.PENDING,
      },
      select: { id: true },
    });
    if (existingSuggestion) {
      throw new ConflictException(
        'A pending suggestion for this brand already exists',
      );
    }

    try {
      const suggestion = await this.prisma.brandSuggestion.create({
        data: {
          supplierId: supplier.id,
          nameEn: input.nameEn.trim(),
          nameAr: input.nameAr.trim(),
          slug: input.slug,
          logoUrl: input.logoUrl ?? null,
        },
        include: suggestionInclude,
      });
      return this.response('Brand suggestion submitted', suggestion);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A pending suggestion for this brand already exists',
        );
      }
      throw error;
    }
  }

  async listAdmin(query: BrandSuggestionsQueryDto) {
    const where: Prisma.BrandSuggestionWhereInput = {
      ...(query.status ? { status: query.status } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.brandSuggestion.findMany({
        where,
        include: suggestionInclude,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.brandSuggestion.count({ where }),
    ]);
    return {
      success: true,
      message: 'Brand suggestions retrieved',
      data: items,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  }

  async decide(
    suggestionId: string,
    reviewerUserId: string,
    input: DecideBrandSuggestionDto,
  ) {
    if (
      input.decision === BrandSuggestionDecision.REJECT &&
      !input.reason?.trim()
    ) {
      throw new BadRequestException('A rejection reason is required');
    }

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const current = await transaction.brandSuggestion.findUnique({
          where: { id: suggestionId },
          select: {
            id: true,
            nameEn: true,
            nameAr: true,
            slug: true,
            logoUrl: true,
            status: true,
          },
        });
        if (!current) {
          throw new NotFoundException('Brand suggestion not found');
        }
        if (current.status !== BrandSuggestionStatus.PENDING) {
          throw new ConflictException(
            'Only pending brand suggestions can be reviewed',
          );
        }

        let approvedBrandId: string | null = null;
        if (input.decision === BrandSuggestionDecision.APPROVE) {
          const currentBrand = await transaction.brand.findUnique({
            where: { slug: current.slug },
            select: { id: true, status: true },
          });
          if (currentBrand) {
            approvedBrandId = currentBrand.id;
            if (currentBrand.status !== BrandStatus.APPROVED) {
              await transaction.brand.update({
                where: { id: currentBrand.id },
                data: { status: BrandStatus.APPROVED },
              });
            }
          } else {
            const brand = await transaction.brand.create({
              data: {
                nameEn: current.nameEn,
                nameAr: current.nameAr,
                slug: current.slug,
                logoUrl: current.logoUrl,
                status: BrandStatus.APPROVED,
              },
              select: { id: true },
            });
            approvedBrandId = brand.id;
          }
        }

        const changed = await transaction.brandSuggestion.updateMany({
          where: { id: suggestionId, status: BrandSuggestionStatus.PENDING },
          data: {
            status:
              input.decision === BrandSuggestionDecision.APPROVE
                ? BrandSuggestionStatus.APPROVED
                : BrandSuggestionStatus.REJECTED,
            reviewReason: input.reason?.trim() || null,
            reviewedByUserId: reviewerUserId,
            reviewedAt: new Date(),
            approvedBrandId,
          },
        });
        if (changed.count !== 1) {
          throw new ConflictException(
            'Brand suggestion was reviewed by another Admin',
          );
        }
        const suggestion = await transaction.brandSuggestion.findUnique({
          where: { id: suggestionId },
          include: suggestionInclude,
        });
        if (!suggestion) {
          throw new NotFoundException('Brand suggestion not found');
        }
        return this.response('Brand suggestion reviewed', suggestion);
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A brand with this slug was created concurrently; reload and review the suggestion again',
        );
      }
      throw error;
    }
  }

  private response<T>(message: string, data: T) {
    return { success: true, message, data, meta: null };
  }
}
