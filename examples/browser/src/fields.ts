import {
    AirtableFieldType,
    type AirtableBarcodeValue,
    type AirtableCollaborator,
    type AirtableValue,
    type FormLoadedResult,
    type RuntimeAirtableField,
    type RuntimeFieldSchema,
    type SelectFieldChoice,
    type MiniExtensionsClient,
} from '@miniextensions/sdk';
import {
    createSelectControl,
    createPhoneCountryEditor,
    mountSelectControl,
    type SelectControl,
    type SelectionModel,
    type SelectionOption,
    type SelectionState,
    createAddressAutocompleteControl,
    AddressAutocompleteConfigurationError,
    formatDateInputValue,
    formatNumberInputCompatibility,
    isDateInputTimeZone,
    isNumberInputCompatible,
    parseNumberInputCompatibility,
    isLocalizedNumericInputValid,
    projectLookupValues,
    removeCollaboratorSelection,
    type SelectFieldAvailability,
} from '@miniextensions/sdk/ui';
import {
    getValidFormUrlHref,
    sanitizeQuillHTML,
} from '@miniextensions/sdk/forms';
import { getReadableStringFromAirtableValue } from '@miniextensions/sdk/formulas';
import { find } from 'linkifyjs';
import { UAParser } from 'ua-parser-js';
import './dateLocales.js';
import { describeControl, element, labeled } from './dom.js';
import type {
    FormFieldBinding,
    FormFieldSnapshot,
} from '@miniextensions/sdk/forms';
import {
    boundNumberInputType,
    hasMaskedValuePolicy,
    numericInputType,
} from './privacy.js';
import { ratingColors, ratingPaths } from './ratingPresentation.js';
import {
    canMountBoundRichText,
    mountBoundRichText,
    type BoundRichTextOwner,
} from './boundRichText.js';

/** Raw backend text is presentation data only for a current, public field. */
export const canPresentFieldValidation = (
    state: FormFieldSnapshot | undefined
): boolean =>
    state != null &&
    !state.retired &&
    state.visibility.type === 'visible' &&
    state.field != null &&
    state.field.schema.airtableField.id === state.field.fieldId &&
    !hasMaskedValuePolicy(state.field.schema.miniExtConfig);

const fieldValidationText = (
    state: FormFieldSnapshot,
    allowDetail = true
): string => {
    if (state.retired || state.visibility.type !== 'visible') return '';
    const hasError =
        state.date?.error != null ||
        state.scalar?.error != null ||
        state.error != null ||
        state.validation.length > 0;
    if (!allowDetail || !canPresentFieldValidation(state))
        return hasError ? 'This field needs attention before saving.' : '';
    return (
        state.date?.error ??
        state.scalar?.error ??
        state.error ??
        state.validation.map((error) => error.errorMessage).join('\n')
    );
};

const isPlainReadOnlyUrl = (schema: RuntimeFieldSchema): boolean => {
    const { fieldType, airtableField, miniExtConfig } = schema;
    if (
        fieldType !== AirtableFieldType.URL ||
        airtableField.config.type !== AirtableFieldType.URL ||
        airtableField.isComputed !== false ||
        miniExtConfig == null ||
        !('readOnly' in miniExtConfig) ||
        miniExtConfig.readOnly !== true ||
        hasMaskedValuePolicy(miniExtConfig)
    ) {
        return false;
    }
    const button =
        'displayAsButton' in miniExtConfig
            ? miniExtConfig.displayAsButton
            : undefined;
    const attachments =
        'displayAsAttachments' in miniExtConfig
            ? miniExtConfig.displayAsAttachments
            : undefined;
    return (
        (button === undefined || button === false) &&
        (attachments === undefined || attachments === false)
    );
};

let nextTextValidationId = 0;

export type FieldControl = {
    node: HTMLDivElement;
    read(): AirtableValue;
    write(value: AirtableValue): void;
    editable: boolean;
    plainTextInput?: HTMLInputElement;
    plainMultilineInput?: HTMLTextAreaElement;
    canPresentValidationDetails?(state: FormFieldSnapshot): boolean;
    validationTarget?(): HTMLElement | null;
    invalidInput?(): HTMLInputElement | null;
    updateSelectChoices?(choices: readonly SelectFieldChoice[]): void;
    updateSelectAvailability?(availability: SelectFieldAvailability): void;
    selectAvailabilityReady?(): boolean;
    isSelectOptionAvailable?(choice: SelectFieldChoice): boolean;
    setActive?(active: boolean): void;
    refreshReadonlyPresentation?(): void;
    destroy(): void;
};

export type AddressFieldContext = {
    extensionAccessToken: string;
    reads: MiniExtensionsClient['addresses'];
    isCurrent(): boolean;
};

const selectNames = (
    value: AirtableValue | undefined,
    multiple: boolean
): string[] => {
    if (value == null) return [];
    if (!multiple) {
        if (typeof value !== 'string')
            throw new TypeError(
                'A single select value must be a name or null.'
            );
        return value === '' ? [] : [value];
    }
    if (
        !Array.isArray(value) ||
        value.some((entry) => typeof entry !== 'string' || entry === '')
    )
        throw new TypeError(
            'A multiple select value must be an array of names.'
        );
    return [
        ...new Set(
            value.filter((entry): entry is string => typeof entry === 'string')
        ),
    ];
};

/** Use the returned Form schema directly instead of reconstructing its union. */
export const formFieldControl = (
    schema: RuntimeFieldSchema,
    initialValue: AirtableValue | undefined,
    onChange: () => void,
    forceReadOnly = false,
    address?: AddressFieldContext,
    binding?: FormFieldBinding,
    directRootForm = false
): FieldControl => {
    const config = schema.miniExtConfig;
    if (
        address != null &&
        schema.fieldType === AirtableFieldType.SINGLE_LINE_TEXT &&
        schema.airtableField.config.type ===
            AirtableFieldType.SINGLE_LINE_TEXT &&
        schema.airtableField.isComputed !== true &&
        !forceReadOnly &&
        config != null &&
        'enableAddressAutocomplete' in config &&
        config.enableAddressAutocomplete === true &&
        config.readOnly !== true &&
        config.obscurePassword !== true &&
        (initialValue == null || typeof initialValue === 'string')
    ) {
        try {
            const title =
                typeof config.title === 'string' && config.title.trim() !== ''
                    ? config.title
                    : schema.airtableField.name;
            const autocomplete = createAddressAutocompleteControl({
                input: {
                    extensionAccessToken: address.extensionAccessToken,
                    fieldId: schema.airtableField.id,
                },
                reads: address.reads,
                isCurrent: address.isCurrent,
                onChange,
                value: initialValue,
                label: title,
                characterLimit: config.characterLimit,
                placeholder: config.placeholderText ?? undefined,
            });
            autocomplete.input.dataset.fieldId = schema.airtableField.id;
            const node = element('div');
            node.append(
                autocomplete.element,
                element('span', schema.airtableField.id, 'field-hint')
            );
            return {
                node,
                editable: true,
                read: () => autocomplete.getValue() || null,
                write: (value) => {
                    if (value == null || typeof value === 'string')
                        autocomplete.setValue(value);
                },
                setActive: autocomplete.setActive,
                destroy: autocomplete.destroy,
            };
        } catch (error) {
            if (!(error instanceof AddressAutocompleteConfigurationError))
                throw error;
            const fallback = fieldControl(
                schema.airtableField,
                config,
                initialValue,
                onChange
            );
            const message = element(
                'p',
                'Address suggestions are unavailable for this character limit. You can enter an address manually.',
                'field-hint'
            );
            message.dataset.addressAutocompleteCode = error.code;
            message.setAttribute('role', 'status');
            fallback.node.append(message);
            return fallback;
        }
    }
    if (
        schema.fieldType !== AirtableFieldType.SINGLE_SELECT &&
        schema.fieldType !== AirtableFieldType.MULTIPLE_SELECTS
    )
        return fieldControl(
            schema.airtableField,
            schema.miniExtConfig,
            initialValue,
            onChange,
            forceReadOnly,
            binding == null
                ? undefined
                : () => {
                      const state = binding.getSnapshot();
                      const field = state.field;
                      const config = field?.schema.miniExtConfig;
                      return {
                          config,
                          active:
                              !state.retired &&
                              state.visibility.type === 'visible' &&
                              field?.fieldId === schema.airtableField.id &&
                              field.schema.airtableField.id ===
                                  schema.airtableField.id,
                          showBarcodeText:
                              directRootForm &&
                              schema.fieldType === AirtableFieldType.BARCODE &&
                              schema.airtableField.config.type ===
                                  AirtableFieldType.BARCODE &&
                              field?.schema.fieldType ===
                                  AirtableFieldType.BARCODE &&
                              field.schema.airtableField.config.type ===
                                  AirtableFieldType.BARCODE &&
                              config != null &&
                              'readOnly' in config &&
                              config.readOnly === true,
                      };
                  }
        );
    return selectFieldControl(
        schema,
        initialValue,
        onChange,
        forceReadOnly,
        binding?.selection ?? undefined
    );
};

let nextRadioGroup = 0;

const mountSingleSelectList = (
    model: SelectionModel,
    title: string,
    fieldId: string,
    getPhysicalChoices: () => readonly SelectFieldChoice[],
    choose: (value: readonly string[]) => void
): SelectControl => {
    const name = `starter-single-select-${++nextRadioGroup}`;
    const fieldset = element(
        'fieldset',
        undefined,
        'starter-single-select-list'
    );
    const legend = element('legend', title);
    fieldset.append(legend);
    const radios = new Map<
        string,
        {
            input: HTMLInputElement;
            label: HTMLLabelElement;
            caption: HTMLSpanElement;
        }
    >();
    let nextRadio = 0;
    let destroyed = false;
    const render = (state: SelectionState): void => {
        if (destroyed) return;
        const active = fieldset.ownerDocument.activeElement;
        fieldset.disabled = state.disabled || state.readOnly;
        const available = new Map(
            state.options.map((option) => [option.value, option])
        );
        const selected = state.selectedOptions[0];
        const options = new Map<string, SelectionOption>();
        // Preserve physical order even if the current draft choice is filtered.
        for (const { name } of getPhysicalChoices()) {
            const option =
                available.get(name) ??
                (selected?.value === name ? selected : undefined);
            if (option != null) options.set(name, option);
        }
        for (const [value, radio] of radios) {
            if (options.has(value)) continue;
            radio.label.remove();
            radios.delete(value);
        }
        let position = legend.nextElementSibling;
        for (const option of options.values()) {
            let radio = radios.get(option.value);
            if (!radio) {
                const input = element('input');
                input.type = 'radio';
                input.id = `${name}-${++nextRadio}`;
                input.name = name;
                input.value = option.value;
                input.dataset.fieldId = fieldId;
                const label = element('label');
                label.htmlFor = input.id;
                const caption = element('span');
                label.append(input, caption);
                radio = { input, label, caption };
                radios.set(option.value, radio);
            }
            const checked = state.value.includes(option.value);
            radio.input.checked = checked;
            radio.input.disabled = option.disabled === true && !checked;
            if (radio.caption.textContent !== option.label)
                radio.caption.textContent = option.label;
            if (radio.label !== position)
                fieldset.insertBefore(radio.label, position);
            position = radio.label.nextElementSibling;
        }
        if (
            active instanceof HTMLInputElement &&
            fieldset.contains(active) &&
            fieldset.ownerDocument.activeElement !== active &&
            !fieldset.disabled &&
            !active.disabled
        )
            active.focus({ preventScroll: true });
    };
    const stop = model.subscribe(render);
    const activate = (event: MouseEvent): void => {
        const input = event.target;
        if (
            event.defaultPrevented ||
            destroyed ||
            fieldset.disabled ||
            !(input instanceof HTMLInputElement) ||
            input.disabled ||
            radios.get(input.value)?.input !== input
        )
            return;
        // A native arrow activation dispatches a click. The same intent
        // path also allows an already-selected choice to clear.
        choose(
            model.getState().value.includes(input.value) ? [] : [input.value]
        );
        render(model.getState());
    };
    fieldset.addEventListener('click', activate);
    return {
        element: fieldset,
        model,
        destroy: () => {
            if (destroyed) return;
            destroyed = true;
            stop();
            fieldset.removeEventListener('click', activate);
            fieldset.disabled = true;
        },
    };
};

