import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsString, MaxLength, Matches } from 'class-validator';
import { MediaPurpose } from './create-upload-signature.dto';

export enum MediaResourceType {
  IMAGE = 'image',
  RAW = 'raw',
}

export class RegisterMediaAssetDto {
  @ApiProperty({ enum: MediaPurpose })
  @IsEnum(MediaPurpose)
  purpose!: MediaPurpose;

  @ApiProperty({
    description: 'Cloudinary public ID returned by the completed signed upload',
  })
  @IsString()
  @MaxLength(255)
  @Matches(/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/)
  publicId!: string;

  @ApiProperty({ enum: MediaResourceType })
  @IsEnum(MediaResourceType)
  resourceType!: MediaResourceType;
}
