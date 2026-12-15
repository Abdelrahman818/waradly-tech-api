import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  AccountStatus,
  BrandStatus,
  CartStatus,
  ProductStatus,
  Prisma,
  SupplierStatus,
} from '@prisma/client';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AddCartItemDto, UpdateCartItemDto } from './dto/cart-item.dto';

const cartInclude = {
  items: {
    include: {
      product: {
        include: {
          supplier: {
            select: {
              id: true,
              businessName: true,
              status: true,
              owner: { select: { status: true, deletedAt: true } },
            },
          },
          category: {
            select: {
              id: true,
              nameEn: true,
              nameAr: true,
              slug: true,
              isActive: true,
            },
          },
          brand: {
            select: {
              id: true,
              nameEn: true,
              nameAr: true,
              slug: true,
              status: true,
            },
          },
          images: {
            select: { secureUrl: true, isPrimary: true, sortOrder: true },
            orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
          },
        },
      },
    },
  },
} satisfies Prisma.CartInclude;

@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  async createOrGetCart(userId?: string, guestToken?: string) {
    if (userId) {
      const cart = await this.prisma.cart.findFirst({
        where: { userId, status: CartStatus.ACTIVE },
        include: cartInclude,
        orderBy: { updatedAt: 'desc' },
      });
      if (cart) {
        return this.toResponse(cart);
      }

      const created = await this.prisma.cart.create({
        data: { userId },
        include: cartInclude,
      });
      return this.toResponse(created);
    }

    if (guestToken) {
      const cart = await this.findGuestCart(guestToken);
      return this.toResponse(cart);
    }

    const token = randomBytes(32).toString('hex');
    const cart = await this.prisma.cart.create({
      data: { guestTokenHash: this.hashToken(token) },
      include: cartInclude,
    });

    const response = this.toResponse(cart);
    return {
      ...response,
      data: { ...response.data, guestCartToken: token },
    };
  }

  async getCart(userId?: string, guestToken?: string) {
    const cart = await this.resolveCart(userId, guestToken);
    return this.toResponse(cart);
  }

  async addItem(
    userId: string | undefined,
    guestToken: string | undefined,
    input: AddCartItemDto,
  ) {
    const cart = await this.resolveCart(userId, guestToken);
    const product = await this.findPurchasableProduct(input.productId);
    const currentItem = await this.prisma.cartItem.findUnique({
      where: {
        cartId_productId: { cartId: cart.id, productId: product.id },
      },
    });
    const quantity = (currentItem?.quantity ?? 0) + input.quantity;
    if (quantity > product.quantity) {
      throw new ConflictException('Requested quantity exceeds availability');
    }

    await this.prisma.cartItem.upsert({
      where: {
        cartId_productId: { cartId: cart.id, productId: product.id },
      },
      create: {
        cartId: cart.id,
        productId: product.id,
        quantity,
        observedUnitPrice: currentItem?.observedUnitPrice ?? product.price,
        currency: product.currency,
      },
      update: {
        quantity,
        currency: product.currency,
      },
    });

    return this.getCart(userId, guestToken);
  }

  async updateItem(
    userId: string | undefined,
    guestToken: string | undefined,
    itemId: string,
    input: UpdateCartItemDto,
  ) {
    const cart = await this.resolveCart(userId, guestToken);
    const item = await this.prisma.cartItem.findFirst({
      where: { id: itemId, cartId: cart.id },
    });
    if (!item) {
      throw new NotFoundException('Cart item not found');
    }

    const product = await this.findPurchasableProduct(item.productId);
    if (input.quantity > product.quantity) {
      throw new ConflictException('Requested quantity exceeds availability');
    }

    await this.prisma.cartItem.update({
      where: { id: item.id },
      data: {
        quantity: input.quantity,
        currency: product.currency,
      },
    });

    return this.getCart(userId, guestToken);
  }

  async removeItem(
    userId: string | undefined,
    guestToken: string | undefined,
    itemId: string,
  ) {
    const cart = await this.resolveCart(userId, guestToken);
    const deleted = await this.prisma.cartItem.deleteMany({
      where: { id: itemId, cartId: cart.id },
    });
    if (deleted.count === 0) {
      throw new NotFoundException('Cart item not found');
    }

    return this.getCart(userId, guestToken);
  }

  async clearCart(userId?: string, guestToken?: string) {
    const cart = await this.resolveCart(userId, guestToken);
    await this.prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    return this.getCart(userId, guestToken);
  }

  async mergeGuestCart(userId: string | undefined, guestToken: string) {
    if (!userId) {
      throw new UnauthorizedException('Sign in before merging a guest cart');
    }

    const guestCart = await this.findGuestCart(guestToken);
    if (guestCart.userId === userId) {
      throw new BadRequestException(
        'Cart is already associated with this user',
      );
    }

    await this.prisma.$transaction(async (transaction) => {
      const userCart =
        (await transaction.cart.findFirst({
          where: { userId, status: CartStatus.ACTIVE },
        })) ?? (await transaction.cart.create({ data: { userId } }));
      const guestItems = await transaction.cartItem.findMany({
        where: { cartId: guestCart.id },
      });

      for (const item of guestItems) {
        const product = await this.findPurchasableProduct(
          item.productId,
          transaction,
        );
        const existing = await transaction.cartItem.findUnique({
          where: {
            cartId_productId: {
              cartId: userCart.id,
              productId: item.productId,
            },
          },
        });
        const quantity = (existing?.quantity ?? 0) + item.quantity;
        if (quantity > product.quantity) {
          throw new ConflictException(
            `Cart merge exceeds availability for product ${product.id}`,
          );
        }

        await transaction.cartItem.upsert({
          where: {
            cartId_productId: {
              cartId: userCart.id,
              productId: item.productId,
            },
          },
          create: {
            cartId: userCart.id,
            productId: item.productId,
            quantity,
            observedUnitPrice:
              existing?.observedUnitPrice ??
              item.observedUnitPrice ??
              product.price,
            currency: product.currency,
          },
          update: {
            quantity,
            currency: product.currency,
          },
        });
      }

      const guestCartUpdate = await transaction.cart.updateMany({
        where: { id: guestCart.id, status: CartStatus.ACTIVE },
        data: { status: CartStatus.ABANDONED },
      });
      if (guestCartUpdate.count !== 1) {
        throw new ConflictException('Guest cart has already been merged');
      }
    });

    return this.getCart(userId);
  }

  async resolveCart(userId?: string, guestToken?: string) {
    if (userId) {
      const cart = await this.prisma.cart.findFirst({
        where: { userId, status: CartStatus.ACTIVE },
        include: cartInclude,
      });
      if (!cart) {
        throw new NotFoundException('Active cart not found');
      }

      return cart;
    }

    if (!guestToken) {
      throw new UnauthorizedException('Guest cart token is required');
    }

    return this.findGuestCart(guestToken);
  }

  private async findGuestCart(guestToken: string) {
    const cart = await this.prisma.cart.findFirst({
      where: {
        guestTokenHash: this.hashToken(guestToken),
        status: CartStatus.ACTIVE,
      },
      include: cartInclude,
    });

    if (!cart) {
      throw new UnauthorizedException('Invalid or expired guest cart token');
    }

    return cart;
  }

  private findPurchasableProduct(
    productId: string,
    transaction: Prisma.TransactionClient = this.prisma,
  ) {
    return transaction.product
      .findFirst({
        where: {
          id: productId,
          status: ProductStatus.PUBLISHED,
          quantity: { gt: 0 },
          supplier: {
            is: {
              status: SupplierStatus.APPROVED,
              owner: {
                is: { status: AccountStatus.ACTIVE, deletedAt: null },
              },
            },
          },
          category: { is: { isActive: true } },
          OR: [
            { brandId: null },
            { brand: { is: { status: BrandStatus.APPROVED } } },
          ],
        },
      })
      .then((product) => {
        if (!product) {
          throw new NotFoundException('Product is not available for purchase');
        }

        return product;
      });
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private toResponse(
    cart: Prisma.CartGetPayload<{ include: typeof cartInclude }>,
  ) {
    const items = cart.items.map((item) => {
      const currentPrice = item.product.price;
      const observedPrice = item.observedUnitPrice ?? currentPrice;
      const image = item.product.images[0];

      return {
        id: item.id,
        productId: item.productId,
        quantity: item.quantity,
        currency: item.currency,
        priceChanged: !observedPrice.equals(currentPrice),
        unitPrice: currentPrice.toNumber(),
        lineTotal: currentPrice.mul(item.quantity).toNumber(),
        product: {
          slug: item.product.slug,
          nameEn: item.product.nameEn,
          nameAr: item.product.nameAr,
          modelNumber: item.product.modelNumber,
          quantityAvailable: item.product.quantity,
          status: item.product.status,
          isAvailable:
            item.product.status === ProductStatus.PUBLISHED &&
            item.product.quantity > 0 &&
            item.product.supplier.status === SupplierStatus.APPROVED &&
            item.product.supplier.owner.status === AccountStatus.ACTIVE &&
            item.product.supplier.owner.deletedAt === null &&
            item.product.category.isActive &&
            (!item.product.brand ||
              item.product.brand.status === BrandStatus.APPROVED),
          supplier: {
            id: item.product.supplier.id,
            businessName: item.product.supplier.businessName,
          },
          category: {
            id: item.product.category.id,
            nameEn: item.product.category.nameEn,
            nameAr: item.product.category.nameAr,
            slug: item.product.category.slug,
          },
          brand: item.product.brand
            ? {
                id: item.product.brand.id,
                nameEn: item.product.brand.nameEn,
                nameAr: item.product.brand.nameAr,
                slug: item.product.brand.slug,
              }
            : null,
          imageUrl: image?.secureUrl ?? null,
        },
      };
    });

    return {
      success: true,
      message: 'Cart retrieved',
      data: {
        id: cart.id,
        items,
        subtotal: items.reduce((total, item) => total + item.lineTotal, 0),
        currency: items[0]?.currency ?? 'EGP',
      },
      meta: null,
    };
  }
}
