import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, SpecificationFieldType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateSpecificationFieldDto,
  UpdateSpecificationFieldDto,
} from './dto/specification-field.dto';

@Injectable()
export class SpecificationFieldsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(categoryId: string) {
    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
      select: { id: true },
    });
    if (!category) {
      throw new NotFoundException('Category not found');
    }

    return this.response(
      'Category specification fields retrieved',
      await this.prisma.categorySpecificationField.findMany({
        where: { categoryId },
        orderBy: [{ sortOrder: 'asc' }, { key: 'asc' }],
      }),
    );
  }

  async create(categoryId: string, input: CreateSpecificationFieldDto) {
    await this.requireCategory(categoryId);
    this.validateOptions(input.type, input.options);

    try {
      const field = await this.prisma.categorySpecificationField.create({
        data: { ...input, categoryId, options: input.options ?? [] },
      });
      return this.response('Specification field created', field);
    } catch (error) {
      this.throwForUniqueKey(error);
      throw error;
    }
  }

  async get(fieldId: string) {
    const field = await this.prisma.categorySpecificationField.findUnique({
      where: { id: fieldId },
    });
    if (!field) {
      throw new NotFoundException('Specification field not found');
    }
    return this.response('Specification field retrieved', field);
  }

  async update(fieldId: string, input: UpdateSpecificationFieldDto) {
    const current = await this.prisma.categorySpecificationField.findUnique({
      where: { id: fieldId },
    });
    if (!current) {
      throw new NotFoundException('Specification field not found');
    }
    const type = input.type ?? current.type;
    const options = input.options ?? current.options;
    this.validateOptions(type, options);

    try {
      const field = await this.prisma.categorySpecificationField.update({
        where: { id: fieldId },
        data: input,
      });
      return this.response('Specification field updated', field);
    } catch (error) {
      this.throwForUniqueKey(error);
      throw error;
    }
  }

  async delete(fieldId: string) {
    const result = await this.prisma.categorySpecificationField.deleteMany({
      where: { id: fieldId },
    });
    if (result.count === 0) {
      throw new NotFoundException('Specification field not found');
    }
    return this.response('Specification field deleted', { id: fieldId });
  }

  async listPublic(categorySlug: string) {
    const category = await this.prisma.category.findFirst({
      where: { slug: categorySlug, isActive: true },
      select: { id: true },
    });
    if (!category) {
      throw new NotFoundException('Category not found');
    }
    const fields = await this.prisma.categorySpecificationField.findMany({
      where: { categoryId: category.id },
      select: {
        key: true,
        nameEn: true,
        nameAr: true,
        type: true,
        isRequired: true,
        options: true,
        sortOrder: true,
      },
      orderBy: [{ sortOrder: 'asc' }, { key: 'asc' }],
    });
    return this.response('Specification fields retrieved', fields);
  }

  private async requireCategory(categoryId: string) {
    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
      select: { id: true },
    });
    if (!category) {
      throw new NotFoundException('Category not found');
    }
  }

  private validateOptions(type: SpecificationFieldType, options?: string[]) {
    if (type === SpecificationFieldType.SELECT) {
      if (!options?.length) {
        throw new BadRequestException(
          'Select specification fields require at least one option',
        );
      }
      return;
    }
    if (options && options.length > 0) {
      throw new BadRequestException(
        'Options are only supported for select specification fields',
      );
    }
  }

  private throwForUniqueKey(error: unknown) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(
        'A specification field with this key already exists for the category',
      );
    }
  }

  private response<T>(message: string, data: T) {
    return { success: true, message, data, meta: null };
  }
}
