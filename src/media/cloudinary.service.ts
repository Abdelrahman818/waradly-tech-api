import {
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { PrismaService } from '../prisma/prisma.service';
import { MediaPurpose } from './dto/create-upload-signature.dto';
import {
  MediaResourceType,
  RegisterMediaAssetDto,
} from './dto/register-media-asset.dto';

interface CloudinaryAssetResource {
  publicId: string;
  resourceType: string;
  deliveryType: string;
  secureUrl?: string;
  format: string;
  bytes: number;
}

function parseCloudinaryAssetResource(
  value: unknown,
): CloudinaryAssetResource | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const resource = value as Record<string, unknown>;
  if (
    typeof resource.public_id !== 'string' ||
    typeof resource.resource_type !== 'string' ||
    typeof resource.type !== 'string' ||
    typeof resource.format !== 'string' ||
    typeof resource.bytes !== 'number' ||
    (resource.secure_url !== undefined &&
      typeof resource.secure_url !== 'string')
  ) {
    return null;
  }

  return {
    publicId: resource.public_id,
    resourceType: resource.resource_type,
    deliveryType: resource.type,
    ...(typeof resource.secure_url === 'string'
      ? { secureUrl: resource.secure_url }
      : {}),
    format: resource.format,
    bytes: resource.bytes,
  };
}

function parseCloudinaryDestroyResult(value: unknown): string | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const result = (value as Record<string, unknown>).result;
  return typeof result === 'string' ? result : null;
}

