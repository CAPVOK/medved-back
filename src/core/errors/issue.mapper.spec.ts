import type { StandardSchemaV1 } from '@standard-schema/spec';
import { mapIssues } from './issue.mapper.js';

describe('mapIssues', () => {
  it('maps issue code and path to a localized field error', () => {
    const issues = [
      { code: 'too_small', path: ['displayName'], message: 'Too small' },
    ] as unknown as StandardSchemaV1.Issue[];

    expect(mapIssues(issues)).toEqual([
      {
        field: 'displayName',
        code: 'TOO_SMALL',
        message: 'Значение слишком короткое или маленькое.',
      },
    ]);
  });

  it('does not expose the rejected value', () => {
    const patientName = 'Иванов Иван Иванович';
    const issues = [
      {
        code: 'too_big',
        path: ['displayName'],
        message: `Too big: received "${patientName}"`,
        input: patientName,
      },
    ] as unknown as StandardSchemaV1.Issue[];

    expect(JSON.stringify(mapIssues(issues))).not.toContain(patientName);
  });

  it('joins nested paths and supports key segments', () => {
    const issues = [
      { code: 'invalid_type', path: ['items', 0, { key: 'name' }] },
    ] as unknown as StandardSchemaV1.Issue[];

    expect(mapIssues(issues)[0]?.field).toBe('items.0.name');
  });

  it('falls back when the issue carries no path or code', () => {
    const issues = [{ message: 'broken' }] as StandardSchemaV1.Issue[];

    expect(mapIssues(issues)).toEqual([
      { field: 'body', code: 'INVALID', message: 'Недопустимое значение.' },
    ]);
  });
});
