import { randomUUID } from 'node:crypto';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import nodemailer from 'nodemailer';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { ERROR_CODE } from '../../constants/error-code.js';
import { AppError } from '../../utils/AppError.js';

export function recoveryDelivery(config = env) {
  if (
    config.RECOVERY_DELIVERY === 'local' &&
    config.NODE_ENV === 'development'
  ) {
    const db = new URL(config.DATABASE_URL);
    if (
      ['localhost', '127.0.0.1', '[::1]'].includes(db.hostname) &&
      !db.searchParams.has('host')
    )
      return 'local';
  }
  if (
    config.RECOVERY_DELIVERY === 'smtp' &&
    config.SMTP_HOST &&
    config.SMTP_USER &&
    config.SMTP_PASSWORD &&
    z.email().safeParse(config.SMTP_FROM).success &&
    config.ACCESS_SECRET !== 'development-access-secret-change-me'
  )
    return 'email';
  throw new AppError(
    503,
    ERROR_CODE.RECOVERY_UNAVAILABLE,
    '계정 찾기 메일 설정을 확인 중이에요. 잠시 후 다시 시도해 주세요.'
  );
}

export const recoveryMail = {
  async send(to: string, subject: string, body: string) {
    const text =
      body +
      '\n\n직접 요청하지 않았다면 이 메일을 무시해 주세요. 인증번호는 누구에게도 알려주지 마세요.';
    if (recoveryDelivery() === 'local') {
      // A developer-only inbox, never served through the API or the web application.
      const dir = join(process.cwd(), 'temp', 'recovery-mail');
      await mkdir(dir, { recursive: true, mode: 0o700 });
      const file = join(dir, randomUUID() + '.tmp');
      await writeFile(
        file,
        [new Date().toISOString(), subject, to, '', text].join('\n'),
        { mode: 0o600, flag: 'wx' }
      );
      await rename(file, join(dir, 'latest.txt'));
      return;
    }
    const transport = nodemailer.createTransport({
      host: env.SMTP_HOST!,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      requireTLS: true,
      auth: { user: env.SMTP_USER!, pass: env.SMTP_PASSWORD! },
      connectionTimeout: 10_000,
      socketTimeout: 15_000,
    });
    await transport.sendMail({ from: env.SMTP_FROM!, to, subject, text });
  },
};