const selectFieldControl = (
    schema: RuntimeFieldSchema,
    initialValue: AirtableValue | undefined,
    onChange: () => void,
    forceReadOnly = false,
    boundModel?: SelectionModel,
    list?: { binding: FormFieldBinding; beforeChange?: () => void }
): FieldControl => {
    const config = schema.miniExtConfig;
    const title =
        typeof config?.title === 'string' && config.title.trim() !== ''
            ? config.title
            : schema.airtableField.name;
    const readOnly =
        forceReadOnly ||
        (config !== undefined &&
            'readOnly' in config &&
            config.readOnly === true) ||
        schema.airtableField.isComputed === true;
    const multiple = schema.fieldType === AirtableFieldType.MULTIPLE_SELECTS;
    let destroyed = false;
    let availabilityReady = true;
    let eligibleOptions: SelectFieldAvailability['options'] = [];
    const select = boundModel
        ? list
            ? mountSingleSelectList(
                  boundModel,
                  title,
                  schema.airtableField.id,
                  () => {
                      const config =
                          list.binding.getSnapshot().field?.schema.airtableField
                              .config;
                      return config?.type === AirtableFieldType.SINGLE_SELECT
                          ? (config.options?.choices ?? [])
                          : [];
                  },
                  (values) => {
                      const before = list.binding.getSnapshot();
                      if (!before.canEdit || !boundModel.canChoose(values))
                          return;
                      list.beforeChange?.();
                      if (!list.binding.getSnapshot().canEdit) return;
                      // The caller-owned model writes the bound draft itself.
                      boundModel.choose(values);
                      const after = list.binding.getSnapshot();
                      if (
                          !after.retired &&
                          after.value !== before.value &&
                          after.value === (values[0] ?? null)
                      )
                          onChange();
                  }
              )
            : mountSelectControl(boundModel, { label: title })
        : createSelectControl({
              field: schema,
              value: initialValue,
              label: title,
              readOnly,
              onChange: () => {
                  if (!destroyed) onChange();
              },
          });
    const change = () => {
        if (!destroyed) onChange();
    };
    if (boundModel && !list) select.element.addEventListener('change', change);
    const input = select.element.querySelector('select');
    if (input != null) input.dataset.fieldId = schema.airtableField.id;
    const node = element('div');
    const availabilityStatus = element('span', '', 'field-hint');
    availabilityStatus.dataset.choiceAvailabilityFieldId =
        schema.airtableField.id;
    availabilityStatus.setAttribute('role', 'status');
    node.append(
        select.element,
        element('span', schema.airtableField.id, 'field-hint'),
        availabilityStatus
    );
    return {
        node,
        editable: !readOnly,
        read: () => {
            const value = select.model.getState().value;
            return multiple ? [...value] : (value[0] ?? null);
        },
        write: (value) => {
            if (!destroyed) select.model.setValue(selectNames(value, multiple));
        },
        updateSelectChoices: (choices) => {
            if (!destroyed)
                select.model.setOptions(
                    choices.map((choice) => ({
                        value: choice.name,
                        label: choice.name,
                    }))
                );
        },
        updateSelectAvailability: (availability) => {
            if (destroyed) return;
            availabilityReady = availability.status === 'ready';
            eligibleOptions = availability.options;
            select.model.setOptions(availability.options);
            availabilityStatus.dataset.choiceAvailability = availability.status;
            availabilityStatus.dataset.choiceAvailabilityCode =
                availability.diagnostics[0]?.code ?? '';
            availabilityStatus.textContent = availabilityReady
                ? ''
                : 'New choices are unavailable for this configuration. Existing selections can still be removed.';
        },
        selectAvailabilityReady: () => availabilityReady,
        isSelectOptionAvailable: (choice) =>
            !destroyed &&
            availabilityReady &&
            eligibleOptions.some(
                (option) =>
                    option.id === choice.id && option.value === choice.name
            ),
        destroy: () => {
            if (destroyed) return;
            destroyed = true;
            select.element.removeEventListener('change', change);
            select.destroy();
        },
    };
};

const numericTypes = new Set<string>([
    AirtableFieldType.NUMBER,
    AirtableFieldType.CURRENCY,
    AirtableFieldType.PERCENT,
    AirtableFieldType.DURATION,
    AirtableFieldType.RATING,
]);
const textTypes = new Set<string>([
    AirtableFieldType.SINGLE_LINE_TEXT,
    AirtableFieldType.EMAIL,
    AirtableFieldType.URL,
    AirtableFieldType.MULTILINE_TEXT,
    AirtableFieldType.PHONE_NUMBER,
    AirtableFieldType.DATE,
    AirtableFieldType.DATE_TIME,
    AirtableFieldType.RICH_TEXT,
]);

/** Keep native values intact; custom presentation belongs to the application. */
export const displayValue = (value: AirtableValue | undefined): string => {
    if (value == null) return '';
    if (typeof value === 'string') return value;
    if (typeof value === 'number' || typeof value === 'boolean') {
        return String(value);
    }
    return JSON.stringify(value, null, 2);
};

export const readOnlyBarcodeText = (value: AirtableValue): string => {
    if (value == null) return '';
    if (
        typeof value !== 'object' ||
        Array.isArray(value) ||
        Object.getPrototypeOf(value) !== Object.prototype ||
        Object.keys(value).some((key) => key !== 'text' && key !== 'type')
    )
        return 'Unavailable';
    const { text, type } = value as { text?: unknown; type?: unknown };
    if (
        (text !== undefined && typeof text !== 'string') ||
        (type !== undefined && typeof type !== 'string')
    )
        return 'Unavailable';
    return text ?? '';
};

export const recordTitle = (
    fields: RuntimeAirtableField[],
    values: Record<string, AirtableValue>,
    fallback: string
): string => {
    const primary = fields.find((field) => field.isPrimaryField) ?? fields[0];
    return primary == null
        ? fallback
        : displayValue(values[primary.id]) || fallback;
};

// Match native number-input syntax. Number() alone also accepts whitespace,
// hexadecimal and Infinity, and valueAsNumber is unavailable for passwords.
const nativeNumericInput = /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const passwordNumber = (draft: string): number =>
    nativeNumericInput.test(draft) ? Number(draft) : NaN;

export const fieldControl = (
    field: RuntimeAirtableField,
    config: RuntimeFieldSchema['miniExtConfig'],
    initialValue: AirtableValue | undefined,
    onChange: () => void,
    forceReadOnly = false,
    readonlyPresentation?: () => {
        config: unknown;
        active: boolean;
        showBarcodeText?: boolean;
    }
): FieldControl => {
    if (
        field.config.type === AirtableFieldType.SINGLE_SELECT ||
        field.config.type === AirtableFieldType.MULTIPLE_SELECTS
    )
        return selectFieldControl(
            {
                fieldType: field.config.type,
                airtableField: { ...field, config: field.config },
                miniExtConfig: config,
            },
            initialValue,
            onChange,
            forceReadOnly
        );
    const title =
        typeof config?.title === 'string' && config.title.trim() !== ''
            ? config.title
            : field.name;
    const readOnly =
        forceReadOnly ||
        (config !== undefined &&
            'readOnly' in config &&
            config.readOnly === true) ||
        field.isComputed === true;
    let value: AirtableValue = initialValue ?? null;
    let control: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    let read: () => AirtableValue;
    let write: (next: AirtableValue) => void;
    let editable = !readOnly;
    let destroyed = false;
    let plainMultilineInput: HTMLTextAreaElement | undefined;
    let refreshReadonlyPresentation: (() => void) | undefined;
    let clearReadonlyPresentation: (() => void) | undefined;

    if (field.config.type === AirtableFieldType.CHECKBOX) {
        const checkbox = element('input');
        checkbox.type = 'checkbox';
        checkbox.checked = value === true;
        control = checkbox;
        read = () => checkbox.checked;
        write = (next) => {
            checkbox.checked = next === true;
        };
    } else if (numericTypes.has(field.config.type)) {
        const input = element('input');
        const physicalNumber = field.config.type === AirtableFieldType.NUMBER;
        input.type = physicalNumber
            ? numericInputType(config, 'number')
            : 'number';
        if (physicalNumber) input.inputMode = 'decimal';
        input.step = 'any';
        input.value = initialValue == null ? '' : String(initialValue);
        control = input;
        read = () => {
            // Native incomplete drafts can have an empty value and badInput.
            // Changing number to password would erase that state before validation.
            if (input.validity.badInput)
                throw new Error(`${title} must be a valid number.`);
            if (physicalNumber) {
                const type = numericInputType(config, 'number');
                // Refuse an invalid password draft before a type transition
                // could sanitize it to empty and silently read it as null.
                if (
                    type === 'number' &&
                    input.type === 'password' &&
                    input.value !== '' &&
                    !Number.isFinite(passwordNumber(input.value))
                )
                    throw new Error(`${title} must be a number.`);
                input.type = type;
            }
            if (input.validity.badInput || !input.checkValidity())
                throw new Error(`${title} must be a valid number.`);
            if (input.value === '') return null;
            const numeric =
                physicalNumber && input.type === 'password'
                    ? passwordNumber(input.value)
                    : input.valueAsNumber;
            if (!Number.isFinite(numeric))
                throw new Error(`${title} must be a number.`);
            return numeric;
        };
        write = (next) => {
            if (physicalNumber) input.type = numericInputType(config, 'number');
            input.value = next == null ? '' : String(next);
        };
    } else if (textTypes.has(field.config.type)) {
        const plainMultiline =
            field.config.type === AirtableFieldType.MULTILINE_TEXT;
        const textarea =
            plainMultiline || field.config.type === AirtableFieldType.RICH_TEXT
                ? element('textarea')
                : undefined;
        const input = textarea ?? element('input');
        if (plainMultiline && !readOnly) plainMultilineInput = textarea;
        if (input instanceof HTMLInputElement) {
            input.type =
                config !== undefined &&
                'obscurePassword' in config &&
                config.obscurePassword === true
                    ? 'password'
                    : field.config.type === AirtableFieldType.EMAIL
                      ? 'email'
                      : field.config.type === AirtableFieldType.URL
                        ? 'url'
                        : field.config.type === AirtableFieldType.DATE
                          ? 'date'
                          : 'text';
        }
        input.value = displayValue(value);
        if (
            config !== undefined &&
            'placeholderText' in config &&
            typeof config.placeholderText === 'string'
        )
            input.placeholder = config.placeholderText;
        control = input;
        read = () => input.value || null;
        write = (next) => {
            input.value = displayValue(next);
        };
    } else {
        // Links and attachments have separate authorized picker/upload controls.
        // Other complex/computed types are displayed without coercion.
        const output = element('textarea');
        const render = () => {
            if (destroyed) return;
            const current = readonlyPresentation?.();
            output.value =
                current?.active === false
                    ? ''
                    : hasMaskedValuePolicy(
                            current == null ? config : current.config
                        )
                      ? '••••••••'
                      : current?.showBarcodeText
                        ? readOnlyBarcodeText(value)
                        : displayValue(value);
        };
        render();
        refreshReadonlyPresentation = render;
        clearReadonlyPresentation = () => {
            output.value = '';
        };
        output.readOnly = true;
        control = output;
        editable = false;
        read = () => value;
        write = (next) => {
            value = next;
            render();
        };
    }
    control.disabled = readOnly;
    control.dataset.fieldId = field.id;
    const notify = (): void => {
        if (destroyed) return;
        if (!readOnly) onChange();
    };
    if (!(control instanceof HTMLSelectElement))
        control.addEventListener('input', notify);
    control.addEventListener('change', notify);
    const node = element('div');
    node.append(labeled(title, control));
    node.append(element('span', field.id, 'field-hint'));
    return {
        node,
        read,
        editable,
        plainTextInput:
            !readOnly &&
            field.config.type === AirtableFieldType.SINGLE_LINE_TEXT &&
            control instanceof HTMLInputElement &&
            control.type === 'text'
                ? control
                : undefined,
        plainMultilineInput,
        refreshReadonlyPresentation,
        write: (next) => {
            if (!destroyed) write(next);
        },
        destroy: () => {
            if (destroyed) return;
            destroyed = true;
            clearReadonlyPresentation?.();
            control.removeEventListener('input', notify);
            control.removeEventListener('change', notify);
        },
    };
};

const isPlainTextLookup = (schema: RuntimeFieldSchema): boolean => {
    const { fieldType, airtableField, miniExtConfig } = schema;
    return (
        fieldType === AirtableFieldType.MULTIPLE_LOOKUP_VALUES &&
        airtableField.config.type ===
            AirtableFieldType.MULTIPLE_LOOKUP_VALUES &&
        airtableField.config.options?.isValid === true &&
        airtableField.config.options.result?.type ===
            AirtableFieldType.SINGLE_LINE_TEXT &&
        (miniExtConfig == null ||
            ![
                'displayAsButton',
                'displayAsAttachments',
                'renderLookupAsAttachment',
                'renderLookupAsHTML',
            ].some((key) => Reflect.get(miniExtConfig, key) === true))
    );
};

const plainCreatedTimeResult = (schema: RuntimeFieldSchema) => {
    const { fieldType, airtableField, miniExtConfig } = schema;
    if (
        fieldType !== AirtableFieldType.CREATED_TIME ||
        airtableField.config.type !== AirtableFieldType.CREATED_TIME ||
        airtableField.isComputed !== true ||
        (miniExtConfig != null &&
            ['displayAsButton', 'displayAsAttachments'].some(
                (key) => Reflect.get(miniExtConfig, key) === true
            ))
    )
        return;
    const result = airtableField.config.options?.result;
    if (
        result?.type === AirtableFieldType.DATE ||
        result?.type === AirtableFieldType.DATE_TIME
    )
        return result;
};

const hasDateFormat = (
    format: { name: unknown; format: unknown } | null | undefined
): boolean =>
    typeof format?.name === 'string' &&
    typeof format.format === 'string' &&
    format.format.trim() !== '';

const hasCompleteCreatedTimeResult = (
    result: NonNullable<ReturnType<typeof plainCreatedTimeResult>>
): boolean => {
    if (!hasDateFormat(result.options?.dateFormat)) return false;
    if (result.type === AirtableFieldType.DATE) return true;
    const { timeFormat, timeZone } = result.options;
    return (
        hasDateFormat(timeFormat) &&
        typeof timeZone === 'string' &&
        (timeZone === 'client' || isDateInputTimeZone(timeZone))
    );
};

type LookupTextItem = { text: string; member: boolean };
const unavailableLookupItem = { text: 'Value unavailable', member: false };

const readOnlyLookupText = (
    state: FormFieldSnapshot,
    fieldId: string,
    empty: string
): { items: LookupTextItem[]; allowDetail: boolean } | null => {
    const field = state.field;
    if (
        state.retired ||
        state.visibility.type !== 'visible' ||
        !state.readOnly ||
        state.canEdit ||
        field?.fieldId !== fieldId ||
        field.fieldType !== AirtableFieldType.MULTIPLE_LOOKUP_VALUES ||
        field.schema.airtableField.id !== fieldId ||
        !isPlainTextLookup(field.schema)
    )
        return null;
    if (hasMaskedValuePolicy(field.schema.miniExtConfig))
        return {
            items: [{ text: '••••••••', member: false }],
            allowDetail: false,
        };

    const value = state.value;
    const project = (value: unknown) =>
        projectLookupValues({ field: field.schema.airtableField, value });
    const textItems = (
        projection: ReturnType<typeof projectLookupValues>
    ): LookupTextItem[] | null =>
        projection.status === 'ready' &&
        projection.shape === 'scalar-occurrences'
            ? projection.occurrences.map(({ value }) =>
                  typeof value === 'string'
                      ? { text: value, member: true }
                      : unavailableLookupItem
              )
            : null;

    const projection = project(value);
    if (projection.status === 'empty')
        return {
            items: empty ? [{ text: empty, member: false }] : [],
            allowDetail: true,
        };
    let items = textItems(projection);
    // An invalid array member can block the whole projection. Retry by member
    // only after confirming the field itself is admitted.
    if (
        items === null &&
        projection.status === 'unavailable' &&
        Array.isArray(value) &&
        project(null).status === 'empty'
    ) {
        items = Array.from(
            value,
            (member) => textItems(project([member])) ?? [unavailableLookupItem]
        ).flat();
    }
    return items === null
        ? null
        : { items, allowDetail: items.every((item) => item.member) };
};

