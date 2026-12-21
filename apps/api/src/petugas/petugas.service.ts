import { Injectable, UnauthorizedException, BadRequestException, ServiceUnavailableException, HttpException, HttpStatus } from '@nestjs/common';
import { OAuth2Client } from 'google-auth-library';
import { PrismaService } from '../prisma.service.js';
import { AuthJwtService, SessionMeta } from '../auth/jwt.service.js';
import { AuditLogService } from '../auth/audit-log.service.js';
import { PetugasLoginDto } from './dto/petugas-login.dto.js';
import { ChangePetugasPasswordDto } from './dto/change-password.dto.js';
import { GoogleLoginDto } from './dto/google-login.dto.js';

const MAX_FAILED_LOGINS = 5;
// Slot #1 khusus Admin, jadi maksimal 2 petugas bersamaan (Slot #2 & #3).
const MAX_PETUGAS_SLOTS = 2;

@Injectable()
export class PetugasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authJwtService: AuthJwtService,
    private readonly auditLogService: AuditLogService,
  ) {}

  /**
   * Maksimal 2 petugas berbeda aktif bersamaan (Slot #2 & #3; Slot #1 untuk Admin).
   * Petugas yang sudah punya sesi aktif boleh login lagi (reuse slot).
   */
  private async assertSlotAvailable(petugasId: number): Promise<void> {
    const now = new Date();
    const activeWhere = { petugasId: { not: null }, revokedAt: null, expiresAt: { gt: now } };
    const mine = await this.prisma.session.count({ where: { ...activeWhere, petugasId } });
    if (mine > 0) return;
    const distinct = await this.prisma.session.findMany({
      where: activeWhere,
      select: { petugasId: true },
      distinct: ['petugasId'],
    });
    if (distinct.length >= MAX_PETUGAS_SLOTS) {
      throw new HttpException(
        'Slot login petugas penuh (maksimal 2 petugas aktif). Tunggu petugas lain logout.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  async login(dto: PetugasLoginDto, meta: SessionMeta) {
    const email = dto.email.trim().toLowerCase();

    let actor;
    try {
      actor = await this.authJwtService.verifyPetugasPassword(email, dto.password);
    } catch (error) {
      // Kalau error-nya sudah "terkunci", jangan diubah jadi "sisa percobaan".
      const isLocked = error instanceof UnauthorizedException && /terkunci/i.test(error.message);

      const failed = await this.authJwtService.registerFailedAttemptPetugas(email, meta.ipAddress);

      await this.auditLogService.log({
        actorEmail: email,
        actorRole: 'unknown',
        action: 'LOGIN_FAILED',
        entity: 'Petugas',
        detail: error instanceof UnauthorizedException ? error.message : 'Percobaan login gagal',
        ipAddress: meta.ipAddress ?? null,
        outcome: 'FAILURE',
      });

      if (isLocked) throw error;

      if (failed < MAX_FAILED_LOGINS) {
        throw new UnauthorizedException(
          `Email atau kata sandi salah. Percobaan tersisa sebelum akun dikunci: ${MAX_FAILED_LOGINS - failed}`,
        );
      }
      throw new UnauthorizedException(
        'Terlalu banyak percobaan gagal. Akun dikunci sementara, coba lagi dalam 15 menit.',
      );
    }

    await this.assertSlotAvailable(actor.id);
    await this.authJwtService.resetFailedAttemptsPetugas(actor.id);
    const tokens = await this.authJwtService.issueTokens(actor, meta);

    await this.auditLogService.log({
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'LOGIN',
      entity: 'Petugas',
      entityId: actor.id,
      detail: `Petugas ${actor.nama} login berhasil`,
      ipAddress: meta.ipAddress ?? null,
    });

    return {
      success: true,
      message: 'Login berhasil',
      petugas: {
        id: actor.id,
        nama: actor.nama,
        email: actor.email,
        role: actor.role,
        mustChangePassword: actor.mustChangeSecret,
      },
      ...tokens,
    };
  }

  /**
   * Login dengan Google (Google Identity Services).
   * Hanya akun petugas yang email-nya SUDAH terdaftar yang bisa masuk —
   * login Google tidak membuat akun baru.
   */
  async loginWithGoogle(dto: GoogleLoginDto, meta: SessionMeta) {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      throw new ServiceUnavailableException('Login Google belum dikonfigurasi (GOOGLE_CLIENT_ID kosong).');
    }

    let email: string | undefined;
    let emailVerified = false;
    try {
      const ticket = await new OAuth2Client(clientId).verifyIdToken({
        idToken: dto.credential,
        audience: clientId,
      });
      const payload = ticket.getPayload();
      email = payload?.email?.trim().toLowerCase();
      emailVerified = payload?.email_verified === true;
    } catch {
      throw new UnauthorizedException('Token Google tidak valid atau kedaluwarsa.');
    }

    if (!email || !emailVerified) {
      throw new UnauthorizedException('Email Google tidak terverifikasi.');
    }

    const petugas = await this.prisma.petugas.findUnique({ where: { email } });
    if (!petugas || !petugas.isActive) {
      throw new UnauthorizedException(
        'Akun petugas dengan email Google ini belum terdaftar. Hubungi administrator desa.',
      );
    }

    await this.assertSlotAvailable(petugas.id);
    await this.authJwtService.resetFailedAttemptsPetugas(petugas.id);
    const actor = {
      id: petugas.id,
      nama: petugas.nama,
      email: petugas.email,
      role: petugas.role,
      actorType: 'petugas' as const,
      mustChangeSecret: petugas.mustChangePin,
    };
    const tokens = await this.authJwtService.issueTokens(actor, meta);

    await this.auditLogService.log({
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'LOGIN_GOOGLE',
      entity: 'Petugas',
      entityId: actor.id,
      detail: `Petugas ${actor.nama} login berhasil via Google`,
      ipAddress: meta.ipAddress ?? null,
    });

    return {
      success: true,
      message: 'Login berhasil',
      petugas: {
        id: actor.id,
        nama: actor.nama,
        email: actor.email,
        role: actor.role,
        mustChangePassword: actor.mustChangeSecret,
      },
      ...tokens,
    };
  }

  async refresh(refreshToken: string, meta: SessionMeta) {
    const { actor, ...tokens } = await this.authJwtService.rotateTokens(refreshToken, meta);
    return {
      success: true,
      petugas: {
        id: actor.id,
        nama: actor.nama,
        email: actor.email,
        role: actor.role,
        mustChangePassword: actor.mustChangeSecret,
      },
      ...tokens,
    };
  }

  async logout(sid: string | undefined, meta: SessionMeta) {
    if (sid) {
      await this.authJwtService.revokeSession(sid);
      await this.auditLogService.log({
        actorEmail: meta.actorEmail ?? 'unknown',
        actorRole: meta.actorRole ?? 'unknown',
        action: 'LOGOUT',
        entity: 'Petugas',
        entityId: meta.actorId ?? null,
        ipAddress: meta.ipAddress ?? null,
      });
    }
    return { success: true, message: 'Logout berhasil' };
  }

  /**
   * Ganti kata sandi. Setelah berhasil:
   * - Kata sandi lama tidak berlaku lagi
   * - SEMUA sesi dicabut (termasuk sesi ini), jadi pemilik akun wajib login ulang
   */
  async changePassword(petugasId: number, dto: ChangePetugasPasswordDto, meta: SessionMeta) {
    if (dto.newPassword !== dto.newPasswordConfirm) {
      throw new BadRequestException('Konfirmasi kata sandi tidak cocok');
    }
    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException('Kata sandi baru harus berbeda dari yang lama');
    }

    const petugas = await this.prisma.petugas.findUnique({ where: { id: petugasId } });
    if (!petugas) {
      throw new UnauthorizedException('Petugas tidak ditemukan');
    }
    if (!this.authJwtService.verifySecret(dto.currentPassword, petugas.pinHash)) {
      await this.auditLogService.log({
        actorEmail: petugas.email,
        actorRole: petugas.role,
        action: 'CHANGE_PASSWORD_FAILED',
        entity: 'Petugas',
        entityId: petugas.id,
        detail: 'Percobaan ganti kata sandi dengan sandi lama yang salah',
        ipAddress: meta.ipAddress ?? null,
        outcome: 'FAILURE',
      });
      throw new UnauthorizedException('Kata sandi lama salah');
    }

    await this.prisma.petugas.update({
      where: { id: petugasId },
      data: {
        pinHash: this.authJwtService.hashSecret(dto.newPassword),
        mustChangePin: false,
        failedLogins: 0,
        lockedUntil: null,
      },
    });

    await this.authJwtService.revokeAllPetugasSessions(petugasId);

    await this.auditLogService.log({
      actorEmail: petugas.email,
      actorRole: petugas.role,
      action: 'CHANGE_PASSWORD',
      entity: 'Petugas',
      entityId: petugas.id,
      detail: 'Kata sandi berhasil diganti, semua sesi dicabut',
      ipAddress: meta.ipAddress ?? null,
    });

    return {
      success: true,
      message: 'Kata sandi berhasil diganti. Silakan login kembali dengan sandi baru.',
      mustRelogin: true,
    };
  }

  async getProfile(petugasId: number) {
    const petugas = await this.prisma.petugas.findUnique({
      where: { id: petugasId },
      select: {
        id: true,
        nama: true,
        email: true,
        role: true,
        isActive: true,
        mustChangePin: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });

    if (!petugas) {
      throw new UnauthorizedException('Petugas tidak ditemukan');
    }

    return petugas;
  }
}
