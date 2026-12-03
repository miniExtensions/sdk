import {
    mountPortalScalarFilterEditor,
    type PortalFilterEditor,
} from './portalFilter.js';
import { mountPortalSortEditor, type PortalSortEditor } from './portalSort.js';
import {
    capturePortalChildTitles,
    unnamedPortalRecord,
    type PortalChildTitles,
} from './portalChildTitle.js';
import {
    portalDuplicateOpeningFields,
    portalDuplicatePrefill,
    type PortalDuplicatePrefill,
} from './portalDuplicate.js';
import {
    childQuerySnapshots,
    type ChildQuerySnapshots,
} from './childQueries.js';
import {
    AirtableFieldType,
    type AirtableRecord,
    type AirtableValue,
    type FormLoadedResult,
    type MiniExtensionsClient,
    type PortalLoadedResult,
    type RuntimeAirtableField,
    type RuntimeLinkedRecordDetailField,
    type RuntimeFieldSchema,
    type SaveFormInput,
} from '@miniextensions/sdk';
import {
    getValidFormUrlHref,
    type FormFieldBinding,
    type FormFieldSnapshot,
} from '@miniextensions/sdk/forms';
import {
    createPortalCollection,
    createPortalCellBinding,
    type PortalCellBinding,
    getPortalLinkedRecordFieldConfig,
    loadPortalChildForm,
    evaluatePortalViewAvailability,
    formatPortalCSVExportCollaborator,
    type PortalCollection,
    type PortalCollectionSnapshot,
    type PortalCollectionCriteria,
    type PortalOwnerScope,
} from '@miniextensions/sdk/portals';
import {
    formatAirtablePrimitive,
    getFormattedDuration,
    getReadableStringFromAirtableValue,
} from '@miniextensions/sdk/formulas';
import {
    formatDateInputValue,
    formatNumberInputCompatibility,
    getSelectFieldPolicy,
    isDateFieldNativeValue,
    type PortalSidePanelNavigationFrame,
    type PortalSidePanelNavigationRequest,
} from '@miniextensions/sdk/ui';
import { find } from 'linkifyjs';
import { button, element, labeled } from './dom.js';
import { createLinkedPickerPresentation } from './linkedPickerPresentation.js';
import {
    displayValue,
    mountBoundFormField,
    readOnlyBarcodeText,
    type FieldControl,
} from './fields.js';
import type { ParentFormDraftScope } from './drafts.js';
import {
    sameRecoveryRelationship,
    RecoveryJournal,
    type RecoveryScope,
    type RecoveryAttempt,
} from './recovery.js';
import {
    cancelConfirmation,
    type ConfirmationOptions,
} from './confirmation.js';
import { ratingColors, ratingPaths } from './ratingPresentation.js';
import { hasMaskedValuePolicy } from './privacy.js';

type Run = (
    description: string,
    action: (context: {
        client: MiniExtensionsClient;
        signal: AbortSignal;
        current(): boolean;
    }) => Promise<void>
) => Promise<void>;
export type PortalView = {
    node: HTMLElement;
    checkLatestRequests(): void;
    refreshRecovery(): void;
    refreshRequired(): void;
    closeEditor(): void;
    retireCollection(): void;
    destroy(): void;
};
type PortalFieldConfig = NonNullable<
    Extract<
        NonNullable<
            PortalLoadedResult['payload']['publicFields']['state']['portalFields']
        >[number]['config'],
        { type: 'multipleRecordLinks' | 'multipleLookupValues' }
    >['config']
>;
type CanonicalCustomView = NonNullable<
    PortalFieldConfig['customViews']
