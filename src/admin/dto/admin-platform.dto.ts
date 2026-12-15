import { PartialType } from '@nestjs/swagger';
import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ADMIN_PERMISSION_KEYS } from '../../auth/admin-permissions';

export class CreateAdminRoleDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}

export class UpdateAdminRoleDto extends PartialType(CreateAdminRoleDto) {}

export class ReplaceRolePermissionsDto {
  @IsArray()
  @ArrayUnique()
  @IsIn(ADMIN_PERMISSION_KEYS, { each: true })
  permissionKeys!: string[];
}

export class CreateAdminAccountDto {
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  firebaseUid!: string;
}

export class ReplaceAdminAccountRolesDto {
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  roleIds!: string[];
}
