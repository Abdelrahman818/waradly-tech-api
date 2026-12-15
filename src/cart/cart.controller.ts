import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import {
  AddCartItemDto,
  MergeCartDto,
  UpdateCartItemDto,
} from './dto/cart-item.dto';
import { CartService } from './cart.service';

@ApiTags('Cart')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('cart')
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Post()
  @ApiOperation({ summary: 'Create or resolve the current cart' })
  createOrGet(@Req() request: AuthenticatedRequest) {
    return this.cartService.createOrGetCart(request.user?.id);
  }

  @Get()
  @ApiOperation({ summary: 'Get the current cart' })
  getCart(@Req() request: AuthenticatedRequest) {
    return this.cartService.getCart(request.user?.id);
  }

  @Post('items')
  @ApiOperation({ summary: 'Add a product quantity to the cart' })
  addItem(@Req() request: AuthenticatedRequest, @Body() input: AddCartItemDto) {
    return this.cartService.addItem(request.user?.id, undefined, input);
  }

  @Patch('items/:itemId')
  @ApiOperation({ summary: 'Set a cart item quantity' })
  updateItem(
    @Req() request: AuthenticatedRequest,
    @Body() input: UpdateCartItemDto,
    @Param('itemId') itemId: string,
  ) {
    return this.cartService.updateItem(
      request.user?.id,
      undefined,
      itemId,
      input,
    );
  }

  @Delete('items/:itemId')
  @ApiOperation({ summary: 'Remove an item from the cart' })
  removeItem(
    @Req() request: AuthenticatedRequest,
    @Param('itemId') itemId: string,
  ) {
    return this.cartService.removeItem(request.user?.id, undefined, itemId);
  }

  @Delete('items')
  @ApiOperation({ summary: 'Clear the current cart' })
  clearCart(@Req() request: AuthenticatedRequest) {
    return this.cartService.clearCart(request.user?.id);
  }

  @Post('merge')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Merge an owned guest cart into the user cart' })
  mergeCart(@Req() request: AuthenticatedRequest, @Body() input: MergeCartDto) {
    return this.cartService.mergeGuestCart(
      request.user?.id,
      input.guestCartToken,
    );
  }
}