const isReadOnlyAutoNumber = (schema: RuntimeFieldSchema): boolean => {
    const { fieldType, airtableField, miniExtConfig } = schema;
    return (
        fieldType === AirtableFieldType.AUTO_NUMBER &&
        airtableField.config.type === AirtableFieldType.AUTO_NUMBER &&
        airtableField.isComputed === true &&
        miniExtConfig != null &&
        'readOnly' in miniExtConfig &&
        miniExtConfig.readOnly === true
    );
};

const isUnmaskedReadOnlyText = (schema: RuntimeFieldSchema): boolean => {
    const config = schema.miniExtConfig;
    return (
        schema.fieldType === AirtableFieldType.SINGLE_LINE_TEXT &&
        schema.airtableField.config.type ===
            AirtableFieldType.SINGLE_LINE_TEXT &&
        config != null &&
        'readOnly' in config &&
        config.readOnly === true &&
        !hasMaskedValuePolicy(config)
    );
};

const readOnlyCurrencyText = (
    state: FormFieldSnapshot,
    fieldId: string
): string | undefined => {
    const field = state.field;
    if (
        state.retired ||
        !state.readOnly ||
        state.canEdit ||
        state.visibility.type !== 'visible' ||
        field?.fieldId !== fieldId ||
        field.schema.fieldType !== AirtableFieldType.CURRENCY
    )
        return;
    const physical = field.schema.airtableField;
    const display = field.schema.miniExtConfig;
    if (
        physical.id !== fieldId ||
        physical.isComputed !== false ||
        physical.config.type !== AirtableFieldType.CURRENCY ||
        display == null ||
        hasMaskedValuePolicy(display) ||
        !('readOnly' in display) ||
        display.readOnly !== true
    )
        return;
    if (state.value === null) return 'No Value';
    if (typeof state.value !== 'number' || !Number.isFinite(state.value))
        return;
    const amount = formatNumberInputCompatibility(
        state.value,
        physical.config,
        'numberSeparator' in display ? display.numberSeparator : undefined,
        'showThousandsSeparator' in display &&
            display.showThousandsSeparator === true
    );
    const { symbol } = physical.config.options;
    return amount.startsWith('-')
        ? `-${symbol}${amount.slice(1)}`
        : `${symbol}${amount}`;
};

const readOnlyRatingOptions = (schema: RuntimeFieldSchema) => {
    const { airtableField, fieldType, miniExtConfig } = schema;
    if (
        fieldType !== AirtableFieldType.RATING ||
        airtableField.config.type !== AirtableFieldType.RATING ||
        airtableField.isComputed !== false ||
        miniExtConfig == null ||
        !('readOnly' in miniExtConfig) ||
        miniExtConfig.readOnly !== true ||
        hasMaskedValuePolicy(miniExtConfig)
    )
        return;
    const options = airtableField.config.options;
    if (
        Number.isInteger(options.max) &&
        options.max >= 1 &&
        options.max <= 10 &&
        Object.hasOwn(ratingPaths, options.icon)
    )
        return options;
};

const createReadOnlyRating = (fieldId: string) => {
    const node = element('div');
    const title = element('div', '', 'starter-readonly-rating-title');
    title.setAttribute('aria-hidden', 'true');
    const scale = element('div', '', 'starter-readonly-rating');
    scale.dataset.fieldId = fieldId;
    node.append(title, scale);
    let lastScale: string | undefined;
    const clear = () => {
        title.textContent = '';
        scale.removeAttribute('role');
        scale.removeAttribute('aria-label');
        scale.replaceChildren();
        lastScale = undefined;
    };
    const render = (state: FormFieldSnapshot): boolean => {
        const { field, value } = state;
        const options =
            !state.retired &&
            state.readOnly &&
            !state.canEdit &&
            state.visibility.type === 'visible' &&
            field?.fieldId === fieldId &&
            field.fieldType === AirtableFieldType.RATING &&
            field.schema.airtableField.id === fieldId
                ? readOnlyRatingOptions(field.schema)
                : undefined;
        if (
            !options ||
            !field ||
            typeof value !== 'number' ||
            !Number.isFinite(value)
        ) {
            if (lastScale !== undefined) clear();
            return false;
        }
        title.textContent = field.title;
        const { icon, color, max } = options;
        scale.setAttribute('role', 'img');
        scale.setAttribute(
            'aria-label',
            `${field.title}: ${value} out of ${max}`
        );
        const key = `${icon}/${color}/${max}/${value}`;
        if (key === lastScale) return true;
        lastScale = key;
        const fill = Object.hasOwn(ratingColors, color)
            ? ratingColors[color]!
            : 'gray';
        const svgNamespace = 'http://www.w3.org/2000/svg';
        scale.replaceChildren(
            ...Array.from({ length: max }, (_, index) => {
                const svg = document.createElementNS(svgNamespace, 'svg');
                svg.setAttribute('viewBox', '0 0 18 18');
                svg.setAttribute('aria-hidden', 'true');
                svg.setAttribute('focusable', 'false');
                const path = document.createElementNS(svgNamespace, 'path');
                path.setAttribute('fill-rule', 'evenodd');
                path.setAttribute(
                    'fill',
                    index + 1 <= value ? fill : '#e5e7eb'
                );
                path.setAttribute('d', ratingPaths[icon]);
                svg.append(path);
                return svg;
            })
        );
        return true;
    };
    return { node, render, clear };
};

const isAiTextSchema = (
    schema: RuntimeFieldSchema
): schema is Extract<RuntimeFieldSchema, { fieldType: 'aiText' }> =>
    schema.fieldType === AirtableFieldType.AI_TEXT &&
    schema.airtableField.config.type === AirtableFieldType.AI_TEXT;

const isCreatedBySchema = (schema: RuntimeFieldSchema): boolean =>
    schema.fieldType === AirtableFieldType.CREATED_BY &&
    schema.airtableField.config.type === AirtableFieldType.CREATED_BY;

const isComputedLastModifiedBy = (schema: RuntimeFieldSchema): boolean =>
    schema.fieldType === AirtableFieldType.LAST_MODIFIED_BY &&
    schema.airtableField.config.type === AirtableFieldType.LAST_MODIFIED_BY &&
    schema.airtableField.isComputed === true;

const isComputedSyncSource = (schema: RuntimeFieldSchema): boolean =>
    schema.fieldType === AirtableFieldType.EXTERNAL_SYNC_SOURCE &&
    schema.airtableField.config.type ===
        AirtableFieldType.EXTERNAL_SYNC_SOURCE &&
    schema.airtableField.isComputed === true;

const isPhysicalMultipleCollaborators = (schema: RuntimeFieldSchema): boolean =>
    schema.fieldType === AirtableFieldType.MULTIPLE_COLLABORATORS &&
    schema.airtableField.config.type ===
        AirtableFieldType.MULTIPLE_COLLABORATORS &&
    schema.airtableField.isComputed !== true;

const isPhysicalSingleCollaborator = (schema: RuntimeFieldSchema): boolean =>
    schema.fieldType === AirtableFieldType.SINGLE_COLLABORATOR &&
    schema.airtableField.config.type ===
        AirtableFieldType.SINGLE_COLLABORATOR &&
    schema.airtableField.isComputed === false;

const isStoredCollaborator = (
    value: unknown
): value is AirtableCollaborator => {
    if (
        value === null ||
        typeof value !== 'object' ||
        Object.getPrototypeOf(value) !== Object.prototype
    )
        return false;
    const actor = value as Record<string, unknown>;
    return (
        typeof actor.id === 'string' &&
        typeof actor.name === 'string' &&
        typeof actor.email === 'string' &&
        (actor.profilePicUrl === undefined ||
            typeof actor.profilePicUrl === 'string')
    );
};

const selectedCollaborators = (
    value: AirtableValue | undefined
): AirtableCollaborator[] | null => {
    if (value == null) return [];
    if (!Array.isArray(value)) return null;
    const dense = Array.from(value);
    return dense.every(
        (item, index): item is AirtableCollaborator =>
            Object.hasOwn(value, index) && isStoredCollaborator(item)
    )
        ? dense
        : null;
};

const createdByLabel = (value: AirtableValue | undefined): string => {
    if (value == null) return '';
    if (
        typeof value !== 'object' ||
        Array.isArray(value) ||
        !('id' in value) ||
        typeof value.id !== 'string' ||
        !('email' in value) ||
        typeof value.email !== 'string'
    )
        return 'Value unavailable';
    const name = 'name' in value ? value.name : undefined;
    return typeof name === 'string' && name !== '' ? name : value.email;
};

const lastModifiedByLabel = (value: AirtableValue | undefined): string =>
    isStoredCollaborator(value) ? value.name : '';

const readOnlyAiText = (
    state: FormFieldSnapshot,
    fieldId: string
): string | null => {
    const field = state.field;
    if (
        state.retired ||
        state.visibility.type !== 'visible' ||
        !state.readOnly ||
        state.canEdit ||
        field?.fieldId !== fieldId ||
        field.fieldType !== AirtableFieldType.AI_TEXT ||
        !isAiTextSchema(field.schema) ||
        field.schema.airtableField.id !== fieldId ||
        field.schema.airtableField.isComputed !== true
    )
        return null;

    if (hasMaskedValuePolicy(field.schema.miniExtConfig)) return '••••••••';
    const value = state.value;
    if (value == null) return '';
    // State-bearing AI values use the native converter. Bare error and
    // special-value envelopes do not belong to this field.
    if (
        typeof value !== 'object' ||
        Array.isArray(value) ||
        !('state' in value) ||
        'specialValue' in value ||
        ('error' in value &&
            (typeof value.error !== 'string' ||
                typeof value.value !== 'string')) ||
        (value.value != null && typeof value.value !== 'string')
    )
        return null;
    return getReadableStringFromAirtableValue({
        value,
        airtableFieldConfig: field.schema.airtableField.config,
        source: { type: 'airtableMock', linkedTableStates: {} },
        fieldName: field.schema.airtableField.name,
    });
};

function mountSyncSource(
    binding: FormFieldBinding,
    schema: RuntimeFieldSchema
): FieldControl {
    const node = element('div');
    const fieldId = schema.airtableField.id;
    const title = element('div', schema.airtableField.name);
    const answer = element('p');
    answer.dataset.fieldId = fieldId;
    const status = element('p', '', 'field-hint');
    status.setAttribute('role', 'status');
    node.append(title, answer, status);
    let destroyed = false;
    let presented: string | null = null;
    const clear = () => {
        for (const link of answer.querySelectorAll('a'))
            link.removeAttribute('href');
        answer.replaceChildren();
    };
    const render = (state: FormFieldSnapshot) => {
        if (destroyed) return;
        const field = state.field;
        const visible =
            !state.retired &&
            state.visibility.type === 'visible' &&
            state.readOnly &&
            !state.canEdit &&
            field?.fieldId === fieldId &&
            field.fieldType === AirtableFieldType.EXTERNAL_SYNC_SOURCE &&
            field.schema.airtableField.id === fieldId &&
            isComputedSyncSource(field.schema);
        const masked =
            visible && hasMaskedValuePolicy(field.schema.miniExtConfig);
        const value = visible && !masked ? state.value : null;
        const text = typeof value === 'string' ? value : null;
        node.hidden = !visible;
        node.inert = !visible || state.pending;
        node.setAttribute('aria-busy', String(state.pending));
        if (visible) title.textContent = field.title;
        status.textContent = visible ? fieldValidationText(state, false) : '';
        if (text === null) {
            const placeholder = masked
                ? '••••••••'
                : value == null
                  ? ''
                  : 'Value unavailable';
            if (presented !== null || answer.textContent !== placeholder) {
                clear();
                answer.textContent = placeholder;
            }
            presented = null;
            return;
        }
        if (text === presented) return;
        presented = text;
        clear();
        let offset = 0;
        for (const match of find(text, 'url', { defaultProtocol: 'http' })) {
            const href = /^https?:\/\//i.test(match.href)
                ? getValidFormUrlHref(match.href)
                : null;
            if (href === null) continue;
            answer.append(text.slice(offset, match.start));
            const link = element('a', text.slice(match.start, match.end));
            link.href = href;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.addEventListener('click', (event) => {
                event.stopPropagation();
                if (
                    destroyed ||
                    !answer.contains(link) ||
                    link.closest('[hidden], [inert]')
                )
                    event.preventDefault();
            });
            answer.append(link);
            offset = match.end;
        }
        answer.append(text.slice(offset));
    };
    const stop = binding.subscribe(render);
    return {
        node,
        editable: false,
        read: () => null,
        write: () => render(binding.getSnapshot()),
        canPresentValidationDetails: () => false,
        destroy() {
            if (destroyed) return;
            destroyed = true;
            stop();
            node.hidden = true;
            node.inert = true;
            node.setAttribute('aria-busy', 'false');
            clear();
            status.textContent = '';
        },
    };
}

let nextCollaboratorPickerId = 0;

