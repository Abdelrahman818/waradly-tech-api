import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Check API liveness' })
  getHealth() {
    return {
      success: true,
      message: 'API is healthy',
      data: { status: 'ok' },
      meta: null,
    };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Check database readiness' })
  async getReadiness() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch (error) {
      throw new ServiceUnavailableException('Database is not ready', {
        cause: error,
      });
    }

    return {
      success: true,
      message: 'API and database are ready',
      data: { status: 'ready' },
      meta: null,
    };
  }
}
