/**
 * Пути, вырезаемые до записи лога.
 *
 * Baseline запрещает в логах ФИО, диагнозы, medical values, OCR text,
 * содержимое документов, cookies, authorization headers и tokens. Wildcard
 * `*.field` покрывает поле на любом объекте верхнего уровня записи.
 */
export const REDACTED_PATHS = [
  // Credentials и заголовки.
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["set-cookie"]',
  'res.headers["set-cookie"]',
  '*.authorization',
  '*.cookie',
  '*.password',
  '*.passwordHash',
  '*.currentPassword',
  '*.newPassword',
  '*.tokenHash',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
  '*.secret',
  '*.apiKey',

  // Персональные и медицинские данные.
  '*.displayName',
  '*.firstName',
  '*.lastName',
  '*.middleName',
  '*.fullName',
  '*.patientName',
  '*.birthDate',
  '*.snils',
  '*.email',
  '*.phone',
  '*.diagnosis',
  '*.diagnoses',
  '*.observations',
  '*.labValues',
  '*.ocrText',
  '*.documentContent',
];

export const REDACTION_CENSOR = '[REDACTED]';