function mountCollaboratorSelection(
    binding: FormFieldBinding,
    schema: RuntimeFieldSchema,
    changed: () => void,
    beforeChange?: () => void,
    onError?: (error: unknown) => void
): FieldControl {
    const fieldId = schema.airtableField.id;
    const fieldType = schema.fieldType;
    const multiple = fieldType === AirtableFieldType.MULTIPLE_COLLABORATORS;
    const isPhysicalCollaborator = multiple
        ? isPhysicalMultipleCollaborators
        : isPhysicalSingleCollaborator;
    const selectedPeople = (value: AirtableValue | undefined) =>
        multiple
            ? selectedCollaborators(value)
            : value == null
              ? []
              : isStoredCollaborator(value)
                ? [value]
                : null;
    const node = element('div');
    if (!multiple) node.setAttribute('role', 'group');
    const title = element('div', schema.airtableField.name);
    const list = element('ul');
    list.dataset.fieldId = fieldId;
    const message = element('p');
    const status = element('p', '', 'field-hint');
    status.setAttribute('role', 'status');
    const add = element(
        'button',
        multiple ? 'Add collaborator' : 'Choose collaborator',
        'secondary'
    );
    add.type = 'button';
    add.hidden = true;
    add.setAttribute('aria-expanded', 'false');
    const picker = element('div', undefined, 'starter-collaborator-picker');
    picker.id = `starter-collaborator-picker-${++nextCollaboratorPickerId}`;
    picker.hidden = true;
    add.setAttribute('aria-controls', picker.id);
    const search = element('input');
    search.type = 'search';
    search.autocomplete = 'off';
    const results = element('div', undefined, 'starter-collaborator-options');
    const noMatches = element('p', '', 'field-hint');
    noMatches.setAttribute('role', 'status');
    picker.append(labeled('Search collaborators', search), results, noMatches);
    node.append(title, list, message, add, picker, status);
    let active = true;
    let destroyed = false;
    let rendered = '';
    let renderedOffers = '';

    const currentField = (state: FormFieldSnapshot) => {
        const field = state.field;
        return !state.retired &&
            state.visibility.type === 'visible' &&
            field?.fieldId === fieldId &&
            field.fieldType === fieldType &&
            field.schema.airtableField.id === fieldId &&
            isPhysicalCollaborator(field.schema)
            ? field
            : null;
    };
    const canChange = (
        state: FormFieldSnapshot,
        config: RuntimeFieldSchema['miniExtConfig']
    ) =>
        active &&
        !state.readOnly &&
        state.canEdit &&
        !hasMaskedValuePolicy(config) &&
        !(config && 'readOnly' in config && config.readOnly === true);
    const writableSelection = () => {
        if (destroyed || !active) return null;
        const state = binding.getSnapshot();
        const field = currentField(state);
        return field && canChange(state, field.schema.miniExtConfig)
            ? selectedPeople(state.value)
            : null;
    };
    const available = (
        schema: RuntimeFieldSchema,
        selected: AirtableCollaborator[]
    ) => {
        const { config, isComputed } = schema.airtableField;
        if (
            isComputed !== false ||
            (config.type !== AirtableFieldType.MULTIPLE_COLLABORATORS &&
                config.type !== AirtableFieldType.SINGLE_COLLABORATOR) ||
            (!multiple && selected.length !== 0) ||
            !Array.isArray(config.options?.choices)
        )
            return [];
        const used = new Set(selected.map(({ id }) => id));
        return config.options.choices.filter((actor) => {
            if (
                !isStoredCollaborator(actor) ||
                !actor.id ||
                !(actor.name || actor.email) ||
                used.has(actor.id)
            )
                return false;
            used.add(actor.id);
            return true;
        });
    };

    const closePicker = () => {
        picker.hidden = true;
        add.setAttribute('aria-expanded', 'false');
        search.value = '';
        results.replaceChildren();
        noMatches.textContent = '';
        renderedOffers = '';
    };

    const choose = (option: HTMLButtonElement, id: string, offer: string) => {
        const readCurrentOffer = () => {
            if (
                destroyed ||
                node.hidden ||
                node.inert ||
                !option.isConnected ||
                !results.contains(option) ||
                picker.hidden
            )
                return null;
            const state = binding.getSnapshot();
            const field = currentField(state);
            const selected =
                field && canChange(state, field.schema.miniExtConfig)
                    ? selectedPeople(state.value)
                    : null;
            if (field && selected !== null) {
                const actor = available(field.schema, selected).find(
                    (choice) => choice.id === id
                );
                if (actor && JSON.stringify(actor) === offer)
                    return { selected, actor };
            }
            render(state);
            return null;
        };
        try {
            if (!readCurrentOffer()) return;
            beforeChange?.();
            // Host callbacks can retire the binding or replace the offered
            // person. Never commit a rendered object or an earlier selection.
            const current = readCurrentOffer();
            if (
                current === null ||
                !binding.setValue(
                    multiple
                        ? [...current.selected, current.actor]
                        : current.actor
                ).accepted
            )
                return;
            closePicker();
            changed();
            if (!destroyed && active && !node.hidden && node.isConnected) {
                const next = add.hidden
                    ? list.lastElementChild?.querySelector('button')
                    : add;
                next?.focus();
            }
        } catch (error) {
            onError?.(error);
        }
    };

    const renderPicker = (choices: AirtableCollaborator[]) => {
        add.hidden = choices.length === 0;
        if (add.hidden) {
            closePicker();
            return;
        }
        if (picker.hidden) return;
        const query = search.value.trim().toLowerCase();
        const matches = choices.filter(
            ({ name, email }) =>
                name.toLowerCase().includes(query) ||
                email.toLowerCase().includes(query)
        );
        const key = JSON.stringify(matches);
        if (key === renderedOffers) return;
        renderedOffers = key;
        noMatches.textContent = matches.length
            ? ''
            : 'No matching collaborators.';
        results.replaceChildren(
            ...matches.map((actor) => {
                const { id, name, email } = actor;
                const label = [name, email].filter(Boolean).join(' · ');
                const option = element('button', label, 'secondary');
                option.type = 'button';
                const offer = JSON.stringify(actor);
                option.addEventListener('click', () =>
                    choose(option, id, offer)
                );
                return option;
            })
        );
    };

    const render = (state: FormFieldSnapshot) => {
        if (destroyed) return;
        const field = currentField(state);
        const config = field?.schema.miniExtConfig;
        const masked = hasMaskedValuePolicy(config);
        const selected = field && !masked ? selectedPeople(state.value) : [];
        node.hidden = field === null;
        node.inert = !active || field === null;
        node.setAttribute('aria-busy', String(state.pending));
        if (field) {
            title.textContent = field.title;
            list.setAttribute('aria-label', field.title);
            if (!multiple) node.setAttribute('aria-label', field.title);
        }
        status.textContent = field
            ? fieldValidationText(state, selected !== null)
            : '';
        message.textContent = masked
            ? '••••••••'
            : selected === null
              ? 'Value unavailable'
              : '';
        list.hidden = !selected?.length;
        const canRemove = field !== null && canChange(state, config);
        renderPicker(
            field && canRemove && selected !== null
                ? available(field.schema, selected)
                : []
        );
        const labels = (selected ?? []).map(({ id, name, email }) => ({
            id,
            label: name || email,
        }));
        const key = JSON.stringify([canRemove, labels]);
        if (key === rendered) return;
        rendered = key;
        list.replaceChildren(
            ...labels.map(({ id, label }) => {
                const item = element('li', label);
                if (canRemove) {
                    const remove = element(
                        'button',
                        undefined,
                        'secondary starter-collaborator-remove'
                    );
                    const removeLabel = `Remove collaborator ${label}`;
                    remove.type = 'button';
                    remove.setAttribute('aria-label', removeLabel);
                    remove.title = removeLabel;
                    remove.addEventListener('click', () => {
                        if (
                            !remove.isConnected ||
                            !list.contains(remove) ||
                            !writableSelection()?.some(
                                (actor) => actor.id === id
                            )
                        )
                            return;
                        try {
                            beforeChange?.();
                            if (!list.contains(remove)) return;
                            const current = writableSelection();
                            if (current === null) return;
                            const next = removeCollaboratorSelection(
                                current,
                                id
                            );
                            if (
                                next.length !== current.length &&
                                binding.setValue(multiple ? next : null)
                                    .accepted
                            ) {
                                changed();
                                if (
                                    !multiple &&
                                    !add.hidden &&
                                    add.isConnected &&
                                    !node.hidden &&
                                    !node.inert
                                )
                                    add.focus();
                            }
                        } catch (error) {
                            onError?.(error);
                        }
                    });
                    item.append(remove);
                }
                return item;
            })
        );
    };
    add.addEventListener('click', () => {
        if (destroyed || !add.isConnected) return;
        const state = binding.getSnapshot();
        render(state);
        if (add.hidden) return;
        if (!picker.hidden) {
            closePicker();
            add.focus();
            return;
        }
        picker.hidden = false;
        add.setAttribute('aria-expanded', 'true');
        render(state);
        search.focus();
    });
    search.addEventListener('input', () => render(binding.getSnapshot()));
    node.addEventListener('keydown', (event) => {
        if (event.isComposing) return;
        // Adding can move focus before this Enter press is released.
        if (event.key === 'Enter' && event.repeat) {
            event.preventDefault();
            return;
        }
        if (picker.hidden) return;
        if (event.key === 'Enter' && event.target === search) {
            event.preventDefault();
        } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            closePicker();
            if (!add.hidden) add.focus();
        }
    });
    const stop = binding.subscribe(render);
    return {
        node,
        // The action commits directly to the binding. Do not journal raw actor objects.
        editable: false,
        read: () => null,
        write: () => render(binding.getSnapshot()),
        setActive(next) {
            if (destroyed || active === next) return;
            active = next;
            render(binding.getSnapshot());
        },
        destroy() {
            if (destroyed) return;
            destroyed = true;
            stop();
            node.hidden = true;
            node.inert = true;
            list.replaceChildren();
            add.hidden = true;
            closePicker();
            message.textContent = '';
            status.textContent = '';
        },
    };
}

const physicalContactType = (schema: RuntimeFieldSchema) => {
    const { fieldType, airtableField } = schema;
    return (fieldType === AirtableFieldType.EMAIL ||
        fieldType === AirtableFieldType.URL) &&
        airtableField.config.type === fieldType &&
        airtableField.isComputed === false
        ? fieldType
        : null;
};

const allowsContactEditing = ({ miniExtConfig }: RuntimeFieldSchema): boolean =>
    !hasMaskedValuePolicy(miniExtConfig) &&
    !(
        miniExtConfig &&
        'readOnly' in miniExtConfig &&
        miniExtConfig.readOnly === true
    );

let nextMobileContactId = 0;

const mobileContactClearLabels = {
    en: 'Clear',
    es: 'Borrar',
    fr: 'Effacer',
    vi: 'Xóa',
    nl: 'Wissen',
    de: 'Löschen',
    ja: 'クリア',
    ko: '지우기',
    pt: 'Limpar',
    cs: 'Vymazat',
    he: 'נקה',
    it: 'Cancella',
    ka: 'გასუფთავება',
    'zh-Hans': '清除',
    ca: 'Esborra',
} satisfies Record<NonNullable<FormLoadedResult['language']>, string>;

function mountMobileContactClear(
    binding: FormFieldBinding,
    fieldId: string,
    type: 'email' | 'url',
    language: FormLoadedResult['language'] | undefined,
    changed: () => void,
    beforeChange?: () => void,
    onError?: (error: unknown) => void
): FieldControl {
    const node = element('div');
    const label = element('label');
    const row = element('div', undefined, 'starter-mobile-contact-row');
    const input = element('input');
    input.type = type;
    input.dataset.fieldId = fieldId;
    input.id = 'mx-starter-mobile-contact-' + ++nextMobileContactId;
    label.htmlFor = input.id;
    const clear = element(
        'button',
        mobileContactClearLabels[language ?? 'en'],
        'secondary'
    );
    clear.type = 'button';
    const status = element('p', '', 'field-hint');
    status.id = input.id + '-status';
    status.setAttribute('role', 'status');
    row.append(input);
    node.append(label, row, element('span', fieldId, 'field-hint'), status);
    let active = true;
    let destroyed = false;

    const visibleField = (state: FormFieldSnapshot) => {
        const field = state.field;
        return !destroyed &&
            !state.retired &&
            state.visibility.type === 'visible' &&
            field?.fieldId === fieldId &&
            field.fieldType === type &&
            !field.isComputed &&
            field.schema.airtableField.id === fieldId &&
            physicalContactType(field.schema) === type
            ? field
            : null;
    };
    const canEdit = (state: FormFieldSnapshot, field = visibleField(state)) =>
        active &&
        field != null &&
        state.canEdit &&
        !state.readOnly &&
        allowsContactEditing(field.schema) &&
        (state.value == null || typeof state.value === 'string');

    const render = (state: FormFieldSnapshot) => {
        if (destroyed) return;
        const field = visibleField(state);
        const config = field?.schema.miniExtConfig;
        const writable = canEdit(state, field);
        node.hidden = field == null;
        node.inert = !writable;
        node.setAttribute('aria-busy', String(state.pending));
        input.disabled = !writable;
        const value =
            field &&
            !hasMaskedValuePolicy(config) &&
            typeof state.value === 'string'
                ? state.value
                : '';
        if (input.value !== value) input.value = value;
        label.textContent = field?.title ?? '';
        input.placeholder =
            config && 'placeholderText' in config
                ? (config.placeholderText ?? '')
                : '';
        if (writable && input.value !== '') {
            if (clear.parentElement !== row) row.append(clear);
        } else clear.remove();
        const validation = active && field ? fieldValidationText(state) : '';
        status.textContent = validation;
        if (writable && validation) input.setAttribute('aria-invalid', 'true');
        else input.removeAttribute('aria-invalid');
        describeControl(input, status.id, writable && validation !== '');
    };
    const current = () => {
        if (!input.isConnected || node.hidden || node.inert) return null;
        const state = binding.getSnapshot();
        return canEdit(state) ? state : null;
    };
    const commit = (value: string) => {
        try {
            const initial = current();
            if (initial == null || initial.value === value) return;
            beforeChange?.();
            // The host may replace or retire the accepted answer before writing.
            const latest = current();
            if (
                latest == null ||
                latest.value !== initial.value ||
                !binding.setValue(value).accepted
            )
                return;
            changed();
        } catch (error) {
            onError?.(error);
        } finally {
            render(binding.getSnapshot());
        }
    };
    const edit = () => commit(input.value);
    const clearValue = () => {
        if (clear.isConnected && clear.parentElement === row) commit('');
    };
    input.addEventListener('input', edit);
    input.addEventListener('change', edit);
    clear.addEventListener('click', clearValue);
    const stop = binding.subscribe(render);
    return {
        node,
        editable: true,
        read: () => binding.getSnapshot().value ?? null,
        write: () => render(binding.getSnapshot()),
        setActive(next) {
            if (destroyed || next === active) return;
            active = next;
            render(binding.getSnapshot());
        },
        destroy() {
            if (destroyed) return;
            destroyed = true;
            stop();
            input.removeEventListener('input', edit);
            input.removeEventListener('change', edit);
            clear.removeEventListener('click', clearValue);
            input.value = '';
            clear.remove();
            node.hidden = true;
            node.inert = true;
        },
    };
}

