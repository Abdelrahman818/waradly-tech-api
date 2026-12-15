import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { CurrentUser } from '../auth/current-user.decorator';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard';
import { CloudinaryService } from './cloudinary.service';
import { CreateUploadSignatureDto } from './dto/create-upload-signature.dto';
import { RegisterMediaAssetDto } from './dto/register-media-asset.dto';

@ApiTags('Media')
@ApiBearerAuth()
@UseGuards(FirebaseAuthGuard)
@Controller('media')
export class MediaController {
  constructor(private readonly cloudinaryService: CloudinaryService) {}

  @Post('upload-signatures')
  @ApiOperation({
    summary: 'Create a user-scoped signed Cloudinary upload request',
  })
  createUploadSignature(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateUploadSignatureDto,
  ) {
    return this.cloudinaryService.createUploadSignature(user, input.purpose);
  }

  @Post('assets')
  @ApiOperation({ summary: 'Register a completed signed Cloudinary upload' })
  registerAsset(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: RegisterMediaAssetDto,
  ) {
    return this.cloudinaryService.registerAsset(user, input);
  }

  @Get('assets/:assetId')
  @ApiOperation({ summary: 'Get metadata for an owned media asset' })
  @ApiParam({ name: 'assetId', format: 'uuid' })
  getAsset(
    @CurrentUser() user: AuthenticatedUser,
    @Param('assetId', ParseUUIDPipe) assetId: string,
  ) {
    return this.cloudinaryService.getAsset(user, assetId);
  }

  @Delete('assets/:assetId')
  @ApiOperation({ summary: 'Delete an unused owned media asset' })
  @ApiParam({ name: 'assetId', format: 'uuid' })
  deleteAsset(
    @CurrentUser() user: AuthenticatedUser,
    @Param('assetId', ParseUUIDPipe) assetId: string,
  ) {
    return this.cloudinaryService.deleteAsset(user, assetId);
  }
}
