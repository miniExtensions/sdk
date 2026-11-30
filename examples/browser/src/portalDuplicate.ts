import type {
    AirtableRecord,
    AirtableValue,
    FormLoadedResult,
    LinkedRecordPrefill,
    RuntimeAirtableField,
    RuntimeFieldSchema,
} from '@miniextensions/sdk';

type CopyColumn = {
    fieldId: string;
    airtableField: RuntimeAirtableField;
    displayConfig: unknown;
    miniExtConfig?: unknown;
};

type CopyField = {
    fieldId: string;
    key: string;
    type: RuntimeAirtableField['config']['type'];
};
type CopyValue = CopyField & { value: string | number | boolean | string[] };
const prefillPrefix = 'prefill_';
const copyTypes = new Set<CopyField['type']>([
    'singleLineText',
    'multilineText',
    'richText',
    'phoneNumber',
    'url',
    'email',
    'checkbox',
    'number',
    'currency',
    'duration',
    'percent',
    'rating',
    'singleSelect',
    'multipleSelects',
    'date',
    'dateTime',
]);

export type PortalDuplicatePrefill = {
    query: LinkedRecordPrefill['prefillQueryForChildExtension'];
    reverseFieldId: string | null;
    values: readonly CopyValue[];
    eligibleFields: readonly CopyField[];
};

const copyAllowed = (config: unknown): boolean => {
    if (config == null) return true;
    if (typeof config !== 'object' || Array.isArray(config)) return false;
    const value = config as Record<string, unknown>;
    return [
        'obscurePassword',
        'maskPasswordOnLoginScreen',
        'displayAsButton',
        'displayAsAttachments',
    ].every((flag) => value[flag] === undefined || value[flag] === false);
};

export function samePortalDuplicateValue(
    left: unknown,
    right: unknown
): boolean {
    if (!Array.isArray(left) || !Array.isArray(right))
        return Object.is(left, right);
    return (
        left.length === right.length &&
        [...left].every(
            (value, index) =>
                typeof value === 'string' && value === right[index]
        )
    );
}

export function canRetainPortalDuplicateValue(
    value: AirtableValue | undefined,
    schema: RuntimeFieldSchema
): boolean {
    const config = schema.airtableField.config;
    return (
        value !== undefined &&
        copyTypes.has(config.type) &&
        (value === null || copyValue(value, config) !== null)
    );
}

const copyValue = (
    value: AirtableValue,
    config: RuntimeAirtableField['config']
): CopyValue['value'] | null => {
    switch (config.type) {
        case 'singleLineText':
        case 'multilineText':
        case 'richText':
        case 'phoneNumber':
        case 'url':
            return typeof value === 'string' ? value : null;
        case 'email':
            // The child parser may lowercase email by default.
            return typeof value === 'string' && value.toLowerCase() === value
                ? value
                : null;
        case 'checkbox':
            return typeof value === 'boolean' ? value : null;
        case 'number':
        case 'currency':
        case 'duration':
            return typeof value === 'number' && Number.isFinite(value)
                ? value
                : null;
        case 'percent':
            return typeof value === 'number' &&
                Number.isFinite(value) &&
                value <= 1
                ? value
                : null;
        case 'rating':
            return typeof value === 'number' &&
                Number.isInteger(value) &&
                value >= 1 &&
                value <= config.options.max
                ? value
                : null;
        case 'singleSelect':
            return typeof value === 'string' &&
                Array.isArray(config.options?.choices) &&
                config.options.choices.filter(
                    (choice) => choice?.name === value
                ).length === 1
                ? value
                : null;
        case 'multipleSelects': {
            const choices = config.options?.choices;
            if (!Array.isArray(value) || !Array.isArray(choices)) return null;
            const names = [...value];
            if (!names.every((name) => typeof name === 'string')) return null;
            return new Set(names).size === names.length &&
                names.every(
                    (name) =>
                        choices.filter((choice) => choice?.name === name)
                            .length === 1
                )
                ? names
                : null;
        }
        case 'date':
        case 'dateTime': {
            if (typeof value !== 'string') return null;
            const timestamp = new Date(value);
            if (!Number.isFinite(timestamp.valueOf())) return null;
            const iso = timestamp.toISOString();
            return value === (config.type === 'date' ? iso.slice(0, 10) : iso)
                ? value
                : null;
        }
        default:
            return null;
    }
};

const queryValue = (value: string | number | boolean): string =>
    Object.is(value, -0) ? '-0' : String(value);

