import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';

export enum MediaPurpose {
  PRODUCT_IMAGE = 'product_image',
  PROFILE_IMAGE = 'profile_image',
  VERIFICATION_DOCUMENT = 'verification_document',
  PAYMENT_PROOF = 'payment_proof',
  SUPPORT_ATTACHMENT = 'support_attachment',
  DISPUTE_EVIDENCE = 'dispute_evidence',
  REPORT_EVIDENCE = 'report_evidence',
}

export class CreateUploadSignatureDto {
  @ApiProperty({ enum: MediaPurpose })
  @IsEnum(MediaPurpose)
  purpose!: MediaPurpose;
}
