import { Injectable, Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  // nodemailer dipakai langsung (bukan lewat @nestjs-modules/mailer) karena
  // paket itu me-require @nestjs/common yang ESM dan gagal di runtime Vercel.
  private readonly transporter: Transporter = nodemailer.createTransport({
    host: process.env.MAIL_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.MAIL_PORT || '587'),
    secure: false,
    auth: {
      user: process.env.MAIL_USER || '',
      pass: process.env.MAIL_PASS || '',
    },
  });

  async sendNewRegistrationNotification(resident: {
    nama: string;
    nik: string;
    email?: string;
    telepon?: string;
    alamat?: string;
    registeredAt: Date;
    registeredBy?: string;
  }) {
    const to = process.env.ADMIN_EMAIL || process.env.MAIL_USER || '';
    if (!to) {
      this.logger.warn('ADMIN_EMAIL tidak diisi, email notifikasi tidak dikirim');
      return;
    }

    const subject = `Pendaftaran Warga Baru - ${resident.nama}`;
    const html = `
      <h2>Pendaftaran Warga Baru</h2>
      <p><strong>Nama:</strong> ${resident.nama}</p>
      <p><strong>NIK:</strong> ${resident.nik}</p>
      ${resident.email ? `<p><strong>Email:</strong> ${resident.email}</p>` : ''}
      ${resident.telepon ? `<p><strong>No. HP:</strong> ${resident.telepon}</p>` : ''}
      ${resident.alamat ? `<p><strong>Alamat:</strong> ${resident.alamat}</p>` : ''}
      <p><strong>Tanggal Daftar:</strong> ${resident.registeredAt.toLocaleString('id-ID')}</p>
      ${resident.registeredBy ? `<p><strong>Didaftarkan oleh:</strong> ${resident.registeredBy}</p>` : ''}
    `;

    try {
      await this.transporter.sendMail({
        from: process.env.MAIL_FROM || '"Sistem Pendaftaran" <noreply@example.com>',
        to,
        subject,
        html,
      });
      this.logger.log(`Email notifikasi dikirim ke ${to}`);
    } catch (error) {
      this.logger.error('Gagal mengirim email notifikasi', error);
    }
  }
}
