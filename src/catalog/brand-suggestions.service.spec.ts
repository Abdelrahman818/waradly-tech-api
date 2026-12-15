import { BadRequestException, ConflictException } from '@nestjs/common';
import { BrandSuggestionStatus, BrandStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { BrandSuggestionsService } from './brand-suggestions.service';
import {
  BrandSuggestionDecision,
  CreateBrandSuggestionDto,
} from './dto/brand-suggestion.dto';

describe('BrandSuggestionsService', () => {
  it('rejects a suggestion when its slug already exists', async () => {
    const create = jest.fn();
    const prisma = {
      supplier: {
        findFirst: jest.fn().mockResolvedValue({ id: 'supplier-id' }),
      },
      brand: {
        findUnique: jest.fn().mockResolvedValue({ id: 'brand-id' }),
      },
      brandSuggestion: { create },
    } as unknown as PrismaService;
    const service = new BrandSuggestionsService(prisma);

    await expect(
      service.create(
        'user-id',
        Object.assign(new CreateBrandSuggestionDto(), {
          nameEn: 'Acme',
          nameAr: 'أكمي',
          slug: 'acme',
        }),
      ),
    ).rejects.toThrow(ConflictException);
    expect(create).not.toHaveBeenCalled();
  });

  it('requires a reason to reject a suggestion', async () => {
    const transaction = jest.fn();
    const prisma = { $transaction: transaction } as unknown as PrismaService;
    const service = new BrandSuggestionsService(prisma);

    await expect(
      service.decide('suggestion-id', 'admin-id', {
        decision: BrandSuggestionDecision.REJECT,
      }),
    ).rejects.toThrow(BadRequestException);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('creates an approved brand and records the Admin decision atomically', async () => {
    const pendingSuggestion = {
      id: 'suggestion-id',
      nameEn: 'Acme',
      nameAr: 'أكمي',
      slug: 'acme',
      logoUrl: null,
      status: BrandSuggestionStatus.PENDING,
    };
    const approvedSuggestion = {
      ...pendingSuggestion,
      status: BrandSuggestionStatus.APPROVED,
      approvedBrandId: 'brand-id',
    };
    const suggestionFindUnique = jest
      .fn()
      .mockResolvedValueOnce(pendingSuggestion)
      .mockResolvedValueOnce(approvedSuggestion);
    const brandCreate = jest
      .fn<Promise<{ id: string }>, [Prisma.BrandCreateArgs]>()
      .mockResolvedValue({ id: 'brand-id' });
    const suggestionUpdateMany = jest
      .fn<Promise<{ count: number }>, [Prisma.BrandSuggestionUpdateManyArgs]>()
      .mockResolvedValue({ count: 1 });
    const transaction = {
      brandSuggestion: {
        findUnique: suggestionFindUnique,
        updateMany: suggestionUpdateMany,
      },
      brand: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: brandCreate,
      },
    };
    const prisma = {
      $transaction: jest.fn(
        (callback: (tx: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
      ),
    } as unknown as PrismaService;
    const service = new BrandSuggestionsService(prisma);

    await service.decide('suggestion-id', 'admin-id', {
      decision: BrandSuggestionDecision.APPROVE,
    });

    expect(brandCreate.mock.calls[0][0].data).toMatchObject({
      nameEn: 'Acme',
      nameAr: 'أكمي',
      slug: 'acme',
      logoUrl: null,
      status: BrandStatus.APPROVED,
    });
    const decisionArgs = suggestionUpdateMany.mock.calls[0][0];
    expect(decisionArgs.where).toMatchObject({
      id: 'suggestion-id',
      status: BrandSuggestionStatus.PENDING,
    });
    expect(decisionArgs.data).toMatchObject({
      status: BrandSuggestionStatus.APPROVED,
      reviewedByUserId: 'admin-id',
      approvedBrandId: 'brand-id',
    });
  });

  it('links an existing brand when approving a suggestion', async () => {
    const pendingSuggestion = {
      id: 'suggestion-id',
      nameEn: 'Acme',
      nameAr: 'أكمي',
      slug: 'acme',
      logoUrl: null,
      status: BrandSuggestionStatus.PENDING,
    };
    const transaction = {
      brandSuggestion: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce(pendingSuggestion)
          .mockResolvedValueOnce({
            ...pendingSuggestion,
            status: BrandSuggestionStatus.APPROVED,
            approvedBrandId: 'existing-brand-id',
          }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      brand: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'existing-brand-id',
          status: BrandStatus.REJECTED,
        }),
        update: jest.fn(),
      },
    };
    const prisma = {
      $transaction: jest.fn(
        (callback: (tx: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
      ),
    } as unknown as PrismaService;
    const service = new BrandSuggestionsService(prisma);

    await service.decide('suggestion-id', 'admin-id', {
      decision: BrandSuggestionDecision.APPROVE,
    });

    expect(transaction.brand.update).toHaveBeenCalledWith({
      where: { id: 'existing-brand-id' },
      data: { status: BrandStatus.APPROVED },
    });
  });
});
