import { Injectable } from '@nestjs/common';

@Injectable()
export class PatientsService {
  findAll(): string {
    return 'List of patients';
  }

  findOne(patientId: string): string {
    return `Patient ${patientId}`;
  }
}
