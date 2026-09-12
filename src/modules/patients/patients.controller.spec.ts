import { Test, TestingModule } from '@nestjs/testing';
import { PatientsController } from './patients.controller.js';
import { PatientsService } from './patients.service.js';
import { FakePatientsRepository } from './persistence/fake-patients.repository.js';
import { PatientsRepository } from './persistence/patients.repository.js';

describe('PatientsController', () => {
  let controller: PatientsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PatientsController],
      providers: [
        PatientsService,
        { provide: PatientsRepository, useClass: FakePatientsRepository },
      ],
    }).compile();

    controller = module.get(PatientsController);
  });

  it('creates a patient', async () => {
    const patient = await controller.create({ displayName: 'Test Patient' });

    expect(patient).toMatchObject({ displayName: 'Test Patient' });
    expect(patient.id).toEqual(expect.any(String));
    expect(patient.createdAt).toEqual(expect.any(String));
  });

  it('returns the patients list', async () => {
    const patient = await controller.create({ displayName: 'Test Patient' });

    await expect(controller.findAll()).resolves.toEqual([patient]);
  });

  it('returns one patient by id', async () => {
    const patient = await controller.create({ displayName: 'Test Patient' });

    await expect(controller.findOne(patient.id)).resolves.toEqual(patient);
  });
});