>[number];
type CustomView = {
    id: string;
    config: CanonicalCustomView['config'] | null;
};
type DetailField = {
    fieldId: string;
    airtableField: RuntimeAirtableField;
    title: string | null;
    miniExtConfig?: RuntimeFieldSchema['miniExtConfig'];
    displayConfig: RuntimeLinkedRecordDetailField['miniExtConfig'];
    inlineEditable: boolean;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value != null && !Array.isArray(value);

type GridRichTextDraft = { text: string; markdownUnits: string[] };

function readGridRichText(stored: string): GridRichTextDraft {
    const text: string[] = [];
    const markdownUnits: string[] = [];
    // Retain the exact stored bytes behind each textarea code unit.
    for (const [source, escaped] of stored.matchAll(
        /\\([`*\\~[\]:#+.\-])|\r\n?|[\s\S]/g
    )) {
        text.push(escaped ?? (source.startsWith('\r') ? '\n' : source));
        markdownUnits.push(source);
    }
    // The provider adds a paragraph terminator to the stored value.
    if (text.at(-1) === '\n') {
        text.pop();
        markdownUnits.pop();
    }
    return { text: text.join(''), markdownUnits };
}

function editGridRichText(
    previous: GridRichTextDraft,
    text: string,
    caret: number | undefined
): GridRichTextDraft {
    let start = 0;
    while (
        start < previous.text.length &&
        start < text.length &&
        previous.text[start] === text[start]
    )
        start++;
    let previousEnd = previous.text.length;
    let end = text.length;
    while (
        previousEnd > start &&
        end > start &&
        previous.text[previousEnd - 1] === text[end - 1]
    ) {
        previousEnd--;
        end--;
    }
    // A typed asterisk beside an existing marker can repeat its visible
    // character. Prefer the caret when the suffix confirms that edit range.
    if (caret !== undefined && caret < end) {
        const suffixStart = previous.text.length - (text.length - caret);
        if (
            suffixStart >= 0 &&
            text.slice(caret) === previous.text.slice(suffixStart)
        ) {
            start = Math.min(start, caret, suffixStart);
            end = caret;
            previousEnd = suffixStart;
        }
    }
    const lineMarkers = new Set(
        Array.from(
            text.matchAll(/^[:#\-+]|^\d+\./gm),
            (match) => match.index + match[0].length - 1
        )
    );
    // Serialize the edited range with native plain-text escaping.
    const inserted = text
        .slice(start, end)
        .split('')
        .map((character, index) =>
            /[`*\\~[\]]/.test(character) || lineMarkers.has(start + index)
                ? '\\' + character
                : character
        );
    return {
        text,
        markdownUnits: previous.markdownUnits
            .slice(0, start)
            .concat(inserted, previous.markdownUnits.slice(previousEnd)),
    };
}

function gridRichTextBinding(
    binding: FormFieldBinding,
    stored: string | null,
    caretPosition: () => number | undefined
) {
    const original = readGridRichText(stored ?? '');
    let draft = original;
    const unchanged = () => draft.text === original.text;
    const textareaSnapshot = (snapshot: FormFieldSnapshot) => ({
        ...snapshot,
        value: snapshot.value === undefined ? undefined : draft.text,
    });
    const editorBinding: FormFieldBinding = {
        ...binding,
        getSnapshot: () => textareaSnapshot(binding.getSnapshot()),
        subscribe: (listener) =>
            binding.subscribe((snapshot) =>
                listener(textareaSnapshot(snapshot))
            ),
        setValue(value) {
            if (value !== null && typeof value !== 'string')
                return binding.setValue(value);
            const text = value ?? '';
            const next =
                text === original.text
                    ? original
                    : editGridRichText(draft, text, caretPosition());
            const markdown =
                next === original
                    ? stored
                    : next.markdownUnits.join('') || null;
            const result = binding.setValue(markdown);
            if (result.accepted) draft = next;
            return result;
        },
    };
    return { binding: editorBinding, unchanged };
}

const websiteOpenLabels = {
    en: 'Open link',
    es: 'Abrir enlace',
    fr: 'Ouvrir le lien',
    vi: 'Mở liên kết',
    nl: 'Link openen',
    de: 'Link öffnen',
    ja: 'リンクを開く',
    ko: '링크 열기',
    pt: 'Abrir link',
    cs: 'Otevřít odkaz',
    he: 'פתח קישור',
    it: 'Apri link',
    ka: 'ბმულის გახსნა',
    'zh-Hans': '打开链接',
    ca: 'Obre l’enllaç',
} satisfies Record<PortalLoadedResult['language'], string>;

// Portal translations for the native no_values_text('records') presentation.
const emptyRecordsLabels = {
    en: 'No Records',
    es: 'Sin Registros',
    fr: 'Pas de Enregistrements',
    vi: 'Không có Bản ghi',
    nl: 'Geen Records',
    de: 'Keine Datensätze',
    ja: 'いいえレコード',
    ko: '아니요 기록',
    pt: 'Sem Registros',
    cs: 'Žádné záznamy',
    he: 'אין רשומות',
    it: 'Nessun Record',
    ka: 'არცერთი ჩანაწერები',
    'zh-Hans': '没有记录',
    ca: 'Sense Registres',
} satisfies Record<PortalLoadedResult['language'], string>;

const websiteLinkClass = 'portal-grid-website-link';
const gridButtonLinkClass = 'portal-grid-physical-button-link';
const gridPhoneLinkClass = 'portal-grid-readonly-phone-link';
const gridEmailLinkClass = 'portal-grid-readonly-email-link';

const hasSpecialEmailDisplay = (config: unknown): boolean =>
    isObject(config) &&
    [config.displayAsButton, config.displayAsAttachments].some(
        (flag) => flag !== undefined && flag !== false
    );

const gridEmailHref = (value: string): string | null => {
    const [mailbox] = find(value, 'email');
    if (mailbox?.value !== value || mailbox.href !== `mailto:${value}`)
        return null;
    // Use the same generated-recipient encoding as the native SDK Email.
    return `mailto:${value.replace(/[%/?#[\]&;=]/g, encodeURIComponent)}`;
};

// Native no_values_text('value') labels for the starter's read-only Phone cell.
const emptyPhoneLabels = {
    en: 'No Value',
    es: 'Sin Valor',
    fr: 'Pas de Valeur',
    vi: 'Không có Giá trị',
    nl: 'Geen Waarde',
    de: 'Keine Wert',
    ja: 'いいえ値',
    ko: '아니요 값',
    pt: 'Sem Valor',
    cs: 'Žádná hodnota',
    he: 'אין ערך',
    it: 'Nessun Valore',
    ka: 'არცერთი მნიშვნელობა',
    'zh-Hans': '没有值',
    ca: 'Sense Valor',
} satisfies Record<PortalLoadedResult['language'], string>;

const gridButtonTarget = (
    config: RuntimeLinkedRecordDetailField['miniExtConfig']
) => {
    const target =
        config && 'openLinkType' in config ? config.openLinkType : undefined;
    if (target === undefined) return '_blank';
    return target === '_blank' || target === '_self' || target === '_parent'
        ? target
        : null;
};

const gridButtonHref = (value: string): string | null => {
    if (!value.startsWith('/')) return getValidFormUrlHref(value);
    return value.startsWith('//') ||
        /[\s\\\u0000-\u001f\u007f]|%(?:0[0-9a-f]|1[0-9a-f]|7f)/i.test(value)
        ? null
        : value;
};

const portalCollaboratorDisplayValue = (
    value: AirtableValue
): AirtableValue => {
    if (!Array.isArray(value)) return value;
    return value.map((person) => {
        if (
            isObject(person) &&
            typeof person.id === 'string' &&
            person.id !== '' &&
            typeof person.name === 'string' &&
            person.name !== '' &&
            !('email' in person)
        )
            return { id: person.id, name: person.name, email: '' };
        return person;
    });
};

type RatingOptions = Extract<
    RuntimeAirtableField['config'],
    { type: 'rating' }
>['options'];

type GridRating = RatingOptions & { value: number | null };

function readGridRating(
    options: RatingOptions | null | undefined,
    value: AirtableValue
): GridRating | null {
    if (
        options == null ||
        !Number.isInteger(options.max) ||
        options.max < 1 ||
        options.max > 10 ||
        !Object.hasOwn(ratingPaths, options.icon) ||
        (value != null &&
            (typeof value !== 'number' ||
                !Number.isInteger(value) ||
                value < 0))
    )
        return null;
    return { ...options, value: value ?? null };
}

const summary = ({ value, max }: GridRating): string =>
    value === null ? 'No rating' : `(${value}/${max})`;

function ratingIcons({ value, max, icon, color }: GridRating): HTMLSpanElement {
    const icons = element('span', undefined, 'starter-grid-rating-icons');
    icons.setAttribute('aria-hidden', 'true');
    const namespace = 'http://www.w3.org/2000/svg';
    const fill = Object.hasOwn(ratingColors, color)
        ? ratingColors[color]!
        : 'gray';
    for (let index = 1; index <= max; index += 1) {
        const svg = document.createElementNS(namespace, 'svg');
        svg.setAttribute('viewBox', '0 0 18 18');
        svg.setAttribute('focusable', 'false');
        const path = document.createElementNS(namespace, 'path');
        path.setAttribute('d', ratingPaths[icon]);
        path.setAttribute('fill-rule', 'evenodd');
        path.setAttribute(
            'fill',
            value !== null && index <= value ? fill : '#e5e7eb'
        );
        svg.append(path);
        icons.append(svg);
    }
    return icons;
}

function gridRatingOpener(
    rating: GridRating,
    title: string,
    select: () => void
): HTMLButtonElement {
    const opener = button('', select, 'starter-grid-rating-opener');
    opener.setAttribute('aria-label', `${title} ${summary(rating)}`);
    opener.append(rating.value === null ? 'No rating' : ratingIcons(rating));
    return opener;
}

let nextWarning = 0;

function gridRatingEditor(
    rating: GridRating,
    title: string,
    fieldId: string,
    change: (value: number | null) => void
): { node: HTMLDivElement; range: HTMLInputElement } {
    const { value, max } = rating;
    const node = element('div', undefined, 'starter-grid-rating');
    const range = element('input');
    range.type = 'range';
    range.min = '1';
    range.max = String(max);
    range.step = '1';
    range.value = String(Math.min(max, Math.max(1, value ?? 1)));
    range.dataset.fieldId = fieldId;
    range.setAttribute('aria-label', title);
    range.setAttribute('aria-valuetext', summary(rating));
    const commit = (next: number | null) => {
        if (
            next !== value &&
            (next === null ||
                (Number.isInteger(next) && next >= 1 && next <= max))
        )
            change(next);
    };
    range.addEventListener('change', () => commit(Number(range.value)));
    range.addEventListener('keydown', (event) => {
        if (event.isComposing) return;
        if (event.key === 'Backspace' || event.key === 'Delete') {
            event.preventDefault();
            if (!event.repeat) commit(null);
        } else if (
            (value === null || value === 0) &&
            [
                'Home',
                'End',
                'ArrowLeft',
                'ArrowRight',
                'ArrowUp',
                'ArrowDown',
            ].includes(event.key) &&
            !event.altKey &&
            !event.ctrlKey &&
            !event.metaKey &&
            !event.shiftKey
        ) {
            event.preventDefault();
            if (!event.repeat) commit(event.key === 'End' ? max : 1);
        }
    });
    const icons = ratingIcons(rating);
    Array.from(icons.children).forEach((icon, index) =>
        icon.addEventListener('click', () =>
            commit(value === index + 1 ? null : index + 1)
        )
    );
    node.append(range, icons);
    if (value !== null && value > max) {
        const warning = element(
            'p',
            `The current value of this field is greater than the maximum allowed ${summary(rating)}.`,
            'starter-grid-rating-warning'
        );
        warning.id = `starter-grid-rating-warning-${++nextWarning}`;
        range.setAttribute('aria-describedby', warning.id);
        warning.append(
            ' ',
            button('Fix it', () => commit(max))
        );
        node.append(warning);
    }
    return { node, range };
}

function retainGridRatingFocus(range: HTMLInputElement) {
    const document = range.ownerDocument;
    if (document.activeElement !== range) return null;
    const lease = new AbortController();
    const release = () => lease.abort();
    const capture = { capture: true, signal: lease.signal };
    document.addEventListener(
        'focusin',
        (event) => {
            if (event.target !== range) release();
        },
        capture
    );
    document.addEventListener('pointerdown', release, capture);
    document.defaultView?.addEventListener('blur', release, {
        signal: lease.signal,
    });
    return {
        release,
        canRestore: () =>
            !lease.signal.aborted &&
            document.hasFocus() &&
            (document.activeElement === range ||
                document.activeElement === document.body),
    };
}

type PortalCellSummary =
    | string
    | HTMLAnchorElement
    | { opener: HTMLButtonElement; select(): void };

// Row display uses returned Detail policy; child settings only govern editing.
// Keep native value access lazy so a concealed value is never formatted first.
const portalCellSummary = (
    displayConfig: unknown,
    format: (
        websiteCaption: string | null | undefined,
        isPresentationCurrent: () => boolean
    ) => PortalCellSummary,
    isCurrent: (includeCriteriaEditorEpoch?: boolean) => boolean,
    allowWebsiteButton: boolean
): PortalCellSummary => {
    const unavailable = 'Value unavailable';
    const mask = '••••••••';
    const readFlags = (config: Record<string, unknown>) => [
        config.obscurePassword,
        config.maskPasswordOnLoginScreen,
        config.hideAttachmentName,
        config.displayAsButton,
        config.displayAsAttachments,
    ];
    const sameFlags = (before: unknown[], after: unknown[]) =>
        before.every((flag, index) => Object.is(flag, after[index]));
    try {
        const policy = (includeCriteriaEditorEpoch = true) => {
            if (!isCurrent(includeCriteriaEditorEpoch)) return null;
            if (displayConfig == null)
                return {
                    type: 'plain',
                    flags: Array(5).fill(undefined),
                };
            if (!isObject(displayConfig)) return null;
            const flags = readFlags(displayConfig);
            if (
                flags
                    .slice(0, 2)
                    .some(
                        (flag) =>
                            flag !== undefined && typeof flag !== 'boolean'
                    ) ||
                !isCurrent(includeCriteriaEditorEpoch)
            )
                return null;
            if (flags[0] === true || flags[1] === true)
                return { type: 'masked', flags };
            if (
                allowWebsiteButton &&
                flags[3] === true &&
                (flags[4] === undefined || flags[4] === false)
            ) {
                const caption = displayConfig.validUrlButtonLabel;
                if (
                    !sameFlags(flags, readFlags(displayConfig)) ||
                    !isCurrent(includeCriteriaEditorEpoch)
                )
                    return null;
                return {
                    type: 'website-button',
                    flags,
                    caption: typeof caption === 'string' ? caption : null,
                };
            }
            return {
                type: flags
                    .slice(3)
                    .some((flag) => flag !== undefined && flag !== false)
                    ? 'unavailable'
                    : 'plain',
                flags,
            };
        };
        const before = policy();
        if (before === null || before.type === 'unavailable')
            return unavailable;
        if (before.type === 'masked') return mask;
        const samePresentation = (after: ReturnType<typeof policy>) =>
            after !== null &&
            before.type === after.type &&
            before.caption === after.caption &&
            sameFlags(before.flags, after.flags);
        const content = format(before.caption, () =>
            samePresentation(policy(false))
        );
        const after = policy();
        if (after === null || after.type === 'unavailable') return unavailable;
        if (after.type === 'masked') return mask;
        if (!samePresentation(after)) return unavailable;
        return content;
    } catch {
        return unavailable;
    }
};

const portalSummaryCell = (
    summary: PortalCellSummary
): { cell: HTMLTableCellElement; selectRating?: () => void } => {
    const cell = element(
        'td',
        typeof summary === 'string' ? summary : undefined
    );
    if (typeof summary === 'string') return { cell };
    if ('opener' in summary) {
        cell.append(summary.opener);
        cell.addEventListener('click', (event) => {
            if (event.target === cell) summary.select();
        });
        return { cell, selectRating: summary.select };
    }
    cell.append(summary);
    return { cell };
};

// A deliberately plain Portal presentation, not a Form policy or an uploader.
// Returned native metadata stays untouched and is never serialized into the DOM.
const attachmentSummary = (value: unknown, displayConfig: unknown): string => {
    if (
        value == null ||
        (typeof value === 'string' && value.trim() === '') ||
        (Array.isArray(value) && value.length === 0)
    )
        return '';
    if (!Array.isArray(value)) return 'Attachment presentation unavailable';
    const showNames =
        isObject(displayConfig) && displayConfig.hideAttachmentName === false;
    const lines: string[] = [];
    for (let index = 0; index < value.length; index += 1) {
        const attachment: unknown = value[index];
        if (
            !Object.hasOwn(value, index) ||
            !isObject(attachment) ||
            typeof attachment.url !== 'string' ||
            'label' in attachment ||
            (attachment.filename !== undefined &&
                typeof attachment.filename !== 'string')
        )
            return 'Attachment presentation unavailable';
        lines.push(
            showNames &&
                typeof attachment.filename === 'string' &&
                attachment.filename.trim() !== ''
                ? attachment.filename
                : 'Attachment'
        );
    }
    return lines.join('\n');
};

// The canonical grid route denies conditional fields/options and active linked
// filters, even when an option entry only supplies a display label. Static UI
// policy must not present those configurations as eligible inline writes.
const hasInlineBlockingConfig = (
    config: RuntimeFieldSchema['miniExtConfig']
): boolean =>
    config != null &&
    (('conditionalFields' in config &&
        config.conditionalFields != null &&
        config.conditionalFields.conditions.length !== 0) ||
        ('conditionsForOptions' in config &&
            config.conditionsForOptions != null &&
            config.conditionsForOptions.length !== 0) ||
        ('filterLinkedRecordsConditionFields' in config &&
            (!('filterLinkedRecordsToggle' in config) ||
                config.filterLinkedRecordsToggle !== false) &&
            config.filterLinkedRecordsConditionFields != null));

const canShowCheckboxButtonCaption = (
    displayConfig: Record<string, unknown>,
    checked: boolean
): boolean => {
    const conditions = displayConfig.conditionalFields;
    const optionConditions = displayConfig.conditionsForOptions;
    return (
        !displayConfig.enableCalendlyIntegration &&
        !displayConfig.readOnly &&
        // Native treats an unset or unchecked Checkbox as empty.
        (displayConfig.hideFieldIfEmpty !== true || checked) &&
        (conditions == null ||
            (isObject(conditions) && Array.isArray(conditions.conditions))) &&
        (optionConditions == null || Array.isArray(optionConditions)) &&
        !hasInlineBlockingConfig(
            displayConfig as RuntimeFieldSchema['miniExtConfig']
        )
    );
};

const customViews = (
    page: PortalLoadedResult,
    fieldId: string
): { views: CustomView[]; legacy: boolean; unavailable: boolean } => {
    const result = evaluatePortalViewAvailability({
        portal: page,
        portalFieldId: fieldId,
    });
    return {
        ...result,
        views: result.views.map(({ id, config }) => ({ id, config })),
    };
};
const configuredChildId = (
    config: PortalFieldConfig | undefined,
    creating: boolean
): string | null => {
    if (config == null) return null;
    if (
        creating &&
        config.layout !== 'form' &&
        config.allowCreatingRecords !== true
    )
        return null;
    if (!creating && config.allowEditingRecords !== true) return null;
    const sameForm =
        config.allowEditingRecords === true &&
        config.allowCreatingRecords === true &&
        (config.formsForEditingAndCreating == null ||
            config.formsForEditingAndCreating === 'same-form') &&
        (!creating || config.layout !== 'form');
    const value = sameForm
        ? config.extensionIdForCreatingAndEditing
        : creating
          ? config.extensionIdForCreating
          : config.extensionIdForEditing;
    return typeof value === 'string' && value !== '' ? value : null;
};
const detailFields = (
    value: RuntimeLinkedRecordDetailField[] | undefined,
    rawDetails: RuntimeLinkedRecordDetailField[] | undefined,
    tableId: string,
    tables: PortalCollectionSnapshot['tableIdsToLinkedTableStates']
): DetailField[] => {
    if (!Array.isArray(value) || !Array.isArray(rawDetails)) return [];
    // Count the selected raw projection before considering visible descriptors.
    // Hidden siblings still make a field identity ambiguous.
    const detailCounts = new Map<string, number>();
    for (const field of rawDetails) {
        if (isObject(field) && typeof field.fieldId === 'string')
            detailCounts.set(
                field.fieldId,
                (detailCounts.get(field.fieldId) ?? 0) + 1
            );
    }
    const tableFields = tables[tableId]?.airtableFields;
    if (!Array.isArray(tableFields)) return [];
    const returnedFields = Object.values(tables).flatMap((table) =>
        Array.isArray(table?.airtableFields) ? table.airtableFields : []
    );
    return value.flatMap((field): DetailField[] => {
        if (
            !isObject(field) ||
            typeof field.fieldId !== 'string' ||
            field.isHidden === true
        )
            return [];
        const matches = tableFields.filter(
            (entry) => isObject(entry) && entry.id === field.fieldId
        );
        if (
            detailCounts.get(field.fieldId) !== 1 ||
            matches.length !== 1 ||
            returnedFields.filter(
                (entry) => isObject(entry) && entry.id === field.fieldId
            ).length !== 1
        )
            return [];
        const airtableField = matches[0];
        if (!isObject(airtableField.config)) return [];
        const child = field.childFormField;
        if (
            child != null &&
            (!isObject(child) ||
                !isObject(child.idOrName) ||
                child.idOrName.type !== 'id' ||
                child.idOrName.id !== field.fieldId ||
                !isObject(child.config) ||
                child.config.type !== airtableField.config.type)
        )
            return [];
        // Inline authorization uses the child Form config when present,
        // including its defaults, and otherwise the published detail config.
        // The editing-membership flag is not an additional admission gate.
        const config =
            child != null ? child.config.config : field.miniExtConfig;
        const miniExtConfig = isObject(config) ? config : undefined;
        return [
            {
                fieldId: field.fieldId,
                airtableField,
                title:
                    typeof field.titleOverride === 'string'
                        ? field.titleOverride
                        : null,
                miniExtConfig,
                // Returned display policy merges child defaults then Portal
                // overrides. The child-first config above is write authority.
                displayConfig: field.miniExtConfig,
                inlineEditable:
                    (miniExtConfig === undefined ||
                        !('readOnly' in miniExtConfig) ||
                        miniExtConfig.readOnly !== true) &&
                    !hasInlineBlockingConfig(miniExtConfig),
            },
        ];
    });
};

type AdjacentLoad = {
    owner: PortalCollection;
    signal: AbortSignal;
    isCurrent(): boolean;
    cancel(): void;
};

type DuplicateLoad = {
    owner: PortalCollection;
    sourceRecordId: string;
    prefill: PortalDuplicatePrefill;
    isCurrent(): boolean;
};

export type PortalEditNavigation = {
    frame(
        sourceExtensionSessionId: string
    ): PortalSidePanelNavigationFrame | null;
    isCurrent(request: PortalSidePanelNavigationRequest): boolean;
    open(
        request: PortalSidePanelNavigationRequest,
        sourceCurrent: () => boolean,
        cancel: () => void
    ): Promise<void>;
};

export type PortalFormOpener = {
    button: HTMLButtonElement;
    recordTitle?: string;
    canRestoreFocus?(): boolean;
    navigation?: PortalEditNavigation;
    arrivedFromAdjacent?: boolean;
    duplicate?: {
        sourceRecordId: string;
        copiedFieldIds: readonly string[];
        retainedFieldIds: readonly string[];
    };
};

const gridColumnLabel = (column: DetailField): string =>
    column.title ?? column.airtableField.name ?? column.fieldId;

const uniquePrimaryField = (
    fields: readonly RuntimeAirtableField[],
    configuredPrimary: string | null | undefined
): RuntimeAirtableField | undefined => {
    const matches = fields.filter(
        (field) =>
            isObject(field) &&
            (configuredPrimary != null
                ? field.id === configuredPrimary
                : field.isPrimaryField === true)
    );
    const field = matches.length === 1 ? matches[0] : undefined;
    return typeof field?.id === 'string' && field.id !== '' ? field : undefined;
};

const hasGridPrimary = (
    fields: readonly RuntimeAirtableField[],
    details: readonly RuntimeLinkedRecordDetailField[] | undefined,
    configuredPrimary: string | null | undefined
): boolean => {
    const primary = uniquePrimaryField(fields, configuredPrimary);
    if (primary === undefined) return false;
    // A schema-only primary is valid. Count all overrides, even hidden ones.
    return (
        (details?.filter(
            (detail) => isObject(detail) && detail.fieldId === primary.id
        ).length ?? 0) <= 1
    );
};

const storedGridColumns = (key: string): Set<string> => {
    try {
        const raw = document.defaultView?.localStorage.getItem(key);
        const value: unknown = raw == null ? null : JSON.parse(raw);
        if (Array.isArray(value))
            return new Set(value.filter((id) => typeof id === 'string'));
    } catch {
        // Storage can be unavailable or contain an invalid preference.
    }
    return new Set();
};

const saveGridColumns = (key: string, hidden: ReadonlySet<string>): void => {
    try {
        document.defaultView?.localStorage.setItem(
            key,
            JSON.stringify([...hidden])
        );
    } catch {
        // The open Portal can still use its in-memory preference.
    }
};

const mountGridColumnWidths = (
    table: HTMLTableElement,
    headers: readonly HTMLTableCellElement[],
    columns: readonly DetailField[],
    scope: readonly [portalId: string, fieldId: string, viewId: string],
    isCurrent: () => boolean
): (() => void) => {
    const document = table.ownerDocument;
    const view = document.defaultView;
    const container = table.parentElement!;
    const measureContainer = () => container.getBoundingClientRect().width;
    let containerWidth = measureContainer();
    const group = element('colgroup');
    const sizes = headers.map(() => element('col'));
    group.append(...sizes);
    const minimums = headers.map((header) => {
        const css = view?.getComputedStyle(header);
        return [css?.paddingLeft, css?.paddingRight].reduce<number>(
            (total, value) => total + (Number.parseFloat(value ?? '') || 0),
            0
        );
    });
    const readWidths = (): number[] =>
        headers.map(
            (header) =>
                header.getBoundingClientRect().width ||
                header.clientWidth ||
                200
        );
    const keys = columns.map((column) =>
        [
            'portalGridPreference-v1',
            'column-width',
            ...scope,
            column.fieldId,
        ].join(':')
    );
    let widths: readonly number[] | null = null;
    let gesture: {
        index: number;
        previous: readonly number[] | null;
        measuring: readonly number[];
        width: number;
        cleanup(): void;
    } | null = null;
    let retired = false;

    const handles = columns.map((column, index) => {
        const header = headers[index]!;
        const title =
            gridColumnLabel(column).trim() ||
            column.airtableField.name?.trim() ||
            column.fieldId;
        const caption = element(
            'span',
            header.textContent ?? '',
            'portal-grid-column-caption'
        );
        const handle = element('span', undefined, 'portal-grid-column-resize');
        handle.tabIndex = 0;
        handle.setAttribute('role', 'separator');
        handle.setAttribute('aria-label', `Resize ${title}`);
        handle.setAttribute('aria-orientation', 'vertical');
        header.classList.add('portal-grid-resizable-header');
        header.replaceChildren(caption, handle);
        return handle;
    });
    const updateValues = (): void => {
        const values = headers.map(
            (header, index) => header.clientWidth || widths?.[index] || 200
        );
        const total = values.reduce((sum, width) => sum + width, 0);
        handles.forEach((handle, index) => {
            const width = Math.round(values[index]!);
            handle.setAttribute(
                'aria-valuenow',
                String(Math.round((100 * width) / total))
            );
            handle.setAttribute('aria-valuetext', `${width} px`);
        });
    };
    const setLayout = (values: readonly number[] | null): void => {
        widths = values;
        if (values === null) {
            group.remove();
            table.classList.remove('portal-grid-fixed-widths');
            table.style.removeProperty('width');
            return;
        }
        for (const [index, width] of values.entries())
            sizes[index]!.style.width = `${width}px`;
        table.style.width = `${values.reduce((sum, width) => sum + width, 0)}px`;
        table.classList.add('portal-grid-fixed-widths');
        if (!group.parentElement) table.prepend(group);
    };
    const apply = (values: readonly number[] | null): void => {
        setLayout(values);
        updateValues();
    };
    const ownsTable = (): boolean =>
        !retired &&
        table.isConnected &&
        table.parentElement === container &&
        isCurrent();
    const admitted = (index: number): boolean =>
        ownsTable() &&
        handles[index]!.parentElement === headers[index] &&
        table.contains(handles[index]!);
    const begin = (index: number, cleanup: () => void): void => {
        refreshContainer();
        gesture = {
            index,
            previous: widths,
            measuring: widths ?? readWidths(),
            width: headers[index]!.clientWidth,
            cleanup,
        };
    };
    const resize = (delta: number): void => {
        refreshContainer();
        if (!gesture) return;
        const { index, measuring } = gesture;
        gesture.width = Math.max(minimums[index]!, gesture.width + delta);
        const next = [...measuring];
        next[index] = gesture.width;
        apply(next);
    };
    const end = (save: boolean): void => {
        // A release can arrive before ResizeObserver delivers the size change.
        if (save) refreshContainer();
        const completed = gesture;
        if (completed === null) return;
        gesture = null;
        completed.cleanup();
        const { index, previous, measuring } = completed;
        if (!save || !admitted(index)) {
            if (widths !== previous) apply(previous);
            return;
        }
        // For this table the cell's horizontal padding is already included in
        // clientWidth, and its border is vertical only. Persist the real width,
        // which can be larger than the request at the layout's minimum.
        const settled = headers[index]!.clientWidth;
        if (!Number.isFinite(settled) || settled <= 0) {
            if (widths !== previous) apply(previous);
            return;
        }
        const next = [...measuring];
        next[index] = settled;
        stored[index] = settled;
        apply(next);
        try {
            view?.localStorage.setItem(keys[index]!, String(settled));
        } catch {
            // The current table remains resized if storage is unavailable.
        }
    };
    handles.forEach((handle, index) => {
        const held = new Set<string>();
        handle.addEventListener('pointerdown', (event) => {
            if (event.button !== 0 || gesture !== null || !admitted(index))
                return;
            event.preventDefault();
            event.stopPropagation();
            handle.focus({ preventScroll: true });
            const pointer = event.pointerId;
            let last = event.clientX;
            const direction =
                view?.getComputedStyle(handle).direction === 'rtl' ? -1 : 1;
            const move = (next: PointerEvent) => {
                if (next.pointerId !== pointer) return;
                if (!admitted(index)) {
                    end(false);
                    return;
                }
                next.preventDefault();
                if (next.clientX !== last)
                    resize((next.clientX - last) * direction);
                last = next.clientX;
            };
            const release = (next: PointerEvent) => {
                if (next.pointerId === pointer) end(true);
            };
            const cancel = (next: PointerEvent) => {
                if (next.pointerId === pointer) end(false);
            };
            const blur = () => end(false);
            begin(index, () => {
                document.removeEventListener('pointermove', move);
                document.removeEventListener('pointerup', release);
                document.removeEventListener('pointercancel', cancel);
                handle.removeEventListener('lostpointercapture', cancel);
                view?.removeEventListener('blur', blur);
                if (handle.hasPointerCapture?.(pointer))
                    handle.releasePointerCapture(pointer);
            });
            document.addEventListener('pointermove', move, { passive: false });
            document.addEventListener('pointerup', release);
            document.addEventListener('pointercancel', cancel);
            handle.addEventListener('lostpointercapture', cancel);
            view?.addEventListener('blur', blur);
            try {
                handle.setPointerCapture?.(pointer);
            } catch {
                // Synthetic pointer events are not eligible for browser capture.
            }
        });
        handle.addEventListener('keydown', (event) => {
            if (event.altKey || event.metaKey || event.ctrlKey) {
                if (held.has(event.code || event.key)) end(false);
                return;
            }
            if (event.key === 'Escape' && gesture?.index === index) {
                event.preventDefault();
                event.stopPropagation();
                end(false);
                return;
            }
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            const key = event.code || event.key;
            if (
                !admitted(index) ||
                (event.repeat && !held.has(key)) ||
                (gesture !== null && !held.size)
            )
                return;
            event.preventDefault();
            event.stopPropagation();
            if (gesture === null) begin(index, () => held.clear());
            held.add(key);
            resize(
                (event.key === 'ArrowRight' ? 1 : -1) *
                    (event.shiftKey ? 10 : 1)
            );
        });
        handle.addEventListener('keyup', (event) => {
            if (!held.has(event.code || event.key)) return;
            if (event.altKey || event.metaKey || event.ctrlKey) {
                end(false);
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            end(true);
        });
        handle.addEventListener('blur', () => {
            if (held.size) end(false);
        });
    });

    const stored = keys.map((key) => {
        try {
            const raw = view?.localStorage.getItem(key);
            if (raw == null) return null;
            const value: unknown = JSON.parse(raw);
            const width = typeof value === 'string' ? Number(value) : value;
            return typeof width === 'number' &&
                Number.isFinite(width) &&
                width > 0
                ? width
                : null;
        } catch {
            return null;
        }
    });
    const restoreWidths = (): void => {
        const scrollLeft = container.scrollLeft;
        // Read the unsaved widths from the natural layout at this size, then
        // overlay the saved widths without replacing any focused elements.
        if (widths !== null) setLayout(null);
        if (stored.some((width) => width !== null)) {
            setLayout(
                readWidths().map((width, index) =>
                    Math.max(minimums[index]!, stored[index] ?? width)
                )
            );
            container.scrollLeft = scrollLeft;
        }
        updateValues();
    };
    const refreshContainer = (): void => {
        if (!ownsTable()) return;
        const measured = measureContainer();
        // Applying the widths can change the scroller's block size.
        if (measured === containerWidth) return;
        containerWidth = measured;
        end(false);
        restoreWidths();
    };
    restoreWidths();
    const observer = view?.ResizeObserver
        ? new view.ResizeObserver(refreshContainer)
        : undefined;
    observer?.observe(container);
    return () => {
        retired = true;
        observer?.disconnect();
        end(false);
        for (const handle of handles) handle.remove();
    };
};

const mountGridColumnChooser = (
    actions: HTMLElement,
    columns: readonly DetailField[],
    hidden: ReadonlySet<string>,
    ownsGrid: () => boolean,
    toggle: (fieldId: string) => void
) => {
    const label = 'Hide Columns';
    const dialog = element('dialog');
    dialog.setAttribute('aria-label', label);
    let retired = false;
    const isCurrent = () =>
        !retired &&
        opener.parentElement === actions &&
        opener.isConnected &&
        ownsGrid();
    const opener = button(label, () => {
        if (!isCurrent() || dialog.open) return;
        opener.focus();
        if (!isCurrent()) return;
        dialog.showModal();
        if (isCurrent()) switches[0]?.focus();
    });
    opener.setAttribute('aria-haspopup', 'dialog');
    const close = () => {
        if (!isCurrent() || !dialog.open) return;
        dialog.close();
        if (isCurrent()) opener.focus();
    };
    dialog.addEventListener('cancel', (event) => {
        event.preventDefault();
        close();
    });
    const list = element('ul');
    const switches = columns.map((column) => {
        const fieldId = column.fieldId;
        const title =
            gridColumnLabel(column).trim() ||
            column.airtableField.name?.trim() ||
            fieldId;
        const reflect = () => {
            const shown = !hidden.has(fieldId);
            choice.setAttribute('aria-checked', String(shown));
            choice.textContent = `${title} · ${shown ? 'Shown' : 'Hidden'}`;
        };
        const choice = button('', () => {
            if (!isCurrent() || !dialog.open) return;
            toggle(fieldId);
            reflect();
        });
        choice.setAttribute('role', 'switch');
        choice.setAttribute('aria-label', title);
        reflect();
        const item = element('li');
        item.append(choice);
        list.append(item);
        return choice;
    });
    dialog.append(element('h2', label), list, button('Close', close));
    actions.append(opener, dialog);
    return {
        isCurrent,
        destroy() {
            retired = true;
            // A retired dialog cannot restore focus to its old opener.
            opener.remove();
            dialog.remove();
        },
    };
};

export const createPortalView = (options: {
    page: PortalLoadedResult;
    client: MiniExtensionsClient;
    portalRecordLink?: string;
    getScope(): PortalOwnerScope;
    run: Run;
    status(message: string, error?: boolean): void;
    confirm(options: ConfirmationOptions): Promise<boolean>;
    /** Optional complete owned criteria; no implicit persistence or filter editor. */
    initialCriteria?: PortalCollectionCriteria;
    onEditFrameChange?(): void;
    recovery?: { journal: RecoveryJournal; owner: string };
    openChild(
        page: FormLoadedResult,
        context: SaveFormInput['context'],
        scope: ParentFormDraftScope,
        recovery?: {
            candidate?: RecoveryAttempt;
            newAttempt?: RecoveryAttempt;
            isCurrent(): boolean;
        },
        queries?: ChildQuerySnapshots,
        opener?: PortalFormOpener
    ): void;
}): PortalView => {
    const { run, status } = options;
    // Configuration stays detached; accepted parent data advances after a
    // successful child Save without changing this view's identity or settings.
    const page = structuredClone(options.page);
    const defaultWebsiteCaption = Object.hasOwn(
        websiteOpenLabels,
        page.language
    )
        ? websiteOpenLabels[page.language]
        : websiteOpenLabels.en;
    const eligibilityByField = new Map<
        string,
        ReturnType<typeof customViews>
    >();
    const availableViews = (fieldId: string) => {
        const accepted = eligibilityByField.get(fieldId);
        if (accepted != null) return accepted;
        const evaluated = customViews(page, fieldId);
        eligibilityByField.set(fieldId, evaluated);
        return evaluated;
    };
    const acceptParentData = (data: typeof page.payload.formRecord.data) => {
        page.payload.formRecord.data = structuredClone(data);
        options.page.payload.formRecord.data = structuredClone(data);
        eligibilityByField.clear();
        const previousView = viewSelect.value;
        fillViews();
        if (previousView !== viewSelect.value || !selectionAvailable()) reset();
    };
    const refreshedParentData = (record: AirtableRecord | null | undefined) => {
        try {
            if (
                !isObject(record) ||
                record.id !== page.payload.formRecord.recordId
            )
                return null;
            const fields = record.fields;
            return isObject(fields) ? structuredClone(fields) : null;
        } catch {
            return null;
        }
    };
    const card = element('section', undefined, 'card');
    card.append(element('h2', page.payload.extensionName ?? 'Custom Portal'));
    card.append(
        element(
            'p',
            `Signed in record: ${page.payload.formRecord.recordId}`,
            'hint'
        )
    );
    const fields = page.payload.fieldIdsInPortal.filter((fieldId) => {
        const schema = page.payload.fieldIdsToSchemas[fieldId];
        return (
            schema?.airtableField.id === fieldId &&
            schema.fieldType === schema.airtableField.config.type &&
            getPortalLinkedRecordFieldConfig(schema.airtableField) !== null
        );
    });
    const fieldSelect = element('select');
    const viewSelect = element('select');
    const searchTerms = new Map<string, string>();
    let searchControl: {
        label: HTMLLabelElement;
        fieldId: string;
        viewId: string;
        scope: PortalOwnerScope;
    } | null = null;
    for (const fieldId of fields) {
        const schema = page.payload.fieldIdsToSchemas[fieldId];
        fieldSelect.append(
            new Option(schema?.airtableField.name ?? fieldId, fieldId)
        );
    }
    const toolbar = element('div', undefined, 'toolbar');
    toolbar.append(
        labeled('Table', fieldSelect),
        labeled('Configured view', viewSelect)
    );
    card.append(toolbar);
    const eligibilityMessage = element('p', undefined, 'hint');
    eligibilityMessage.setAttribute('role', 'status');
    card.append(eligibilityMessage);
    const actions = element('div', undefined, 'actions');
    const results = element('div', undefined, 'table-scroll');
    const wideViewport =
        card.ownerDocument.defaultView?.matchMedia?.('(min-width: 640px)');
    const emptyRecords = element('p', undefined, 'hint');
    emptyRecords.dataset.portalEmptyRecords = '';
    emptyRecords.setAttribute('role', 'status');
    const sorting = element('section');
    const filtering = element('section');
    const cleanupPanel = element('section');
    cleanupPanel.setAttribute('aria-label', 'Portal criteria cleanup');
    const recoveryPanel = element('section');
    recoveryPanel.setAttribute('aria-label', 'Earlier request recovery');
    recoveryPanel.setAttribute('aria-live', 'polite');
    const editor = element('section');
    let editorControl: FieldControl | null = null;
    let cellOwner: PortalCellBinding | null = null;
    let ratingSelection: {
        form: HTMLFormElement;
        opener: HTMLButtonElement;
        range: HTMLInputElement;
    } | null = null;
    const cellJournal = options.recovery?.journal ?? new RecoveryJournal();
    const closeEditor = (): void => {
        const selected = ratingSelection;
        ratingSelection = null;
        cellOwner?.destroy();
        cellOwner = null;
        editorControl?.destroy();
        editorControl = null;
        selected?.form.remove();
        if (selected != null) selected.opener.hidden = false;
        editor.replaceChildren();
    };
    card.addEventListener('click', (event) => {
        if (
            ratingSelection !== null &&
            event.target instanceof Node &&
            !ratingSelection.opener.parentElement?.contains(event.target) &&
            !cellOwner?.binding.getSnapshot().pending
        )
            closeEditor();
    });
    card.append(
        actions,
        sorting,
        filtering,
        cleanupPanel,
        recoveryPanel,
        results,
        editor
    );
    let data: PortalCollectionSnapshot | null = null;
    let childTitles: PortalChildTitles | null = null;
    let dataScope: PortalOwnerScope | null = null;
    let collection: PortalCollection | null = null;
    let pendingRecordLink: string | undefined;
    let needsRefresh = false;
    let readRequired = false;
    let criteriaReadRequired = false;
    let destroyed = false;
    let criteriaEpoch = 0;
    let mountEpoch = 0;
    let sortEditor: PortalSortEditor | null = null;
    let filterEditor: PortalFilterEditor | null = null;
    let cleanupRequired = false;
    let columnChooser: ReturnType<typeof mountGridColumnChooser> | null = null;
    const hiddenColumnsByView = new Map<string, Set<string>>();
    const hiddenGridColumns = (key: string): Set<string> => {
        const cached = hiddenColumnsByView.get(key);
        if (cached !== undefined) return cached;
        const persisted = storedGridColumns(key);
        hiddenColumnsByView.set(key, persisted);
        return persisted;
    };
    const retireColumnChooser = (): void => {
        const previous = columnChooser;
        columnChooser = null;
        previous?.destroy();
    };
    let criteria: PortalCollectionCriteria = structuredClone(
        options.initialCriteria ?? {
            selectedCustomViewId: '',
            searchTerm: null,
            sortFieldsByEndUser: null,
            filtersByEndUser: null,
            searchParamsMap: {},
            supportsEndUserSortCleanup: true,
            supportsEndUserFilterCleanup: true,
        }
    );
    const retireCriteriaEditors = (): void => {
        mountEpoch += 1;
        const previous = sortEditor;
        sortEditor = null;
        if (previous?.type === 'ready') previous.destroy();
        const previousFilter = filterEditor;
        filterEditor = null;
        if (previousFilter?.type === 'ready') previousFilter.destroy();
        sorting.replaceChildren();
        filtering.replaceChildren();
    };
    const clearCleanup = (): void => {
        cleanupRequired = false;
        cleanupPanel.replaceChildren();
    };
    let disposeGridWidths: (() => void) | undefined;
    const retireGridWidths = (): void => {
        disposeGridWidths?.();
        disposeGridWidths = undefined;
    };
    let rowOpeners = new Map<string, PortalFormOpener>();
    const revokeRecordLinks = (): void => {
        for (const link of results.querySelectorAll<HTMLAnchorElement>(
            `a.${websiteLinkClass}[href], a.${gridButtonLinkClass}[href], a.${gridPhoneLinkClass}[href], a.${gridEmailLinkClass}[href]`
        )) {
            link.removeAttribute('href');
            link.inert = true;
        }
    };
    const retireCollection = (): void => {
        // Retire eligibility before abort callbacks can reenter.
        const previous = collection;
        collection = null;
        pendingRecordLink = undefined;
        retireGridWidths();
        childTitles = null;
        readRequired = true;
        emptyRecords.remove();
        revokeRecordLinks();
        next.disabled = true;
        create.disabled = true;
        retireColumnChooser();
        retireCriteriaEditors();
        clearCleanup();
        if (
            searchControl !== null &&
            !searchScopeIsCurrent(searchControl.scope)
        )
            syncSearch();
        previous?.destroy();
        options.onEditFrameChange?.();
    };
    const getCollection = (): PortalCollection => {
        if (destroyed) throw new Error('This Portal view has been replaced.');
        if (
            !selectionAvailable() ||
            criteria.selectedCustomViewId !== viewSelect.value
        )
            throw new Error(
                'Choose an available Portal view before loading records.'
            );
        return (collection ??= createPortalCollection({
            client: options.client,
            portal: page,
            portalFieldId: fieldSelect.value,
            criteria: structuredClone(criteria),
            getScope: options.getScope,
        }));
    };

    const schema = () => page.payload.fieldIdsToSchemas[fieldSelect.value];
    const config = (): PortalFieldConfig | undefined => schema()?.miniExtConfig;
    const field = () => schema()?.airtableField;
    const tableId = (): string | null =>
        getPortalLinkedRecordFieldConfig(field())?.options.linkedTableId ??
        null;
    const directRelationship = (): boolean =>
        schema()?.fieldType === AirtableFieldType.MULTIPLE_RECORD_LINKS;
    const creatingChildId = (): string | null =>
        directRelationship() ? configuredChildId(config(), true) : null;
    const recoveryScope = (childExtensionId: string): RecoveryScope | null =>
        options.recovery == null
            ? null
            : {
                  owner: options.recovery.owner,
                  parentFieldId: fieldSelect.value,
                  tableId: tableId(),
                  childExtensionId,
                  context: 'modal',
              };
    const pendingForField = (): RecoveryAttempt[] => {
        const scope = recoveryScope(creatingChildId() ?? '');
        return scope == null
            ? []
            : options
                  .recovery!.journal.unknown(scope.owner)
                  .filter(
                      (attempt) =>
                          sameRecoveryRelationship(attempt.scope, scope) &&
                          attempt.acknowledgment === 'none'
                  );
    };
    const canDuplicate = (): boolean => {
        const settings = config();
        return (
            (layoutSetting('layout') ?? 'grid') === 'grid' &&
            selectedView()?.config?.disableEditingForCustomView !== true &&
            settings?.hideViewButton !== true &&
            settings?.allowDuplicatingRecords === true &&
            configuredChildId(settings, false) != null &&
            creatingChildId() != null &&
            !pendingForField().some((attempt) => attempt.recordId == null)
        );
    };
    const renderRecovery = (): void => {
        recoveryPanel.replaceChildren();
        const unknown =
            options.recovery?.journal.unknown(options.recovery.owner) ?? [];
        if (unknown.length === 0) return;
        recoveryPanel.append(element('h3', 'Earlier outcome not confirmed'));
        for (const attempt of unknown)
            recoveryPanel.append(
                element(
                    'p',
                    `${attempt.id}: the earlier ${attempt.operation} may have completed. Its outcome remains unconfirmed.${
                        attempt.acknowledgment === 'existing-request'
                            ? ' You chose to use an existing request; that is not confirmation of the earlier save.'
                            : attempt.acknowledgment === 'new-intent'
                              ? ' You chose a separate new request; the earlier attempt will not be replayed.'
                              : ''
                    }`
                )
            );
        recoveryPanel.append(
            element(
                'p',
                'Check the latest requests, then open a request you recognize. Matching text or a missing result cannot confirm whether the earlier save completed.'
            ),
            button('Check latest requests', () => fetchRecords(false))
        );
    };
    const selectedView = () =>
        availableViews(fieldSelect.value).views.find(
            (view) => view.id === viewSelect.value
        );
    const selectionAvailable = (): boolean => {
        const available = availableViews(fieldSelect.value);
        return available.legacy
            ? viewSelect.value === ''
            : available.views.some((view) => view.id === viewSelect.value);
    };
    const searchEnabled = (): boolean => {
        const view = selectedView()?.config;
        const hide =
            view?.viewBehavior === 'custom'
                ? view.hideSearchBarForPortal
                : config()?.hideSearchBarForPortal;
        return selectionAvailable() && hide !== true;
    };
    const searchScopeIsCurrent = (scope: PortalOwnerScope): boolean => {
        const current = options.getScope();
        return (
            current.ownerId === scope.ownerId &&
            current.revision === scope.revision
        );
    };
    const retireSearch = (): void => {
        const previous = searchControl;
        searchControl = null;
        previous?.label.remove();
    };
    const syncSearch = (): void => {
        const fieldId = fieldSelect.value;
        const viewId = viewSelect.value;
        const enabled = !destroyed && searchEnabled();
        if (
            enabled &&
            searchControl?.fieldId === fieldId &&
            searchControl.viewId === viewId &&
            searchScopeIsCurrent(searchControl.scope)
        )
            return;
        retireSearch();
        if (!enabled) return;

        const input = element('input');
        input.placeholder = 'Search this table';
        input.maxLength = 1000;
        input.value = searchTerms.get(fieldId) ?? '';
        const control = {
            label: labeled('Search', input),
            fieldId,
            viewId,
            scope: { ...options.getScope() },
        };
        const current = () =>
            searchControl === control &&
            !destroyed &&
            card.isConnected &&
            input.isConnected &&
            !input.closest('[inert]') &&
            fieldSelect.value === fieldId &&
            viewSelect.value === viewId &&
            searchScopeIsCurrent(control.scope) &&
            searchEnabled();
        input.addEventListener('input', () => {
            if (!current()) return;
            searchTerms.set(fieldId, input.value);
            reset();
        });
        input.addEventListener('keydown', (event) => {
            if (event.key !== 'Enter' || !current()) return;
            event.preventDefault();
            fetchRecords(false);
        });
        searchControl = control;
        toolbar.append(control.label);
    };
    const configuredTitleField = () => {
        const view = selectedView()?.config;
        return view?.viewBehavior === 'custom'
            ? view.customPrimaryField
            : config()?.customPrimaryField;
    };
    const titleFieldId = (): string | null => {
        const configured = configuredTitleField();
        return typeof configured === 'string' ? configured : null;
    };
    // Custom views replace these layout settings, including omitted values.
    const layoutSetting = (
        key: keyof Pick<
            PortalFieldConfig,
            | 'layout'
            | 'disableInlineEdit'
            | 'allowUsersToUnlinkRecords'
            | 'kanbanCategoryField'
        >
    ) =>
        data != null
            ? data.layoutSettings[key]
            : selectedView()?.config?.viewBehavior === 'custom'
              ? selectedView()?.config?.[key]
              : config()?.[key];
    const isReadOnlyRecordLayout = (layout: unknown, allowEditing: boolean) =>
        (layout === 'grid' || layout === 'list') &&
        (!allowEditing ||
            ((layout === 'list' ||
                layoutSetting('disableInlineEdit') === true) &&
                configuredChildId(config(), false) == null &&
                (!directRelationship() ||
                    layoutSetting('allowUsersToUnlinkRecords') !== true))) &&
        creatingChildId() == null;
    const usesMobileList = (layout: unknown, view?: CustomView['config']) =>
        layout === 'grid' &&
        isReadOnlyRecordLayout(
            layout,
            view?.disableEditingForCustomView !== true
        ) &&
        (view?.viewBehavior === 'custom' ? view : config())
            ?.onMobileShowRecordsAs !== 'grid';
    const fillViews = (): void => {
        const previousView = viewSelect.value;
        const available = availableViews(fieldSelect.value);
        viewSelect.replaceChildren();
        for (const view of available.views) {
            viewSelect.append(
                new Option(
                    typeof view.config?.name === 'string'
                        ? view.config.name
                        : 'Default view',
                    view.id
                )
            );
        }
        if (available.legacy)
            viewSelect.append(new Option('Legacy default view', ''));
        const retainsPrevious = Array.from(viewSelect.options).some(
            (option) => option.value === previousView
        );
        // Set the choice before capturing criteria, including before mounting.
        // An implicit first-option selection must not change that identity later.
        viewSelect.value = retainsPrevious
            ? previousView
            : (viewSelect.options[0]?.value ?? '');
        const empty = viewSelect.options.length === 0;
        viewSelect.disabled = empty;
        first.disabled = empty;
        eligibilityMessage.textContent = [
            empty ? 'No available views for this table.' : '',
            available.unavailable
                ? 'Some configured views are unavailable because their conditions could not be evaluated.'
                : '',
        ]
            .filter(Boolean)
            .join(' ');
        eligibilityMessage.hidden = eligibilityMessage.textContent === '';
    };
    const reset = (): void => {
        syncSearch();
        criteriaEpoch += 1;
        criteria = {
            ...structuredClone(criteria),
            selectedCustomViewId: viewSelect.value,
            searchTerm:
                searchControl === null
                    ? null
                    : searchTerms.get(fieldSelect.value) || null,
        };
        cancelConfirmation();
        retireCollection();
        readRequired = criteriaReadRequired;
        data = null;
        dataScope = null;
        closeEditor();
        results.replaceChildren(
            element('p', 'Choose Load records to fetch this view.', 'hint')
        );
        next.disabled = true;
        create.disabled =
            readRequired ||
            needsRefresh ||
            !selectionAvailable() ||
            creatingChildId() == null;
        renderRecovery();
    };

    // Apply/cleanup must not use reset(), which permits ordinary initial Create.
    const awaitExplicitRead = (): void => {
        criteriaReadRequired = true;
        retireCollection();
        closeEditor();
        data = null;
        dataScope = null;
        results.replaceChildren(
            element(
                'p',
                'Criteria changed. Choose Load records before opening or editing records.',
                'hint'
            )
        );
    };
    const mountCriteriaEditors = (): void => {
        retireCriteriaEditors();
        if (
            data == null ||
            collection == null ||
            readRequired ||
            !card.isConnected
        )
            return;
        const acceptedCollection = collection;
        const acceptedSnapshot = data;
        const acceptedEpoch = mountEpoch;
        const acceptedCriteriaEpoch = criteriaEpoch;
        const scope = { ...options.getScope() };
        const owned = (): boolean => {
            const current = options.getScope();
            return (
                !destroyed &&
                card.isConnected &&
                collection === acceptedCollection &&
                data === acceptedSnapshot &&
                mountEpoch === acceptedEpoch &&
                criteriaEpoch === acceptedCriteriaEpoch &&
                !readRequired &&
                current.ownerId === scope.ownerId &&
                current.revision === scope.revision &&
                selectionAvailable() &&
                acceptedCollection.isCurrent()
            );
        };
        sortEditor = mountPortalSortEditor({
            portal: page,
            portalFieldId: fieldSelect.value,
            criteria,
            snapshot: acceptedSnapshot,
            isCurrent: owned,
            onApply: (nextCriteria) => {
                if (!owned()) return;
                criteria = structuredClone(nextCriteria);
                criteriaEpoch += 1;
                awaitExplicitRead();
                status(
                    'Sort applied. Choose Load records to fetch the new order.'
                );
            },
        });
        sorting.append(
            sortEditor.type === 'ready'
                ? sortEditor.node
                : element('p', sortEditor.diagnostic, 'hint')
        );
        filterEditor = mountPortalScalarFilterEditor({
            portal: page,
            portalFieldId: fieldSelect.value,
            criteria,
            snapshot: acceptedSnapshot,
            isCurrent: owned,
            onApply: (nextCriteria) => {
                if (!owned()) return;
                criteria = structuredClone(nextCriteria);
                criteriaEpoch += 1;
                awaitExplicitRead();
                status(
                    'Filter applied. Choose Load records to fetch matching records.'
                );
            },
        });
        filtering.append(
            filterEditor.type === 'ready'
                ? filterEditor.node
                : element('p', filterEditor.diagnostic, 'hint')
        );
    };
    const proposeCleanup = (
        owner: PortalCollection,
        raw: import('@miniextensions/sdk').ListPortalLinkedRecordsResult
    ): void => {
        const proposal = structuredClone(raw);
        const acceptedCriteria = structuredClone(criteria);
        const epoch = criteriaEpoch;
        const scope = { ...options.getScope() };
        const owned = (): boolean => {
            const current = options.getScope();
            return (
                !destroyed &&
                card.isConnected &&
                collection === owner &&
                criteriaEpoch === epoch &&
                owner.isCurrent() &&
                current.ownerId === scope.ownerId &&
                current.revision === scope.revision &&
                selectionAvailable()
            );
        };
        // Cleanup is not an empty successful read and grants no actions.
        criteriaReadRequired = true;
        readRequired = true;
        revokeRecordLinks();
        next.disabled = true;
        create.disabled = true;
        closeEditor();
        data = null;
        dataScope = null;
        results.replaceChildren(
            element(
                'p',
                'The server returned a criteria cleanup proposal, not records.'
            )
        );
        clearCleanup();
        cleanupRequired = true;
        const replacements = {
            ...(proposal.endUserSortCleanup === undefined
                ? {}
                : {
                      sortFieldsByEndUser:
                          proposal.endUserSortCleanup.sortFields,
                  }),
            ...(proposal.endUserFilterCleanup === undefined
                ? {}
                : { filtersByEndUser: proposal.endUserFilterCleanup.filters }),
        };
        cleanupPanel.append(
            element('pre', JSON.stringify(replacements, null, 2))
        );
        cleanupPanel.append(
            button('Review criteria cleanup', () => {
                if (!owned()) return;
                void (async () => {
                    const yes = await options.confirm({
                        title: 'Accept criteria cleanup?',
                        message: JSON.stringify(replacements, null, 2),
                        confirmLabel: 'Accept criteria cleanup',
                    });
                    if (!yes || !owned()) return;
                    criteria = {
                        ...acceptedCriteria,
                        ...structuredClone(replacements),
                    };
                    criteriaEpoch += 1;
                    awaitExplicitRead();
                    status(
                        'Cleanup accepted. Choose Load records; another cleanup proposal may follow.'
                    );
                })().catch(() => {
                    if (owned())
                        status(
                            'Cleanup confirmation failed. Review the proposal again.',
                            true
                        );
                });
            })
        );
        status(
            'Saved sorts or filters need cleanup. Review the returned proposal before loading again.',
            true
        );
    };

    const editNavigation = (
        recordId: string,
        childId: string
    ): PortalEditNavigation => {
        const fieldId = fieldSelect.value;
        const viewId = viewSelect.value;
        const source = options.getScope();
        const blocked = (id: string) => {
            const scope = recoveryScope(childId);
            return (
                scope != null &&
                options.recovery?.journal.blocking(scope, id) != null
            );
        };
        const frame = (
            sourceExtensionSessionId: string
        ): PortalSidePanelNavigationFrame | null => {
            const owner = options.getScope();
            if (
                destroyed ||
                readRequired ||
                needsRefresh ||
                data == null ||
                collection == null ||
                !collection.isCurrent() ||
                owner.ownerId !== source.ownerId ||
                owner.revision !== source.revision ||
                fieldSelect.value !== fieldId ||
                viewSelect.value !== viewId ||
                !selectionAvailable() ||
                selectedView()?.config?.disableEditingForCustomView === true ||
                configuredChildId(config(), false) !== childId ||
                blocked(recordId)
            )
                return null;
            const index = data.recordIds.indexOf(recordId);
            if (index < 0 || !rowOpeners.has(recordId)) return null;
            const available = (id: string | undefined) =>
                id != null && rowOpeners.has(id) && !blocked(id) ? id : null;
            return {
                ownerToken: data,
                sourceExtensionSessionId,
                sourceRecordId: recordId,
                previousRecordId: available(data.recordIds[index - 1]),
                nextRecordId: available(data.recordIds[index + 1]),
            };
        };
        const isCurrent = (request: PortalSidePanelNavigationRequest) => {
            const current = frame(request.sourceExtensionSessionId);
            return (
                !request.signal.aborted &&
                current != null &&
                request.ownerToken === current.ownerToken &&
                request.sourceRecordId === current.sourceRecordId &&
                request.recordId ===
                    (request.type === 'next'
                        ? current.nextRecordId
                        : current.previousRecordId)
            );
        };
        return {
            frame,
            isCurrent,
            async open(request, sourceCurrent, cancel) {
                const owner = collection;
                const opener = rowOpeners.get(request.recordId);
                const accepted = () =>
                    sourceCurrent() &&
                    collection === owner &&
                    isCurrent(request);
                if (owner == null || opener == null || !accepted()) return;
                await openChild(request.recordId, undefined, opener, {
                    owner,
                    signal: request.signal,
                    isCurrent: accepted,
                    cancel,
                });
            },
        };
    };

    const openChild = async (
        recordId: string | null,
        candidate?: RecoveryAttempt,
        opener?: PortalFormOpener,
        adjacent?: AdjacentLoad,
        duplicate?: DuplicateLoad
    ): Promise<void> => {
        if (!selectionAvailable()) {
            status(
                'Choose an available Portal view before opening a child Form.',
                true
            );
            return;
        }
        const creating = recordId == null;
        const childId = creating
            ? creatingChildId()
            : configuredChildId(config(), false);
        if (needsRefresh || readRequired) {
            status(
                needsRefresh
                    ? 'Reload the Portal before opening a child Form.'
                    : 'Load a fresh Portal view before opening a child Form.',
                true
            );
            return;
        }
        if (childId == null) {
            status('No child Form is configured for this action.', true);
            return;
        }
        if (
            destroyed ||
            (adjacent == null ? !card.isConnected : !adjacent.isCurrent())
        )
            return;
        if (duplicate && (!creating || !duplicate.isCurrent())) return;
        const before = adjacent?.owner ?? duplicate?.owner ?? getCollection();
        const prior =
            creating && duplicate == null
                ? pendingForField().find((attempt) => attempt.recordId == null)
                : candidate;
        if (
            candidate != null &&
            (!data?.recordIds.includes(recordId!) ||
                !pendingForField().includes(candidate))
        )
            return;
        if (prior?.flight) {
            status(
                'Wait for the browser action to stop, then check the latest requests. The server outcome may still be unknown.',
                true
            );
            return;
        }
        if (creating && prior != null) {
            if (
                !(await options.confirm({
                    title: 'Start a separate request?',
                    message:
                        'The earlier request may still have saved. Starting another could create a duplicate. This opens a fresh form without copying earlier edits or files and does not retry the earlier attempt.',
                    confirmLabel: 'Start separate request',
                }))
            )
                return;
            if (
                destroyed ||
                !card.isConnected ||
                collection !== before ||
                !before.isCurrent() ||
                prior.flight ||
                prior.outcome !== 'unknown' ||
                prior.acknowledgment !== 'none'
            )
                return;
        }
        let opened = false;
        await run(
            creating
                ? 'Loading the create Form…'
                : 'Loading the authorized record Form…',
            async ({ client, signal, current }) => {
                const owner =
                    adjacent?.owner ?? duplicate?.owner ?? getCollection();
                if (
                    (adjacent && !adjacent.isCurrent()) ||
                    (duplicate && !duplicate.isCurrent())
                )
                    return;
                retireCriteriaEditors();
                clearCleanup();
                const plan = owner.childFormRequest({
                    access:
                        recordId == null
                            ? { type: 'create' }
                            : { type: 'edit', recordId },
                    configuredChildExtensionId: childId,
                    query: {},
                    clientTimeZone:
                        Intl.DateTimeFormat().resolvedOptions().timeZone,
                });
                const originalPrefill =
                    plan.input.context.prefillDataForLinkedRecordsForm;
                if (
                    duplicate &&
                    (!originalPrefill ||
                        (originalPrefill.toLinkToParent
                            ?.reversedFieldIdToPrefill ?? null) !==
                            duplicate.prefill.reverseFieldId)
                )
                    return;
                const prefill =
                    duplicate && originalPrefill
                        ? {
                              ...originalPrefill,
                              prefillQueryForChildExtension:
                                  duplicate.prefill.query,
                          }
                        : originalPrefill;
                const input = duplicate
                    ? {
                          ...plan.input,
                          context: {
                              ...plan.input.context,
                              prefillDataForLinkedRecordsForm: prefill,
                          },
                      }
                    : plan.input;
                const dispatchedDynamic =
                    prefill?.prefillQueryForChildExtension;
                const accepted = () =>
                    current() &&
                    selectionAvailable() &&
                    collection === owner &&
                    plan.isCurrent() &&
                    (adjacent?.isCurrent() ?? true) &&
                    (duplicate?.isCurrent() ?? true);
                if (!accepted() || client !== options.client) return;
                const fromOpening =
                    adjacent == null
                        ? signal
                        : AbortSignal.any([signal, adjacent.signal]);
                // The shell can release its request before the transport settles.
                // Retire only this navigation so the same panel can move again.
                const cancelAdjacent = adjacent?.cancel;
                if (cancelAdjacent)
                    signal.addEventListener('abort', cancelAdjacent, {
                        once: true,
                    });
                const loaded = creating
                    ? await client.loadExtension(input, {
                          signal: fromOpening,
                      })
                    : await loadPortalChildForm(plan, {
                          signal: fromOpening,
                      }).finally(() => {
                          if (cancelAdjacent)
                              signal.removeEventListener(
                                  'abort',
                                  cancelAdjacent
                              );
                      });
                if (!accepted()) return;
                if (loaded.extensionScreen !== 'form_loaded')
                    throw new Error(
                        'The child did not return a Form. Reload the Portal and its selected view.'
                    );
                const record = loaded.payload.formRecord;
                if (
                    loaded.extensionId !== childId ||
                    (creating
                        ? record.type !== 'create'
                        : record.type !== 'edit' ||
                          record.recordId !== recordId ||
                          record.tableId !==
                              plan.input.context
                                  .linkedTableIdOfLinkedRecordField) ||
                    (duplicate != null &&
                        (loaded.workspaceId !== page.workspaceId ||
                            loaded.payload.baseId !== page.payload.baseId ||
                            loaded.payload.hasParentExtension !== true ||
                            loaded.payload.publicFields.state.tableId !==
                                plan.input.context
                                    .linkedTableIdOfLinkedRecordField))
                )
                    throw new Error(
                        'The child Form does not match this request.'
                    );
                if (!accepted()) return;
                // After this guarded handoff, the existing Form owner keeps
                // its explicit Save context and cached visitor draft behavior.
                if (
                    candidate != null &&
                    (candidate.flight ||
                        candidate.outcome !== 'unknown' ||
                        candidate.acknowledgment !== 'none' ||
                        !pendingForField().includes(candidate))
                )
                    return;
                let newAttempt: RecoveryAttempt | undefined;
                if (creating && prior != null && options.recovery != null) {
                    if (
                        prior.flight ||
                        prior.outcome !== 'unknown' ||
                        prior.acknowledgment !== 'none'
                    )
                        return;
                    options.recovery.journal.acknowledgeNewIntent(prior);
                    const scope = recoveryScope(loaded.extensionId);
                    if (scope != null)
                        newAttempt = options.recovery.journal.prepare(
                            scope,
                            null,
                            0
                        );
                }
                const configuredTitle = titleFieldId();
                const recordTitle =
                    recordId !== null && configuredTitle !== null
                        ? ((childTitles?.fieldId === configuredTitle
                              ? childTitles.records.get(recordId)
                              : undefined) ??
                          unnamedPortalRecord(page.language))
                        : undefined;
                if (!accepted()) return;
                opened = true;
                options.openChild(
                    loaded,
                    structuredClone(
                        duplicate
                            ? { ...plan.saveContext, prefillData: prefill }
                            : plan.saveContext
                    ),
                    structuredClone(plan.parent),
                    {
                        candidate,
                        newAttempt,
                        isCurrent: () =>
                            selectionAvailable() && plan.isCurrent(),
                    },
                    childQuerySnapshots(dispatchedDynamic, loaded),
                    prior == null && opener != null
                        ? {
                              button: opener.button,
                              recordTitle,
                              navigation:
                                  recordId == null
                                      ? undefined
                                      : editNavigation(recordId, childId),
                              arrivedFromAdjacent: adjacent != null,
                              duplicate: duplicate && {
                                  sourceRecordId: duplicate.sourceRecordId,
                                  ...portalDuplicateOpeningFields(
                                      duplicate.prefill,
                                      loaded
                                  ),
                              },
                              canRestoreFocus: () =>
                                  plan.isCurrent() &&
                                  (opener.canRestoreFocus?.() ?? true),
                          }
                        : undefined
                );
                status(
                    creating
                        ? 'Create Form loaded. No record has been created yet.'
                        : 'Record Form loaded.'
                );
            }
        );
        if (adjacent != null && !opened)
            throw new Error('The adjacent Form was not accepted.');
    };

    const editCell = (
        recordId: string,
        recordField: RuntimeAirtableField,
        value: AirtableValue,
        miniExtConfig: RuntimeFieldSchema['miniExtConfig'],
        displayConfig: unknown,
        title: string | null,
        rating?: { value: GridRating; opener: HTMLButtonElement }
    ): void => {
        const inlineCell = rating?.opener.parentElement;
        if (rating && inlineCell?.tagName !== 'TD') return;
        const owner = { ...options.getScope() };
        const sameOwner = (): boolean => {
            const current = options.getScope();
            return (
                current.ownerId === owner.ownerId &&
                current.revision === owner.revision &&
                dataScope?.ownerId === owner.ownerId &&
                dataScope.revision === owner.revision
            );
        };
        if (
            destroyed ||
            !card.isConnected ||
            criteriaReadRequired ||
            !selectionAvailable() ||
            !sameOwner() ||
            data == null ||
            !data.recordIds.includes(recordId)
        ) {
            status('Load a fresh Portal view before editing a cell.', true);
            return;
        }
        closeEditor();
        const form = element(
            'form',
            undefined,
            rating ? 'starter-grid-rating-editor' : 'card'
        );
        const acceptedData = data;
        const portalFieldId = fieldSelect.value;
        const selectedCustomViewId = viewSelect.value;
        if (
            recordField.config.type === AirtableFieldType.MULTIPLE_ATTACHMENTS
        ) {
            // Preview only: native values never pass through a textarea or a
            // submit handler. Display policy is independent of edit authority.
            form.append(
                element('h3', title ?? 'Attachments'),
                element('p', attachmentSummary(value, displayConfig)),
                element(
                    'p',
                    'Use the child Form to change attachments.',
                    'hint'
                )
            );
            const currentPreview = (): boolean =>
                !destroyed &&
                form.isConnected &&
                card.isConnected &&
                editor.firstElementChild === form &&
                data === acceptedData &&
                fieldSelect.value === portalFieldId &&
                viewSelect.value === selectedCustomViewId &&
                selectionAvailable() &&
                sameOwner();
            form.append(
                button('Close', () => {
                    if (currentPreview()) closeEditor();
                })
            );
            form.addEventListener('submit', (event) => event.preventDefault());
            editor.append(form);
            status(
                'Attachment preview is read-only. Use the child Form to make changes.'
            );
            return;
        }
        const cellSchema = {
            fieldType: recordField.config.type,
            airtableField: recordField,
            miniExtConfig,
        } as RuntimeFieldSchema;
        let policyRetired = false;
        let mounting = true;
        const capturedPolicy = JSON.stringify([
            recordField,
            miniExtConfig,
            displayConfig,
        ]);
        const editorIsCurrent = (): boolean => {
            if (
                JSON.stringify([recordField, miniExtConfig, displayConfig]) !==
                capturedPolicy
            )
                policyRetired = true;
            return (
                !policyRetired &&
                !destroyed &&
                (mounting ||
                    (form.isConnected &&
                        (rating
                            ? ratingSelection?.form === form
                            : editorControl === control))) &&
                sameOwner() &&
                data === acceptedData &&
                fieldSelect.value === portalFieldId &&
                viewSelect.value === selectedCustomViewId &&
                selectionAvailable()
            );
        };
        const cell = createPortalCellBinding({
            client: options.client,
            input: {
                portalExtensionAccessToken: page.payload.extensionAccessToken,
                portalFieldId,
                recordFieldId: recordField.id,
                recordId,
                selectedCustomViewId,
            },
            schema: cellSchema,
            value,
            getScope: options.getScope,
            isCurrent: editorIsCurrent,
            recovery: {
                journal: cellJournal,
                scope: {
                    owner: options.recovery?.owner ?? owner.ownerId,
                    parentFieldId: portalFieldId,
                    tableId: tableId(),
                    childExtensionId: '',
                    context: 'modal',
                },
                loadVersion: owner.revision,
            },
        });
        let richTextInput: HTMLTextAreaElement | null = null;
        const richTextEditor =
            recordField.config.type === AirtableFieldType.RICH_TEXT &&
            recordField.isComputed === false &&
            (typeof value === 'string' || value == null) &&
            cell.binding.getSnapshot().canEdit
                ? gridRichTextBinding(cell.binding, value ?? null, () =>
                      richTextInput?.selectionStart ===
                      richTextInput?.selectionEnd
                          ? richTextInput?.selectionStart
                          : undefined
                  )
                : null;
        if (rating && inlineCell) {
            const { node, range } = gridRatingEditor(
                rating.value,
                title ?? recordField.name,
                recordField.id,
                (next) => {
                    if (needsRefresh || !cell.binding.getSnapshot().canEdit)
                        return;
                    saveCell(() => cell.binding.setValue(next).accepted);
                }
            );
            form.append(node);
            form.addEventListener('submit', (event) => event.preventDefault());
            form.addEventListener('keydown', (event) => {
                if (
                    event.key !== 'Escape' ||
                    event.isComposing ||
                    ratingSelection?.form !== form ||
                    cell.binding.getSnapshot().pending
                )
                    return;
                event.preventDefault();
                closeEditor();
                rating.opener.focus();
            });
            cellOwner = cell;
            ratingSelection = { form, opener: rating.opener, range };
            rating.opener.hidden = true;
            inlineCell.append(form);
            mounting = false;
            range.focus();
            return;
        }
        const control = mountBoundFormField(
            richTextEditor?.binding ?? cell.binding,
            cellSchema,
            () => {}
        );
        if (richTextEditor !== null)
            richTextInput = control.node.querySelector('textarea');
        cellOwner = cell;
        editorControl = control;
        form.append(element('h3', `Edit ${recordField.name}`), control.node);
        if (
            recordField.config.type === AirtableFieldType.MULTIPLE_RECORD_LINKS
        ) {
            const search = element('input');
            search.placeholder = 'Search permitted linked records';
            const choices = element('div', undefined, 'choice-list');
            let offset: string | null = null;
            let optionGeneration = 0;
            // Paging admission uses the accepted unfiltered list, never a searched snapshot.
            let loadedOptions: { value: string; label: string }[] = [];
            const captions = createLinkedPickerPresentation({
                config: () => displayConfig,
                details: () => {
                    const map =
                        acceptedData.customViewDetailFields === null
                            ? page.payload.linkedRecordFieldIdToDetailFields
                            : acceptedData.customViewDetailFields;
                    return map != null &&
                        typeof map === 'object' &&
                        !Array.isArray(map) &&
                        Object.hasOwn(map, recordField.id)
                        ? map[recordField.id]
                        : undefined;
                },
                current: editorIsCurrent,
                // Portal candidates retain the canonical physical primary.
                useCustomPrimary: false,
                onRetire: (caption) => {
                    for (const label of choices.querySelectorAll('label'))
                        if (label.firstChild?.nodeType === Node.TEXT_NODE)
                            label.firstChild.textContent = caption;
                },
            });
            const fetchOptions = (more: boolean): void => {
                const expectedGeneration = ++optionGeneration;
                const query = search.value;
                void run(
                    'Loading permitted linked choices…',
                    async ({ client, signal, current }) => {
                        if (
                            !editorIsCurrent() ||
                            !cell.binding.getSnapshot().canEdit
                        )
                            return;
                        const portalTableId = tableId();
                        if (portalTableId == null) return;
                        const result =
                            await client.linkedRecords.listPortalOptions(
                                {
                                    extensionAccessToken:
                                        page.payload.extensionAccessToken,
                                    linkedRecordFieldId: recordField.id,
                                    portalTableId,
                                    portalFieldId: fieldSelect.value,
                                    filter: {
                                        viewType: 'list',
                                        searchTerm: query,
                                    },
                                    offset: more ? offset : null,
                                },
                                { signal }
                            );
                        if (
                            !current() ||
                            !editorIsCurrent() ||
                            optionGeneration !== expectedGeneration ||
                            search.value !== query
                        )
                            return;
                        captions.refresh();
                        if (
                            !current() ||
                            !editorIsCurrent() ||
                            optionGeneration !== expectedGeneration ||
                            search.value !== query
                        )
                            return;
                        if (!more) choices.replaceChildren();
                        offset = result.offset;
                        loadedOptions = [
                            ...(more ? loadedOptions : []),
                            ...result.records.map((option) => ({
                                value: option.id,
                                label: 'Linked record',
                            })),
                        ];
                        cell.binding.selection?.setOptions(loadedOptions);
                        for (const option of result.records) {
                            const checkbox = element('input');
                            checkbox.type = 'checkbox';
                            const currentValue = control.read();
                            checkbox.checked =
                                Array.isArray(currentValue) &&
                                currentValue.includes(option.id);
                            checkbox.addEventListener('change', () => {
                                if (
                                    !editorIsCurrent() ||
                                    !cell.binding.getSnapshot().canEdit
                                )
                                    return;
                                const previous =
                                    cell.binding.getSnapshot().value;
                                const selected = new Set(
                                    Array.isArray(previous)
                                        ? previous.filter(
                                              (entry): entry is string =>
                                                  typeof entry === 'string'
                                          )
                                        : []
                                );
                                if (checkbox.checked) selected.add(option.id);
                                else selected.delete(option.id);
                                cell.binding.setValue([...selected]);
                            });
                            const linkedTableId =
                                recordField.config.type ===
                                AirtableFieldType.MULTIPLE_RECORD_LINKS
                                    ? recordField.config.options.linkedTableId
                                    : '';
                            const caption = captions.caption(
                                option,
                                result.tableIdsToLinkedTableStates != null &&
                                    typeof result.tableIdsToLinkedTableStates ===
                                        'object' &&
                                    !Array.isArray(
                                        result.tableIdsToLinkedTableStates
                                    ) &&
                                    Object.hasOwn(
                                        result.tableIdsToLinkedTableStates,
                                        linkedTableId
                                    )
                                    ? result.tableIdsToLinkedTableStates[
                                          linkedTableId
                                      ]
                                    : undefined
                            );
                            if (
                                !current() ||
                                !editorIsCurrent() ||
                                optionGeneration !== expectedGeneration ||
                                search.value !== query
                            )
                                return;
                            choices.append(labeled(caption, checkbox));
                        }
                        moreButton.disabled = offset == null;
                        status(
                            'Permitted linked choices loaded. Save cell to apply the selection.'
                        );
                    }
                );
            };
            const moreButton = button('More choices', () => fetchOptions(true));
            moreButton.disabled = true;
            search.addEventListener('keydown', (event) => {
                if (event.key !== 'Enter' || event.isComposing) return;
                event.preventDefault();
                fetchOptions(false);
            });
            search.addEventListener('input', () => {
                if (!editorIsCurrent() || !cell.binding.getSnapshot().canEdit)
                    return;
                optionGeneration += 1;
                cell.binding.selection?.setSearchInput(search.value);
                choices.replaceChildren();
                loadedOptions = [];
                offset = null;
                moreButton.disabled = true;
            });
            form.append(
                labeled('Search choices', search),
                button('Search choices', () => fetchOptions(false)),
                moreButton,
                choices
            );
        }
        const save = element('button', 'Save cell');
        save.type = 'submit';
        const buttons = element('div', undefined, 'actions');
        buttons.append(save, button('Cancel', closeEditor));
        form.append(buttons);
        function saveCell(writeRating?: () => boolean): void {
            // Cached Portal drafts may survive a visitor switch, but their
            // old owner revision and disposed controls cannot dispatch writes.
            if (!editorIsCurrent()) {
                status(
                    'Load a fresh Portal view before saving this cell.',
                    true
                );
                return;
            }
            const focusedRating =
                ratingSelection?.form === form
                    ? retainGridRatingFocus(ratingSelection.range)
                    : null;
            let resumeRating: (() => void) | undefined;
            const completion = run(
                'Saving the grid cell…',
                async ({ client, signal, current }) => {
                    if (!current() || !editorIsCurrent()) return;
                    if (needsRefresh)
                        throw new Error(
                            'Reload the Portal before saving another cell.'
                        );
                    signal.throwIfAborted();
                    // The same stored bytes can also represent an intentional
                    // textarea newline after its provider terminator was removed.
                    if (
                        richTextEditor?.unchanged() &&
                        cell.binding.getSnapshot().canEdit
                    ) {
                        closeEditor();
                        status('No changes to save.');
                        return;
                    }
                    if (writeRating?.() === false) return;
                    const result = await cell.save({
                        signal,
                        dispatched: () => {
                            retireCollection();
                            needsRefresh = true;
                        },
                    });
                    if (!current()) return;
                    const linkedTableId = tableId();
                    if (
                        linkedTableId != null &&
                        data != null &&
                        data.tableIdsToLinkedTableStates[linkedTableId] != null
                    ) {
                        const records =
                            data.tableIdsToLinkedTableStates[linkedTableId]
                                .recordIdsToAirtableRecords;
                        const previousFields = {
                            ...records[recordId]?.fields,
                        };
                        // Airtable omits cleared values from this sparse response.
                        delete previousFields[recordField.id];
                        records[recordId] = {
                            id: recordId,
                            fields: {
                                ...previousFields,
                                ...result.record.fields,
                            },
                        };
                    }
                    const user = await client.portals.getUserRecord(
                        {
                            extensionAccessToken:
                                page.payload.extensionAccessToken,
                        },
                        { signal }
                    );
                    if (!current()) return;
                    const parentData = refreshedParentData(user);
                    if (!current()) return;
                    if (parentData === null) {
                        closeEditor();
                        renderRecords();
                        status(
                            'Cell saved, but the Portal user was not refreshed. Choose Reload before taking another action.',
                            true
                        );
                        return;
                    }
                    acceptParentData(parentData);
                    needsRefresh = false;
                    const ratingToRestore =
                        focusedRating?.canRestore() && editorIsCurrent()
                            ? { recordId, fieldId: recordField.id }
                            : undefined;
                    closeEditor();
                    const selectRating = renderRecords(ratingToRestore);
                    if (selectRating !== undefined)
                        resumeRating = () => {
                            if (current() && sameOwner() && cellOwner === null)
                                selectRating();
                        };
                    status(
                        'Cell saved and Portal user refreshed. Load records before paging or opening a child Form.'
                    );
                }
            );
            if (focusedRating !== null) {
                void completion
                    .then(() => {
                        // The shared runner releases the inert screen first.
                        if (focusedRating.canRestore()) resumeRating?.();
                    })
                    .finally(focusedRating.release);
            }
        }
        form.addEventListener('submit', (event) => {
            event.preventDefault();
            saveCell();
        });
        editor.append(form);
        mounting = false;
        control.node
            .querySelector('input, select, textarea')
            ?.scrollIntoView({ block: 'nearest' });
    };

    const renderRecords = (ratingToRestore?: {
        recordId: string;
        fieldId: string;
    }): (() => void) | undefined => {
        let resumeRating: (() => void) | undefined;
        if (columnChooser != null && !columnChooser.isCurrent())
            retireColumnChooser();
        rowOpeners = new Map();
        const openers = new Map<string, PortalFormOpener>();
        retireGridWidths();
        revokeRecordLinks();
        results.replaceChildren();
        if (!selectionAvailable()) return;
        const linkedTableId = tableId();
        if (linkedTableId == null || data == null) return;
        const state = data.tableIdsToLinkedTableStates[linkedTableId];
        if (state == null) {
            results.append(element('p', 'No table data was returned.', 'hint'));
            return;
        }
        // Non-null returned maps replace the legacy map, even when their
        // selected key is missing or empty. Keep the SDK's visible projection.
        const rawDetailMap =
            data.customViewDetailFields === null
                ? page.payload.linkedRecordFieldIdToDetailFields
                : data.customViewDetailFields;
        const rawDetails = Object.hasOwn(rawDetailMap, fieldSelect.value)
            ? rawDetailMap[fieldSelect.value]
            : [];
        const columns = detailFields(
            data.detailFields,
            rawDetails,
            linkedTableId,
            data.tableIdsToLinkedTableStates
        );
        const view = selectedView();
        const allowEditing = view?.config?.disableEditingForCustomView !== true;
        const layout = layoutSetting('layout') ?? 'grid';
        const isGrid = layout === 'grid';
        const allowGridInlineEditing =
            allowEditing && layoutSetting('disableInlineEdit') !== true;
        const isReadOnlyGrid = isGrid && !allowGridInlineEditing;
        const recordList =
            wideViewport?.matches === false &&
            usesMobileList(layout, view?.config)
                ? element('ul', undefined, 'portal-mobile-record-list')
                : null;
        if (recordList !== null) {
            retireColumnChooser();
            recordList.dataset.portalRecordList = '';
            recordList.setAttribute('role', 'list');
        }
        const layoutConfig =
            view?.config?.viewBehavior === 'custom' ? view.config : config();
        const makerAllowsHiding = layoutConfig?.showHideFieldsButton;
        const hideListCaptions = layoutConfig?.hidePreviewFieldsTitles === true;
        const configuredPrimary = configuredTitleField();
        const listPrimary =
            recordList === null
                ? undefined
                : uniquePrimaryField(state.airtableFields, configuredPrimary);
        let schemaOnlyPrimary: DetailField | undefined;
        if (
            listPrimary !== undefined &&
            Array.isArray(rawDetails) &&
            !rawDetails.some(
                (detail) =>
                    isObject(detail) && detail.fieldId === listPrimary.id
            )
        ) {
            // Native List admits a unique returned primary even when the
            // detail projection doesn't repeat it. Reuse column admission to
            // reject ambiguous schemas, including IDs shared across tables.
            const descriptor = {
                fieldId: listPrimary.id,
                fieldName: listPrimary.name,
                titleOverride: null,
                miniExtConfig: undefined,
                isHidden: false,
                fieldIsInEditingChildForm: false,
                childFormField: null,
            } satisfies RuntimeLinkedRecordDetailField;
            [schemaOnlyPrimary] = detailFields(
                [descriptor],
                [descriptor],
                linkedTableId,
                data.tableIdsToLinkedTableStates
            );
        }
        const canHide = (column: DetailField): boolean =>
            column.fieldId !== configuredPrimary &&
            column.airtableField.isPrimaryField !== true;
        const switchableColumns =
            isReadOnlyGrid && recordList === null
                ? columns.filter(canHide)
                : [];
        const preferenceKey =
            'mx-starter-grid-columns:' +
            JSON.stringify([
                page.payload.baseId,
                page.extensionId,
                fieldSelect.value,
                viewSelect.value,
            ]);
        const hidden =
            switchableColumns.length > 0
                ? hiddenGridColumns(preferenceKey)
                : undefined;
        const shownColumns =
            hidden === undefined
                ? columns
                : columns.filter(
                      (column) =>
                          !canHide(column) || !hidden.has(column.fieldId)
                  );
        const renderedColumns =
            recordList === null
                ? shownColumns
                : schemaOnlyPrimary === undefined
                  ? columns
                  : [schemaOnlyPrimary, ...columns];
        const table = element('table');
        const head = element('tr');
        const headers = [
            ...shownColumns.map((column) =>
                element('th', gridColumnLabel(column))
            ),
            element('th', 'Actions'),
        ];
        head.append(...headers);
        const thead = element('thead');
        thead.append(head);
        table.append(thead);
        const tbody = element('tbody');
        const renderedData = data;
        const renderedOwner = dataScope == null ? null : { ...dataScope };
        const renderedFieldId = fieldSelect.value;
        const renderedViewId = viewSelect.value;
        const renderedCollection = collection;
        const renderedCriteriaEpoch = criteriaEpoch;
        const renderedMountEpoch = mountEpoch;
        const renderedSession = JSON.stringify(options.client.getSession());
        // Initial rows are detached while formatting, so their display lease
        // checks the accepted owner rather than row.isConnected.
        const summaryIsCurrent = (
            includeCriteriaEditorEpoch = true
        ): boolean => {
            const owner = options.getScope();
            return (
                !destroyed &&
                card.isConnected &&
                data === renderedData &&
                renderedOwner != null &&
                owner.ownerId === renderedOwner.ownerId &&
                owner.revision === renderedOwner.revision &&
                collection === renderedCollection &&
                (renderedCollection === null ||
                    renderedCollection.isCurrent()) &&
                criteriaEpoch === renderedCriteriaEpoch &&
                (!includeCriteriaEditorEpoch ||
                    mountEpoch === renderedMountEpoch) &&
                JSON.stringify(options.client.getSession()) ===
                    renderedSession &&
                fieldSelect.value === renderedFieldId &&
                viewSelect.value === renderedViewId &&
                selectionAvailable()
            );
        };
        for (const recordId of data.recordIds) {
            if (
                recordList !== null &&
                !Object.hasOwn(state.recordIdsToAirtableRecords, recordId)
            )
                continue;
            const record = state.recordIdsToAirtableRecords[recordId];
            if (record == null) continue;
            const row = element('tr');
            row.dataset.recordId = recordId;
            const listItem = recordList === null ? null : element('li');
            const listDetails = listItem === null ? null : element('dl');
            const rowSelectionCurrent = (): boolean => {
                return (
                    !destroyed &&
                    row.isConnected &&
                    card.isConnected &&
                    data === renderedData &&
                    fieldSelect.value === renderedFieldId &&
                    viewSelect.value === renderedViewId &&
                    selectionAvailable()
                );
            };
            const rowIsCurrent = (): boolean => {
                const owner = options.getScope();
                return (
                    rowSelectionCurrent() &&
                    renderedOwner != null &&
                    owner.ownerId === renderedOwner.ownerId &&
                    owner.revision === renderedOwner.revision
                );
            };
            for (const column of renderedColumns) {
                if (
                    column === schemaOnlyPrimary &&
                    !Object.hasOwn(record.fields, column.fieldId)
                )
                    continue;
                const recordField = column.airtableField;
                const canInlineEdit =
                    isGrid &&
                    allowGridInlineEditing &&
                    column.inlineEditable &&
                    !recordField.isComputed;
                const writableRating =
                    canInlineEdit &&
                    recordField.config.type === AirtableFieldType.RATING;
                const readOnlyPhone =
                    isReadOnlyGrid &&
                    recordField.isComputed === false &&
                    recordField.config.type === AirtableFieldType.PHONE_NUMBER;
                const readOnlyEmail =
                    isReadOnlyGrid &&
                    recordList === null &&
                    recordField.isComputed === false &&
                    recordField.config.type === AirtableFieldType.EMAIL;
                const { cell, selectRating } = portalSummaryCell(
                    portalCellSummary(
                        column.displayConfig,
                        (websiteCaption, isPresentationCurrent) => {
                            const config = recordField.config;
                            if (
                                (writableRating ||
                                    readOnlyPhone ||
                                    readOnlyEmail) &&
                                hasMaskedValuePolicy(column.miniExtConfig)
                            )
                                return '••••••••';
                            const value = record.fields[column.fieldId];
                            if (
                                (readOnlyPhone && recordList === null) ||
                                readOnlyEmail
                            ) {
                                if (value == null || value === '') {
                                    if (readOnlyEmail) return '';
                                    return Object.hasOwn(
                                        emptyPhoneLabels,
                                        page.language
                                    )
                                        ? emptyPhoneLabels[page.language]
                                        : emptyPhoneLabels.en;
                                }
                                if (typeof value !== 'string')
                                    return readOnlyEmail
                                        ? displayValue(value)
                                        : 'Value unavailable';
                                if (
                                    renderedCollection === null ||
                                    readRequired ||
                                    needsRefresh ||
                                    (readOnlyEmail &&
                                        hasSpecialEmailDisplay(
                                            column.miniExtConfig
                                        ))
                                )
                                    return value;
                                const href = readOnlyPhone
                                    ? `tel:${value}`
                                    : gridEmailHref(value);
                                if (href === null) return value;
                                const link = element(
                                    'a',
                                    value,
                                    readOnlyPhone
                                        ? gridPhoneLinkClass
                                        : gridEmailLinkClass
                                );
                                link.setAttribute('href', href);
                                link.target = '_blank';
                                if (readOnlyPhone) link.rel = 'noreferrer';
                                const activate = (event: Event) => {
                                    event.stopPropagation();
                                    try {
                                        if (
                                            rowIsCurrent() &&
                                            row.contains(link) &&
                                            !readRequired &&
                                            !needsRefresh &&
                                            link.getAttribute('href') ===
                                                href &&
                                            isPresentationCurrent() &&
                                            !hasMaskedValuePolicy(
                                                column.miniExtConfig
                                            ) &&
                                            (!readOnlyEmail ||
                                                !hasSpecialEmailDisplay(
                                                    column.miniExtConfig
                                                )) &&
                                            record.fields[column.fieldId] ===
                                                value
                                        )
                                            return;
                                    } catch {
                                        // An invalid presentation cannot navigate.
                                    }
                                    link.removeAttribute('href');
                                    event.preventDefault();
                                };
                                for (const type of [
                                    'click',
                                    'auxclick',
                                    'contextmenu',
                                ])
                                    link.addEventListener(type, activate);
                                return link;
                            }
                            if (writableRating) {
                                const rating =
                                    recordField.isComputed === false &&
                                    config.type === AirtableFieldType.RATING
                                        ? readGridRating(config.options, value)
                                        : null;
                                if (rating === null) return 'Value unavailable';
                                const select = () => {
                                    if (
                                        !rowIsCurrent() ||
                                        !row.contains(opener) ||
                                        opener.hidden ||
                                        needsRefresh ||
                                        !isPresentationCurrent() ||
                                        hasMaskedValuePolicy(
                                            column.miniExtConfig
                                        ) ||
                                        record.fields[column.fieldId] !== value
                                    )
                                        return;
                                    editCell(
                                        recordId,
                                        recordField,
                                        value,
                                        column.miniExtConfig,
                                        column.displayConfig,
                                        column.title,
                                        { value: rating, opener }
                                    );
                                };
                                const opener = gridRatingOpener(
                                    rating,
                                    column.title ?? recordField.name,
                                    select
                                );
                                return { opener, select };
                            }
                            if (websiteCaption !== undefined) {
                                const href =
                                    typeof value === 'string'
                                        ? getValidFormUrlHref(value)
                                        : null;
                                if (href === null) return 'Value unavailable';
                                const link = element(
                                    'a',
                                    websiteCaption?.trim() ||
                                        defaultWebsiteCaption,
                                    websiteLinkClass
                                );
                                link.setAttribute('href', href);
                                link.target = '_blank';
                                link.rel = 'noopener noreferrer';
                                link.addEventListener('click', (event) =>
                                    event.stopPropagation()
                                );
                                return link;
                            }
                            if (
                                isGrid &&
                                recordField.isComputed === true &&
                                config.type === AirtableFieldType.BUTTON
                            ) {
                                const target = gridButtonTarget(
                                    column.displayConfig
                                );
                                if (target !== null) {
                                    if (value == null) return '';
                                    if (
                                        !isObject(value) ||
                                        !('label' in value) ||
                                        typeof value.label !== 'string'
                                    )
                                        return 'Value unavailable';
                                    const { label } = value;
                                    const url =
                                        'url' in value ? value.url : null;
                                    const href =
                                        typeof url === 'string'
                                            ? gridButtonHref(url)
                                            : null;
                                    if (href === null) return label;
                                    const link = element(
                                        'a',
                                        label,
                                        gridButtonLinkClass
                                    );
                                    link.setAttribute('href', href);
                                    link.target = target;
                                    link.rel = 'noopener noreferrer';
                                    const validate = (event: Event) => {
                                        event.stopPropagation();
                                        try {
                                            if (
                                                rowIsCurrent() &&
                                                row.contains(link) &&
                                                !readRequired &&
                                                !needsRefresh &&
                                                link.getAttribute('href') ===
                                                    href &&
                                                isPresentationCurrent() &&
                                                gridButtonTarget(
                                                    column.displayConfig
                                                ) === target &&
                                                record.fields[
                                                    column.fieldId
                                                ] === value &&
                                                value.label === label &&
                                                'url' in value &&
                                                value.url === url
                                            )
                                                return;
                                        } catch {
                                            // A stale or invalid presentation does not navigate.
                                        }
                                        link.removeAttribute('href');
                                        event.preventDefault();
                                    };
                                    for (const event of [
                                        'click',
                                        'auxclick',
                                        'contextmenu',
                                    ])
                                        link.addEventListener(event, validate);
                                    return link;
                                }
                            }
                            if (
                                config.type ===
                                AirtableFieldType.MULTIPLE_ATTACHMENTS
                            )
                                return attachmentSummary(
                                    value,
                                    column.displayConfig
                                );
                            if (
                                config.type === AirtableFieldType.DURATION &&
                                typeof value === 'number' &&
                                Number.isFinite(value * 1000)
                            ) {
                                return getFormattedDuration(
                                    String(value),
                                    config.options.durationFormat,
                                    true
                                );
                            }
                            if (
                                isReadOnlyGrid &&
                                config.type === AirtableFieldType.NUMBER &&
                                recordField.isComputed === false &&
                                typeof value === 'number' &&
                                Number.isFinite(value)
                            ) {
                                const display = column.displayConfig;
                                return formatNumberInputCompatibility(
                                    value,
                                    config,
                                    display != null &&
                                        'numberSeparator' in display
                                        ? display.numberSeparator
                                        : undefined,
                                    display != null &&
                                        'showThousandsSeparator' in display &&
                                        display.showThousandsSeparator === true
                                );
                            }
                            if (
                                (config.type === AirtableFieldType.PERCENT ||
                                    config.type ===
                                        AirtableFieldType.CURRENCY) &&
                                typeof value === 'number' &&
                                Number.isFinite(value)
                            ) {
                                return formatAirtablePrimitive({
                                    value,
                                    airtableFieldConfig: config,
                                    fieldName: recordField.name,
                                });
                            }
                            if (
                                config.type === AirtableFieldType.DATE_TIME &&
                                !recordField.isComputed &&
                                typeof value === 'string' &&
                                isDateFieldNativeValue(config.type, value)
                            ) {
                                return formatDateInputValue({
                                    airtableValue: value,
                                    airtableFieldConfig: config,
                                });
                            }
                            if (
                                config.type ===
                                    AirtableFieldType.SINGLE_SELECT &&
                                !recordField.isComputed &&
                                typeof value === 'string' &&
                                value !== ''
                            ) {
                                const { options } = getSelectFieldPolicy({
                                    fieldType: config.type,
                                    airtableField: { ...recordField, config },
                                    miniExtConfig:
                                        column.displayConfig ?? undefined,
                                } as RuntimeFieldSchema);
                                return (
                                    options.find(
                                        (option) => option.value === value
                                    )?.label ?? value
                                );
                            }
                            if (
                                config.type ===
                                    AirtableFieldType.MULTIPLE_SELECTS &&
                                !recordField.isComputed
                            ) {
                                if (value == null) return '';
                                if (
                                    !Array.isArray(value) ||
                                    Array.from(value).some(
                                        (name) =>
                                            typeof name !== 'string' ||
                                            name === ''
                                    )
                                )
                                    return 'Value unavailable';
                                if (value.length === 0) return '';
                                const { options } = getSelectFieldPolicy({
                                    fieldType: config.type,
                                    airtableField: { ...recordField, config },
                                    miniExtConfig:
                                        column.displayConfig ?? undefined,
                                } as RuntimeFieldSchema);
                                const labels = new Map(
                                    options.map(({ value, label }) => [
                                        value,
                                        label,
                                    ])
                                );
                                return value
                                    .map((name) => labels.get(name) ?? name)
                                    .join(', ');
                            }
                            if (
                                config.type ===
                                    AirtableFieldType.MULTIPLE_COLLABORATORS &&
                                !recordField.isComputed &&
                                !canInlineEdit
                            ) {
                                const team =
                                    portalCollaboratorDisplayValue(value);
                                // The Grid only shows collaborator labels for a nonblank native summary.
                                const summary =
                                    getReadableStringFromAirtableValue({
                                        value: team,
                                        airtableFieldConfig: config,
                                        fieldName: recordField.name,
                                        source: {
                                            type: 'airtableMock',
                                            linkedTableStates: {},
                                        },
                                    });
                                if (summary === '') return '';
                                return (
                                    formatPortalCSVExportCollaborator({
                                        field: { ...recordField, config },
                                        value: team,
                                    }) ?? ''
                                );
                            }
                            if (
                                config.type ===
                                    AirtableFieldType.SINGLE_COLLABORATOR &&
                                !recordField.isComputed
                            ) {
                                const name =
                                    isObject(value) && 'name' in value
                                        ? value.name
                                        : undefined;
                                return typeof name === 'string' ? name : '';
                            }
                            const displayConfig: unknown = column.displayConfig;
                            if (
                                config.type === AirtableFieldType.CHECKBOX &&
                                canInlineEdit &&
                                directRelationship() &&
                                (value == null || typeof value === 'boolean') &&
                                isObject(displayConfig) &&
                                displayConfig.checkboxStyle === 'button' &&
                                canShowCheckboxButtonCaption(
                                    displayConfig,
                                    value === true
                                )
                            ) {
                                const checked = value === true;
                                const label = checked
                                    ? displayConfig.checkedStateLabel
                                    : displayConfig.uncheckedStateLabel;
                                return (
                                    (typeof label === 'string' &&
                                        label.trim()) ||
                                    String(checked)
                                );
                            }
                            if (
                                config.type === AirtableFieldType.BARCODE &&
                                !recordField.isComputed &&
                                !canInlineEdit
                            )
                                return readOnlyBarcodeText(value);
                            return displayValue(value);
                        },
                        (includeCriteriaEditorEpoch) => {
                            if (column === schemaOnlyPrimary)
                                return summaryIsCurrent(
                                    includeCriteriaEditorEpoch
                                );
                            const current = renderedData.detailFields.filter(
                                (detail) => detail.fieldId === column.fieldId
                            );
                            return (
                                summaryIsCurrent(includeCriteriaEditorEpoch) &&
                                current.length === 1 &&
                                current[0]?.isHidden !== true &&
                                current[0]?.miniExtConfig ===
                                    column.displayConfig
                            );
                        },
                        isGrid &&
                            renderedCollection !== null &&
                            !canInlineEdit &&
                            !recordField.isComputed &&
                            recordField.config.type === AirtableFieldType.URL
                    )
                );
                if (listItem !== null && listDetails !== null) {
                    const text = cell.textContent ?? '';
                    if (column.fieldId === listPrimary?.id) {
                        const title = element('p', text);
                        title.dataset.portalRecordTitle = '';
                        title.dataset.fieldId = column.fieldId;
                        listItem.append(title);
                    } else {
                        const detail = element('div');
                        detail.dataset.fieldId = column.fieldId;
                        const display = column.displayConfig;
                        const hideTitle =
                            hideListCaptions ||
                            (display != null &&
                                'showTitle' in display &&
                                display.showTitle === false);
                        const caption = element(
                            'dt',
                            hideTitle
                                ? undefined
                                : column.title?.trim()
                                  ? column.title
                                  : (column.airtableField.name ??
                                    column.fieldId)
                        );
                        caption.hidden = hideTitle;
                        detail.append(caption, element('dd', text));
                        listDetails.append(detail);
                    }
                    continue;
                }
                if (
                    ratingToRestore?.recordId === recordId &&
                    ratingToRestore.fieldId === column.fieldId
                )
                    resumeRating = selectRating;
                if (canInlineEdit && !writableRating) {
                    cell.append(
                        button('Edit cell', () => {
                            // Attachment entry carries a captured display policy.
                            // A retained row must never promote it into a newer
                            // snapshot/owner with the same native record ID.
                            {
                                const owner = options.getScope();
                                if (
                                    destroyed ||
                                    !row.isConnected ||
                                    !card.isConnected ||
                                    data !== renderedData ||
                                    renderedOwner == null ||
                                    owner.ownerId !== renderedOwner.ownerId ||
                                    owner.revision !== renderedOwner.revision ||
                                    fieldSelect.value !== renderedFieldId ||
                                    viewSelect.value !== renderedViewId
                                )
                                    return;
                            }
                            editCell(
                                recordId,
                                recordField,
                                record.fields[column.fieldId],
                                column.miniExtConfig,
                                column.displayConfig,
                                column.title
                            );
                        })
                    );
                }
                row.append(cell);
            }
            if (
                recordList !== null &&
                listItem !== null &&
                listDetails !== null
            ) {
                listItem.dataset.recordId = recordId;
                if (listDetails.childElementCount > 0)
                    listItem.append(listDetails);
                recordList.append(listItem);
                continue;
            }
            const controls = element('td', undefined, 'record-actions');
            if (allowEditing && configuredChildId(config(), false) != null) {
                const ownsOpener = (): boolean =>
                    rowIsCurrent() &&
                    row.dataset.recordId === recordId &&
                    card.contains(row) &&
                    controls.parentElement === row &&
                    opener.parentElement === controls;
                const opener = button('Open Form', () => {
                    if (!ownsOpener()) return;
                    void openChild(recordId, undefined, rowOpener);
                });
                const rowOpener = {
                    button: opener,
                    canRestoreFocus: () =>
                        ownsOpener() && !readRequired && !needsRefresh,
                };
                openers.set(recordId, rowOpener);
                controls.append(opener);
            }
            if (
                canDuplicate() &&
                renderedCollection &&
                record.id === recordId
            ) {
                const prefill = portalDuplicatePrefill({
                    columns,
                    fields: state.airtableFields,
                    record,
                    reverseFieldId:
                        getPortalLinkedRecordFieldConfig(field())?.options
                            .inverseLinkFieldId ?? null,
                });
                if (prefill) {
                    const ownsDuplicate = () =>
                        rowIsCurrent() &&
                        // Opening the child retires the criteria editors, while
                        // this exact accepted row still owns the copy.
                        summaryIsCurrent(false) &&
                        !readRequired &&
                        !needsRefresh &&
                        canDuplicate() &&
                        row.dataset.recordId === recordId &&
                        card.contains(row) &&
                        controls.parentElement === row &&
                        duplicateButton.parentElement === controls;
                    const customTitle =
                        config()?.duplicateRecordButtonCustomTitle;
                    const duplicateButton = button(
                        typeof customTitle === 'string' &&
                            customTitle.length > 0
                            ? customTitle
                            : 'Duplicate',
                        () => {
                            if (!ownsDuplicate()) return;
                            void openChild(
                                null,
                                undefined,
                                {
                                    button: duplicateButton,
                                    canRestoreFocus: ownsDuplicate,
                                },
                                undefined,
                                {
                                    owner: renderedCollection,
                                    sourceRecordId: recordId,
                                    prefill,
                                    isCurrent: ownsDuplicate,
                                }
                            );
                        }
                    );
                    controls.append(duplicateButton);
                }
            }
            const pending = pendingForField().find(
                (attempt) =>
                    attempt.recordId == null || attempt.recordId === recordId
            );
            if (
                allowEditing &&
                configuredChildId(config(), false) != null &&
                pending != null
            ) {
                const acceptedOwner = collection;
                controls.append(
                    button('Inspect earlier request', () => {
                        if (
                            collection !== acceptedOwner ||
                            acceptedOwner == null ||
                            !acceptedOwner.isCurrent() ||
                            readRequired ||
                            needsRefresh ||
                            !rowIsCurrent()
                        )
                            return;
                        void openChild(recordId, pending);
                    })
                );
            }
            if (
                directRelationship() &&
                allowEditing &&
                layoutSetting('allowUsersToUnlinkRecords') === true
            )
                controls.append(
                    button('Unlink', async () => {
                        const owner = collection;
                        if (
                            !rowIsCurrent() ||
                            readRequired ||
                            owner == null ||
                            !owner.isCurrent()
                        ) {
                            status(
                                'Load a fresh Portal view before unlinking.',
                                true
                            );
                            return;
                        }
                        const portalFieldId = fieldSelect.value;
                        const selectedCustomViewId = viewSelect.value;
                        if (
                            !(await options.confirm({
                                title: 'Unlink this record?',
                                message:
                                    'Remove this record from the current Portal user. The Airtable record itself remains.',
                                confirmLabel: 'Unlink record',
                            }))
                        )
                            return;
                        if (
                            !rowIsCurrent() ||
                            collection !== owner ||
                            !owner.isCurrent() ||
                            fieldSelect.value !== portalFieldId ||
                            viewSelect.value !== selectedCustomViewId
                        )
                            return;
                        await run(
                            'Unlinking this record…',
                            async ({ client, signal, current }) => {
                                if (
                                    !current() ||
                                    !rowIsCurrent() ||
                                    collection !== owner ||
                                    !owner.isCurrent()
                                )
                                    return;
                                // Retire before dispatch: even a cancelled or failed unlink
                                // may have changed the parent token on the server.
                                needsRefresh = true;
                                reset();
                                await client.portals.unlinkRecord(
                                    {
                                        extensionAccessToken:
                                            page.payload.extensionAccessToken,
                                        portalFieldId,
                                        recordIdToUnlink: recordId,
                                        selectedCustomViewId,
                                    },
                                    { signal }
                                );
                                if (!current()) return;
                                status(
                                    'Record unlinked. Choose Reload to obtain a fresh Portal token.'
                                );
                            }
                        );
                    })
                );
            const categoryId = layoutSetting('kanbanCategoryField');
            const category =
                typeof categoryId === 'string'
                    ? state.airtableFields.find(
                          (column) => column.id === categoryId
                      )
                    : null;
            if (
                allowEditing &&
                layoutSetting('layout') === 'kanban' &&
                category?.config.type === AirtableFieldType.SINGLE_SELECT
            ) {
                const categorySelect = element('select');
                categorySelect.setAttribute(
                    'aria-label',
                    `Category for ${recordId}`
                );
                categorySelect.append(new Option('Uncategorized', ''));
                for (const choice of category.config.options?.choices ?? [])
                    categorySelect.append(new Option(choice.name, choice.name));
                categorySelect.value =
                    typeof record.fields[category.id] === 'string'
                        ? String(record.fields[category.id])
                        : '';
                controls.append(
                    categorySelect,
                    button('Move category', () => {
                        void run(
                            'Moving the record category…',
                            async ({ client, signal, current }) => {
                                // A fresh explicit Run may use the displayed
                                // cached category choices after a visitor round
                                // trip; it does not revive the retired collection.
                                if (
                                    !current() ||
                                    client !== options.client ||
                                    !rowSelectionCurrent()
                                )
                                    return;
                                if (needsRefresh)
                                    throw new Error(
                                        'Reload the Portal before moving another category.'
                                    );
                                const input = {
                                    extensionAccessToken:
                                        page.payload.extensionAccessToken,
                                    portalFieldId: fieldSelect.value,
                                    recordId,
                                    categoryFieldValue:
                                        categorySelect.value || null,
                                    selectedCustomViewId: viewSelect.value,
                                };
                                signal.throwIfAborted();
                                // A lost response can hide a committed move
                                // and changed parent prefills. Keep the selected
                                // category, but retire its read/child context.
                                retireCollection();
                                needsRefresh = true;
                                const result =
                                    await client.portals.setKanbanCategory(
                                        input,
                                        { signal }
                                    );
                                if (!current()) return;
                                const parentData =
                                    result.type === 'logged-in'
                                        ? refreshedParentData(
                                              result.loggedInUserRecord
                                          )
                                        : null;
                                if (!current()) return;
                                if (parentData === null) {
                                    status(
                                        'Category moved, but the Portal user was not refreshed. Choose Reload before taking another action.',
                                        true
                                    );
                                    return;
                                }
                                acceptParentData(parentData);
                                needsRefresh = false;
                                reset();
                                status(
                                    'Category moved. Load records to refresh this view.'
                                );
                            }
                        );
                    })
                );
            }
            row.append(controls);
            tbody.append(row);
        }
        table.append(tbody);
        // A later cell can retire the lease after earlier cells were formatted.
        // Publish the detached results only while the whole render is still owned.
        if (!summaryIsCurrent()) return;
        rowOpeners = openers;
        if (
            columnChooser === null &&
            makerAllowsHiding === true &&
            hidden !== undefined &&
            !readRequired &&
            !needsRefresh &&
            hasGridPrimary(state.airtableFields, rawDetails, configuredPrimary)
        )
            columnChooser = mountGridColumnChooser(
                actions,
                switchableColumns,
                hidden,
                () => summaryIsCurrent(false) && !readRequired && !needsRefresh,
                (fieldId) => {
                    if (hidden.has(fieldId)) hidden.delete(fieldId);
                    else hidden.add(fieldId);
                    saveGridColumns(preferenceKey, hidden);
                    renderRecords();
                }
            );
        results.append(
            element(
                'p',
                `${data.recordIds.length} loaded records${data.airtableOffset == null ? '' : ' · more available'}`,
                'hint'
            ),
            recordList ?? table
        );
        if (
            isReadOnlyGrid &&
            recordList === null &&
            shownColumns.length > 0 &&
            !readRequired &&
            !needsRefresh
        )
            disposeGridWidths = mountGridColumnWidths(
                table,
                headers,
                shownColumns,
                [page.extensionId, renderedFieldId, renderedViewId],
                () =>
                    results.contains(table) &&
                    summaryIsCurrent(false) &&
                    !readRequired &&
                    !needsRefresh
            );
        if (data.recordIds.length === 0) {
            if (!isReadOnlyRecordLayout(layout, allowEditing)) {
                results.append(element('p', 'No matching records.', 'hint'));
            } else if (
                renderedCollection !== null &&
                !readRequired &&
                data.airtableOffset === null
            ) {
                const message = config()?.customNoRecordsFoundMessage;
                emptyRecords.textContent =
                    typeof message === 'string' && message.trim() !== ''
                        ? message
                        : Object.hasOwn(emptyRecordsLabels, page.language)
                          ? emptyRecordsLabels[page.language]
                          : emptyRecordsLabels.en;
                results.append(emptyRecords);
            }
        }
        next.disabled = readRequired || data.airtableOffset == null;
        if (
            (options.recovery?.journal.unknown(options.recovery.owner).length ??
                0) > 0
        )
            results.append(
                element(
                    'p',
                    `Showing only the selected view (${viewSelect.selectedOptions[0]?.textContent ?? viewSelect.value}) and search (${criteria.searchTerm || 'none'}). ${data.airtableOffset == null ? 'This read reached the end of this view.' : 'More pages remain; this list is incomplete.'} Missing results do not prove an earlier save failed.`,
                    'hint'
                )
            );
        renderRecovery();
        return resumeRating;
    };

    const fetchRecords = (more: boolean, recordLink?: string): void => {
        if (destroyed || !card.isConnected) return;
        if (!selectionAvailable()) {
            status(
                'Choose an available Portal view before loading records.',
                true
            );
            return;
        }
        if (cleanupRequired) {
            status(
                'Review and accept the criteria cleanup proposal before loading again.',
                true
            );
            return;
        }
        if (more && (readRequired || collection == null)) return;
        if (needsRefresh) {
            status('Choose Reload before using this Portal token again.', true);
            return;
        }
        let openRecordLink: (() => void) | undefined;
        const loadRequest = run(
            'Loading the permitted Portal records…',
            async ({ signal, current }) => {
                if (!current() || !selectionAvailable()) return;
                signal.throwIfAborted();
                retireColumnChooser();
                retireCriteriaEditors();
                if (!more) {
                    // Fresh first read creates a new immutable collection with owned criteria.
                    retireCollection();
                    closeEditor();
                    data = null;
                    dataScope = null;
                } else {
                    retireGridWidths();
                }
                const owner = getCollection();
                criteriaReadRequired = true;
                readRequired = true;
                options.onEditFrameChange?.();
                next.disabled = true;
                create.disabled = true;
                const accepted = () =>
                    current() &&
                    selectionAvailable() &&
                    collection === owner &&
                    owner.isCurrent();
                try {
                    const readOptions = {
                        pagesToFetch: 1 as const,
                        refreshLoggedInPortalRecord: !more,
                        signal,
                    };
                    const result = more
                        ? await owner.readNext(readOptions)
                        : await owner.readFirst(readOptions);
                    if (!accepted()) return;
                    if (result?.type === 'criteria-cleanup-required') {
                        proposeCleanup(owner, result.raw);
                        return;
                    }
                    if (result != null) {
                        const configuredTitle = titleFieldId();
                        const linkedTableId = tableId();
                        childTitles =
                            configuredTitle === null || linkedTableId === null
                                ? null
                                : capturePortalChildTitles({
                                      page: result.raw,
                                      tableId: linkedTableId,
                                      linkedFieldId: fieldSelect.value,
                                      titleFieldId: configuredTitle,
                                      legacyDetails:
                                          page.payload
                                              .linkedRecordFieldIdToDetailFields,
                                      previous: childTitles,
                                  });
                        data = result.snapshot;
                        dataScope = { ...options.getScope() };
                    }
                    criteriaReadRequired = false;
                    readRequired = false;
                    create.disabled =
                        !selectionAvailable() || creatingChildId() == null;
                    closeEditor();
                    renderRecords();
                    options.onEditFrameChange?.();
                    if (!accepted()) return;
                    mountCriteriaEditors();
                    status(
                        result == null
                            ? 'This view has no more pages.'
                            : `Loaded ${result.raw.recordIds.length} records. This read grants only the selected view's permitted actions.`
                    );
                    if (recordLink && result?.type === 'loaded') {
                        const opener = rowOpeners.get(recordLink);
                        const snapshot = result.snapshot;
                        if (opener)
                            openRecordLink = () => {
                                if (
                                    !accepted() ||
                                    data !== snapshot ||
                                    rowOpeners.get(recordLink) !== opener ||
                                    !opener.canRestoreFocus?.() ||
                                    (layoutSetting('layout') ?? 'grid') !==
                                        'grid'
                                )
                                    return;
                                const view = selectedView()?.config;
                                if (
                                    config()?.hideViewButton === true ||
                                    (view?.viewBehavior === 'custom' &&
                                        view.hideViewButton === true)
                                )
                                    return;
                                opener.button.click();
                            };
                    }
                } catch (error) {
                    if (collection !== owner || !owner.isCurrent()) return;
                    // The helper owns failure/cancellation recovery. Keep any
                    // last accepted next-page rows for display only.
                    if (collection === owner) {
                        revokeRecordLinks();
                        next.disabled = true;
                        create.disabled = true;
                    }
                    throw error;
                }
            }
        );
        // Opening the child uses the same request lease as loading its page.
        void loadRequest.then(() => openRecordLink?.());
    };
    const first = button('Load records', () => {
        const recordLink = pendingRecordLink;
        pendingRecordLink = undefined;
        fetchRecords(false, recordLink);
    });
    const next = button('Next page', () => fetchRecords(true));
    const create = button('Create record', () => {
        if (needsRefresh) {
            status('Reload the Portal before creating a record.', true);
            return;
        }
        void openChild(null, undefined, { button: create });
    });
    actions.append(first, next, create);
    fieldSelect.addEventListener('change', () => {
        if (destroyed || !card.isConnected) return;
        fillViews();
        criteria = {
            ...criteria,
            sortFieldsByEndUser: null,
            filtersByEndUser: null,
            searchParamsMap: {},
        };
        reset();
    });
    viewSelect.addEventListener('change', () => {
        if (destroyed || !card.isConnected) return;
        criteria = {
            ...criteria,
            sortFieldsByEndUser: null,
            filtersByEndUser: null,
        };
        reset();
    });
    const redrawForViewport = (): void => {
        if (
            !destroyed &&
            card.isConnected &&
            data !== null &&
            collection?.isCurrent() &&
            usesMobileList(
                layoutSetting('layout') ?? 'grid',
                selectedView()?.config
            )
        ) {
            renderRecords();
            if (readRequired) revokeRecordLinks();
        }
    };
    wideViewport?.addEventListener('change', redrawForViewport);
    fillViews();
    if (options.initialCriteria != null) {
        if (
            Array.from(viewSelect.options).some(
                (option) => option.value === criteria.selectedCustomViewId
            )
        )
            viewSelect.value = criteria.selectedCustomViewId;
        if (criteria.searchTerm != null)
            searchTerms.set(fieldSelect.value, criteria.searchTerm);
    }
    reset();
    pendingRecordLink = options.portalRecordLink;
    if (fields.length === 0)
        status('This Portal has no configured linked-record tables.', true);
    return {
        node: card,
        checkLatestRequests: () => fetchRecords(false),
        refreshRecovery: renderRecovery,
        closeEditor,
        retireCollection,
        destroy: () => {
            destroyed = true;
            wideViewport?.removeEventListener('change', redrawForViewport);
            retireSearch();
            searchTerms.clear();
            retireCollection();
            closeEditor();
        },
        refreshRequired: () => {
            acceptParentData(options.page.payload.formRecord.data);
            needsRefresh = false;
            reset();
        },
    };
};
