import { Test, TestingModule } from '@nestjs/testing';
import { PatientsService } from './patients.service.js';
import { PatientNotFoundException } from './patients.errors.js';
import { FakePatientsRepository } from './persistence/fake-patients.repository.js';
import { PatientsRepository } from './persistence/patients.repository.js';

const ORG_A = '00000000-0000-4000-8000-0000000000a1';
const ORG_B = '00000000-0000-4000-8000-0000000000b2';

describe('PatientsService', () => {
  let service: PatientsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PatientsService,
        { provide: PatientsRepository, useClass: FakePatientsRepository },
      ],
    }).compile();

    service = module.get(PatientsService);
  });

  it('does not return another organization patient from findAll', async () => {
    await service.create({ displayName: 'Org A Patient' }, ORG_A);
    await service.create({ displayName: 'Org B Patient' }, ORG_B);

    const patients = await service.findAll(ORG_A);

    expect(patients).toHaveLength(1);
    expect(patients[0]).toMatchObject({ displayName: 'Org A Patient' });
  });

  it('reports a patient from another organization as not found', async () => {
    const patient = await service.create(
      { displayName: 'Org A Patient' },
      ORG_A,
    );

    await expect(service.findOne(patient.id, ORG_B)).rejects.toBeInstanceOf(
      PatientNotFoundException,
    );
  });

  it('updates displayName and bumps updatedAt', async () => {
    const created = await service.create({ displayName: 'Old Name' }, ORG_A);

    const updated = await service.update(
      created.id,
      { displayName: 'New Name' },
      ORG_A,
    );

    expect(updated.displayName).toBe('New Name');
    expect(updated.createdAt).toBe(created.createdAt);
    expect(new Date(updated.updatedAt).getTime()).toBeGreaterThanOrEqual(
      new Date(created.updatedAt).getTime(),
    );
  });

  it('rejects updating a patient from another organization', async () => {
    const patient = await service.create({ displayName: 'Org A' }, ORG_A);

    await expect(
      service.update(patient.id, { displayName: 'Hijacked' }, ORG_B),
    ).rejects.toBeInstanceOf(PatientNotFoundException);
  });

  it('deletes a patient so it is no longer found', async () => {
    const patient = await service.create({ displayName: 'To Delete' }, ORG_A);

    await service.delete(patient.id, ORG_A);

    await expect(service.findOne(patient.id, ORG_A)).rejects.toBeInstanceOf(
      PatientNotFoundException,
    );
  });

  it('excludes a deleted patient from findAll', async () => {
    const patient = await service.create({ displayName: 'To Delete' }, ORG_A);
    await service.create({ displayName: 'Stays' }, ORG_A);

    await service.delete(patient.id, ORG_A);

    const patients = await service.findAll(ORG_A);

    expect(patients.map((p) => p.displayName)).toEqual(['Stays']);
  });

  it('rejects deleting a patient that does not exist', async () => {
    await expect(
      service.delete(
        '00000000-0000-4000-8000-000000000000',
        ORG_A,
      ),
    ).rejects.toBeInstanceOf(PatientNotFoundException);
  });

  it('rejects deleting an already-deleted patient', async () => {
    const patient = await service.create({ displayName: 'Once' }, ORG_A);

    await service.delete(patient.id, ORG_A);

    await expect(service.delete(patient.id, ORG_A)).rejects.toBeInstanceOf(
      PatientNotFoundException,
    );
  });
});
