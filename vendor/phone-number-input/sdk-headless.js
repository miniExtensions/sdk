'use strict';

const core = require('./packages/libphonenumber-js/core/index.cjs');
const metadata = require('./packages/libphonenumber-js/metadata.min.json');
const labels = require('./packages/react-phone-number-input/locale/en.json');
const phone = require('./packages/react-phone-number-input/commonjs/helpers/phoneInputHelpers.js');
const parse =
    require('./packages/react-phone-number-input/commonjs/helpers/parsePhoneNumberCharacter.js').default;
const inputControl = require('./packages/input-format/commonjs/inputControl.js');

exports.createPhoneCountryEditor = function createPhoneCountryEditor(
    value,
    countryCode
) {
    const countries = core.getCountries(metadata);
    const configured = countryCode?.toUpperCase();
    const defaultCountry = countries.includes(configured)
        ? configured
        : undefined;
    const countryOptions = phone.getCountrySelectOptions({
        countries,
        countryNames: labels,
        addInternationalOption: true,
    });
    const phoneNumber = value
        ? phone.parsePhoneNumber(value, metadata)
        : undefined;
    let state = {
        value,
        country: phone.getPreSelectedCountry({
            value,
            phoneNumber,
            defaultCountry,
            countries,
            metadata,
        }),
        phoneDigits: phone.getInitialPhoneDigits({
            value,
            phoneNumber,
            defaultCountry,
            international: true,
            metadata,
        }),
    };
    const format = (digits) => {
        const formatter = new core.AsYouType(state.country, metadata);
        const text = formatter.input(digits);
        return { text, template: formatter.getTemplate() };
    };
    const updateDigits = (digits) => {
        state = phone.onPhoneDigitsChange(digits, {
            prevPhoneDigits: state.phoneDigits,
            country: state.country,
            defaultCountry,
            countries,
            countryRequired: false,
            countryCallingCodeEditable: true,
            international: true,
            limitMaxLength: false,
            metadata,
        });
    };
    return {
        countries: countryOptions.map(({ value, label }) => ({
            value: value ?? '',
            label,
        })),
        getSnapshot() {
            return {
                country: state.country ?? '',
                text: format(state.phoneDigits || '').text,
                value: state.value ?? null,
            };
        },
        input(element) {
            inputControl.onChange(
                undefined,
                element,
                parse,
                format,
                updateDigits
            );
        },
        keyDown(element, event) {
            inputControl.onKeyDown(event, element, parse, format, updateDigits);
        },
        selectCountry(code) {
            if (code && !countries.includes(code)) return;
            const country = code || undefined;
            const phoneDigits = phone.getPhoneDigitsForNewCountry(
                state.phoneDigits,
                {
                    prevCountry: state.country,
                    newCountry: country,
                    metadata,
                    useNationalFormat: false,
                }
            );
            state = {
                country,
                phoneDigits,
                value: phone.e164(phoneDigits, country, metadata),
            };
        },
    };
};