@Injectable()
export class CloudinaryService {
  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  createUploadSignature(user: AuthenticatedUser, purpose: MediaPurpose) {
    const cloudName = this.config.get<string>('CLOUDINARY_CLOUD_NAME');
    const apiKey = this.config.get<string>('CLOUDINARY_API_KEY');
    const apiSecret = this.config.get<string>('CLOUDINARY_API_SECRET');
    if (!cloudName || !apiKey || !apiSecret) {
      throw new ServiceUnavailableException(
        'Cloudinary uploads are not configured',
      );
    }
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
    });

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = `waradly/${purpose}/${user.id}`;
    const publicId = randomUUID();
    const type = this.isPrivatePurpose(purpose) ? 'authenticated' : 'upload';
    const allowedFormats = this.isPrivatePurpose(purpose)
      ? 'jpg,jpeg,png,pdf'
      : 'jpg,jpeg,png,webp';
    const paramsToSign = {
      allowed_formats: allowedFormats,
      folder,
      public_id: publicId,
      timestamp,
      type,
    };

    return {
      success: true,
      message: 'Upload signature created',
      data: {
        cloudName,
        apiKey,
        uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`,
        resourceType: 'auto',
        ...paramsToSign,
        signature: cloudinary.utils.api_sign_request(paramsToSign, apiSecret),
      },
      meta: null,
    };
  }

  async registerAsset(user: AuthenticatedUser, input: RegisterMediaAssetDto) {
    const privateAsset = this.isPrivatePurpose(input.purpose);
    const expectedResourceType = privateAsset
      ? input.resourceType
      : MediaResourceType.IMAGE;
    if (input.resourceType !== expectedResourceType) {
      throw new ConflictException(
        'The resource type is not allowed for this upload purpose',
      );
    }

    const folder = `waradly/${input.purpose}/${user.id}/`;
    const publicIdLeaf = input.publicId.slice(folder.length);
    if (
      !input.publicId.startsWith(folder) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        publicIdLeaf,
      )
    ) {
      throw new ConflictException(
        'The uploaded asset does not belong to this user and purpose',
      );
    }

    const cloudName = this.config.get<string>('CLOUDINARY_CLOUD_NAME');
    const apiKey = this.config.get<string>('CLOUDINARY_API_KEY');
    const apiSecret = this.config.get<string>('CLOUDINARY_API_SECRET');
    if (!cloudName || !apiKey || !apiSecret) {
      throw new ServiceUnavailableException(
        'Cloudinary uploads are not configured',
      );
    }
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
    });

    const deliveryType = privateAsset ? 'authenticated' : 'upload';
    const resourceResult: unknown = await cloudinary.api.resource(
      input.publicId,
      {
        resource_type: input.resourceType,
        type: deliveryType,
      },
    );
    const resource = parseCloudinaryAssetResource(resourceResult);
    if (
      !resource ||
      resource.publicId !== input.publicId ||
      resource.resourceType !== String(input.resourceType) ||
      resource.deliveryType !== deliveryType ||
      !Number.isSafeInteger(resource.bytes) ||
      resource.bytes <= 0 ||
      !resource.format
    ) {
      throw new ConflictException('Cloudinary asset metadata is invalid');
    }
    let secureUrl: string | null = null;
    if (!privateAsset) {
      if (
        !resource.secureUrl ||
        !resource.secureUrl.startsWith('https://res.cloudinary.com/')
      ) {
        throw new ConflictException('Cloudinary asset metadata is invalid');
      }
      secureUrl = resource.secureUrl;
    }

    const asset = await this.prisma.mediaAsset.create({
      data: {
        ownerUserId: user.id,
        purpose: input.purpose,
        publicId: resource.publicId,
        resourceType: resource.resourceType,
        deliveryType: resource.deliveryType,
        secureUrl,
        format: resource.format,
        bytes: resource.bytes,
      },
      select: {
        id: true,
        purpose: true,
        resourceType: true,
        format: true,
        bytes: true,
        createdAt: true,
      },
    });

    return {
      success: true,
      message: 'Media asset registered',
      data: asset,
      meta: null,
    };
  }

  async getAsset(user: AuthenticatedUser, assetId: string) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id: assetId, ownerUserId: user.id },
      select: {
        id: true,
        purpose: true,
        resourceType: true,
        format: true,
        bytes: true,
        secureUrl: true,
        createdAt: true,
      },
    });
    if (!asset) {
      throw new NotFoundException('Media asset not found');
    }

    return {
      success: true,
      message: 'Media asset retrieved',
      data: asset,
      meta: null,
    };
  }

  async deleteAsset(user: AuthenticatedUser, assetId: string) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id: assetId, ownerUserId: user.id },
      include: {
        productImage: { select: { id: true } },
        servicePaymentRequest: { select: { id: true } },
        supplierVerification: { select: { id: true } },
        supportTicketAttachment: { select: { id: true } },
        disputeEvidence: { select: { id: true } },
        contentReportEvidence: { select: { id: true } },
      },
    });
    if (!asset) {
      throw new NotFoundException('Media asset not found');
    }
    if (
      asset.productImage ||
      asset.servicePaymentRequest ||
      asset.supplierVerification ||
      asset.supportTicketAttachment ||
      asset.disputeEvidence ||
      asset.contentReportEvidence
    ) {
      throw new ConflictException('Media asset is in use');
    }

    const cloudName = this.config.get<string>('CLOUDINARY_CLOUD_NAME');
    const apiKey = this.config.get<string>('CLOUDINARY_API_KEY');
    const apiSecret = this.config.get<string>('CLOUDINARY_API_SECRET');
    if (!cloudName || !apiKey || !apiSecret) {
      throw new ServiceUnavailableException(
        'Cloudinary uploads are not configured',
      );
    }
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
    });
    const destroyResult: unknown = await cloudinary.uploader.destroy(
      asset.publicId,
      {
        resource_type: asset.resourceType,
        type: asset.deliveryType,
      },
    );
    const result = parseCloudinaryDestroyResult(destroyResult);
    if (result !== 'ok' && result !== 'not found') {
      throw new ServiceUnavailableException(
        'Cloudinary could not delete the media asset',
      );
    }
    await this.prisma.mediaAsset.delete({ where: { id: asset.id } });

    return {
      success: true,
      message: 'Media asset deleted',
      data: { id: asset.id },
      meta: null,
    };
  }

  createPrivateDownloadUrl(asset: {
    publicId: string;
    format: string;
    resourceType: string;
    deliveryType: string;
  }) {
    if (
      asset.deliveryType !== 'authenticated' ||
      (asset.resourceType !== 'image' && asset.resourceType !== 'raw')
    ) {
      throw new ConflictException('Asset is not a private document');
    }

    const cloudName = this.config.get<string>('CLOUDINARY_CLOUD_NAME');
    const apiKey = this.config.get<string>('CLOUDINARY_API_KEY');
    const apiSecret = this.config.get<string>('CLOUDINARY_API_SECRET');
    if (!cloudName || !apiKey || !apiSecret) {
      throw new ServiceUnavailableException(
        'Cloudinary uploads are not configured',
      );
    }
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
    });

    return cloudinary.utils.private_download_url(asset.publicId, asset.format, {
      resource_type: asset.resourceType,
      type: 'authenticated',
      expires_at: Math.floor(Date.now() / 1000) + 300,
      attachment: true,
    });
  }

  private isPrivatePurpose(purpose: MediaPurpose) {
    return (
      purpose === MediaPurpose.VERIFICATION_DOCUMENT ||
      purpose === MediaPurpose.PAYMENT_PROOF ||
      purpose === MediaPurpose.SUPPORT_ATTACHMENT ||
      purpose === MediaPurpose.DISPUTE_EVIDENCE ||
      purpose === MediaPurpose.REPORT_EVIDENCE
    );
  }
}
