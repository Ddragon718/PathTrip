import { listHistory, moveHistory } from './history.repository.js';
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
  HistoryEntry,
} from './user.validator.js';

async function verifyPassword(userId: number, currentPassword: string) {
  const user = await userRepository.credentials(userId);
  if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw new AppError(
      400,
      ERROR_CODE.INVALID_CREDENTIALS,
      '현재 비밀번호가 일치하지 않아요.'
    );
  }
  return user;
}

export const userService = {
  async deleteAccount(userId: number, currentPassword: string) {
    const user = await verifyPassword(userId, currentPassword);
    return userRepository.deleteAccount(userId, user.sessionVersion);
  },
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
    const user = await verifyPassword(userId, input.currentPassword);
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
  async history(userId: number, query: HistoryQuery) {
    const size = 20;
    const entries = await listHistory(userId, query, size);
    return { items: entries.slice(0, size), hasMore: entries.length > size };
  },
  async moveHistory(userId: number, entry: HistoryEntry, restore: boolean) {
    const result = await moveHistory(userId, entry, restore);
    if (!result)
      throw new AppError(
        404,
        ERROR_CODE.NOT_FOUND,
        '활동 기록이 없거나 이미 처리됐어요.'
      );
    return result;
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
