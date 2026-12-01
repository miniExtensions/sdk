import {
    hasSelectCondition,
    inspectFormFormulaConditions,
    inspectFormSelectConditions,
} from './scalarConditionBoundary.js';
import type {
    AirtableValue,
    RuntimeAirtableField,
    RuntimeFieldSchema,
} from '../runtime/types.js';
import FormulaRunner from '../formulas/runner.js';
import { extractIdentifiersFromFormula } from '../formulas/helpers/extractIdentifiersFromExpr.js';
import {
    compileRuntimeConditions,
    compileFormRuntimeConditions,
    formulaConditionResultType,
    type CompileRuntimeConditionsInput,
    type ConditionCompileDiagnostic,
} from './conditions.js';

export type FormVisibilityDiagnostic = Pick<
    ConditionCompileDiagnostic,
    'code' | 'severity' | 'path'
>;

export type FormFieldVisibility =
    | {
          type: 'visible' | 'hidden';
          diagnostics: readonly FormVisibilityDiagnostic[];
      }
    | {
          type: 'blocked';
          code:
              | 'unsupported'
              | 'invalid'
              | 'missing-schema'
              | 'unsupported-hide-empty'
              | 'unsupported-driver'
              | 'ambiguous-reference'
              | 'invalid-native-value'
              | 'evaluation-exception'
              | 'runtime-error'
              | 'non-finite-result';
          diagnostics: readonly FormVisibilityDiagnostic[];
      };

type FormVisibilityContext = {
    /** Current physical metadata, including drivers outside the rendered list. */
    airtableFields: readonly RuntimeAirtableField[];
    /** The complete accepted native draft, including currently hidden values. */
    data: Readonly<Record<string, AirtableValue>>;
    formRecordType: 'create' | 'edit';
    evaluationMode: 'runtime' | 'preview';
    invalidConditionMode: CompileRuntimeConditionsInput['invalidConditionMode'];
};

export type EvaluateFormFieldVisibilityInput = FormVisibilityContext & {
    field: Readonly<RuntimeFieldSchema>;
};