/** Copy only supported visible values through the existing modal prefill. */
export function portalDuplicatePrefill({
    columns,
    fields,
    record,
    reverseFieldId,
}: {
    columns: readonly CopyColumn[];
    fields: readonly RuntimeAirtableField[];
    record: AirtableRecord;
    reverseFieldId: string | null;
}): PortalDuplicatePrefill | null {
    const nameCounts = new Map<string, number>();
    for (const field of fields) {
        if (field && typeof field.name === 'string')
            nameCounts.set(field.name, (nameCounts.get(field.name) ?? 0) + 1);
    }
    const query = new URLSearchParams();
    const copiedKeys = new Set<string>();
    const values: CopyValue[] = [];
    const eligibleFields: CopyField[] = [];
    for (const {
        fieldId,
        airtableField,
        displayConfig,
        miniExtConfig,
    } of columns) {
        const { name, isComputed, config } = airtableField;
        if (
            fieldId === reverseFieldId ||
            (isComputed !== undefined && isComputed !== false) ||
            !name ||
            nameCounts.get(name) !== 1 ||
            !copyAllowed(displayConfig) ||
            !copyAllowed(miniExtConfig)
        )
            continue;
        const native = Object.hasOwn(record.fields, fieldId)
            ? record.fields[fieldId]
            : undefined;
        const key = prefillPrefix + name;
        const field = { fieldId, key, type: config.type };
        if (copyTypes.has(config.type)) eligibleFields.push(field);
        if (
            native == null ||
            native === '' ||
            (Array.isArray(native) && native.length === 0)
        )
            continue;
        const value = copyValue(native, config);
        if (value === null || copiedKeys.has(key)) return null;
        copiedKeys.add(key);
        if (!Array.isArray(value)) {
            const text = queryValue(value);
            query.set(key, text);
            if (query.get(key) !== text) return null;
        }
        values.push({ ...field, value });
    }
    const scalarKeys = values.flatMap(({ key, value }) =>
        Array.isArray(value) ? [] : [key]
    );
    const encodedKeys = [...query.keys()];
    if (
        encodedKeys.length !== scalarKeys.length ||
        scalarKeys.some((key, index) => key !== encodedKeys[index])
    )
        return null;
    const wireQuery = values.some(({ value }) => Array.isArray(value))
        ? Object.fromEntries(
              values.map(({ key, value }) => [
                  key,
                  Array.isArray(value) ? value : queryValue(value),
              ])
          )
        : query.toString() || null;
    return {
        query: wireQuery,
        reverseFieldId,
        values,
        eligibleFields,
    };
}

/** Intersect the current row projection with the returned Create fields. */
export function portalDuplicateOpeningFields(
    prefill: PortalDuplicatePrefill,
    page: FormLoadedResult
): { copiedFieldIds: readonly string[]; retainedFieldIds: readonly string[] } {
    const {
        formRecord,
        formFieldIdsWithUnsavedChanges,
        publicFields,
        fieldIdsToSchemas,
        fieldIdsInForm,
    } = page.payload;
    const staticText = publicFields.state.prefillURLParamsForAddingRecords;
    if (staticText != null && typeof staticText !== 'string')
        return { copiedFieldIds: [], retainedFieldIds: [] };
    const staticPrefill = new URLSearchParams(staticText ?? '');
    const childFields = new Set(fieldIdsInForm);
    const childNameCounts = new Map<string, number>();
    for (const {
        airtableField: { name },
    } of Object.values(fieldIdsToSchemas))
        childNameCounts.set(name, (childNameCounts.get(name) ?? 0) + 1);
    const copyable = new Set<string>();
    const retained = new Set<string>();
    for (const { fieldId, key, type } of prefill.eligibleFields) {
        const schema = fieldIdsToSchemas[fieldId];
        if (!schema || !childFields.has(fieldId) || staticPrefill.has(key))
            continue;
        const { airtableField, miniExtConfig } = schema;
        if (
            airtableField.id !== fieldId ||
            (airtableField.isComputed !== undefined &&
                airtableField.isComputed !== false) ||
            schema.fieldType !== type ||
            airtableField.config.type !== type ||
            airtableField.name !== key.slice(prefillPrefix.length) ||
            childNameCounts.get(airtableField.name) !== 1 ||
            !copyAllowed(miniExtConfig)
        )
            continue;
        const readOnly =
            miniExtConfig && 'readOnly' in miniExtConfig
                ? miniExtConfig.readOnly
                : undefined;
        if (readOnly === undefined || readOnly === false) {
            retained.add(fieldId);
            copyable.add(fieldId);
        } else if (
            readOnly === true &&
            miniExtConfig &&
            'allowPrefillingDisabledField' in miniExtConfig &&
            miniExtConfig.allowPrefillingDisabledField === true
        ) {
            // A permitted read-only prefill is unsaved data on Close, but
            // the next opening must keep the child's current value.
            copyable.add(fieldId);
        }
    }
    const copiedFieldIds = prefill.values.flatMap(({ fieldId, value }) =>
        copyable.has(fieldId) &&
        formFieldIdsWithUnsavedChanges.includes(fieldId) &&
        Object.hasOwn(formRecord.data, fieldId) &&
        samePortalDuplicateValue(formRecord.data[fieldId], value)
            ? [fieldId]
            : []
    );
    return { copiedFieldIds, retainedFieldIds: [...retained] };
}
