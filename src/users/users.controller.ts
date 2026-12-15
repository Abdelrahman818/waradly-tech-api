import { Body, Controller, Delete, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { CurrentUser } from '../auth/current-user.decorator';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { UpdateUserDto } from './dto/update-user.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Patch('me')
  @ApiOperation({ summary: 'Update the current user profile' })
  updateCurrentUser(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: UpdateUserDto,
  ) {
    return this.usersService.updateCurrentUser(user, input);
  }

  @Delete('me')
  @ApiOperation({ summary: 'Close and anonymize the current user account' })
  closeCurrentUser(@CurrentUser() user: AuthenticatedUser) {
    return this.usersService.closeCurrentUser(user);
  }
}
