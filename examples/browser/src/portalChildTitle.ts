import {
    type AirtableValue,
    type ListPortalLinkedRecordsResult,
    type PortalLoadedResult,
    type RuntimeAirtableField,
    type RuntimeLinkedRecordDetailField,
} from '@miniextensions/sdk';
import { getReadableStringFromAirtableValue } from '@miniextensions/sdk/formulas';

const unnamedRecordLabels = {
    en: 'Unnamed record',
    es: 'Registro sin nombre',
    fr: 'Enregistrement sans nom',
    vi: 'Bản ghi không tên',
    nl: 'Naamloos record',
    de: 'Unbenannter Datensatz',
    ja: '名前のないレコード',
    ko: '이름없는 레코드',
    pt: 'Registro sem nome',
    cs: 'Nepojmenovaný záznam',
    he: 'רשומה ללא שם',
    it: 'Record senza nome',
    ka: 'უსახელო ჩანაწერი',
    'zh-Hans': '无名记录',
    ca: 'Registre sense nom',
} satisfies Record<PortalLoadedResult['language'], string>;

export const unnamedPortalRecord = (
    language: PortalLoadedResult['language']
) =>
    Object.hasOwn(unnamedRecordLabels, language)
        ? unnamedRecordLabels[language]
        : unnamedRecordLabels.en;

const plainTitlePolicy = (
    fieldType: RuntimeAirtableField['config']['type'],
    config: unknown
): boolean => {
    if (config == null) return true;
    if (typeof config !== 'object' || Array.isArray(config)) return false;
    // Keep the native admitted primary display policy. In particular a masked
    // or transformed field cannot become plain visible title text.
    return Object.entries(config).every(([key, value]) => {
        if (key === 'required') return value === false;
        if (key === 'descriptionStyle') return value === 'top';
        if (key === 'rowPlacement') return value === 'new-row';
        if (key === 'showThousandsSeparator')
            return fieldType === 'number' && value === false;
        if (key === 'numberSeparator')
            return fieldType === 'number' && value === 'comma-period';
        if (key === 'title') return value == null || typeof value === 'string';
        if (key === 'readOnly' || key === 'showTitle') return true;
        return (
            fieldType !== 'checkbox' &&
            (key === 'placeholderText' || key === 'characterLimit')
        );
    });
};

function admittedValue(
    config: RuntimeAirtableField['config'],
    value: AirtableValue
) {
    switch (config.type) {
        case 'singleLineText':
        case 'multilineText':
            return typeof value === 'string';
        case 'checkbox':
            return typeof value === 'boolean';
        case 'number':
            return (
                typeof value === 'number' &&
                Number.isFinite(value) &&
                (config.options?.precision === 2 ||
                    (config.options?.precision === 0 &&
                        Number.isSafeInteger(value)))
            );
        case 'formula':
            return (
                config.options?.result?.type === 'singleLineText' &&
                typeof value === 'string'
            );
        default:
            return false;
    }
}

export type PortalChildTitles = {
    fieldId: string;
    policy: string;
    records: ReadonlyMap<string, string>;
};

export function capturePortalChildTitles({
    page,
    tableId,
    linkedFieldId,
    titleFieldId,
    legacyDetails,
    previous,
}: {
    page: ListPortalLinkedRecordsResult;
    tableId: string;
    linkedFieldId: string;
    titleFieldId: string;
    legacyDetails: PortalLoadedResult['payload']['linkedRecordFieldIdToDetailFields'];
    previous: PortalChildTitles | null;
}): PortalChildTitles | null {
    const table = Object.hasOwn(page.tableIdsToLinkedTableStates, tableId)
        ? page.tableIdsToLinkedTableStates[tableId]
        : null;
    if (table == null) return null;
    const schemas = table.airtableFields.filter(
        ({ id }) => id === titleFieldId
    );
    const field = schemas[0];
    if (schemas.length !== 1 || field?.config == null) return null;

    const details = page.customViewDetailFields ?? legacyDetails;
    const matching: RuntimeLinkedRecordDetailField[] = Object.hasOwn(
        details,
        linkedFieldId
    )
        ? details[linkedFieldId].filter(
              ({ fieldId }) => fieldId === titleFieldId
          )
        : [];
    const detail = matching[0];
    if (
        matching.length > 1 ||
        detail?.isHidden ||
        !plainTitlePolicy(field.config.type, detail?.miniExtConfig)
    )
        return null;

    const policy = JSON.stringify([tableId, linkedFieldId, field, detail]);
    const records = new Map(
        previous?.policy === policy ? previous.records : []
    );
    const listed = new Map<string, number>();
    for (const id of page.recordIds) listed.set(id, (listed.get(id) ?? 0) + 1);
    // Only explicitly listed rows may update the title index. Later responses
    // can carry additional table entries for other presentations.
    for (const [id, count] of listed) {
        records.delete(id);
        if (count !== 1 || !Object.hasOwn(table.recordIdsToAirtableRecords, id))
            continue;
        const row = table.recordIdsToAirtableRecords[id];
        if (!Object.hasOwn(row.fields, titleFieldId)) continue;
        const value = row.fields[titleFieldId];
        if (!admittedValue(field.config, value)) continue;
        try {
            const title = getReadableStringFromAirtableValue({
                value,
                airtableFieldConfig: field.config,
                fieldName: field.name,
                source: {
                    type: 'airtableMock',
                    linkedTableStates: {},
                    doNotReturnRecordIdsForLinkedRecords: true,
                },
            });
            if (title !== '') records.set(id, title);
        } catch {
            // An unsupported title uses the same unnamed presentation.
        }
    }
    return { fieldId: titleFieldId, policy, records };
}
