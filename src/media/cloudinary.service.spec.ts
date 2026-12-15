jest.mock('cloudinary', () => ({
  v2: {
    api: {
      resource: jest.fn(),
    },
    uploader: {
      destroy: jest.fn(),
    },
    config: jest.fn(),
    utils: {
      api_sign_request: jest.fn().mockReturnValue('signed-value'),
      private_download_url: jest
        .fn()
        .mockReturnValue('signed-private-download-url'),
    },
  },
}));

import { ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { PrismaService } from '../prisma/prisma.service';
import { CloudinaryService } from './cloudinary.service';
import { MediaPurpose } from './dto/create-upload-signature.dto';
import { MediaResourceType } from './dto/register-media-asset.dto';

describe('CloudinaryService', () => {
  const user = { id: 'user-id' } as AuthenticatedUser;
  const config = {
    get: jest.fn((key: string) => {
      const values: Record<string, string> = {
        CLOUDINARY_CLOUD_NAME: 'cloud',
        CLOUDINARY_API_KEY: 'api-key',
        CLOUDINARY_API_SECRET: 'api-secret',
      };
      return values[key];
    }),
  } as unknown as ConfigService;
  const prisma = {
    mediaAsset: {
      create: jest.fn(),
      findFirst: jest.fn(),
      delete: jest.fn(),
    },
  } as unknown as PrismaService;

  it('creates a private signed upload for verification documents', () => {
    const service = new CloudinaryService(config, prisma);

    const result = service.createUploadSignature(
      user,
      MediaPurpose.VERIFICATION_DOCUMENT,
    );

    expect(result.data).toMatchObject({
      cloudName: 'cloud',
      apiKey: 'api-key',
      folder: 'waradly/verification_document/user-id',
      type: 'authenticated',
      signature: 'signed-value',
    });
    expect(result.data).not.toHaveProperty('apiSecret');
    expect(cloudinary.utils.api_sign_request).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'authenticated' }),
      'api-secret',
    );
  });

  it('creates private authenticated uploads for payment proofs', () => {
    const service = new CloudinaryService(config, prisma);

    const result = service.createUploadSignature(
      user,
      MediaPurpose.PAYMENT_PROOF,
    );

    expect(result.data).toMatchObject({
      folder: 'waradly/payment_proof/user-id',
      type: 'authenticated',
      allowed_formats: 'jpg,jpeg,png,pdf',
    });
  });

  it('creates private authenticated uploads for support attachments', () => {
    const service = new CloudinaryService(config, prisma);

    const result = service.createUploadSignature(
      user,
      MediaPurpose.SUPPORT_ATTACHMENT,
    );

    expect(result.data).toMatchObject({
      folder: 'waradly/support_attachment/user-id',
      type: 'authenticated',
      allowed_formats: 'jpg,jpeg,png,pdf',
    });
  });

  it('creates a short-lived URL for an authenticated private document', () => {
    const service = new CloudinaryService(config, prisma);

    expect(
      service.createPrivateDownloadUrl({
        publicId: 'private/document-id',
        format: 'pdf',
        resourceType: 'raw',
        deliveryType: 'authenticated',
      }),
    ).toBe('signed-private-download-url');
    const privateDownload = jest.mocked(cloudinary.utils.private_download_url);
    expect(privateDownload).toHaveBeenCalled();
    const options = privateDownload.mock.calls[0][2];
    expect(options).toMatchObject({
      resource_type: 'raw',
      type: 'authenticated',
      attachment: true,
    });
    expect(options.expires_at).toBeGreaterThan(Math.floor(Date.now() / 1000));
  });

  it('fails explicitly when Cloudinary credentials are incomplete', () => {
    const config = {
      get: jest.fn((key: string) =>
        key === 'CLOUDINARY_CLOUD_NAME' ? 'cloud' : undefined,
      ),
    } as unknown as ConfigService;
    const service = new CloudinaryService(config, prisma);

    expect(() =>
      service.createUploadSignature(user, MediaPurpose.PRODUCT_IMAGE),
    ).toThrow(ServiceUnavailableException);
  });

  it('rejects assets outside the user and purpose upload folder', async () => {
    const service = new CloudinaryService(config, prisma);

    await expect(
      service.registerAsset(user, {
        purpose: MediaPurpose.PRODUCT_IMAGE,
        resourceType: MediaResourceType.IMAGE,
        publicId:
          'waradly/product_image/another-user/12345678-1234-1234-1234-123456789012',
      }),
    ).rejects.toThrow('does not belong to this user and purpose');
    expect(cloudinary.api.resource).not.toHaveBeenCalled();
  });

  it('prevents deleting a document attached to supplier verification', async () => {
    const deleteAsset = jest.fn();
    const prisma = {
      mediaAsset: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'asset-id',
          productImage: null,
          servicePaymentRequest: null,
          supplierVerification: { id: 'verification-id' },
        }),
        delete: deleteAsset,
      },
    } as unknown as PrismaService;
    const service = new CloudinaryService(config, prisma);

    await expect(service.deleteAsset(user, 'asset-id')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(deleteAsset).not.toHaveBeenCalled();
  });

  it('prevents deleting an asset attached to a support ticket', async () => {
    const deleteAsset = jest.fn();
    const prisma = {
      mediaAsset: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'asset-id',
          productImage: null,
          servicePaymentRequest: null,
          supplierVerification: null,
          supportTicketAttachment: { id: 'attachment-id' },
        }),
        delete: deleteAsset,
      },
    } as unknown as PrismaService;
    const service = new CloudinaryService(config, prisma);

    await expect(service.deleteAsset(user, 'asset-id')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(deleteAsset).not.toHaveBeenCalled();
  });
});
