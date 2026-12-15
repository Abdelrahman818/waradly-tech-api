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
  CheckoutStatus,
  OrderStatus,
  ProductStatus,
  Prisma,
  SupplierStatus,
} from '@prisma/client';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { CartService } from '../cart/cart.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCheckoutDto } from './dto/checkout.dto';

const checkoutCartInclude = {
  items: {
    include: {
      product: {
        include: {
          supplier: { include: { owner: true } },
          category: true,
          brand: true,
          images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
        },
      },
    },
  },
} satisfies Prisma.CartInclude;

type CheckoutCart = Prisma.CartGetPayload<{
  include: typeof checkoutCartInclude;
}>;

const orderInclude = {
  orders: {
    select: {
      orderNumber: true,
      status: true,
      subtotal: true,
      total: true,
      currency: true,
      supplier: { select: { businessName: true } },
      createdAt: true,
      customerSnapshot: true,
      deliverySnapshot: true,
      checkout: { select: { paymentMethod: true } },
      items: {
        select: {
          productSnapshot: true,
          unitPrice: true,
          quantity: true,
          lineTotal: true,
          currency: true,
        },
        orderBy: { createdAt: 'asc' },
      },
      receipt: {
        select: {
          generationState: true,
          generatedAt: true,
          secureUrl: true,
        },
      },
    },
  },
} satisfies Prisma.CheckoutInclude;

