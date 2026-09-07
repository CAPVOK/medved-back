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

  it('creates a patient', () => {
    const patient = controller.create({ displayName: 'Test Patient' });

    expect(patient).toMatchObject({ displayName: 'Test Patient' });
    expect(patient.id).toEqual(expect.any(String));
    expect(patient.createdAt).toEqual(expect.any(String));
  });

  it('returns the patients list', () => {
    const patient = controller.create({ displayName: 'Test Patient' });

    expect(controller.findAll()).toEqual([patient]);
  });

  it('returns one patient by id', () => {
    const patient = controller.create({ displayName: 'Test Patient' });

    expect(controller.findOne(patient.id)).toEqual(patient);
  });
});