const isPhysicalBarcode = (schema: RuntimeFieldSchema): boolean =>
    schema.fieldType === AirtableFieldType.BARCODE &&
    schema.airtableField.config.type === AirtableFieldType.BARCODE &&
    schema.airtableField.isComputed === false;

const allowsBarcodeEditing = (schema: RuntimeFieldSchema): boolean => {
    const config = schema.miniExtConfig;
    return (
        !hasMaskedValuePolicy(config) &&
        !(config && 'readOnly' in config && config.readOnly === true)
    );
};

function mountBarcodeEditor(
    binding: FormFieldBinding,
    schema: RuntimeFieldSchema,
    changed: () => void,
    beforeChange?: () => void,
    onError?: (error: unknown) => void
): FieldControl {
    const fieldId = schema.airtableField.id;
    const node = element('div');
    const input = element('input');
    input.type = 'text';
    input.autocomplete = 'off';
    input.dataset.fieldId = fieldId;
    const caption = element('span');
    const label = labeled('', input);
    label.prepend(caption);
    const help = element('div', '', 'field-hint');
    help.id = `mx-starter-barcode-help-${++nextBarcodeHelpId}`;
    const clear = element('button', 'Clear', 'secondary');
    clear.type = 'button';
    const editor = element('div');
    editor.append(label, help, clear);
    const presentation = element('div');
    const status = element('p', '', 'field-hint');
    status.setAttribute('role', 'status');
    node.append(presentation, status);
    const fallback = formFieldControl(
        schema,
        null,
        () => {},
        false,
        undefined,
        binding,
        true
    );
    let active = true;
    let destroyed = false;
    let renderedHelp = '';

    const currentField = (state: FormFieldSnapshot) => {
        const field = state.field;
        return !destroyed &&
            !state.retired &&
            state.visibility.type === 'visible' &&
            field?.fieldId === fieldId &&
            field.fieldType === AirtableFieldType.BARCODE &&
            !field.isComputed &&
            field.schema.airtableField.id === fieldId &&
            isPhysicalBarcode(field.schema)
            ? field
            : null;
    };
    const editableValue = (
        state: FormFieldSnapshot,
        field: FormFieldSnapshot['field']
    ): AirtableBarcodeValue | null => {
        if (
            !active ||
            field == null ||
            state.readOnly ||
            !state.canEdit ||
            !allowsBarcodeEditing(field.schema)
        )
            return null;
        const value = state.value;
        if (value == null) return {};
        if (
            typeof value !== 'object' ||
            Object.getPrototypeOf(value) !== Object.prototype
        )
            return null;
        const barcode = value as AirtableBarcodeValue;
        return (barcode.text === undefined ||
            typeof barcode.text === 'string') &&
            (barcode.type === undefined || typeof barcode.type === 'string')
            ? barcode
            : null;
    };
    const render = (state: FormFieldSnapshot) => {
        if (destroyed) return;
        const field = currentField(state);
        const value = editableValue(state, field);
        const config = field?.schema.miniExtConfig;
        node.hidden = field == null;
        node.inert = !active || value == null;
        node.setAttribute('aria-busy', String(state.pending));
        const text = value?.text ?? '';
        if (input.value !== text) input.value = text;
        input.disabled = value == null;
        clear.disabled = value == null;
        const subtitle =
            value != null && config && 'subtitle' in config
                ? (config.subtitle ?? '')
                : '';
        if (renderedHelp !== subtitle) {
            help.innerHTML = subtitle ? sanitizeQuillHTML(subtitle) : '';
            renderedHelp = subtitle;
        }
        help.hidden = !help.hasChildNodes();
        if (help.hidden) input.removeAttribute('aria-describedby');
        else input.setAttribute('aria-describedby', help.id);
        caption.textContent = field?.title ?? '';
        input.placeholder =
            config && 'placeholderText' in config
                ? (config.placeholderText ?? '')
                : '';
        fallback.write(
            value == null && active && field ? (state.value ?? null) : null
        );
        const content = value == null ? fallback.node : editor;
        if (presentation.firstChild !== content)
            presentation.replaceChildren(content);
        status.textContent = active && field ? fieldValidationText(state) : '';
    };
    const readCurrent = () => {
        if (!editor.isConnected || node.hidden || node.inert) return null;
        const state = binding.getSnapshot();
        return editableValue(state, currentField(state));
    };
    const commit = (text: string) => {
        try {
            const initial = readCurrent();
            if (initial == null || (initial.text ?? '') === text) return;
            beforeChange?.();
            // The host can change the field's authority or value during the callback.
            const current = readCurrent();
            if (
                current &&
                (current.text ?? '') !== text &&
                binding.setValue({ ...current, text }).accepted
            )
                changed();
        } catch (error) {
            onError?.(error);
        } finally {
            render(binding.getSnapshot());
        }
    };
    const edit = () => commit(input.value);
    const clearText = () => commit('');
    input.addEventListener('input', edit);
    clear.addEventListener('click', clearText);
    const stop = binding.subscribe(render);
    return {
        node,
        // Writes go directly to the binding. Do not journal the structured value as text.
        editable: false,
        read: () => binding.getSnapshot().value ?? null,
        write: () => render(binding.getSnapshot()),
        setActive(next) {
            if (destroyed || active === next) return;
            active = next;
            render(binding.getSnapshot());
        },
        destroy() {
            if (destroyed) return;
            destroyed = true;
            stop();
            input.removeEventListener('input', edit);
            clear.removeEventListener('click', clearText);
            input.value = '';
            fallback.destroy();
            presentation.replaceChildren();
            status.textContent = '';
            node.hidden = true;
            node.inert = true;
        },
    };
}

let nextBarcodeHelpId = 0;

let nextCheckboxButtonId = 0;

const checkboxButtonConfig = (schema: RuntimeFieldSchema) => {
    const config = schema.miniExtConfig;
    return schema.fieldType === AirtableFieldType.CHECKBOX &&
        schema.airtableField.config.type === AirtableFieldType.CHECKBOX &&
        schema.airtableField.isComputed === false &&
        config != null &&
        'checkboxStyle' in config &&
        config.checkboxStyle === 'button' &&
        !('readOnly' in config && config.readOnly === true) &&
        !(
            'enableCalendlyIntegration' in config &&
            config.enableCalendlyIntegration === true
        ) &&
        !hasMaskedValuePolicy(config)
        ? config
        : null;
};

function mountCheckboxButton(
    binding: FormFieldBinding,
    fieldId: string,
    changed: () => void,
    beforeChange?: () => void,
    onError?: (error: unknown) => void
): FieldControl {
    const node = element('div');
    const title = element('div');
    title.id = `mx-starter-checkbox-title-${++nextCheckboxButtonId}`;
    node.setAttribute('role', 'group');
    node.setAttribute('aria-labelledby', title.id);
    const control = element('button', '', 'secondary');
    control.type = 'button';
    control.dataset.fieldId = fieldId;
    control.dataset.formCheckboxButton = '';
    const status = element('p', '', 'field-hint');
    status.setAttribute('role', 'status');
    node.append(title, control, status);
    let active = true;
    let destroyed = false;

    const presentation = (state: FormFieldSnapshot) => {
        const field = state.field;
        if (
            !destroyed &&
            !state.retired &&
            !state.readOnly &&
            state.visibility.type === 'visible' &&
            field?.fieldId === fieldId &&
            field.schema.airtableField.id === fieldId &&
            state.scalar?.kind === 'checkbox'
        ) {
            const config = checkboxButtonConfig(field.schema);
            if (config != null) return { field, config, scalar: state.scalar };
        }
        return null;
    };
    const render = (state: FormFieldSnapshot) => {
        const current = presentation(state);
        const enabled = active && state.canEdit && current != null;
        const checked = current?.scalar.checked ?? false;
        const config = current?.config;
        const caption = checked
            ? config?.checkedStateLabel
            : config?.uncheckedStateLabel;
        node.hidden = current == null;
        node.inert = !enabled;
        node.setAttribute('aria-busy', String(!destroyed && state.pending));
        title.textContent = current?.field.title ?? '';
        control.disabled = !enabled;
        control.setAttribute('aria-pressed', String(checked));
        const stateLabel = typeof caption === 'string' ? caption.trim() : '';
        control.textContent =
            current == null ? '' : stateLabel || String(checked);
        control.setAttribute(
            'aria-invalid',
            String(current?.scalar.valid === false)
        );
        status.textContent = current == null ? '' : fieldValidationText(state);
    };
    const readCurrent = () => {
        if (!active || node.hidden || !control.isConnected) return null;
        const state = binding.getSnapshot();
        return state.canEdit ? (presentation(state)?.scalar ?? null) : null;
    };
    const activate = () => {
        if (readCurrent() == null) return;
        try {
            beforeChange?.();
            // A host callback can change the current owner or value.
            const current = readCurrent();
            if (current && binding.scalar?.setChecked(!current.checked))
                changed();
        } catch (error) {
            onError?.(error);
        }
    };
    control.addEventListener('click', activate);
    const stop = binding.subscribe(render);
    return {
        node,
        editable: true,
        read: () => binding.getSnapshot().value ?? null,
        write: () => render(binding.getSnapshot()),
        setActive(next) {
            if (destroyed || active === next) return;
            active = next;
            render(binding.getSnapshot());
        },
        destroy() {
            if (destroyed) return;
            destroyed = true;
            stop();
            control.removeEventListener('click', activate);
            render(binding.getSnapshot());
        },
    };
}

const rootNumberOptions = (schema: RuntimeFieldSchema) => {
    const { airtableField, fieldType, miniExtConfig } = schema;
    if (
        fieldType !== AirtableFieldType.NUMBER ||
        airtableField.config.type !== AirtableFieldType.NUMBER ||
        airtableField.isComputed !== false ||
        hasMaskedValuePolicy(miniExtConfig) ||
        (miniExtConfig != null &&
            'readOnly' in miniExtConfig &&
            miniExtConfig.readOnly === true)
    )
        return null;
    const numberSeparator =
        miniExtConfig != null && 'numberSeparator' in miniExtConfig
            ? miniExtConfig.numberSeparator
            : undefined;
    const allowNegativeNumbers =
        miniExtConfig != null && 'allowNegativeNumbers' in miniExtConfig
            ? miniExtConfig.allowNegativeNumbers
            : undefined;
    const grouped =
        miniExtConfig != null &&
        'showThousandsSeparator' in miniExtConfig &&
        miniExtConfig.showThousandsSeparator === true;
    if (numberSeparator == null && !grouped && allowNegativeNumbers == null)
        return null;
    return {
        airtableField: { id: airtableField.id, config: airtableField.config },
        miniExtFieldConfig: { numberSeparator, allowNegativeNumbers },
        grouped,
    };
};

const boundRootNumberOptions = (state: FormFieldSnapshot, fieldId: string) => {
    const field = state.field;
    return !state.retired &&
        !state.readOnly &&
        state.revision !== null &&
        field?.fieldId === fieldId &&
        field.fieldType === AirtableFieldType.NUMBER &&
        field.schema.airtableField.id === fieldId
        ? rootNumberOptions(field.schema)
        : null;
};

