import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  NotificationCategory,
  Prisma,
  SupportTicketStatus,
} from '@prisma/client';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { PaginationQueryDto } from '../catalog/dto/pagination-query.dto';
import { CloudinaryService } from '../media/cloudinary.service';
import { MediaPurpose } from '../media/dto/create-upload-signature.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  AttachSupportFileDto,
  CreateSupportMessageDto,
  CreateSupportTicketDto,
  SupportTicketQueryDto,
  UpdateSupportTicketStatusDto,
} from './dto/support.dto';

const ticketDetailInclude = {
  owner: { select: { id: true, fullName: true, email: true } },
  messages: {
    orderBy: { createdAt: 'asc' },
    include: { author: { select: { id: true, fullName: true } } },
  },
  attachments: {
    orderBy: { createdAt: 'asc' },
    include: {
      asset: {
        select: {
          id: true,
          publicId: true,
          resourceType: true,
          deliveryType: true,
          format: true,
          bytes: true,
        },
      },
    },
  },
} satisfies Prisma.SupportTicketInclude;

@Injectable()
export class SupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
    private readonly notifications: NotificationsService,
  ) {}

  async listUserTickets(userId: string, query: PaginationQueryDto) {
    const where: Prisma.SupportTicketWhereInput = { ownerUserId: userId };
    const [tickets, total] = await this.prisma.$transaction([
      this.prisma.supportTicket.findMany({
        where,
        include: {
          _count: { select: { messages: true, attachments: true } },
        },
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.supportTicket.count({ where }),
    ]);
    return this.paginated('Support tickets retrieved', tickets, query, total);
  }

  async createTicket(userId: string, input: CreateSupportTicketDto) {
    const ticket = await this.prisma.$transaction(async (transaction) => {
      const created = await transaction.supportTicket.create({
        data: {
          ownerUserId: userId,
          subject: input.subject.trim(),
          category: input.category,
          messages: {
            create: {
              authorUserId: userId,
              body: input.message.trim(),
            },
          },
        },
        include: ticketDetailInclude,
      });
      return created;
    });
    return this.response(
      'Support ticket created',
      this.serializeTicket(ticket),
    );
  }

  async getTicket(user: AuthenticatedUser, ticketId: string) {
    await this.requireTicketAccess(user, ticketId);
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: ticketDetailInclude,
    });
    if (!ticket) {
      throw new NotFoundException('Support ticket not found');
    }
    return this.response(
      'Support ticket retrieved',
      this.serializeTicket(ticket),
    );
  }

  async addMessage(
    user: AuthenticatedUser,
    ticketId: string,
    input: CreateSupportMessageDto,
  ) {
    const { ticket, isSupport } = await this.requireTicketAccess(
      user,
      ticketId,
    );
    if (
      !isSupport &&
      (ticket.status === SupportTicketStatus.RESOLVED ||
        ticket.status === SupportTicketStatus.CLOSED)
    ) {
      throw new ConflictException(
        'The ticket must be reopened before adding another message',
      );
    }

    const message = await this.prisma.$transaction(async (transaction) => {
      const created = await transaction.supportTicketMessage.create({
        data: {
          ticketId,
          authorUserId: user.id,
          body: input.body.trim(),
        },
        include: { author: { select: { id: true, fullName: true } } },
      });
      await transaction.supportTicket.update({
        where: { id: ticketId },
        data: { updatedAt: new Date() },
      });
      if (isSupport && ticket.ownerUserId !== user.id) {
        await this.notifications.createInTransaction(transaction, {
          recipientUserId: ticket.ownerUserId,
          category: NotificationCategory.SUPPORT,
          title: 'Support replied to your ticket',
          body: `A support agent replied to "${ticket.subject}".`,
        });
      }
      return created;
    });
    return this.response('Support ticket message added', message);
  }

  async attachFile(
    user: AuthenticatedUser,
    ticketId: string,
    input: AttachSupportFileDto,
  ) {
    const { ticket, isSupport } = await this.requireTicketAccess(
      user,
      ticketId,
    );
    if (
      !isSupport &&
      (ticket.status === SupportTicketStatus.RESOLVED ||
        ticket.status === SupportTicketStatus.CLOSED)
    ) {
      throw new ConflictException(
        'The ticket must be reopened before adding an attachment',
      );
    }
    const asset = await this.prisma.mediaAsset.findFirst({
      where: {
        id: input.assetId,
        ownerUserId: user.id,
        purpose: MediaPurpose.SUPPORT_ATTACHMENT,
        deliveryType: 'authenticated',
      },
      select: {
        id: true,
        publicId: true,
        resourceType: true,
        deliveryType: true,
        format: true,
        bytes: true,
      },
    });
    if (!asset) {
      throw new NotFoundException('Private support attachment asset not found');
    }

    try {
      const attachment = await this.prisma.$transaction(async (transaction) => {
        const created = await transaction.supportTicketAttachment.create({
          data: {
            ticketId,
            assetId: asset.id,
            uploadedByUserId: user.id,
          },
          include: {
            asset: {
              select: {
                id: true,
                publicId: true,
                resourceType: true,
                deliveryType: true,
                format: true,
                bytes: true,
              },
            },
          },
        });
        await transaction.supportTicket.update({
          where: { id: ticketId },
          data: { updatedAt: new Date() },
        });
        return created;
      });
      return this.response(
        'Support ticket attachment added',
        this.serializeAttachment(attachment),
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'This media asset is already attached to a support ticket',
        );
      }
      throw error;
    }
  }

  async listAdminTickets(query: SupportTicketQueryDto) {
    const where: Prisma.SupportTicketWhereInput = query.status
      ? { status: query.status }
      : {};
    const [tickets, total] = await this.prisma.$transaction([
      this.prisma.supportTicket.findMany({
        where,
        include: {
          owner: { select: { id: true, fullName: true, email: true } },
          _count: { select: { messages: true, attachments: true } },
        },
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.supportTicket.count({ where }),
    ]);
    return this.paginated(
      'Admin support tickets retrieved',
      tickets,
      query,
      total,
    );
  }

  async getAdminTicket(ticketId: string) {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: ticketDetailInclude,
    });
    if (!ticket) {
      throw new NotFoundException('Support ticket not found');
    }
    return this.response(
      'Support ticket retrieved',
      this.serializeTicket(ticket),
    );
  }

  async updateTicketStatus(
    actorUserId: string,
    ticketId: string,
    input: UpdateSupportTicketStatusDto,
  ) {
    const current = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
      select: { id: true, ownerUserId: true, subject: true, status: true },
    });
    if (!current) {
      throw new NotFoundException('Support ticket not found');
    }
    if (current.status === input.status) {
      return this.response('Support ticket status unchanged', {
        id: ticketId,
        status: current.status,
      });
    }
    const updated = await this.prisma.$transaction(async (transaction) => {
      const changed = await transaction.supportTicket.updateMany({
        where: { id: ticketId, status: current.status },
        data: { status: input.status },
      });
      if (changed.count !== 1) {
        throw new ConflictException(
          'Ticket status changed; reload the ticket before retrying',
        );
      }
      const result = await transaction.supportTicket.findUniqueOrThrow({
        where: { id: ticketId },
        select: { id: true, status: true, updatedAt: true },
      });
      await this.notifications.createInTransaction(transaction, {
        recipientUserId: current.ownerUserId,
        category: NotificationCategory.SUPPORT,
        title: 'Support ticket updated',
        body: `The status of "${current.subject}" is now ${input.status}.`,
      });
      return result;
    });
    return this.response('Support ticket status updated', updated);
  }

  async requireSupportPermission(user: AuthenticatedUser) {
    if (user.isSuperAdmin) {
      return;
    }
    const assignments = await this.prisma.adminUserRole.findMany({
      where: { userId: user.id },
      select: {
        role: {
          select: {
            permissions: {
              select: { permission: { select: { key: true } } },
            },
          },
        },
      },
    });
    const allowed = assignments.some((assignment) =>
      assignment.role.permissions.some(
        ({ permission }) => permission.key === 'support.manage',
      ),
    );
    if (!allowed) {
      throw new ForbiddenException('Support permission is required');
    }
  }

  private async requireTicketAccess(user: AuthenticatedUser, ticketId: string) {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
      select: {
        id: true,
        ownerUserId: true,
        subject: true,
        status: true,
      },
    });
    if (!ticket) {
      throw new NotFoundException('Support ticket not found');
    }
    if (ticket.ownerUserId === user.id) {
      return { ticket, isSupport: false };
    }
    await this.requireSupportPermission(user);
    return { ticket, isSupport: true };
  }

  private serializeTicket(
    ticket: Prisma.SupportTicketGetPayload<{
      include: typeof ticketDetailInclude;
    }>,
  ) {
    return {
      id: ticket.id,
      subject: ticket.subject,
      category: ticket.category,
      status: ticket.status,
      owner: ticket.owner,
      messages: ticket.messages.map((message) => ({
        id: message.id,
        body: message.body,
        author: message.author,
        createdAt: message.createdAt,
      })),
      attachments: ticket.attachments.map((attachment) =>
        this.serializeAttachment(attachment),
      ),
      createdAt: ticket.createdAt,
      updatedAt: ticket.updatedAt,
    };
  }

  private serializeAttachment(attachment: {
    id: string;
    asset: {
      id: string;
      publicId: string;
      resourceType: string;
      deliveryType: string;
      format: string;
      bytes: number;
    };
    createdAt?: Date;
  }) {
    return {
      id: attachment.id,
      assetId: attachment.asset.id,
      format: attachment.asset.format,
      bytes: attachment.asset.bytes,
      downloadUrl: this.cloudinary.createPrivateDownloadUrl(attachment.asset),
      ...(attachment.createdAt ? { createdAt: attachment.createdAt } : {}),
    };
  }

  private response<T>(message: string, data: T) {
    return { success: true, message, data, meta: null };
  }

  private paginated<T>(
    message: string,
    data: T[],
    query: Pick<PaginationQueryDto, 'page' | 'pageSize'>,
    total: number,
  ) {
    return {
      success: true,
      message,
      data,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  }
}