@Injectable()
export class CheckoutsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cartService: CartService,
  ) {}

  async quote(userId?: string, guestCartToken?: string) {
    const cart = await this.getOwnedCart(userId, guestCartToken);
    const quote = this.buildQuote(cart);

    return {
      success: true,
      message: 'Checkout quote generated',
      data: quote,
      meta: null,
    };
  }

  async create(
    userId: string | undefined,
    user: {
      email?: string | null;
      fullName?: string | null;
      phone?: string | null;
    },
    guestCartToken: string | undefined,
    idempotencyKey: string | undefined,
    input: CreateCheckoutDto,
  ) {
    if (!idempotencyKey || idempotencyKey.trim().length < 8) {
      throw new BadRequestException(
        'Idempotency-Key header must contain at least 8 characters',
      );
    }

    if (idempotencyKey.length > 128) {
      throw new BadRequestException('Idempotency-Key is too long');
    }

    const ownerScope = userId
      ? `user:${userId}`
      : guestCartToken
        ? `guest:${this.hash(guestCartToken)}`
        : null;
    if (!ownerScope) {
      throw new UnauthorizedException('Guest cart token is required');
    }
    const scopedIdempotencyKey = this.hash(
      `${ownerScope}:${idempotencyKey.trim()}`,
    );

    const previous = await this.prisma.checkout.findUnique({
      where: { idempotencyKey: scopedIdempotencyKey },
      include: orderInclude,
    });
    if (previous) {
      return this.toCheckoutResponse(previous);
    }

    const cart = await this.getOwnedCart(userId, guestCartToken);
    const contact = this.getContact(user, input, userId);
    const priceQuote = this.buildQuote(cart);
    this.assertCheckoutReady(priceQuote, input.confirmPriceChanges === true);

    try {
      const checkout = await this.prisma.$transaction(async (transaction) => {
        const currentCart = await transaction.cart.findFirst({
          where: { id: cart.id, status: CartStatus.ACTIVE },
          include: checkoutCartInclude,
        });
        if (!currentCart) {
          throw new ConflictException(
            'Cart has already been checked out or is no longer active',
          );
        }

        const currentQuote = this.buildQuote(currentCart);
        this.assertCheckoutReady(
          currentQuote,
          input.confirmPriceChanges === true,
        );
        const grouped = this.groupItemsBySupplier(currentCart);
        const subtotal = grouped.reduce(
          (sum, group) => sum.add(group.subtotal),
          new Prisma.Decimal(0),
        );
        const checkoutNumber = this.createPublicNumber('CHK');
        const deliveryAddress = {
          governorate: input.deliveryAddress.governorate.trim(),
          city: input.deliveryAddress.city.trim(),
          streetAddress: input.deliveryAddress.streetAddress.trim(),
          ...(input.deliveryAddress.deliveryNotes
            ? { deliveryNotes: input.deliveryAddress.deliveryNotes.trim() }
            : {}),
        };
        const customerSnapshot = {
          fullName: contact.fullName,
          phone: contact.phone,
          ...(contact.email ? { email: contact.email } : {}),
        };

        const created = await transaction.checkout.create({
          data: {
            checkoutNumber,
            ...(userId ? { userId } : {}),
            ...(!userId
              ? {
                  guestFullName: contact.fullName,
                  guestEmail: contact.email ?? null,
                  guestPhone: contact.phone,
                }
              : {}),
            deliveryAddress,
            subtotal,
            total: subtotal,
            currency: currentQuote.currency,
            status: CheckoutStatus.COMPLETED,
            idempotencyKey: scopedIdempotencyKey,
            orders: {
              create: grouped.map((group) => ({
                orderNumber: this.createPublicNumber('ORD'),
                supplierId: group.supplierId,
                ...(userId ? { customerId: userId } : {}),
                status: OrderStatus.PENDING,
                subtotal: group.subtotal,
                total: group.subtotal,
                currency: currentQuote.currency,
                customerSnapshot,
                deliverySnapshot: deliveryAddress,
                items: {
                  create: group.items.map((item) => {
                    const lineTotal = item.product.price.mul(item.quantity);
                    return {
                      productId: item.product.id,
                      productSnapshot: this.productSnapshot(item.product),
                      unitPrice: item.product.price,
                      quantity: item.quantity,
                      lineTotal,
                      currency: item.product.currency,
                    };
                  }),
                },
                statusHistory: {
                  create: {
                    newStatus: OrderStatus.PENDING,
                    ...(userId ? { actorUserId: userId } : {}),
                    note: 'Order created at checkout',
                  },
                },
                receipt: { create: {} },
              })),
            },
          },
          include: orderInclude,
        });

        const cartUpdate = await transaction.cart.updateMany({
          where: { id: currentCart.id, status: CartStatus.ACTIVE },
          data: { status: CartStatus.CONVERTED },
        });
        if (cartUpdate.count !== 1) {
          throw new ConflictException(
            'Cart is no longer available for checkout',
          );
        }

        return created;
      });

      return this.toCheckoutResponse(checkout);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const duplicate = await this.prisma.checkout.findUnique({
          where: { idempotencyKey: scopedIdempotencyKey },
          include: orderInclude,
        });
        if (duplicate) {
          return this.toCheckoutResponse(duplicate);
        }
      }

      throw error;
    }
  }

  async getByNumber(
    checkoutNumber: string,
    userId?: string,
    guestOrderToken?: string,
  ) {
    const checkout = await this.findAccessibleCheckout(
      checkoutNumber,
      userId,
      guestOrderToken,
    );

    return this.toCheckoutResponse(checkout);
  }

  async getReceipts(
    checkoutNumber: string,
    userId?: string,
    guestOrderToken?: string,
  ) {
    const checkout = await this.findAccessibleCheckout(
      checkoutNumber,
      userId,
      guestOrderToken,
    );

    return {
      success: true,
      message: 'Printable receipt data retrieved',
      data: checkout.orders.map((order) => ({
        orderNumber: order.orderNumber,
        status: order.status,
        createdAt: order.createdAt,
        supplier: order.supplier.businessName,
        customer: order.customerSnapshot,
        delivery: order.deliverySnapshot,
        paymentMethod: order.checkout.paymentMethod,
        subtotal: order.subtotal.toNumber(),
        total: order.total.toNumber(),
        currency: order.currency,
        items: order.items.map((item) => ({
          product: item.productSnapshot,
          unitPrice: item.unitPrice.toNumber(),
          quantity: item.quantity,
          lineTotal: item.lineTotal.toNumber(),
          currency: item.currency,
        })),
        receiptReady: Boolean(order.receipt?.secureUrl),
      })),
      meta: null,
    };
  }

  async validateGuestAccess(orderNumber: string, guestOrderToken: string) {
    const order = await this.prisma.order.findUnique({
      where: { orderNumber },
      select: {
        id: true,
        checkout: {
          select: {
            guestAccessTokenHash: true,
            guestAccessExpiresAt: true,
          },
        },
      },
    });
    if (
      !order?.checkout.guestAccessTokenHash ||
      !order.checkout.guestAccessExpiresAt ||
      order.checkout.guestAccessExpiresAt <= new Date() ||
      !this.safeEqual(
        order.checkout.guestAccessTokenHash,
        this.hash(guestOrderToken),
      )
    ) {
      throw new UnauthorizedException(
        'Guest order access is invalid or expired',
      );
    }

    return order.id;
  }

  async issueGuestAccess(orderNumber: string, phone: string) {
    const order = await this.prisma.order.findUnique({
      where: { orderNumber },
      select: {
        checkoutId: true,
        checkout: {
          select: {
            guestPhone: true,
            userId: true,
          },
        },
      },
    });
    if (!order || order.checkout.userId || !order.checkout.guestPhone) {
      throw new UnauthorizedException('Order number and phone do not match');
    }
    if (
      !this.safeEqual(
        this.hash(this.normalizePhone(order.checkout.guestPhone)),
        this.hash(this.normalizePhone(phone)),
      )
    ) {
      throw new UnauthorizedException('Order number and phone do not match');
    }

    const token = randomBytes(32).toString('hex');
    await this.prisma.checkout.update({
      where: { id: order.checkoutId },
      data: {
        guestAccessTokenHash: this.hash(token),
        guestAccessExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    return {
      success: true,
      message: 'Guest order access issued',
      data: { guestOrderToken: token, expiresInSeconds: 604800 },
      meta: null,
    };
  }

  private async getOwnedCart(userId?: string, guestCartToken?: string) {
    const cartOwner = await this.cartService.resolveCart(
      userId,
      guestCartToken,
    );
    const cart = await this.prisma.cart.findUnique({
      where: { id: cartOwner.id },
      include: checkoutCartInclude,
    });
    if (!cart) {
      throw new NotFoundException('Cart not found');
    }

    return cart;
  }

  private buildQuote(cart: CheckoutCart) {
    if (cart.items.length === 0) {
      throw new BadRequestException('Cannot check out an empty cart');
    }

    const unavailableItems: Array<{ itemId: string; productId: string }> = [];
    const priceChanges: Array<{
      itemId: string;
      productId: string;
      previousUnitPrice: number;
      currentUnitPrice: number;
    }> = [];
    let subtotal = new Prisma.Decimal(0);
    const currencies = new Set<string>();

    for (const item of cart.items) {
      const product = item.product;
      currencies.add(product.currency);
      if (
        product.status !== ProductStatus.PUBLISHED ||
        product.quantity < item.quantity ||
        product.quantity <= 0 ||
        product.supplier.status !== SupplierStatus.APPROVED ||
        product.supplier.owner.status !== AccountStatus.ACTIVE ||
        product.supplier.owner.deletedAt !== null ||
        !product.category.isActive ||
        (product.brand && product.brand.status !== BrandStatus.APPROVED)
      ) {
        unavailableItems.push({ itemId: item.id, productId: product.id });
      }

      const observedPrice = item.observedUnitPrice ?? product.price;
      if (!observedPrice.equals(product.price)) {
        priceChanges.push({
          itemId: item.id,
          productId: product.id,
          previousUnitPrice: observedPrice.toNumber(),
          currentUnitPrice: product.price.toNumber(),
        });
      }
      subtotal = subtotal.add(product.price.mul(item.quantity));
    }

    if (currencies.size !== 1) {
      throw new BadRequestException(
        'A checkout cannot contain products in multiple currencies',
      );
    }

    return {
      currency: [...currencies][0],
      subtotal: subtotal.toNumber(),
      items: cart.items.map((item) => ({
        itemId: item.id,
        productId: item.productId,
        productNameEn: item.product.nameEn,
        productNameAr: item.product.nameAr,
        supplier: item.product.supplier.businessName,
        quantity: item.quantity,
        unitPrice: item.product.price.toNumber(),
        lineTotal: item.product.price.mul(item.quantity).toNumber(),
        currency: item.product.currency,
      })),
      unavailableItems,
      priceChanges,
      requiresPriceConfirmation: priceChanges.length > 0,
      canCheckout: unavailableItems.length === 0,
    };
  }

  private assertCheckoutReady(
    quote: ReturnType<CheckoutsService['buildQuote']>,
    confirmPriceChanges: boolean,
  ) {
    if (quote.unavailableItems.length > 0) {
      throw new ConflictException({
        message:
          'One or more cart products are unavailable or have insufficient quantity',
        details: quote.unavailableItems,
      });
    }
    if (quote.priceChanges.length > 0 && !confirmPriceChanges) {
      throw new ConflictException({
        message: 'Prices changed; confirm the updated prices before checkout',
        details: quote.priceChanges,
      });
    }
  }

  private groupItemsBySupplier(cart: CheckoutCart) {
    const groups = new Map<
      string,
      {
        supplierId: string;
        subtotal: Prisma.Decimal;
        items: CheckoutCart['items'];
      }
    >();

    for (const item of cart.items) {
      const supplierId = item.product.supplierId;
      const group = groups.get(supplierId) ?? {
        supplierId,
        subtotal: new Prisma.Decimal(0),
        items: [],
      };
      group.subtotal = group.subtotal.add(
        item.product.price.mul(item.quantity),
      );
      group.items.push(item);
      groups.set(supplierId, group);
    }

    return [...groups.values()];
  }

  private productSnapshot(product: CheckoutCart['items'][number]['product']) {
    return {
      id: product.id,
      slug: product.slug,
      nameEn: product.nameEn,
      nameAr: product.nameAr,
      descriptionEn: product.descriptionEn,
      descriptionAr: product.descriptionAr,
      modelNumber: product.modelNumber,
      condition: product.condition,
      specifications: JSON.parse(
        JSON.stringify(product.specifications),
      ) as Prisma.InputJsonValue,
      warrantyProvider: product.warrantyProvider,
      warrantyDurationMonths: product.warrantyDurationMonths,
      supplier: product.supplier.businessName,
      category: product.category.nameEn,
      brand: product.brand?.nameEn ?? null,
      imageUrls: product.images.map((image) => image.secureUrl),
    };
  }

  private getContact(
    user: {
      email?: string | null;
      fullName?: string | null;
      phone?: string | null;
    },
    input: CreateCheckoutDto,
    userId?: string,
  ) {
    const fullName = input.fullName?.trim() || user.fullName?.trim();
    const phone = input.phone?.trim() || user.phone?.trim();
    const email = input.email?.trim() || user.email?.trim() || undefined;
    if (!fullName || !phone) {
      throw new BadRequestException(
        userId
          ? 'Checkout requires a contact name and phone number'
          : 'Guest checkout requires a contact name and phone number',
      );
    }

    return { fullName, phone, email };
  }

  private async findAccessibleCheckout(
    checkoutNumber: string,
    userId: string | undefined,
    guestOrderToken: string | undefined,
  ) {
    const checkout = await this.prisma.checkout.findUnique({
      where: { checkoutNumber },
      include: orderInclude,
    });
    if (!checkout) {
      throw new NotFoundException('Checkout not found');
    }

    if (userId) {
      if (checkout.userId !== userId) {
        throw new NotFoundException('Checkout not found');
      }
      return checkout;
    }

    if (!guestOrderToken) {
      throw new UnauthorizedException('Guest order token is required');
    }
    if (
      !checkout.guestAccessTokenHash ||
      !checkout.guestAccessExpiresAt ||
      checkout.guestAccessExpiresAt <= new Date() ||
      !this.safeEqual(checkout.guestAccessTokenHash, this.hash(guestOrderToken))
    ) {
      throw new UnauthorizedException(
        'Guest order access is invalid or expired',
      );
    }

    return checkout;
  }

  private toCheckoutResponse(
    checkout: Prisma.CheckoutGetPayload<{ include: typeof orderInclude }>,
  ) {
    return {
      success: true,
      message: 'Checkout retrieved',
      data: {
        checkoutNumber: checkout.checkoutNumber,
        status: checkout.status,
        subtotal: checkout.subtotal.toNumber(),
        total: checkout.total.toNumber(),
        currency: checkout.currency,
        paymentMethod: checkout.paymentMethod,
        orders: checkout.orders.map((order) => ({
          orderNumber: order.orderNumber,
          status: order.status,
          subtotal: order.subtotal.toNumber(),
          total: order.total.toNumber(),
          currency: order.currency,
          supplier: order.supplier.businessName,
        })),
        createdAt: checkout.createdAt,
      },
      meta: null,
    };
  }

  private createPublicNumber(prefix: string): string {
    return `${prefix}-${randomBytes(16).toString('hex').toUpperCase()}`;
  }

  private hash(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }

  private normalizePhone(value: string): string {
    return value.replace(/[^\d+]/g, '');
  }

  private safeEqual(left: string, right: string): boolean {
    if (left.length !== right.length) {
      return false;
    }

    return timingSafeEqual(Buffer.from(left), Buffer.from(right));
  }
}