function mountRootNumber(
    binding: FormFieldBinding,
    fieldId: string,
    changed: () => void,
    beforeChange?: () => void
): FieldControl {
    const node = element('div');
    const input = element('input');
    const title = element('span');
    const label = labeled('', input);
    label.prepend(title);
    const status = element('p', '', 'field-hint');
    status.setAttribute('role', 'status');
    input.type = 'text';
    input.inputMode = 'decimal';
    input.dataset.fieldId = fieldId;
    node.append(label, status);

    const invalidMessage = 'Enter a valid finite number.';
    let destroyed = false;
    let invalidDraft = false;
    let lastInput = '';
    let displayedValue: AirtableValue | undefined;
    let displayedFormat: string | undefined;
    const render = (formatDisplay = false) => {
        if (destroyed) return;
        const state = binding.getSnapshot();
        const visible = !state.retired && state.visibility.type === 'visible';
        const options = visible ? boundRootNumberOptions(state, fieldId) : null;
        const format = options === null ? undefined : JSON.stringify(options);
        input.disabled = options === null || !state.canEdit;
        node.hidden = !visible;
        node.inert = input.disabled;
        node.setAttribute('aria-busy', String(state.pending));
        title.textContent = state.field?.title ?? '';
        if (
            displayedFormat !== format ||
            !Object.is(displayedValue, state.value)
        ) {
            displayedFormat = format;
            displayedValue = state.value;
            invalidDraft = false;
            formatDisplay = true;
        }
        if (formatDisplay && !invalidDraft) {
            const text =
                options !== null &&
                typeof state.value === 'number' &&
                Number.isFinite(state.value)
                    ? formatNumberInputCompatibility(
                          state.value,
                          options.airtableField.config,
                          options.miniExtFieldConfig.numberSeparator,
                          options.grouped &&
                              input.ownerDocument.activeElement !== input
                      )
                    : '';
            if (input.value !== text) input.value = text;
            lastInput = text;
        }
        input.setAttribute(
            'aria-invalid',
            String(invalidDraft && !input.disabled)
        );
        status.textContent =
            invalidDraft && !input.disabled
                ? invalidMessage
                : fieldValidationText(state);
    };
    const visibleInput = () =>
        input.isConnected && input.closest('[hidden]') === null;
    const edit = () => {
        const draft = input.value;
        if (destroyed || !visibleInput() || draft === lastInput) return;
        const state = binding.getSnapshot();
        const options = boundRootNumberOptions(state, fieldId);
        if (
            !state.canEdit ||
            state.visibility.type !== 'visible' ||
            options === null
        ) {
            render(true);
            return;
        }
        // Review inerts the inputs. Invalidate its capture before deciding
        // whether this edit is allowed to reach the binding.
        beforeChange?.();
        if (destroyed) return;
        const current = binding.getSnapshot();
        if (
            !visibleInput() ||
            !current.canEdit ||
            current.visibility.type !== 'visible' ||
            current.revision !== state.revision ||
            !Object.is(current.value, state.value) ||
            JSON.stringify(boundRootNumberOptions(current, fieldId)) !==
                JSON.stringify(options)
        ) {
            render(true);
            return;
        }
        const invalid =
            draft === '-' || !isLocalizedNumericInputValid(draft, options);
        if (!invalid && input.closest('[inert]') !== null) {
            input.value = lastInput;
            return;
        }
        const repaired = invalidDraft && !invalid;
        invalidDraft = invalid;
        lastInput = draft;
        if (input.value !== draft) input.value = draft;
        if (invalidDraft) {
            render();
            return;
        }
        const next = parseNumberInputCompatibility(
            draft,
            options.airtableField.config
        );
        if (!repaired && Object.is(state.value ?? null, next)) {
            render();
            return;
        }
        // The owner publishes synchronously. A canonical echo must retain the raw text and caret.
        displayedValue = next;
        const result = binding.setValue(next);
        if (result.accepted) changed();
        render(!result.accepted);
    };
    const formatForFocus = () => render(true);
    input.addEventListener('input', edit);
    input.addEventListener('focus', formatForFocus);
    input.addEventListener('blur', formatForFocus);
    const stop = binding.subscribe(() => render());
    render(true);
    return {
        node,
        editable: true,
        invalidInput: () => (invalidDraft && !input.disabled ? input : null),
        read() {
            if (invalidDraft && !input.disabled)
                throw new Error(invalidMessage);
            return binding.getSnapshot().value ?? null;
        },
        write: () => render(),
        destroy() {
            if (destroyed) return;
            destroyed = true;
            stop();
            input.removeEventListener('input', edit);
            input.removeEventListener('focus', formatForFocus);
            input.removeEventListener('blur', formatForFocus);
        },
    };
}

const rootPercentOptions = (schema: RuntimeFieldSchema) => {
    const { airtableField, fieldType, miniExtConfig } = schema;
    if (
        fieldType !== AirtableFieldType.PERCENT ||
        airtableField.config.type !== AirtableFieldType.PERCENT ||
        airtableField.isComputed !== false ||
        hasMaskedValuePolicy(miniExtConfig) ||
        (miniExtConfig != null &&
            'readOnly' in miniExtConfig &&
            miniExtConfig.readOnly === true)
    )
        return null;
    return {
        config: airtableField.config,
        policy: {
            numberSeparator:
                miniExtConfig != null && 'numberSeparator' in miniExtConfig
                    ? miniExtConfig.numberSeparator
                    : undefined,
            allowNegativeNumbers:
                miniExtConfig != null && 'allowNegativeNumbers' in miniExtConfig
                    ? miniExtConfig.allowNegativeNumbers
                    : undefined,
        },
        showThousandsSeparator:
            miniExtConfig != null &&
            'showThousandsSeparator' in miniExtConfig &&
            miniExtConfig.showThousandsSeparator === true,
    };
};

const boundRootPercentOptions = (state: FormFieldSnapshot, fieldId: string) => {
    const { field } = state;
    return !state.retired &&
        field?.fieldId === fieldId &&
        field.schema.airtableField.id === fieldId
        ? rootPercentOptions(field.schema)
        : null;
};

let nextPercentUnitId = 0;

function mountRootPercent(
    binding: FormFieldBinding,
    fieldId: string,
    changed: () => void,
    beforeChange?: () => void
): FieldControl {
    const node = element('div');
    const input = element('input');
    const title = element('span');
    const label = labeled('', input);
    label.prepend(title);
    const unit = element('span', '%', 'field-hint');
    unit.id = `mx-starter-percent-unit-${++nextPercentUnitId}`;
    const status = element('p', '', 'field-hint');
    status.setAttribute('role', 'status');
    input.type = 'text';
    input.inputMode = 'decimal';
    input.dataset.fieldId = fieldId;
    input.setAttribute('aria-describedby', unit.id);
    node.append(label, unit, status);

    const invalidMessage = 'Enter a valid percentage.';
    let invalidDraft = false;
    let destroyed = false;
    let lastInput = '';
    let displayedValue: AirtableValue | undefined;
    let displayedFormat: string | undefined;
    const show = (
        state: FormFieldSnapshot,
        options: ReturnType<typeof rootPercentOptions>
    ) => {
        const scaled =
            typeof state.value === 'number' ? state.value * 100 : NaN;
        const text =
            options !== null && Number.isFinite(scaled)
                ? formatNumberInputCompatibility(
                      scaled,
                      options.config,
                      options.policy.numberSeparator,
                      options.showThousandsSeparator &&
                          input.ownerDocument.activeElement !== input
                  )
                : '';
        if (input.value !== text) input.value = text;
        lastInput = text;
    };
    const render = (refreshDisplay = false) => {
        if (destroyed) return;
        const state = binding.getSnapshot();
        const options = boundRootPercentOptions(state, fieldId);
        const visible = !state.retired && state.visibility.type === 'visible';
        const format =
            options === null || !visible ? undefined : JSON.stringify(options);
        input.disabled = options === null || !visible || !state.canEdit;
        node.hidden = !visible;
        node.inert = input.disabled;
        node.setAttribute('aria-busy', String(state.pending));
        const nextTitle = state.field?.title ?? '';
        if (title.textContent !== nextTitle) title.textContent = nextTitle;
        if (
            !Object.is(displayedValue, state.value) ||
            displayedFormat !== format
        ) {
            displayedValue = state.value;
            displayedFormat = format;
            invalidDraft = false;
            refreshDisplay = true;
        }
        if (refreshDisplay && !invalidDraft)
            show(state, visible ? options : null);
        input.setAttribute(
            'aria-invalid',
            String(invalidDraft && !input.disabled)
        );
        status.textContent =
            invalidDraft && !input.disabled
                ? invalidMessage
                : fieldValidationText(state);
    };
    const edit = () => {
        if (destroyed || input.value === lastInput) return;
        const state = binding.getSnapshot();
        const options = boundRootPercentOptions(state, fieldId);
        if (
            !state.canEdit ||
            state.visibility.type !== 'visible' ||
            options === null
        )
            return;
        const draft = input.value;
        lastInput = draft;
        const compatible =
            draft !== '-' &&
            isNumberInputCompatible(draft, 'percent', options.policy);
        const next = compatible
            ? parseNumberInputCompatibility(draft, options.config)
            : null;
        invalidDraft =
            !compatible ||
            (draft !== '' && (next === null || !Number.isFinite(next))) ||
            (next !== null &&
                next < 0 &&
                options.policy.allowNegativeNumbers !== true);
        if (invalidDraft || Object.is(state.value ?? null, next)) {
            render();
            return;
        }

        beforeChange?.();
        if (destroyed) return;
        const current = binding.getSnapshot();
        if (
            !current.canEdit ||
            current.visibility.type !== 'visible' ||
            !Object.is(current.value, state.value) ||
            current.revision !== state.revision ||
            JSON.stringify(boundRootPercentOptions(current, fieldId)) !==
                displayedFormat
        ) {
            render(true);
            return;
        }

        // A synchronous binding echo of this value must not replace the draft.
        displayedValue = next;
        if (binding.setValue(next).accepted) changed();
        render();
    };
    const formatForFocus = () => render(true);
    input.addEventListener('input', edit);
    input.addEventListener('focus', formatForFocus);
    input.addEventListener('blur', formatForFocus);
    const stop = binding.subscribe(() => render());
    render();
    return {
        node,
        editable: true,
        invalidInput: () => (invalidDraft && !input.disabled ? input : null),
        read: () => {
            if (invalidDraft && !input.disabled)
                throw new Error(invalidMessage);
            return binding.getSnapshot().value ?? null;
        },
        write: () => render(),
        destroy() {
            if (destroyed) return;
            destroyed = true;
            stop();
            input.removeEventListener('input', edit);
            input.removeEventListener('focus', formatForFocus);
            input.removeEventListener('blur', formatForFocus);
        },
    };
}

const countryPhoneOptions = (schema: RuntimeFieldSchema) => {
    const { fieldType, airtableField, miniExtConfig: config } = schema;
    if (
        fieldType !== AirtableFieldType.PHONE_NUMBER ||
        airtableField.config.type !== AirtableFieldType.PHONE_NUMBER ||
        airtableField.isComputed !== false ||
        config == null ||
        !('showCountryCodes' in config) ||
        config.showCountryCodes !== true ||
        ('readOnly' in config && config.readOnly === true) ||
        hasMaskedValuePolicy(config)
    )
        return null;
    return {
        country:
            'defaultCountryCode' in config &&
            typeof config.defaultCountryCode === 'string'
                ? config.defaultCountryCode
                : undefined,
        placeholder:
            'placeholderText' in config &&
            typeof config.placeholderText === 'string'
                ? config.placeholderText
                : undefined,
    };
};

let nextCountryPhoneId = 0;

function mountCountryPhone(
    binding: FormFieldBinding,
    fieldId: string,
    changed: () => void,
    beforeChange?: () => void
): FieldControl {
    const node = element('div', '', 'starter-country-phone');
    const title = element('label');
    const controls = element('div', '', 'starter-country-phone-controls');
    const country = element('select');
    country.setAttribute('aria-label', 'Country');
    const input = element('input');
    input.type = 'tel';
    input.autocomplete = 'tel';
    input.dataset.fieldId = fieldId;
    input.id = `mx-starter-country-phone-${++nextCountryPhoneId}`;
    title.htmlFor = input.id;
    const status = element('p', '', 'field-hint');
    status.setAttribute('role', 'status');
    controls.append(country, input);
    node.append(title, controls, status);

    type Editor = ReturnType<typeof createPhoneCountryEditor>;
    let editor: Editor | undefined;
    let displayedValue: AirtableValue | undefined;
    let defaultCountry: string | undefined;
    let populated = false;
    let destroyed = false;
    let active = false;
    let activityRevision = 0;
    const current = (snapshot: FormFieldSnapshot) => {
        const field = snapshot.field;
        return !destroyed &&
            !snapshot.retired &&
            !snapshot.readOnly &&
            snapshot.visibility.type === 'visible' &&
            field?.fieldId === fieldId &&
            field.fieldType === AirtableFieldType.PHONE_NUMBER &&
            field.schema.airtableField.id === fieldId
            ? countryPhoneOptions(field.schema)
            : null;
    };
    const render = (state: FormFieldSnapshot) => {
        const options = current(state);
        node.hidden = options === null;
        const disabled = options === null || !active || !state.canEdit;
        node.inert = country.disabled = input.disabled = disabled;
        node.setAttribute('aria-busy', String(state.pending));
        title.textContent = options ? (state.field?.title ?? '') : '';
        status.textContent = options ? fieldValidationText(state) : '';
        if (options?.placeholder === undefined)
            input.removeAttribute('placeholder');
        else input.placeholder = options.placeholder;
        if (!options) {
            editor = undefined;
            input.value = country.value = '';
            return;
        }
        if (
            !editor ||
            !Object.is(displayedValue, state.value) ||
            defaultCountry !== options.country
        ) {
            displayedValue = state.value;
            defaultCountry = options.country;
            editor = createPhoneCountryEditor(
                typeof state.value === 'string' ? state.value : null,
                defaultCountry
            );
        }
        if (!populated) {
            country.replaceChildren(
                ...editor.countries.map(({ label, value }) => {
                    const option = element('option', label);
                    option.value = value;
                    return option;
                })
            );
            populated = true;
        }
        const view = editor.getSnapshot();
        if (country.value !== view.country) country.value = view.country;
        if (input.value !== view.text) input.value = view.text;
    };
    const canWrite = (state: FormFieldSnapshot) =>
        active &&
        node.isConnected &&
        node.closest('[hidden], [inert]') === null &&
        state.canEdit &&
        current(state) !== null;
    const edit = (apply: (editor: Editor) => void) => {
        const state = binding.getSnapshot();
        if (!editor || !canWrite(state)) return;
        const currentEditor = editor;
        apply(currentEditor);
        const next = currentEditor.getSnapshot().value;
        if (!Object.is(state.value ?? null, next)) {
            const revision = activityRevision;
            beforeChange?.();
            const latest = binding.getSnapshot();
            if (
                revision !== activityRevision ||
                editor !== currentEditor ||
                !canWrite(latest) ||
                latest.revision !== state.revision ||
                !Object.is(latest.value, state.value) ||
                current(latest)?.country !== current(state)?.country
            ) {
                editor = undefined;
                render(latest);
                return;
            }
            displayedValue = next;
            if (binding.setValue(next).accepted) changed();
            else editor = undefined;
        }
        render(binding.getSnapshot());
    };
    const editInput = () => edit((currentEditor) => currentEditor.input(input));
    const editKey = (event: KeyboardEvent) => {
        if (event.key === 'Backspace' || event.key === 'Delete')
            edit((currentEditor) => currentEditor.keyDown(input, event));
    };
    const selectCountry = () => {
        edit((currentEditor) => currentEditor.selectCountry(country.value));
        if (canWrite(binding.getSnapshot())) input.focus();
    };
    input.addEventListener('input', editInput);
    input.addEventListener('keydown', editKey);
    country.addEventListener('change', selectCountry);
    const stop = binding.subscribe(render);
    render(binding.getSnapshot());
    return {
        node,
        editable: true,
        read: () => binding.getSnapshot().value ?? null,
        write: () => render(binding.getSnapshot()),
        setActive(next) {
            if (active === next) return;
            active = next;
            activityRevision++;
            render(binding.getSnapshot());
        },
        destroy() {
            if (destroyed) return;
            destroyed = true;
            stop();
            input.removeEventListener('input', editInput);
            input.removeEventListener('keydown', editKey);
            country.removeEventListener('change', selectCountry);
            render(binding.getSnapshot());
        },
    };
}

