import { HttpStatus } from '@nestjs/common';
import { defineException } from '../../core/errors/index.js';

/* Ошибки домена пациентов. */

export class PatientNotFoundException extends defineException({
  code: 'PATIENT_NOT_FOUND',
  status: HttpStatus.NOT_FOUND,
  message: 'Пациент не найден.',
}) {}
