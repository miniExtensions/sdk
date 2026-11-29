/** Conservative presentation policy; never changes native Form or Save values. */
export const hasMaskedValuePolicy = (config: unknown): boolean => {
    if (config === undefined || config === null) return false;
    if (typeof config !== 'object' || Array.isArray(config)) return true;
    for (const key of ['obscurePassword', 'maskPasswordOnLoginScreen']) {
        const value = (config as Record<string, unknown>)[key];
        if (value !== undefined && value !== false) return true;
    }
    return false;
};
import {
    AirtableFieldType,
    type RuntimeFieldSchema,
} from '@miniextensions/sdk';

export const numericInputType = <Unmasked extends 'number' | 'text'>(
    config: RuntimeFieldSchema['miniExtConfig'],
    unmasked: Unmasked
): 'password' | Unmasked =>
    config != null &&
    // Unknown defined mask flags must not silently expose a Number value.
    // Only false and an absent/undefined flag explicitly leave it unmasked.
    (('obscurePassword' in config &&
        config.obscurePassword !== undefined &&
        config.obscurePassword !== false) ||
        ('maskPasswordOnLoginScreen' in config &&
            config.maskPasswordOnLoginScreen !== undefined &&
            config.maskPasswordOnLoginScreen !== false))
        ? 'password'
        : unmasked;

export const boundNumberInputType = (
    schema: RuntimeFieldSchema | undefined
): 'password' | 'text' =>
    schema?.fieldType === AirtableFieldType.NUMBER &&
    schema.airtableField.config.type === AirtableFieldType.NUMBER
        ? numericInputType(schema.miniExtConfig, 'text')
        : 'text';
