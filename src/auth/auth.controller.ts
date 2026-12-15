import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from './current-user.decorator';
import type { AuthenticatedUser } from './authenticated-user';
import { FirebaseAuthGuard } from './firebase-auth.guard';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('Authentication')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('auth')
export class AuthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get the current authenticated application user' })
  async getCurrentUser(@CurrentUser() user: AuthenticatedUser) {
    const [supplier, adminRole] = await Promise.all([
      this.prisma.supplier.findFirst({
        where: { ownerUserId: user.id },
        select: { id: true },
      }),
      this.prisma.adminUserRole.findFirst({
        where: { userId: user.id },
        select: { roleId: true },
      }),
    ]);
    const accountRole =
      user.isSuperAdmin || adminRole
        ? 'admin'
        : supplier
          ? 'supplier'
          : 'customer';

    return {
      success: true,
      message: 'User retrieved',
      data: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        fullName: user.fullName,
        preferredLanguage: user.preferredLanguage,
        isSuperAdmin: user.isSuperAdmin,
        accountRole,
      },
      meta: null,
    };
  }
}
