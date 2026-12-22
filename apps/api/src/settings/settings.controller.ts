import { Body, Controller, Get, Ip, Put, Req, UseGuards } from '@nestjs/common';
import { SettingsService } from './settings.service.js';
import { UpdatePageSizeDto } from './dto/update-page-size.dto.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { CsrfGuard } from '../auth/csrf.guard.js';
import { AuditLogService } from '../auth/audit-log.service.js';

@Controller()
export class SettingsController {
  constructor(
    private readonly settingsService: SettingsService,
    private readonly auditLogService: AuditLogService,
  ) {}

  /** Semua petugas boleh MEMBACA agar tabel mengikuti pengaturan Admin. */
  @Get('api/settings/data-warga-page-size')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('petugas', 'super_admin')
  async getPageSize() {
    return { pageSize: await this.settingsService.getDataWargaPageSize() };
  }

  /** Hanya Admin yang boleh MENGUBAH; petugas ditolak 403 oleh RolesGuard. */
  @Put('api/admin/settings/data-warga-page-size')
  @UseGuards(JwtAuthGuard, RolesGuard, CsrfGuard)
  @Roles('super_admin')
  async updatePageSize(@Body() dto: UpdatePageSizeDto, @Req() req: any, @Ip() ip: string) {
    const result = await this.settingsService.setDataWargaPageSize(dto.pageSize);
    await this.auditLogService.log({
      actorEmail: req.user?.email ?? 'unknown',
      actorRole: req.user?.role ?? 'unknown',
      action: 'UPDATE_SETTING',
      entity: 'AppSetting',
      detail: `dataWargaPageSize = ${dto.pageSize}`,
      ipAddress: ip ?? null,
    });
    return result;
  }
}
