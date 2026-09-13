import type { ValidationError } from '@nestjs/common';
import { mapIssues } from './issue.mapper.js';

describe('mapIssues', () => {
  it('maps constraint name and property to a localized field error', () => {
    const errors: ValidationError[] = [
      {
        property: 'displayName',
        constraints: { isLength: 'displayName must be longer than 1' },
      },
    ];

    expect(mapIssues(errors)).toEqual([
      {
        field: 'displayName',
        code: 'ISLENGTH',
        message: 'Недопустимая длина значения.',
      },
    ]);
  });

  it('does not expose the rejected value', () => {
    const patientName = 'Иванов Иван Иванович';
    const errors: ValidationError[] = [
      {
        property: 'displayName',
        value: patientName,
        constraints: { isLength: `${patientName} is too long` },
      },
    ];

    expect(JSON.stringify(mapIssues(errors))).not.toContain(patientName);
  });

  it('flattens nested children into dotted field paths', () => {
    const errors: ValidationError[] = [
      {
        property: 'items',
        children: [
          {
            property: '0',
            children: [
              {
                property: 'name',
                constraints: { isString: 'name must be a string' },
              },
            ],
          },
        ],
      },
    ];

    expect(mapIssues(errors)[0]?.field).toBe('items.0.name');
  });

  it('reports every failed constraint on a field, not just the first', () => {
    const errors: ValidationError[] = [
      {
        property: 'displayName',
        constraints: {
          isString: 'displayName must be a string',
          isLength: 'displayName must be longer than 1',
        },
      },
    ];

    expect(mapIssues(errors)).toHaveLength(2);
    expect(
      mapIssues(errors)
        .map((error) => error.code)
        .toSorted(),
    ).toEqual(['ISLENGTH', 'ISSTRING']);
  });

  it('falls back when an error carries no constraints or children', () => {
    const errors: ValidationError[] = [{ property: 'displayName' }];

    expect(mapIssues(errors)).toEqual([
      {
        field: 'displayName',
        code: 'INVALID',
        message: 'Недопустимое значение.',
      },
    ]);
  });

  it('maps the whitelist rejection for an unknown property', () => {
    const errors: ValidationError[] = [
      {
        property: 'role',
        constraints: { whitelistValidation: 'property role should not exist' },
      },
    ];

    expect(mapIssues(errors)).toEqual([
      {
        field: 'role',
        code: 'WHITELISTVALIDATION',
        message: 'Передано неизвестное поле.',
      },
    ]);
  });
});
