import assert from 'node:assert/strict';
import { it } from 'node:test';
import {
    makeDefaultSuccessMessage,
    projectFormCompletion,
} from '../src/forms/index.js';
import {
    AirtableFieldType,
    type AirtableField,
} from '../src/formulas/index.js';
import { linkedField, syntheticLinkedRecordId, textField } from './fixtures.js';

it('renders filtered linked Rollup names in the saved confirmation', () => {
    const acme = syntheticLinkedRecordId;
    const boreal = 'rec00000000000004';
    const links = { ...linkedField, name: 'Projects' };
    const rollup = {
        ...links,
        config: {
            type: AirtableFieldType.ROLLUP,
            options: { isValid: true, result: links.config },
        },
    } satisfies AirtableField;

    const message = (field: AirtableField, value?: string[]) =>
        projectFormCompletion({
            configuration: {
                afterFormSubmission: 'stay',
                successAction: true,
                successMessageType: 'airtableField',
                successMessageField: field.id,
            },
            language: 'en',
            fields: { [field.id]: { airtableField: field } },
            filteredValues: value === undefined ? {} : { [field.id]: value },
            unfilteredValues: { [field.id]: ['Hidden project'] },
            linkedTableStates: {
                [links.config.options.linkedTableId]: {
                    type: 'loaded',
                    data: {
                        state: {
                            airtableFields: [
                                { ...textField, isPrimaryField: true },
                            ],
                            recordIdsToAirtableRecords: {
                                [acme]: {
                                    id: acme,
                                    fields: { [textField.id]: 'Acme' },
                                },
                                [boreal]: {
                                    id: boreal,
                                    fields: { [textField.id]: 'Boreal' },
                                },
                            },
                        },
                    },
                },
            },
        }).message;

    const ordered = [acme, boreal, acme];
    const defaultSuccess = {
        text: makeDefaultSuccessMessage('en'),
        format: 'text',
    };
    assert.deepEqual(message(rollup, ordered), {
        text: 'Acme, Boreal, Acme',
        format: 'text',
    });
    assert.deepEqual(message(rollup, [boreal]), {
        text: 'Boreal',
        format: 'text',
    });
    assert.deepEqual(message(rollup, []), defaultSuccess);
    assert.deepEqual(message(rollup), defaultSuccess);
    assert.deepEqual(message(links, ordered), message(rollup, ordered));
});
