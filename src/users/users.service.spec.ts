import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { UpdateUserDto } from './dto/update-user.dto';
import { UsersService } from './users.service';

describe('UsersService', () => {
  it('persists the authenticated user contact phone', async () => {
    const user = {
      id: 'user-id',
      phone: null,
    } as AuthenticatedUser;
    const updatedUser = {
      ...user,
      phone: '+201100245154',
    };
    const update = jest.fn().mockResolvedValue(updatedUser);
    const prisma = {
      user: { update },
    } as unknown as PrismaService;
    const service = new UsersService(prisma);
    const input = Object.assign(new UpdateUserDto(), {
      phone: '+201100245154',
    });

    const response = await service.updateCurrentUser(user, input);

    expect(update).toHaveBeenCalledWith({
      where: { id: 'user-id' },
      data: { phone: '+201100245154' },
    });
    expect(response.data.phone).toBe('+201100245154');
  });
});
