import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { CurrentUser } from '../auth/current-user.decorator';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { CustomersService } from './customers.service';
import { UpdateCustomerProfileDto } from './dto/update-customer-profile.dto';

@ApiTags('Customers')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('customers')
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get the current customer profile' })
  getProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.customersService.getProfile(user);
  }

  @Patch('me')
  @ApiOperation({ summary: 'Update the current customer profile' })
  updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: UpdateCustomerProfileDto,
  ) {
    return this.customersService.updateProfile(user, input);
  }
}
