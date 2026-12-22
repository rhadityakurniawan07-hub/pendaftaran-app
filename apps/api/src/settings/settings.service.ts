import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service.js';

export const DATA_WARGA_PAGE_SIZE_KEY = 'dataWargaPageSize';
export const DEFAULT_DATA_WARGA_PAGE_SIZE = 200;

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Jumlah baris Data Warga per halaman; default 200 bila belum pernah diatur Admin. */
  async getDataWargaPageSize(): Promise<number> {
    const row = await this.prisma.appSetting.findUnique({
      where: { key: DATA_WARGA_PAGE_SIZE_KEY },
    });
    const n = Number(row?.value);
    return Number.isInteger(n) && n > 0 ? n : DEFAULT_DATA_WARGA_PAGE_SIZE;
  }

  async setDataWargaPageSize(pageSize: number): Promise<{ pageSize: number }> {
    const row = await this.prisma.appSetting.upsert({
      where: { key: DATA_WARGA_PAGE_SIZE_KEY },
      update: { value: String(pageSize) },
      create: { key: DATA_WARGA_PAGE_SIZE_KEY, value: String(pageSize) },
    });
    return { pageSize: Number(row.value) };
  }
}
