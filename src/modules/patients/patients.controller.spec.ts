import { Test, TestingModule } from '@nestjs/testing';
import { PatientsController } from './patients.controller.js';
import { PatientsService } from './patients.service.js';

describe('PatientsController', () => {
  let controller: PatientsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PatientsController],
      providers: [PatientsService],
    }).compile();

    controller = module.get(PatientsController);
  });

  it('returns the patients list placeholder', () => {
    expect(controller.findAll()).toBe('List of patients');
  });

  it('returns the requested patient placeholder', () => {
    expect(controller.findOne('patient-123')).toBe('Patient patient-123');
  });
});
