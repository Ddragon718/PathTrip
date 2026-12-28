import { preparePhoto } from './profile-photo.js';
import { checkNicknameConflict } from '../users/nickname.js';
import { ERROR_CODE } from '../../constants/error-code.js';
import { AppError } from '../../utils/AppError.js';
import { userRepository } from './user.repository.js';
import bcrypt from 'bcrypt';
import { env } from '../../config/env.js';
import { authRepository } from '../auth/auth.repository.js';
import type {
  ProfileInput,
  ChangePasswordInput,
  HistoryQuery,
} from './user.validator.js';

export const userService = {
  async updateProfile(userId: number, input: ProfileInput) {
    const current = await userService.getMe(userId);
    // Older clients omit the photo. Keep it when renaming, clear it when choosing an icon.
    const photo = input.avatar ? null : input.profilePhoto;
    const changed = photo !== undefined && photo !== current.profilePhoto;
    if (
      current.nickname === input.nickname &&
      current.avatar === input.avatar &&
      !changed
    )
      return current;
    const profilePhoto =
      changed && photo !== null ? await preparePhoto(photo) : photo;
    try {
      return await userRepository.updateProfile(userId, {
        ...input,
        profilePhoto,
      });
    } catch (error) {
      checkNicknameConflict(error);
      throw error;
    }
  },
  async changePassword(userId: number, input: ChangePasswordInput) {
    const user = await userRepository.credentials(userId);
    if (
      !user ||
      !(await bcrypt.compare(input.currentPassword, user.passwordHash))
    ) {
      throw new AppError(
        400,
        ERROR_CODE.INVALID_CREDENTIALS,
        '현재 비밀번호가 일치하지 않아요.'
      );
    }
    const hash = await bcrypt.hash(input.password, env.BCRYPT_SALT_ROUNDS);
    const updated = await authRepository.replacePassword(
      userId,
      { sessionVersion: user.sessionVersion },
      hash,
      'PASSWORD_CHANGED'
    );
    if (!updated)
      throw new AppError(401, ERROR_CODE.UNAUTHORIZED, '다시 로그인해 주세요.');
    return { changed: true };
  },
  async history(userId: number, { kind, page }: HistoryQuery) {
    const size = 20;
    const entries = await (
      kind === 'account'
        ? userRepository.accountHistory
        : userRepository.travelHistory
    )(userId, (page - 1) * size, size + 1);
    return { items: entries.slice(0, size), hasMore: entries.length > size };
  },
  async getMe(userId: number) {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new AppError(
        404,
        ERROR_CODE.USER_NOT_FOUND,
        '사용자를 찾을 수 없습니다.'
      );
    }
    return user;
  },
};