const textCharacterLimit = (config: RuntimeFieldSchema['miniExtConfig']) => {
    const limit =
        config && 'characterLimit' in config
            ? config.characterLimit
            : undefined;
    return typeof limit === 'number' &&
        Number.isSafeInteger(limit) &&
        limit >= 0
        ? limit
        : undefined;
};

const currentMultilineLimit = (state: FormFieldSnapshot, fieldId: string) => {
    const field = state.field;
    if (
        state.retired ||
        !state.canEdit ||
        state.visibility.type !== 'visible' ||
        field?.fieldId !== fieldId ||
        field.schema.airtableField.id !== fieldId ||
        field.fieldType !== AirtableFieldType.MULTILINE_TEXT ||
        field.schema.fieldType !== AirtableFieldType.MULTILINE_TEXT ||
        field.schema.airtableField.config.type !==
            AirtableFieldType.MULTILINE_TEXT ||
        field.schema.airtableField.isComputed === true
    )
        return undefined;
    const config = field.schema.miniExtConfig;
    if (
        (config != null && 'readOnly' in config && config.readOnly === true) ||
        hasMaskedValuePolicy(config)
    )
        return undefined;
    return textCharacterLimit(config);
};

/** Stock renderer for a caller-owned binding; unmount leaves draft/model ownership intact. */
export function mountBoundFormField(
    binding: FormFieldBinding,
    schema: RuntimeFieldSchema,
    changed: () => void,
    address?: AddressFieldContext,
    beforeChange?: () => void,
    onError?: (error: unknown) => void,
    directRootForm = false,
    retainExpiredInput?: () => boolean,
    formLanguage?: FormLoadedResult['language'],
    existingRecord = false,
    richTextOwner?: BoundRichTextOwner
): FieldControl {
    const initial = binding.getSnapshot();
    const contactType = physicalContactType(schema);
    if (
        directRootForm &&
        existingRecord &&
        contactType != null &&
        !initial.readOnly &&
        allowsContactEditing(schema) &&
        new UAParser(
            document.defaultView?.navigator.userAgent ?? ''
        ).getDevice().type === 'mobile'
    )
        return mountMobileContactClear(
            binding,
            schema.airtableField.id,
            contactType,
            formLanguage,
            changed,
            beforeChange,
            onError
        );
    if (
        directRootForm &&
        existingRecord &&
        richTextOwner != null &&
        canMountBoundRichText(initial, schema)
    )
        return mountBoundRichText({
            binding,
            fieldId: schema.airtableField.id,
            owner: richTextOwner,
            changed,
            beforeChange,
            onError,
            validationText: fieldValidationText,
        });
    if (
        directRootForm &&
        existingRecord &&
        !initial.readOnly &&
        initial.scalar?.kind === 'checkbox' &&
        checkboxButtonConfig(schema) != null
    )
        return mountCheckboxButton(
            binding,
            schema.airtableField.id,
            changed,
            beforeChange,
            onError
        );
    if (
        directRootForm &&
        existingRecord &&
        !initial.readOnly &&
        isPhysicalBarcode(schema) &&
        allowsBarcodeEditing(schema)
    )
        return mountBarcodeEditor(
            binding,
            schema,
            changed,
            beforeChange,
            onError
        );
    if (directRootForm && existingRecord && isComputedSyncSource(schema))
        return mountSyncSource(binding, schema);
    if (
        directRootForm &&
        existingRecord &&
        !initial.readOnly &&
        (isPhysicalMultipleCollaborators(schema) ||
            (isPhysicalSingleCollaborator(schema) &&
                !hasMaskedValuePolicy(schema.miniExtConfig)))
    )
        return mountCollaboratorSelection(
            binding,
            schema,
            changed,
            beforeChange,
            onError
        );
    if (directRootForm && existingRecord && isReadOnlyAutoNumber(schema)) {
        const fieldId = schema.airtableField.id;
        const node = element('div');
        const group = element('div');
        group.setAttribute('role', 'group');
        const title = element('div');
        const help = element('div', '', 'field-hint');
        const answer = element('p');
        answer.dataset.fieldId = fieldId;
        const status = element('p', '', 'field-hint');
        status.setAttribute('role', 'status');
        group.append(title, help, answer, status);
        // The root Form owns outer visibility. Empty AutoNumber is a
        // presentation decision that must also survive visibility refreshes.
        node.append(group);
        let destroyed = false;
        let renderedHelp = '';
        const clear = () => {
            node.style.display = 'none';
            group.hidden = true;
            group.inert = true;
            group.removeAttribute('aria-label');
            node.removeAttribute('aria-busy');
            title.textContent = '';
            answer.textContent = '';
            status.textContent = '';
            help.textContent = '';
            renderedHelp = '';
        };
        const render = (state: FormFieldSnapshot) => {
            if (destroyed) return;
            const field = state.field;
            if (
                state.retired ||
                state.visibility.type !== 'visible' ||
                !state.readOnly ||
                state.canEdit ||
                field?.fieldId !== fieldId ||
                field.fieldType !== AirtableFieldType.AUTO_NUMBER ||
                field.schema.airtableField.id !== fieldId ||
                !isReadOnlyAutoNumber(field.schema) ||
                typeof state.value !== 'number' ||
                !Number.isFinite(state.value)
            ) {
                clear();
                return;
            }

            const config = field.schema.miniExtConfig;
            const subtitle =
                config &&
                'subtitle' in config &&
                typeof config.subtitle === 'string'
                    ? config.subtitle
                    : '';
            if (renderedHelp !== subtitle) {
                help.innerHTML = subtitle ? sanitizeQuillHTML(subtitle) : '';
                renderedHelp = subtitle;
            }
            help.hidden = !help.hasChildNodes();
            node.style.removeProperty('display');
            group.hidden = false;
            group.inert = false;
            group.setAttribute('aria-label', field.title);
            node.setAttribute('aria-busy', String(state.pending));
            title.textContent = field.title;
            answer.textContent = hasMaskedValuePolicy(config)
                ? '••••••••'
                : String(state.value);
            status.textContent = fieldValidationText(state);
        };
        const stop = binding.subscribe(render);
        return {
            node,
            editable: false,
            read: () => binding.getSnapshot().value ?? null,
            write: () => render(binding.getSnapshot()),
            destroy() {
                if (destroyed) return;
                destroyed = true;
                stop();
                clear();
            },
        };
    }
    const authorFieldType = schema.fieldType;
    const lastModifiedBy =
        authorFieldType === AirtableFieldType.LAST_MODIFIED_BY;
    const isReadOnlyAuthor = lastModifiedBy
        ? isComputedLastModifiedBy
        : isCreatedBySchema;
    if (directRootForm && existingRecord && isReadOnlyAuthor(schema)) {
        const authorLabel = lastModifiedBy
            ? lastModifiedByLabel
            : createdByLabel;
        const node = element('div');
        const fieldId = schema.airtableField.id;
        const title = element('div', schema.airtableField.name);
        const answer = element('p');
        answer.dataset.fieldId = fieldId;
        const status = element('p', '', 'field-hint');
        status.setAttribute('role', 'status');
        node.append(title, answer, status);
        let destroyed = false;
        const render = (state: FormFieldSnapshot) => {
            if (destroyed) return;
            const field = state.field;
            const visible =
                !state.retired &&
                state.visibility.type === 'visible' &&
                state.readOnly &&
                !state.canEdit &&
                field?.fieldId === fieldId &&
                field.fieldType === authorFieldType &&
                field.schema.airtableField.id === fieldId &&
                isReadOnlyAuthor(field.schema);
            node.hidden = !visible;
            node.inert = !visible;
            node.setAttribute('aria-busy', String(state.pending));
            if (visible) title.textContent = field.title;
            answer.textContent = !visible
                ? ''
                : hasMaskedValuePolicy(field.schema.miniExtConfig)
                  ? '••••••••'
                  : authorLabel(state.value);
            status.textContent = visible
                ? fieldValidationText(state, false)
                : '';
        };
        const stop = binding.subscribe(render);
        return {
            node,
            editable: false,
            read: () =>
                lastModifiedBy ? (binding.getSnapshot().value ?? null) : null,
            write: () => render(binding.getSnapshot()),
            canPresentValidationDetails: () => false,
            destroy() {
                if (destroyed) return;
                destroyed = true;
                stop();
                node.hidden = true;
                node.inert = true;
                node.setAttribute('aria-busy', 'false');
                answer.textContent = '';
                status.textContent = '';
            },
        };
    }
    if (directRootForm && existingRecord && isAiTextSchema(schema)) {
        const node = element('div');
        const fieldId = schema.airtableField.id;
        const initialTitle = initial.field?.title ?? schema.airtableField.name;
        const title = element('div', initialTitle, 'starter-readonly-ai-title');
        const answer = element('p', '', 'starter-readonly-ai-text');
        answer.dataset.fieldId = fieldId;
        const status = element('p', '', 'field-hint');
        status.setAttribute('role', 'status');
        node.append(title, answer, status);
        // Retain the starter's blank treatment where it has no localized copy.
        const empty =
            formLanguage === 'fr'
                ? 'Pas de Valeur'
                : formLanguage === 'en'
                  ? 'No Value'
                  : '';
        let destroyed = false;
        const render = (state: FormFieldSnapshot) => {
            if (destroyed) return;
            const visible =
                !state.retired && state.visibility.type === 'visible';
            node.hidden = !visible;
            node.inert = !visible;
            node.setAttribute('aria-busy', String(state.pending));
            const nextTitle =
                state.field?.fieldId === fieldId
                    ? state.field.title
                    : initialTitle;
            if (title.textContent !== nextTitle) title.textContent = nextTitle;
            const readable = readOnlyAiText(state, fieldId);
            let text = '';
            if (visible)
                text =
                    readable === '' ? empty : (readable ?? 'Value unavailable');
            if (answer.textContent !== text) answer.textContent = text;
            status.textContent = fieldValidationText(state, readable !== null);
        };
        const stop = binding.subscribe(render);
        return {
            node,
            editable: false,
            canPresentValidationDetails: (state) =>
                !destroyed &&
                canPresentFieldValidation(state) &&
                readOnlyAiText(state, fieldId) !== null,
            read: () => null,
            write: () => render(binding.getSnapshot()),
            destroy() {
                if (destroyed) return;
                destroyed = true;
                stop();
                node.inert = true;
                node.setAttribute('aria-busy', 'false');
                answer.textContent = '';
                status.textContent = '';
            },
        };
    }
    if (
        directRootForm &&
        !existingRecord &&
        !initial.readOnly &&
        countryPhoneOptions(schema) !== null
    )
        return mountCountryPhone(
            binding,
            schema.airtableField.id,
            changed,
            beforeChange
        );
    if (
        directRootForm &&
        !initial.readOnly &&
        rootPercentOptions(schema) !== null &&
        boundRootPercentOptions(initial, schema.airtableField.id) !== null
    )
        return mountRootPercent(
            binding,
            schema.airtableField.id,
            changed,
            beforeChange
        );
    if (
        directRootForm &&
        initial.scalar?.kind === 'number' &&
        rootNumberOptions(schema) !== null &&
        boundRootNumberOptions(initial, schema.airtableField.id) !== null
    )
        return mountRootNumber(
            binding,
            schema.airtableField.id,
            changed,
            beforeChange
        );
    if (binding.scalar || binding.date) {
        const rating =
            directRootForm &&
            existingRecord &&
            initial.readOnly &&
            readOnlyRatingOptions(schema)
                ? createReadOnlyRating(schema.airtableField.id)
                : undefined;
        const node = element('div');
        const input = element('input');
        const status = element('p', '', 'field-hint');
        status.setAttribute('role', 'status');
        input.type = initial.scalar?.kind === 'checkbox' ? 'checkbox' : 'text';
        input.dataset.fieldId = initial.field?.fieldId ?? '';
        if (input.type === 'text' && binding.scalar)
            input.inputMode =
                initial.scalar?.kind === 'duration' ? 'text' : 'decimal';
        if (initial.scalar?.kind === 'duration') {
            input.placeholder =
                (schema.miniExtConfig &&
                'placeholderText' in schema.miniExtConfig
                    ? schema.miniExtConfig.placeholderText
                    : undefined) ??
                initial.scalar.durationFormat ??
                '';
            input.addEventListener('focus', () => {
                if (!destroyed) binding.scalar?.setFocused?.(true);
            });
            input.addEventListener('blur', () => {
                if (!destroyed) binding.scalar?.setFocused?.(false);
            });
        }
        if (binding.date) {
            const privacy = schema.miniExtConfig;
            if (
                privacy &&
                'obscurePassword' in privacy &&
                privacy.obscurePassword === true
            )
                input.type = 'password';
            input.placeholder =
                initial.date?.kind === 'date'
                    ? 'YYYY-MM-DD'
                    : 'YYYY-MM-DDTHH:mm:ssZ';
        }
        const label = labeled(initial.field?.title ?? '', input);
        node.append(label, status);
        let destroyed = false;
        const stockNumber =
            initial.scalar?.kind === 'number' &&
            schema.fieldType === AirtableFieldType.NUMBER &&
            schema.airtableField.config.type === AirtableFieldType.NUMBER;
        let applyingNumberInput = false;
        const change = () => {
            if (destroyed || !binding.getSnapshot().canEdit) return;
            beforeChange?.();
            const wasApplyingNumberInput = applyingNumberInput;
            applyingNumberInput = stockNumber;
            let accepted: boolean;
            try {
                accepted =
                    input.type === 'checkbox'
                        ? binding.scalar!.setChecked(input.checked)
                        : binding.date
                          ? binding.date.setInput(input.value)
                          : binding.scalar!.setInput(input.value);
            } finally {
                applyingNumberInput = wasApplyingNumberInput;
                if (stockNumber && !applyingNumberInput && !destroyed) render();
            }
            if (accepted) changed();
        };
        input.addEventListener('input', change);
        input.addEventListener('change', change);
        const invalid = (state: FormFieldSnapshot): boolean =>
            state.scalar?.valid === false || state.date?.valid === false;
        const render = () => {
            const state = binding.getSnapshot();
            // The old wire snapshot no longer describes the mounted Edit.
            // Keep the last visible input and its validity until dismissal.
            const retainInput =
                !state.canEdit && retainExpiredInput?.() === true;
            const currencyText =
                directRootForm && formLanguage === 'en' && !retainInput
                    ? readOnlyCurrencyText(state, schema.airtableField.id)
                    : undefined;
            const display = rating?.render(state) ? rating.node : label;
            node.inert =
                !state.canEdit &&
                currencyText === undefined &&
                display === label;
            input.disabled = !state.canEdit || state.date?.canEdit === false;
            node.setAttribute('aria-busy', String(state.pending));
            if (retainInput) return;
            if (node.firstChild !== display)
                node.firstChild?.replaceWith(display);
            if (state.scalar?.kind === 'number')
                input.type = boundNumberInputType(state.field?.schema);
            node.hidden = state.visibility.type !== 'visible';
            input.checked = state.scalar?.checked ?? false;
            const nextInput =
                currencyText ?? state.date?.input ?? state.scalar?.input ?? '';
            // The binding can publish canonical text before restoring the draft.
            if (
                !stockNumber ||
                (!applyingNumberInput && input.value !== nextInput)
            )
                input.value = nextInput;
            input.setAttribute('aria-invalid', String(invalid(state)));
            status.textContent = fieldValidationText(state);
        };
        const stop = binding.subscribe(render);
        return {
            node,
            editable: !initial.readOnly,
            invalidInput() {
                const state = binding.getSnapshot();
                return !input.disabled && state.canEdit && invalid(state)
                    ? input
                    : null;
            },
            read() {
                const state = binding.getSnapshot();
                if (invalid(state))
                    throw new Error(
                        'This field needs a valid value before saving.'
                    );
                return state.value ?? null;
            },
            write() {
                if (!destroyed) render();
            },
            destroy() {
                if (destroyed) return;
                destroyed = true;
                stop();
                rating?.clear();
                input.removeEventListener('input', change);
                input.removeEventListener('change', change);
            },
        };
    }
    if (directRootForm && isPlainReadOnlyUrl(schema)) {
        const node = element('div');
        const fieldId = schema.airtableField.id;
        const title = initial.field?.title ?? schema.airtableField.name;
        const link = element('a', '', 'starter-readonly-url');
        link.dataset.fieldId = fieldId;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        const linked = element('div');
        linked.append(
            element('div', title, 'starter-readonly-url-title'),
            link
        );
        const input = element('input');
        input.type = 'url';
        input.disabled = true;
        input.dataset.fieldId = fieldId;
        const config = schema.miniExtConfig;
        if (
            config != null &&
            'placeholderText' in config &&
            typeof config.placeholderText === 'string'
        )
            input.placeholder = config.placeholderText;
        const fallback = labeled(title, input);
        const presentation = element('div');
        const status = element('p', '', 'field-hint');
        status.setAttribute('role', 'status');
        node.append(
            presentation,
            element('span', fieldId, 'field-hint'),
            status
        );
        let destroyed = false;
        const render = (state: FormFieldSnapshot) => {
            if (destroyed) return;
            const visible =
                !state.retired && state.visibility.type === 'visible';
            const field = state.field;
            const show =
                visible &&
                state.readOnly &&
                !state.canEdit &&
                field?.fieldId === fieldId &&
                field.fieldType === AirtableFieldType.URL &&
                field.schema.airtableField.id === fieldId &&
                isPlainReadOnlyUrl(field.schema);
            const text =
                show && typeof state.value === 'string' ? state.value : '';
            const href = getValidFormUrlHref(text);
            node.hidden = !visible;
            node.inert = state.pending || href == null;
            node.setAttribute('aria-busy', String(state.pending));
            if (href == null) {
                link.removeAttribute('href');
                link.textContent = '';
                input.value = text;
            } else {
                input.value = '';
                if (link.textContent !== text) link.textContent = text;
                if (link.getAttribute('href') !== href)
                    link.setAttribute('href', href);
            }
            const current = href == null ? fallback : linked;
            if (presentation.firstChild !== current)
                presentation.replaceChildren(current);
            status.textContent = show ? fieldValidationText(state) : '';
        };
        const stop = binding.subscribe(render);
        return {
            node,
            editable: false,
            read: () => binding.getSnapshot().value ?? null,
            write: () => render(binding.getSnapshot()),
            destroy() {
                if (destroyed) return;
                destroyed = true;
                stop();
                node.inert = true;
                link.removeAttribute('href');
                link.textContent = '';
                input.value = '';
                status.textContent = '';
            },
        };
    }
    if (directRootForm && existingRecord && isPlainTextLookup(schema)) {
        const node = element('div');
        const fieldId = schema.airtableField.id;
        node.dataset.fieldId = fieldId;
        const initialTitle = initial.field?.title ?? schema.airtableField.name;
        const title = element(
            'div',
            initialTitle,
            'starter-readonly-lookup-title'
        );
        const answers = element('div', '', 'starter-readonly-lookup-values');
        const status = element('p', '', 'field-hint');
        status.setAttribute('role', 'status');
        node.append(title, answers, status);
        const empty =
            formLanguage === 'en'
                ? 'No Value'
                : formLanguage === 'fr'
                  ? 'Pas de Valeur'
                  : '';
        let destroyed = false;
        let shown: LookupTextItem[] = [];
        const show = (items: LookupTextItem[]) => {
            if (
                items.length === shown.length &&
                items.every(
                    (item, index) =>
                        item.text === shown[index].text &&
                        item.member === shown[index].member
                )
            )
                return;
            for (const answer of answers.children) answer.textContent = '';
            answers.replaceChildren();
            for (const { text, member } of items)
                answers.append(
                    element(
                        'p',
                        text,
                        member
                            ? 'starter-readonly-lookup-member'
                            : 'starter-readonly-lookup-message'
                    )
                );
            shown = items;
        };
        const render = (state: FormFieldSnapshot) => {
            if (destroyed) return;
            const visible =
                !state.retired && state.visibility.type === 'visible';
            node.hidden = !visible;
            node.inert = !visible;
            node.setAttribute('aria-busy', String(state.pending));
            const nextTitle =
                state.field?.fieldId === fieldId
                    ? state.field.title
                    : initialTitle;
            if (title.textContent !== nextTitle) title.textContent = nextTitle;
            const presentation = readOnlyLookupText(state, fieldId, empty);
            show(
                visible ? (presentation?.items ?? [unavailableLookupItem]) : []
            );
            status.textContent = fieldValidationText(
                state,
                presentation?.allowDetail === true
            );
        };
        const stop = binding.subscribe(render);
        return {
            node,
            editable: false,
            canPresentValidationDetails: (state) =>
                !destroyed &&
                canPresentFieldValidation(state) &&
                readOnlyLookupText(state, fieldId, empty)?.allowDetail === true,
            read: () => null,
            write: () => render(binding.getSnapshot()),
            destroy() {
                if (destroyed) return;
                destroyed = true;
                stop();
                node.inert = true;
                node.setAttribute('aria-busy', 'false');
                show([]);
                status.textContent = '';
            },
        };
    }
    if (
        directRootForm &&
        existingRecord &&
        initial.readOnly &&
        plainCreatedTimeResult(schema)
    ) {
        const fieldId = schema.airtableField.id;
        const node = element('div', '', 'starter-readonly-created-time');
        const title = element('div');
        title.setAttribute('aria-hidden', 'true');
        const answer = element('p');
        answer.setAttribute('role', 'group');
        const status = element('p', '', 'field-hint');
        status.setAttribute('role', 'status');
        node.append(title, answer, status);
        const clear = () => {
            node.hidden = true;
            node.inert = true;
            node.removeAttribute('aria-busy');
            title.textContent = '';
            answer.removeAttribute('aria-label');
            answer.textContent = '';
            status.textContent = '';
        };
        const render = (state: FormFieldSnapshot) => {
            const field = state.field;
            if (
                state.retired ||
                state.visibility.type !== 'visible' ||
                !state.readOnly ||
                state.canEdit ||
                field?.fieldId !== fieldId ||
                field.fieldType !== AirtableFieldType.CREATED_TIME ||
                field.schema.airtableField.id !== fieldId
            )
                return clear();
            const result = plainCreatedTimeResult(field.schema);
            if (!result) return clear();

            node.hidden = false;
            node.inert = false;
            node.setAttribute('aria-busy', String(state.pending));
            title.textContent = field.title;
            answer.setAttribute('aria-label', field.title);
            if (hasMaskedValuePolicy(field.schema.miniExtConfig)) {
                answer.textContent = '••••••••';
            } else if (hasCompleteCreatedTimeResult(result)) {
                const value = state.value;
                answer.textContent =
                    typeof value === 'string' && value !== ''
                        ? formatDateInputValue({
                              airtableValue: value,
                              airtableFieldConfig: result,
                              language: formLanguage,
                          })
                        : '';
            } else {
                answer.textContent = '';
            }
            status.textContent = fieldValidationText(state);
        };
        const stop = binding.subscribe(render);
        return {
            node,
            editable: false,
            read: () => binding.getSnapshot().value ?? null,
            write: () => {},
            destroy() {
                stop();
                clear();
            },
        };
    }
    let control: FieldControl;
    let writingFromControl = false;
    const listModel =
        directRootForm &&
        !initial.readOnly &&
        schema.fieldType === AirtableFieldType.SINGLE_SELECT &&
        schema.airtableField.config.type === AirtableFieldType.SINGLE_SELECT &&
        schema.airtableField.isComputed !== true &&
        schema.miniExtConfig != null &&
        'type' in schema.miniExtConfig &&
        schema.miniExtConfig.type === 'list'
            ? binding.selection
            : null;
    control = listModel
        ? selectFieldControl(schema, initial.value, changed, false, listModel, {
              binding,
              beforeChange,
          })
        : formFieldControl(
              schema,
              initial.value,
              () => {
                  if (binding.getSnapshot().retired) return;
                  beforeChange?.();
                  writingFromControl = true;
                  try {
                      if (
                          plainTextInput &&
                          characterLimit !== undefined &&
                          plainTextInput.value.length > characterLimit
                      )
                          plainTextInput.value = plainTextInput.value.slice(
                              0,
                              characterLimit
                          );
                      const result = binding.setValue(control.read());
                      if (result.accepted) changed();
                      else control.write(binding.getSnapshot().value ?? null);
                  } catch (error) {
                      status.textContent =
                          'This field needs a valid value before saving.';
                      onError?.(error);
                  } finally {
                      writingFromControl = false;
                  }
              },
              false,
              address,
              binding,
              directRootForm
          );
    const status = element('p', '', 'field-hint');
    status.setAttribute('role', 'status');
    control.node.append(status);
    const plainTextInput = directRootForm ? control.plainTextInput : undefined;
    const characterLimit = textCharacterLimit(schema.miniExtConfig);
    if (plainTextInput && characterLimit !== undefined)
        plainTextInput.setAttribute('maxlength', String(characterLimit));
    const multilineInput =
        directRootForm &&
        existingRecord &&
        schema.fieldType === AirtableFieldType.MULTILINE_TEXT
            ? control.plainMultilineInput
            : undefined;
    const multilineCount = multilineInput
        ? element('p', '', 'field-hint starter-multiline-count')
        : undefined;
    if (multilineCount) multilineCount.title = 'Character Limit';
    const clearMultilineLimit = () => {
        multilineInput?.removeAttribute('maxlength');
        if (multilineCount) {
            multilineCount.textContent = '';
            multilineCount.remove();
        }
    };
    const allowReadOnlyPresentation =
        directRootForm && isUnmaskedReadOnlyText(schema);
    let revision = initial.revision;
    const stop = binding.subscribe((state) => {
        if (multilineInput && multilineCount) {
            const limit = currentMultilineLimit(state, schema.airtableField.id);
            if (limit === undefined) {
                clearMultilineLimit();
            } else {
                multilineInput.setAttribute('maxlength', String(limit));
                const length =
                    typeof state.value === 'string' ? state.value.length : 0;
                multilineCount.textContent = `${length}/${limit}`;
                if (multilineCount.parentElement == null)
                    control.node.insertBefore(multilineCount, status);
            }
        }
        control.node.setAttribute('aria-busy', String(state.pending));
        const validation = fieldValidationText(state);
        status.textContent = validation;
        if (plainTextInput) {
            if (
                validation &&
                state.canEdit &&
                canPresentFieldValidation(state)
            ) {
                status.id ||= `mx-starter-text-validation-${++nextTextValidationId}`;
                plainTextInput.setAttribute('aria-invalid', 'true');
                describeControl(plainTextInput, status.id, true);
            } else {
                plainTextInput.removeAttribute('aria-invalid');
                if (status.id)
                    describeControl(plainTextInput, status.id, false);
            }
        }
        control.node.hidden = state.visibility.type !== 'visible';
        const field = state.field;
        const showReadOnlyAnswer =
            allowReadOnlyPresentation &&
            !state.retired &&
            state.visibility.type === 'visible' &&
            field?.fieldId === schema.airtableField.id &&
            field.schema.airtableField.id === field.fieldId &&
            isUnmaskedReadOnlyText(field.schema);
        control.node.inert = !state.canEdit && !showReadOnlyAnswer;
        if (control.refreshReadonlyPresentation) {
            // Accepted computed replacements need not change draft revision.
            // Install the current value before applying its current policy.
            if (state.retired) control.refreshReadonlyPresentation();
            else control.write(state.value ?? null);
            return;
        }
        if (!state.retired && state.revision !== revision) {
            revision = state.revision;
            if (!writingFromControl) control.write(state.value ?? null);
        }
    });
    const destroy = control.destroy;
    control.destroy = () => {
        stop();
        clearMultilineLimit();
        destroy();
    };
    return control;
}
