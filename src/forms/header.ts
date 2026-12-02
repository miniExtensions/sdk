import type { AirtableField, AirtableValue } from '../formulas/types.js';
import { getReadableStringFromAirtableValue } from '../formulas/valueConversion.js';
import { hasRenderableHTMLContent } from '../react/html/sanitizeHTML.js';
import { isFieldReadValue } from '../ui/rendererRegistry.js';
import {
    removeFormTitleMarkdown,
    removeRichTextTitleMarkdown,
} from '../formulas/removeMarkdown.js';

/** One current, condition-filtered field; never a record store or linked cache. */
export type FormDisplayField =
    | { status: 'missing' }
    | {
          status: 'resolved';
          field: AirtableField;
          value: AirtableValue | undefined;
          /** Readable labels only for linked IDs in this admitted value. */
          linkedRecordLabels?: Readonly<Record<string, string | null>>;
      };
export type FormDisplaySource =
    | { type: 'none' }
    | { type: 'static'; value?: string | null }
    | { type: 'field'; field: FormDisplayField };
export type FormPresentationIdentity = {
    owner: string;
    configuration: string;
    /** Actual table:record identity, or create. A–B–A is a new transition. */
    record: string;
};

function readable(
    field: Extract<FormDisplayField, { status: 'resolved' }>,
    config = field.field.config
): string {
    return getReadableStringFromAirtableValue({
        value: field.value ?? null,
        airtableFieldConfig: config,
        fieldName: field.field.name,
        source: {
            type: 'airtableMock',
            dateParsing: 'local',
            linkedTableStates: {},
            linkedRecordLabels: field.linkedRecordLabels,
            doNotReturnRecordIdsForLinkedRecords: true,
        },
    });
}

/** Source selection precedes formatting; retained inactive sources grant no data. */
export function resolveFormDisplayText(
    source: FormDisplaySource
): string | null {
    if (source.type === 'none') return null;
    if (source.type === 'static') return source.value ?? null;
    const field = source.field;
    if (field.status === 'missing' || field.value == null) return null;
    return readable(field);
}

export function resolveFormHeaderTitle(
    source: FormDisplaySource,
    extensionName: string | null
): string | null {
    return resolveTitle(source, extensionName, true);
}

function resolveTitle(
    source: FormDisplaySource,
    extensionName: string | null,
    allowCollaboratorEmailFallback: boolean
): string | null {
    if (source.type === 'none') return null;
    if (source.type === 'static')
        return source.value?.trim() ? source.value : extensionName;
    const field = source.field;
    if (field.status === 'missing') return extensionName;
    const { value } = field;
    if (value == null) return '';
    const { config } = field.field;
    if (config.type === 'richText' && typeof value === 'string')
        return removeRichTextTitleMarkdown(value);
    if (
        Array.isArray(value) &&
        config.type === 'rollup' &&
        config.options.isValid &&
        config.options.result.type === 'multipleRecordLinks'
    ) {
        // Linked Rollup labels need the original collection and its label map.
        return readable(field, config.options.result);
    }
    // A Formula choice list needs the whole value for its result formatter.
    const title =
        config.type === 'formula' &&
        config.options.isValid &&
        config.options.result.type === 'multipleSelects' &&
        isFieldReadValue('multipleSelects', value)
            ? readable(field, config.options.result)
            : readable(field);
    if (
        title === '' &&
        allowCollaboratorEmailFallback &&
        config.type === 'singleCollaborator' &&
        field.field.isComputed !== true &&
        typeof value === 'object' &&
        'name' in value &&
        value.name === '' &&
        typeof value.email === 'string'
    )
        return value.email;
    return config.type === 'formula' ? removeFormTitleMarkdown(title) : title;
}

/** Logos require actual attachment values, not readable labels or thumbnails. */
export function resolveFormLogo(
    source: FormDisplaySource,
    isChildForm = false
): string | null {
    if (isChildForm || source.type === 'none') return null;
    if (source.type === 'static') return source.value ?? null;
    if (source.field.status === 'missing') return null;
    const value = source.field.value;
    if (
        !Array.isArray(value) ||
        !value.every(
            (item) =>
                item != null &&
                !Array.isArray(item) &&
                typeof item === 'object' &&
                'url' in item &&
                typeof item.url === 'string' &&
                !('label' in item)
        )
    )
        return null;
    const first = value[0];
    return first != null &&
        typeof first === 'object' &&
        'url' in first &&
        typeof first.url === 'string'
        ? first.url
        : null;
}

export type FormHeaderDisplayInput = {
    title: FormDisplaySource;
    extensionName: string | null;
    description?: {
        enabled: boolean;
        source: FormDisplaySource;
        truncate?: boolean;
    };
    logo?: FormDisplaySource;
    isChildForm?: boolean;
    /** The host is rendering a direct public root Form. */
    isRootPublicForm?: boolean;
    preview?: { showPlaceholders: boolean; showFieldSources: boolean };
};
export function resolveFormFooterDescription(input: {
    enabled: boolean;
    source: FormDisplaySource;
}): string | null {
    const text = input.enabled ? resolveFormDisplayText(input.source) : null;
    return text != null && hasRenderableHTMLContent(text) ? text : null;
}
export function projectFormHeader(input: FormHeaderDisplayInput): {
    title: string | null;
    logo: string | null;
    description: string | null;
} {
    return {
        title: resolveTitle(
            input.title,
            input.extensionName,
            input.isRootPublicForm === true &&
                !input.isChildForm &&
                !input.preview?.showPlaceholders &&
                !input.preview?.showFieldSources
        ),
        logo: resolveFormLogo(
            input.logo ?? { type: 'none' },
            input.isChildForm
        ),
        description: input.description
            ? resolveFormFooterDescription(input.description)
            : null,
    };
}

export function shouldRenderFormCover(input: {
    src?: string | null;
    isChildForm?: boolean;
    isModal?: boolean;
    showPlaceholders?: boolean;
}): boolean {
    return (
        !input.isChildForm &&
        !input.isModal &&
        Boolean(input.src || input.showPlaceholders)
    );
}
