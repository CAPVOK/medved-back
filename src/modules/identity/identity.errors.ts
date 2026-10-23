import { defineException } from '../../core/errors/index.js';

export class InvalidCredentialsException extends defineException({
  code: 'INVALID_CREDENTIALS',
  status: 401,
  message: 'Неверный email или пароль.',
}) {}
export class PasswordChangeRequiredException extends defineException({
  code: 'PASSWORD_CHANGE_REQUIRED',
  status: 403,
  message: 'Для продолжения смените начальный пароль.',
}) {}
export class PasswordUnchangedException extends defineException({
  code: 'PASSWORD_UNCHANGED',
  status: 400,
  message: 'Новый пароль должен отличаться от текущего.',
}) {}
