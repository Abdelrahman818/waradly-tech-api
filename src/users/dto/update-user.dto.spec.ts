import { validate } from 'class-validator';
import { UpdateUserDto } from './update-user.dto';

describe('UpdateUserDto contact phone', () => {
  it('accepts a normalized Egyptian mobile number', async () => {
    const input = Object.assign(new UpdateUserDto(), {
      phone: '+201100245154',
    });

    await expect(validate(input)).resolves.toHaveLength(0);
  });

  it('rejects local, malformed, or cleared phone values', async () => {
    for (const phone of ['01100245154', '+20110024515', null]) {
      const input = Object.assign(new UpdateUserDto(), { phone });
      await expect(validate(input)).resolves.toEqual(
        expect.arrayContaining([
          expect.objectContaining({ property: 'phone' }),
        ]),
      );
    }

    await expect(validate(new UpdateUserDto())).resolves.toHaveLength(0);
  });
});
