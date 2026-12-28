import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcrypt';
import { env } from '../../config/env.js';
import { ERROR_CODE } from '../../constants/error-code.js';
import { AppError } from '../../utils/AppError.js';
import type { FindIdInput, ResetPasswordInput } from './auth.validator.js';
import { recoveryMail } from './recovery.mail.js';
import { recoveryRepository } from './recovery.repository.js';

const digest = (email: string, code: string) =>
  createHmac('sha256', env.ACCESS_SECRET)
    .update('pathtrip:password-reset\0' + email + '\0' + code)
    .digest('hex');

const invalidCode = () =>
  new AppError(
    400,
    ERROR_CODE.INVALID_RESET_CODE,
    '인증번호가 틀렸거나 만료됐어요. 5회 오류 시 새 번호를 요청해 주세요.'
  );

export const recoveryService = {
  async remind(input: FindIdInput) {
    const recipient = await recoveryRepository.reminderRecipient(input);
    if (recipient)
      await recoveryMail.send(
        recipient,
        '[PathTrip] 아이디 안내',
        '가입한 이메일 아이디는 ' + recipient + ' 입니다.'
      );
  },

  async request(email: string) {
    const code = String(randomInt(100_000_000)).padStart(8, '0');
    if (await recoveryRepository.issue(email, digest(email, code))) {
      await recoveryMail.send(
        email,
        '[PathTrip] 비밀번호 재설정',
        '인증번호 ' +
          code +
          '\n10분 안에 앱이나 웹에서 새 비밀번호를 설정해 주세요.'
      );
    }
  },

  async reset({ email, code, password }: ResetPasswordInput) {
    const challenge = await recoveryRepository.activeChallenge(email);
    if (!challenge?.resetDigest) throw invalidCode();
    const { id, resetDigest } = challenge;
    if (
      !timingSafeEqual(
        Buffer.from(digest(email, code)),
        Buffer.from(resetDigest)
      )
    ) {
      await recoveryRepository.recordFailure(id, resetDigest);
      throw invalidCode();
    }
    const passwordHash = await bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS);
    if (!(await recoveryRepository.consume(id, resetDigest, passwordHash)))
      throw invalidCode();
  },
};
