import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SupplierApplicationDto } from './dto/supplier.dto';
import { SuppliersService } from './suppliers.service';

describe('SuppliersService', () => {
  it('does not create another application while an active one exists', async () => {
    const prismaMock = {
      supplier: {
        findFirst: jest.fn().mockResolvedValue({
          id: '00000000-0000-4000-8000-000000000001',
          status: 'PENDING',
        }),
        create: jest.fn(),
      },
    };
    const service = new SuppliersService(
      prismaMock as unknown as PrismaService,
    );
    const input = Object.assign(new SupplierApplicationDto(), {
      businessName: 'Example Supplier',
      username: 'example-supplier',
    });

    await expect(
      service.createApplication('00000000-0000-4000-8000-000000000002', input),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prismaMock.supplier.create).not.toHaveBeenCalled();
  });

  it('generates a unique store username when omitted', async () => {
    type CreateSupplierArgs = {
      data: Prisma.SupplierUncheckedCreateInput;
      select: Prisma.SupplierSelect;
    };
    const create = jest
      .fn<Promise<unknown>, [CreateSupplierArgs]>()
      .mockResolvedValue({
        id: 'supplier-id',
        businessName: 'Example Store',
        status: 'PENDING',
      });
    const prismaMock = {
      supplier: {
        findFirst: jest.fn().mockResolvedValue(null),
        create,
      },
    };
    const service = new SuppliersService(
      prismaMock as unknown as PrismaService,
    );
    const input = Object.assign(new SupplierApplicationDto(), {
      businessName: 'Example Store',
    });

    await service.createApplication(
      '00000000-0000-4000-8000-000000000002',
      input,
    );

    const createdData = create.mock.calls[0][0].data;
    expect(createdData.businessName).toBe('Example Store');
    expect(createdData.username).toBe(
      'example-00000000000040008000000000000002',
    );
  });
});
