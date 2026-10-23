import type { SessionIdentity } from '../identity/index.js';
import { Test, TestingModule } from '@nestjs/testing';
import { PatientsController } from './patients.controller.js';
import { PatientsService } from './patients.service.js';
import { FakePatientsRepository } from './persistence/fake-patients.repository.js';
import { PatientsRepository } from './persistence/patients.repository.js';

const identity: SessionIdentity = {
  userId: 'u',
  email: 'synthetic@example.test',
  organizationId: 'o',
  membershipId: 'm',
  role: 'doctor',
  mustChangePassword: false,
};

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
    const patient = await controller.create(
      { displayName: 'Test Patient' },
      identity,
    );

    expect(patient).toMatchObject({ displayName: 'Test Patient' });
    expect(patient.id).toEqual(expect.any(String));
    expect(patient.createdAt).toEqual(expect.any(String));
  });

  it('returns the patients list', async () => {
    const patient = await controller.create(
      { displayName: 'Test Patient' },
      identity,
    );

    await expect(controller.findAll(identity)).resolves.toEqual([patient]);
  });

  it('returns one patient by id', async () => {
    const patient = await controller.create(
      { displayName: 'Test Patient' },
      identity,
    );

    await expect(controller.findOne(identity, patient.id)).resolves.toEqual(
      patient,
    );
  });
});