export type ComposeFormFieldVisibilityInput = FormVisibilityContext & {
    fieldIds: readonly string[];
    fieldIdsToSchemas: Readonly<Record<string, RuntimeFieldSchema | undefined>>;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
    value != null && typeof value === 'object' && !Array.isArray(value);

const nativeStringArray = (value: unknown): value is string[] => {
    // Native JSON arrays have only length and own data entries. Do not let
    // overridden iteration/formatting methods change an admitted condition.
    if (
        !Array.isArray(value) ||
        Object.getPrototypeOf(value) !== Array.prototype ||
        Reflect.ownKeys(value).length !== value.length + 1
    )
        return false;
    for (let index = 0; index < value.length; index++) {
        const entry = Object.getOwnPropertyDescriptor(value, String(index));
        if (entry == null || typeof entry.value !== 'string') return false;
    }
    return true;
};

const emptyHidingScalarTypes = new Set<string>([
    'singleLineText',
    'email',
    'url',
    'multilineText',
    'phoneNumber',
    'richText',
    'number',
    'percent',
    'currency',
    'rating',
    'checkbox',
    'barcode',
]);

const hasSectionContext = (field: Readonly<RuntimeFieldSchema>): boolean => {
    const config = field.miniExtConfig;
    return (
        config != null &&
        (('headerSectionTitle' in config &&
            typeof config.headerSectionTitle === 'string' &&
            config.headerSectionTitle.trim() !== '') ||
            ('applyFieldConditionsToSection' in config &&
                config.applyFieldConditionsToSection === true))
    );
};

const nativeValueProblem = (
    field: RuntimeAirtableField,
    value: AirtableValue | undefined
): 'invalid-native-value' | 'non-finite-result' | null => {
    if (value == null) return null;
    if (field.config.type === 'formula') {
        const result = formulaConditionResultType(field);
        if (result === 'singleLineText')
            return typeof value === 'string' ? null : 'invalid-native-value';
        return result == null || typeof value !== 'number'
            ? 'invalid-native-value'
            : Number.isFinite(value)
              ? null
              : 'non-finite-result';
    }
    // Preserve the engine's native error provenance; marker strings are data.
    if (
        isObject(value) &&
        ((Object.hasOwn(value, 'error') &&
            'error' in value &&
            typeof value.error === 'string') ||
            (Object.hasOwn(value, 'specialValue') &&
                'specialValue' in value &&
                ['NaN', 'Infinity', '-Infinity'].includes(
                    String(value.specialValue)
                )))
    )
        return null;
    switch (field.config.type) {
        case 'number':
        case 'percent':
        case 'currency':
        case 'rating':
            return typeof value !== 'number'
                ? 'invalid-native-value'
                : Number.isFinite(value)
                  ? null
                  : 'non-finite-result';
        case 'checkbox':
            return typeof value === 'boolean' ? null : 'invalid-native-value';
        case 'multipleSelects':
            return nativeStringArray(value) ? null : 'invalid-native-value';
        case 'barcode':
            return isObject(value) &&
                'text' in value &&
                (value.text == null || typeof value.text === 'string') &&
                (value.type == null || typeof value.type === 'string')
                ? null
                : 'invalid-native-value';
        default:
            return typeof value === 'string' ? null : 'invalid-native-value';
    }
};

/** Field presentation only; this helper never changes drafts or authority. */
export function evaluateFormFieldVisibility(
    input: EvaluateFormFieldVisibilityInput
): FormFieldVisibility {
    return evaluateFormFieldVisibilityWithPolicy(input, 'form');
}

/** Internal policy keeps the legacy flat projection boundary unchanged. */
export function evaluateFormFieldVisibilityWithPolicy(
    input: EvaluateFormFieldVisibilityInput,
    policy: 'form' | 'legacy-flat'
): FormFieldVisibility {
    return evaluateVisibility(input, policy, false);
}

// Only ordered composition can establish a non-inheriting raw section.
// Public single-field and legacy-flat callers retain their conservative guard.
function evaluateVisibility(
    input: EvaluateFormFieldVisibilityInput,
    policy: 'form' | 'legacy-flat',
    ordinarySection: boolean
): FormFieldVisibility {
    const config = input.field.miniExtConfig;
    const hideEmpty =
        config != null && 'hideFieldIfEmpty' in config
            ? config.hideFieldIfEmpty
            : undefined;
    if (
        input.field.airtableField.config.type === 'multipleLookupValues' &&
        hideEmpty !== false
    )
        return {
            type: 'blocked',
            code: 'unsupported-hide-empty',
            diagnostics: [],
        };
    if (input.formRecordType === 'edit' && hideEmpty === true) {
        const field = input.field.airtableField;
        // Canonical link/lookup filtering preserves these direct scalar values.
        // Empty hiding is separate from conditional projection and never removes
        // anything from the accepted draft used below or by Save.
        if (
            field.isComputed === true ||
            input.field.fieldType !== field.config.type ||
            !emptyHidingScalarTypes.has(field.config.type) ||
            (hasSectionContext(input.field) && !ordinarySection)
        )
            return {
                type: 'blocked',
                code: 'unsupported-hide-empty',
                diagnostics: [],
            };
        const value = input.data[field.id];
        // Canonical emptiness checks missing/blank text before field-type rules.
        if (value == null || (typeof value === 'string' && value.trim() === ''))
            return { type: 'hidden', diagnostics: [] };
        const problem = nativeValueProblem(field, value);
        if (
            problem != null ||
            (isObject(value) &&
                (field.config.type !== 'barcode' ||
                    !('text' in value) ||
                    Object.hasOwn(value, 'error') ||
                    Object.hasOwn(value, 'specialValue')))
        )
            return {
                type: 'blocked',
                code: problem ?? 'invalid-native-value',
                diagnostics: [],
            };
        const empty =
            (field.config.type === 'checkbox' && value === false) ||
            (field.config.type === 'rating' && value === 0) ||
            (field.config.type === 'barcode' &&
                isObject(value) &&
                (value.text == null ||
                    (typeof value.text === 'string' &&
                        value.text.trim() === '')));
        if (empty) return { type: 'hidden', diagnostics: [] };
    }
    // Preview skips conditions, but canonical native empty hiding still applies.
    if (input.evaluationMode === 'preview')
        return { type: 'visible', diagnostics: [] };

    const compile =
        policy === 'form'
            ? compileFormRuntimeConditions
            : compileRuntimeConditions;
    const compiled = compile({
        conditions:
            config != null && 'conditionalFields' in config
                ? (config.conditionalFields ?? null)
                : null,
        airtableFields: input.airtableFields,
        invalidConditionMode: input.invalidConditionMode,
    });
    const diagnostics = compiled.diagnostics.map(
        ({ code, severity, path }) => ({
            code,
            severity,
            path: [...path],
        })
    );
    if (compiled.type !== 'compiled')
        return { type: 'blocked', code: compiled.type, diagnostics };

    const definition =
        config != null && 'conditionalFields' in config
            ? config.conditionalFields
            : null;
    const selects =
        policy === 'form'
            ? inspectFormSelectConditions(definition, input.airtableFields)
            : { type: 'supported' as const, drivers: [] };
    const formulas =
        policy === 'form'
            ? inspectFormFormulaConditions(definition, input.airtableFields)
            : { type: 'supported' as const, drivers: [] };
    if (
        (policy === 'legacy-flat' &&
            hasSelectCondition(definition, input.airtableFields)) ||
        selects.type === 'unsupported' ||
        formulas.type === 'unsupported'
    )
        return { type: 'blocked', code: 'unsupported', diagnostics };

    try {
        for (const { field: driver, reference } of formulas.drivers) {
            const matches = input.airtableFields.filter(
                (field) => field.id === reference || field.name === reference
            );
            if (
                matches.length !== 1 ||
                (driver.name !== driver.id &&
                    Object.hasOwn(input.data, driver.name))
            )
                return {
                    type: 'blocked',
                    code: 'ambiguous-reference',
                    diagnostics,
                };
            const problem = nativeValueProblem(driver, input.data[driver.id]);
            if (problem != null)
                return { type: 'blocked', code: problem, diagnostics };
        }
        for (const driver of selects.drivers) {
            const matches = input.airtableFields.filter(
                (field) => field.id === driver.id || field.name === driver.id
            );
            if (
                matches.length !== 1 ||
                (driver.name !== driver.id &&
                    Object.hasOwn(input.data, driver.name))
            )
                return {
                    type: 'blocked',
                    code: 'ambiguous-reference',
                    diagnostics,
                };
            const value = input.data[driver.id];
            if (
                value != null &&
                (driver.config.type === 'singleSelect'
                    ? typeof value !== 'string'
                    : !nativeStringArray(value))
            )
                return {
                    type: 'blocked',
                    code: 'invalid-native-value',
                    diagnostics,
                };
        }
        for (const reference of extractIdentifiersFromFormula(
            compiled.formula,
            input.airtableFields
        )) {
            const matches = input.airtableFields.filter(
                (field) => field.id === reference || field.name === reference
            );
            const driver = matches[0];
            if (driver == null) continue; // The compiler owns missing references.
            // The portable runner resolves both IDs and names, then prefers a
            // name-keyed value. A native draft is ID-keyed; refuse collisions
            // rather than evaluating another field's accepted value.
            if (
                (matches.some((field) => field.id === reference) &&
                    matches.some((field) => field.id !== reference)) ||
                (driver.name !== driver.id &&
                    Object.hasOwn(input.data, driver.name))
            )
                return {
                    type: 'blocked',
                    code: 'ambiguous-reference',
                    diagnostics,
                };
            if (
                driver.isComputed === true &&
                !(policy === 'form' && formulaConditionResultType(driver))
            )
                return {
                    type: 'blocked',
                    code: 'unsupported-driver',
                    diagnostics,
                };
            const problem = nativeValueProblem(driver, input.data[driver.id]);
            if (problem != null)
                return { type: 'blocked', code: problem, diagnostics };
        }
        const runner = new FormulaRunner(compiled.formula);
        runner.context = {
            record: { id: '', fields: { ...input.data } },
            airtableFields: [...input.airtableFields],
            linkedTableLoadingStates: {},
        };
        const outcome = runner.runWithOutcome();
        if (outcome.type === 'error')
            return { type: 'blocked', code: outcome.code, diagnostics };
        return {
            type: FormulaRunner.isFalsyValue(outcome.value)
                ? 'hidden'
                : 'visible',
            diagnostics,
        };
    } catch {
        return { type: 'blocked', code: 'evaluation-exception', diagnostics };
    }
}

/** Ordered frontend sections. Every predicate reads the same unfiltered draft. */
export function composeFormFieldVisibility(
    input: ComposeFormFieldVisibilityInput
): Readonly<Record<string, FormFieldVisibility>> {
    const result: Record<string, FormFieldVisibility> = {};
    // Prefilter boundaries use raw titles, including disabled display headers.
    // Ordinary sections cannot remove a scalar through inherited conditions;
    // its own false predicate already hides it without rewriting native data.
    // Applied-condition sections still need the filtered/unfiltered contract.
    let reachedRawSection = false;
    let rawSectionMayFilter = false;
    let enclosing: FormFieldVisibility | null = null;
    for (const fieldId of input.fieldIds) {
        const field = input.fieldIdsToSchemas[fieldId];
        const config = field?.miniExtConfig;
        const hasRawSectionTitle =
            config != null &&
            'headerSectionTitle' in config &&
            typeof config.headerSectionTitle === 'string' &&
            config.headerSectionTitle.trim() !== '';
        if (hasRawSectionTitle) {
            reachedRawSection = true;
            rawSectionMayFilter =
                'applyFieldConditionsToSection' in config &&
                config.applyFieldConditionsToSection !== false &&
                config.applyFieldConditionsToSection != null;
        }
        const startsSection =
            hasRawSectionTitle &&
            (!('enableSectionHeader' in config) ||
                config.enableSectionHeader !== false);
        if (startsSection) enclosing = null;
        const visibility: FormFieldVisibility =
            rawSectionMayFilter &&
            input.formRecordType === 'edit' &&
            config != null &&
            'hideFieldIfEmpty' in config &&
            config.hideFieldIfEmpty === true
                ? {
                      type: 'blocked',
                      code: 'unsupported-hide-empty',
                      diagnostics: [],
                  }
                : enclosing != null && enclosing.type !== 'visible'
                  ? enclosing
                  : field == null
                    ? {
                          type: 'blocked',
                          code: 'missing-schema',
                          diagnostics: [],
                      }
                    : evaluateVisibility(
                          { ...input, field },
                          'form',
                          reachedRawSection &&
                              !rawSectionMayFilter &&
                              !(
                                  config != null &&
                                  'applyFieldConditionsToSection' in config &&
                                  config.applyFieldConditionsToSection === true
                              )
                      );
        result[fieldId] = visibility;
        if (
            startsSection &&
            config != null &&
            'applyFieldConditionsToSection' in config &&
            config.applyFieldConditionsToSection === true
        )
            enclosing = visibility;
    }
    return result;
}
