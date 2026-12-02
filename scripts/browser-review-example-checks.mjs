import { addDateReviewAnswers } from './review-date-recipe-checks.mjs';
import assert from 'node:assert/strict';
import { readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { assertBrowserInputs } from './package-checks.mjs';
import { addSelectReviewAnswers } from './form-review-recipe-checks.mjs';
import { addAttachmentReviewAnswers } from './attachment-review-recipe-checks.mjs';
import { addLinkedReviewAnswers } from './linked-review-recipe-checks.mjs';
import {
    durationReviewIds,
    setDurationReviewAnswers,
} from './review-duration-recipe-checks.mjs';
import {
    createReviewFixture,
    createHideEmptyReviewFixture,
} from './build-privacy-browser-proof.mjs';

const waitFor = async (predicate) => {
    for (let turn = 0; turn < 100; turn++) {
        if (predicate()) return;
        await new Promise((resolve) => setImmediate(resolve));
    }
    assert.fail('Packed review starter did not reach its expected state.');
};
const settled = async () => {
    for (let turn = 0; turn < 6; turn++)
        await new Promise((resolve) => setImmediate(resolve));
};
const button = (document, text) => {
    const matches = [...document.querySelectorAll('button')].filter(
        (node) => node.textContent.trim() === text
    );
    assert.equal(
        matches.length,
        1,
        `Expected one actual starter ${text} button.`
    );
    return matches[0];
};

const writablePercentId = 'fld_review_percent_writable';
const readOnlyPercentId = 'fld_review_percent_readonly';
const writableZeroId = 'fld_review_percent_writable_zero';
const writableEmptyId = 'fld_review_percent_writable_empty';
const ordinaryNumberId = 'fld_review_ordinary_number';
const editedPercent = 0.425;
const quantityId = 'fld_review_number_quantity';
const quantityInput = '1234,50';
const editedQuantity = 1234.5;
const decimalComma = { numberSeparator: 'period-comma' };
const configuredNumberAnswers = [
    {
        id: quantityId,
        title: 'Quantity',
        value: 23.75,
        readOnly: false,
        config: { ...decimalComma, showThousandsSeparator: true },
        display: '1.234,50',
    },
    {
        id: 'fld_review_number_negative',
        title: 'Read-only negative quantity',
        value: -1234.5,
        config: { ...decimalComma, showThousandsSeparator: true },
        display: '-1.234,50',
    },
    {
        id: 'fld_review_number_zero',
        title: 'Configured zero quantity',
        value: 0,
        config: decimalComma,
        display: '0,00',
    },
    {
        id: 'fld_review_number_ungrouped',
        title: 'Quantity without grouping',
        value: 1234.5,
        config: { ...decimalComma, showThousandsSeparator: false },
        display: '1234,50',
    },
    {
        id: 'fld_review_number_default_grouped',
        title: 'Grouped quantity with default separator',
        value: 1234.5,
        config: { showThousandsSeparator: true },
        display: '1,234.50',
    },
    {
        id: 'fld_review_number_default_ungrouped',
        title: 'Ungrouped quantity with default separator',
        value: 1234.5,
        config: { showThousandsSeparator: false },
        display: '1234.50',
    },
    {
        id: 'fld_review_number_masked',
        title: 'Masked quantity',
        value: 9876.25,
        config: {
            ...decimalComma,
            showThousandsSeparator: true,
            obscurePassword: true,
        },
        display: '••••••••',
    },
    {
        id: 'fld_review_number_blank',
        title: 'Blank quantity',
        value: null,
        config: { ...decimalComma, showThousandsSeparator: true },
        display: null,
    },
];
const numericAnswers = [
    ['fld_review_percent_quarter', 'Quarter percent', 0.25],
    ['fld_review_percent_zero', 'Zero percent', 0],
    ['fld_review_percent_empty', 'Empty percent', null],
    [writablePercentId, 'Writable percent', 0.375, 1, false],
    [readOnlyPercentId, 'Read-only percent', 0.375, 1],
    [writableZeroId, 'Writable zero percent', 0, 1, false],
    [writableEmptyId, 'Writable empty percent', null, 1, false],
    [ordinaryNumberId, 'Ordinary number', 0.375, 1, false, 'number'],
    ...configuredNumberAnswers.map(
        ({ id, title, value, readOnly = true, config }) => [
            id,
            title,
            value,
            2,
            readOnly,
            'number',
            config,
        ]
    ),
];
const numericReviewTitles = numericAnswers
    .filter(([, , value]) => value !== null)
    .map(([, title]) => title);
const expectedNumberRows = Object.fromEntries(
    configuredNumberAnswers.map(({ id, display }) => [id, display])
);
const currencyId = 'fld_review_currency';
const currencyName = 'Currency amount';
const currencyValue = 1234.56789;
const currencyTitleEdit = 'Title edited beside read-only Currency';
const rootCurrencyAnswers = [
    {
        id: 'fld_review_currency_readonly_negative',
        name: 'Read-only Currency negative',
        value: -1234.5,
        display: '-$1.234,50',
    },
    {
        id: 'fld_review_currency_readonly_zero',
        name: 'Read-only Currency zero',
        value: 0,
        display: '$0,00',
    },
    {
        id: 'fld_review_currency_readonly_blank',
        name: 'Read-only Currency blank',
        value: null,
        display: 'No Value',
    },
    {
        id: 'fld_review_currency_readonly_custom',
        name: 'Read-only Currency without grouping',
        value: 1234.5678,
        options: { precision: 3, symbol: 'CHF ' },
        config: {
            numberSeparator: 'space-comma',
            showThousandsSeparator: false,
        },
        display: 'CHF 1234,568',
    },
    {
        id: 'fld_review_currency_editable',
        name: 'Editable Currency',
        value: 1234.5,
        config: { readOnly: false },
        display: '1234.5',
    },
    {
        id: 'fld_review_currency_hidden_blank',
        name: 'Hidden blank Currency',
        value: null,
        config: { hideFieldIfEmpty: true },
    },
];

function addCurrencyAnswer(form, { id, name, value, options, config }) {
    const schema = {
        fieldType: 'currency',
        airtableField: {
            id,
            name,
            description: null,
            isComputed: false,
            isPrimaryField: false,
            config: { type: 'currency', options },
        },
        miniExtConfig: config,
    };
    form.payload.fieldIdsInForm.push(id);
    form.payload.fieldIdsToSchemas[id] = schema;
    form.payload.fieldNamesToSchemas[name] = schema;
    form.payload.formRecord.data[id] = value;
}

const sequenceId = 'fld_auto_number_native';
const sequenceHelp = 'Sequence is assigned by the record source.';
const sequenceError = 'Sequence needs review.';

function addSequence(form, id, name, value, config = {}) {
    const schema = {
        fieldType: 'autoNumber',
        miniExtConfig: {
            readOnly: true,
            subtitle: '<p>' + sequenceHelp + '</p>',
            ...config,
        },
        airtableField: {
            id,
            name,
            description: '',
            isPrimaryField: false,
            isComputed: true,
            config: { type: 'autoNumber', options: null },
        },
    };
    form.payload.fieldIdsInForm.unshift(id);
    form.payload.fieldIdsToSchemas[id] = schema;
    form.payload.fieldNamesToSchemas[name] = schema;
    form.payload.formRecord.data[id] = value;
}

const rootRating = {
    id: 'fld_review_readonly_rating',
    name: 'Rating',
    value: 3,
    icon: 'heart',
    color: 'redBright',
    max: 5,
};
const alternateRating = {
    id: 'fld_review_rating_flag',
    name: 'Other rating',
    value: 2,
    icon: 'flag',
    color: 'blueBright',
    max: 3,
};
const editableRatingId = 'fld_review_rating_editable';
const maskedRatingId = 'fld_review_rating_masked';
const hiddenRatingId = 'fld_review_rating_hidden';

function addRatingAnswer(form, { id, name, value, icon, color, max, config }) {
    const schema = {
        fieldType: 'rating',
        airtableField: {
            id,
            name,
            description: null,
            isComputed: false,
            isPrimaryField: false,
            config: { type: 'rating', options: { icon, color, max } },
        },
        miniExtConfig: { readOnly: true, ...config },
    };
    form.payload.fieldIdsInForm.push(id);
    form.payload.fieldIdsToSchemas[id] = schema;
    form.payload.fieldNamesToSchemas[name] = schema;
    form.payload.formRecord.data[id] = value;
}

/** Exact installed package + copied complete starter, with synthetic transport. */
export async function checkBrowserReviewExample({
    consumerDirectory,
    happyDomModulePath,
}) {
    const consumer = realpathSync(consumerDirectory);
    for (const name of ['main.ts', 'fields.ts', 'review.ts', 'linkedReview.ts'])
        assert.deepEqual(
            readFileSync(join(consumer, 'src', name)),
            readFileSync(
                join(
                    consumer,
                    'node_modules/@miniextensions/sdk/examples/browser/src',
                    name
                )
            )
        );
    const require = createRequire(import.meta.url);
    const { Window } = require(happyDomModulePath);
    const { JSDOM } = require('jsdom');
    const { ratingPaths } = await import(
        pathToFileURL(
            join(
                consumer,
                'node_modules/@miniextensions/sdk/dist/esm/react/ratingPresentation.js'
            )
        ).href
    );
    const outfile = join(consumer, '.generated/review-main-checks.mjs');
    const bundled = await build({
        absWorkingDir: consumer,
        entryPoints: [join(consumer, 'src/main.ts')],
        bundle: true,
        platform: 'browser',
        format: 'esm',
        outfile,
        logLevel: 'silent',
        metafile: true,
    });
    await assertBrowserInputs(bundled.metafile, consumer);
    assert(
        Object.keys(bundled.metafile.inputs).some((path) =>
            path.endsWith('dist/esm/ui/selectPolicy.js')
        )
    );
    assert(
        Object.keys(bundled.metafile.inputs).some((path) =>
            path.endsWith('src/review.ts')
        )
    );
    const scenarios = [
        'text-limit-multipage',
        'answers',
        'percent-multipage',
        'duration',
        'duration-multipage',
        'date-client-zone',
        'date-client-unsupported-zone',
        'refused-date-client-unsupported',
        'refused-date-unknown-offset',
        'refused-date-password-policy',
        'refused-date-button-policy',
        'refused-date-html-policy',
        'date-locale',
        'date-writable',
        'date-fixed-zone',
        'date-only-zone',
        'date-empty-client',
        'date-hidden-client',
        'refused-date-naive',
        'refused-date-apia',
        'linked-options',
        'linked-rich-url',
        'linked-create-missing',
        'linked-create-null',
        'linked-create-empty-string',
        'linked-create-blank',
        'linked-create-empty-array',
        'linked-stale-options',
        'linked-presentation-aba',
        'linked-detail-config',
        'autonumber-null',
        'autonumber-zero',
        'autonumber-create',
        'confirmed-draft-revision',
        'confirmed-owner-aba',
        'confirmed-reload',
        'confirmed-select-revision',
        'confirmed-logout',
        'confirmed-label-config',
        'confirmed-condition-config',
        'writable-ineligible-selection',
        'empty-multi-selection',
        'validation',
        'unknown-transport',
        'cancelled-held',
        'unsupported-section',
        'refused-single-object',
        'refused-single-array',
        'refused-scalar-array',
        'refused-duplicate-choice-id',
        'refused-duplicate-choice-name',
        'refused-malformed-choice',
        'refused-multi-null',
        'refused-multi-empty-name',
        'refused-linked-malformed',
        'refused-attachment-malformed',
        'refused-select-driver',
        'refused-select-hide-empty',
    ];
    const percentDisplays = [];
    for (const [revision, scenario] of scenarios.entries()) {
        const fixture = createReviewFixture(
            scenario === 'validation'
                ? 'review-validation'
                : scenario === 'cancelled-held'
                  ? 'review-unknown'
                  : 'review-answers'
        );
        const form = fixture.page();
        const selectRows = addSelectReviewAnswers(form);
        const dateRows = addDateReviewAnswers(form);
        const previousTZ = process.env.TZ;
        process.env.TZ =
            scenario === 'refused-date-apia'
                ? 'Pacific/Apia'
                : scenario === 'refused-date-client-unsupported'
                  ? 'America/Coyhaique'
                  : 'UTC';
        if (scenario === 'date-locale') {
            form.payload.publicFields.state.language = 'fr';
            form.payload.fieldIdsToSchemas.fld_review_date.airtableField.config.options.dateFormat =
                { name: 'friendly', format: 'LL' };
        }
        if (scenario === 'date-writable')
            form.payload.fieldIdsToSchemas.fld_review_date.miniExtConfig.readOnly = false;
        if (scenario === 'refused-date-apia')
            form.payload.formRecord.data.fld_review_date = '2011-12-30';
        if (scenario === 'refused-date-naive')
            form.payload.formRecord.data.fld_review_datetime =
                '2026-03-08T10:30:00';
        if (
            [
                'date-client-zone',
                'date-client-unsupported-zone',
                'refused-date-client-unsupported',
                'date-empty-client',
                'date-hidden-client',
            ].includes(scenario)
        )
            form.payload.fieldIdsToSchemas.fld_review_datetime.airtableField.config.options.timeZone =
                'client';
        if (scenario === 'date-empty-client')
            form.payload.formRecord.data.fld_review_datetime = null;
        if (scenario === 'date-only-zone')
            form.payload.formRecord.data.fld_review_datetime = null;
        if (scenario === 'date-hidden-client') {
            form.payload.fieldIdsToSchemas.fld_review_datetime.miniExtConfig.conditionalFields =
                structuredClone(
                    form.payload.fieldIdsToSchemas.fld_review_conditional
                        .miniExtConfig.conditionalFields
                );
            form.payload.formRecord.data.fld_review_show = false;
            form.payload.formRecord.data.fld_review_datetime =
                'PRIVATE_INVALID_HIDDEN_DATE';
        }
        if (
            [
                'date-client-unsupported-zone',
                'refused-date-client-unsupported',
            ].includes(scenario)
        )
            form.payload.formRecord.data.fld_review_datetime =
                '2024-07-01T12:00:00Z';
        if (scenario === 'refused-date-unknown-offset')
            form.payload.formRecord.data.fld_review_datetime =
                '2026-01-01T00:00:00-00:00';
        if (scenario === 'refused-date-password-policy')
            form.payload.fieldIdsToSchemas.fld_review_date.miniExtConfig.obscurePassword =
                'true';
        if (scenario === 'refused-date-button-policy')
            form.payload.fieldIdsToSchemas.fld_review_date.miniExtConfig.displayAsButton = 1;
        if (scenario === 'refused-date-html-policy')
            form.payload.fieldIdsToSchemas.fld_review_date.miniExtConfig.renderFormulaAsHTML = true;
        const linkedFixture = addLinkedReviewAnswers(form);
        if (
            [
                'linked-options',
                'linked-stale-options',
                'linked-rich-url',
            ].includes(scenario)
        )
            for (const id of linkedFixture.ids)
                form.payload.fieldIdsToSchemas[id].miniExtConfig.readOnly =
                    false;
        const richURL = 'https://synthetic-sdk.invalid/PRIVATE_RICH_URL';
        if (scenario === 'linked-rich-url') {
            form.payload.linkedRecordFieldIdToDetailFields.fld_review_link[0].miniExtConfig.displayAsAttachments = true;
            linkedFixture.records[0].fields.fld_link_title = richURL;
        }
        if (scenario.startsWith('linked-create-')) {
            const empty = {
                'linked-create-null': null,
                'linked-create-empty-string': '',
                'linked-create-blank': ' \t ',
                'linked-create-empty-array': [],
            };
            form.payload.formRecord = {
                type: 'create',
                data:
                    scenario === 'linked-create-missing'
                        ? {}
                        : { fld_review_link: empty[scenario] },
            };
            for (const id of linkedFixture.ids)
                form.payload.fieldIdsToSchemas[id].miniExtConfig.required =
                    false;
            if (scenario === 'linked-create-null')
                addRatingAnswer(form, {
                    ...rootRating,
                    config: { allowPrefillingDisabledField: true },
                });
        }
        if (scenario === 'empty-multi-selection')
            form.payload.formRecord.data.fld_review_multi = [];
        if (scenario === 'refused-duplicate-choice-id')
            form.payload.fieldIdsToSchemas.fld_review_single.airtableField.config.options.choices =
                [
                    { id: 'duplicate', name: 'PrivateFirst' },
                    { id: 'duplicate', name: 'PrivateSecond' },
                ];
        if (scenario === 'refused-duplicate-choice-name')
            form.payload.fieldIdsToSchemas.fld_review_single.airtableField.config.options.choices =
                [
                    { id: 'one', name: 'PrivateDuplicate' },
                    { id: 'two', name: 'PrivateDuplicate' },
                ];
        if (scenario === 'refused-malformed-choice')
            form.payload.fieldIdsToSchemas.fld_review_single.airtableField.config.options.choices =
                [null];
        if (scenario === 'writable-ineligible-selection') {
            form.payload.fieldIdsToSchemas.fld_review_single.miniExtConfig.readOnly = false;
            form.payload.formRecord.data.fld_review_single = 'Second';
        }
        if (scenario === 'refused-single-array')
            form.payload.formRecord.data.fld_review_single = [];
        if (scenario === 'refused-scalar-array')
            form.payload.formRecord.data.fld_review_readonly = [];
        if (scenario === 'refused-single-object')
            form.payload.formRecord.data.fld_review_single = {
                private: 'PrivateMalformedSelect',
            };
        if (scenario === 'refused-multi-null')
            form.payload.formRecord.data.fld_review_multi = ['First', null];
        if (scenario === 'refused-multi-empty-name')
            form.payload.formRecord.data.fld_review_multi = [''];
        if (scenario === 'refused-select-hide-empty')
            form.payload.fieldIdsToSchemas.fld_review_single.miniExtConfig.hideFieldIfEmpty = true;
        if (scenario === 'refused-select-driver') {
            const setting =
                form.payload.fieldIdsToSchemas.fld_review_conditional
                    .miniExtConfig.conditionalFields.conditions[0].setting;
            setting.idOrName.id = 'fld_review_single';
            setting.fieldType = 'singleSelect';
            setting.value = 'First';
        }
        if (
            [
                'refused-linked-malformed',
                'refused-attachment-malformed',
            ].includes(scenario)
        ) {
            const type =
                scenario === 'refused-linked-malformed'
                    ? 'multipleRecordLinks'
                    : 'multipleAttachments';
            const schema = form.payload.fieldIdsToSchemas.fld_review_multi;
            schema.fieldType = type;
            schema.airtableField.config =
                type === 'multipleRecordLinks'
                    ? {
                          type,
                          options: {
                              linkedTableId: 'tbl_review_child',
                              inverseLinkFieldId: 'fld_review_parent',
                              isReversed: false,
                              prefersSingleRecordLink: false,
                          },
                      }
                    : { type };
            form.payload.formRecord.data.fld_review_multi = [null];
        }
        if (scenario === 'confirmed-select-revision') {
            form.payload.fieldIdsToSchemas.fld_review_single.miniExtConfig = {};
        }
        if (scenario === 'unsupported-section') {
            form.payload.fieldIdsToSchemas.fld_review_readonly.miniExtConfig.headerSectionTitle =
                'Retained section';
            form.payload.fieldIdsToSchemas.fld_review_readonly.miniExtConfig.enableSectionHeader = false;
            form.payload.fieldIdsToSchemas.fld_review_readonly.miniExtConfig.hideFieldIfEmpty = true;
            form.payload.fieldIdsToSchemas.fld_review_readonly.miniExtConfig.applyFieldConditionsToSection = true;
        }
        if (
            [
                'validation',
                'unknown-transport',
                'cancelled-held',
                'confirmed-owner-aba',
                'confirmed-reload',
                'confirmed-logout',
            ].includes(scenario)
        )
            addAttachmentReviewAnswers(form);
        const multipagePercent = scenario === 'percent-multipage';
        const multipageTextLimit = scenario === 'text-limit-multipage';
        const rootCurrency = scenario === 'confirmed-reload';
        const durationMode =
            scenario === 'duration-multipage'
                ? 'multi-page'
                : scenario === 'duration'
                  ? 'one-page'
                  : undefined;
        if (multipageTextLimit) {
            form.payload.publicFields.state.multiPageFormMode = 'multi-page';
            const schemas = form.payload.fieldIdsToSchemas;
            schemas.fld_review_title.miniExtConfig = { characterLimit: 4 };
            schemas.fld_review_conditional.miniExtConfig = {};
            schemas.fld_review_single.miniExtConfig = {
                title: 'Required choice',
                required: true,
            };
            const ids = form.payload.fieldIdsInForm;
            ids.splice(ids.indexOf('fld_review_single'), 1);
            ids.splice(
                ids.indexOf('fld_review_readonly'),
                0,
                'fld_review_single'
            );
            schemas.fld_review_readonly.miniExtConfig.headerSectionTitle =
                'Second page';
            form.payload.formRecord.data.fld_review_title = 'Preloaded value';
            form.payload.formRecord.data.fld_review_single = null;
        }
        if (scenario === 'answers' || multipagePercent) {
            if (multipagePercent)
                form.payload.publicFields.state.multiPageFormMode =
                    'multi-page';
            for (const [
                id,
                name,
                value,
                precision = 0,
                readOnly = true,
                type = 'percent',
                displayConfig,
            ] of numericAnswers) {
                const airtableField = {
                    id,
                    name,
                    description: null,
                    isComputed: false,
                    isPrimaryField: false,
                    config: { type, options: { precision } },
                };
                const schema = {
                    fieldType: type,
                    airtableField,
                    miniExtConfig: {
                        readOnly,
                        ...displayConfig,
                        ...(multipagePercent && id === numericAnswers[0][0]
                            ? { headerSectionTitle: 'Percent answers' }
                            : {}),
                    },
                };
                form.payload.fieldIdsInForm.push(id);
                form.payload.fieldIdsToSchemas[id] = schema;
                form.payload.fieldNamesToSchemas[name] = schema;
                form.payload.formRecord.data[id] = value;
            }
            addCurrencyAnswer(form, {
                id: currencyId,
                name: currencyName,
                value: currencyValue,
                options: { precision: 2, symbol: 'CHF ' },
                config: {
                    numberSeparator: 'period-comma',
                    showThousandsSeparator: true,
                },
            });
        }
        if (rootCurrency) {
            for (const answer of rootCurrencyAnswers)
                addCurrencyAnswer(form, {
                    ...answer,
                    options: answer.options ?? { precision: 2, symbol: '$' },
                    config: {
                        readOnly: true,
                        allowPrefillingDisabledField: true,
                        hideFieldIfEmpty: false,
                        allowNegativeNumbers: true,
                        numberSeparator: 'period-comma',
                        showThousandsSeparator: true,
                        ...answer.config,
                    },
                });
            addRatingAnswer(form, rootRating);
            addRatingAnswer(form, alternateRating);
            addRatingAnswer(form, {
                ...rootRating,
                id: editableRatingId,
                name: 'Editable rating',
                config: { readOnly: false },
            });
            addRatingAnswer(form, {
                ...rootRating,
                id: maskedRatingId,
                name: 'Masked rating',
                config: { obscurePassword: true },
            });
            const condition = structuredClone(
                form.payload.fieldIdsToSchemas.fld_review_conditional
                    .miniExtConfig.conditionalFields
            );
            condition.conditions[0].setting.value = false;
            addRatingAnswer(form, {
                ...rootRating,
                id: hiddenRatingId,
                name: 'Hidden rating',
                config: { conditionalFields: condition },
            });
        }
        if (durationMode) setDurationReviewAnswers(form, durationMode);
        const autoNumber = scenario.startsWith('autonumber-');
        if (autoNumber) {
            const { payload } = form;
            const adjacent = payload.fieldIdsToSchemas.fld_review_title;
            adjacent.airtableField.name = 'Adjacent';
            adjacent.miniExtConfig = { required: false };
            payload.fieldIdsInForm = ['fld_review_title'];
            payload.fieldIdsToSchemas = { fld_review_title: adjacent };
            payload.fieldNamesToSchemas = { Adjacent: adjacent };
            const data = { fld_review_title: 'Keep adjacent draft' };
            payload.formRecord =
                scenario === 'autonumber-create'
                    ? { type: 'create', data }
                    : { ...payload.formRecord, data };
            payload.publicFields.state.promptUserBeforeSubmission = false;
            addSequence(
                form,
                sequenceId,
                'Sequence',
                scenario === 'autonumber-null' ? null : 0
            );
            if (scenario === 'autonumber-zero') {
                payload.formErrors[sequenceId] = sequenceError;
                addSequence(
                    form,
                    'fld_populated_sequence',
                    'Populated sequence',
                    27,
                    {
                        subtitle:
                            `<p onclick="return false">${sequenceHelp}</p>` +
                            '<script>void 0</script><a href="javascript:void(0)"></a>',
                    }
                );
                addSequence(
                    form,
                    'fld_masked_sequence',
                    'Masked sequence',
                    456789,
                    {
                        obscurePassword: true,
                    }
                );
                const condition = structuredClone(
                    fixture.page().payload.fieldIdsToSchemas
                        .fld_review_conditional.miniExtConfig.conditionalFields
                );
                condition.conditions[0].setting.value = false;
                const show =
                    fixture.page().payload.fieldIdsToSchemas.fld_review_show;
                payload.fieldIdsInForm.push('fld_review_show');
                payload.fieldIdsToSchemas.fld_review_show = show;
                payload.fieldNamesToSchemas[show.airtableField.name] = show;
                data.fld_review_show = true;
                addSequence(
                    form,
                    'fld_hidden_sequence',
                    'Hidden sequence',
                    98765,
                    {
                        conditionalFields: condition,
                    }
                );
            }
        }
        const initial = structuredClone(form.payload.formRecord.data);
        const url = 'https://review-starter.example.test';
        // Use the DOMPurify-supported DOM for the configured HTML cases.
        const window = autoNumber
            ? new JSDOM('', { url }).window
            : new Window({
                  url,
                  settings: {
                      disableCSSFileLoading: true,
                      disableJavaScriptFileLoading: true,
                  },
              });
        window.document.write(
            readFileSync(join(consumer, 'index.html'), 'utf8').replace(
                /<script\b[^>]*>[\s\S]*?<\/script>/g,
                ''
            )
        );
        const linkedCalls = [];
        let releaseLinked;
        const heldLinked = new Promise((resolve) => {
            releaseLinked = resolve;
        });
        const fetch = async (input, init) => {
            const url = new URL(String(input));
            if (
                url.searchParams.get('route') ===
                'fetchRecordsForFormLinkedRecordsSelector'
            ) {
                linkedCalls.push(JSON.parse(init.body));
                if (scenario === 'linked-stale-options') await heldLinked;
                return new Response(JSON.stringify(linkedFixture.options));
            }
            if (
                scenario.startsWith('linked-create-') &&
                url.searchParams.get('route') === 'saveForm'
            ) {
                assert.equal(init.method, 'POST');
                assert.equal(init.credentials, 'omit');
                assert.equal(url.origin, 'https://synthetic-sdk.invalid');
                const native = JSON.parse(init.body);
                assert.equal(
                    native.extensionAccessToken,
                    form.payload.extensionAccessToken
                );
                assert.deepEqual(native.formRecord, {
                    type: 'create',
                    data: initial,
                });
                assert(!Object.hasOwn(native.formRecord, 'tableId'));
                assert(!Object.hasOwn(native.formRecord, 'recordId'));
                delete native.miniExtStorageV4;
                delete native.miniExtSession;
                fixture.state.calls.push({
                    route: 'saveForm',
                    method: init.method,
                    input: structuredClone(native),
                    credentialsMode: init.credentials,
                });
                return new Response(
                    JSON.stringify({
                        type: 'error',
                        formValidationErrors: [],
                        formErrors: {},
                    }),
                    { headers: { 'Content-Type': 'application/json' } }
                );
            }
            const response = await fixture.fetch(input, init);
            if (url.searchParams.get('route') === 'fetchExtensionForEndUser')
                return new Response(JSON.stringify(form));
            if (scenario === 'unknown-transport')
                throw new Error('Synthetic unknown review transport outcome.');
            return response;
        };
        const globals = {
            ...(autoNumber ? { window } : {}),
            document: window.document,
            location: window.location,
            HTMLElement: window.HTMLElement,
            HTMLInputElement: window.HTMLInputElement,
            HTMLSelectElement: window.HTMLSelectElement,
            HTMLButtonElement: window.HTMLButtonElement,
            fetch,
        };
        const previous = Object.keys(globals).map((key) => [
            key,
            Object.getOwnPropertyDescriptor(globalThis, key),
        ]);
        Object.assign(globalThis, globals);
        try {
            let sourceProbe;
            if (
                scenario.endsWith('-config') ||
                scenario === 'linked-presentation-aba'
            ) {
                // Test-only observer; normal starter execution stays unchanged
                // for every other case. No production test hook is shipped.
                const probeFile = join(
                    consumer,
                    '.generated',
                    `review-${scenario}.mjs`
                );
                const probe = await build({
                    absWorkingDir: consumer,
                    entryPoints: [join(consumer, 'src/main.ts')],
                    bundle: true,
                    platform: 'browser',
                    format: 'esm',
                    outfile: probeFile,
                    metafile: true,
                    plugins: [
                        {
                            name: 'accepted-page-observer',
                            setup(build) {
                                build.onLoad(
                                    { filter: /[/\\]src[/\\]main\.ts$/ },
                                    (args) => ({
                                        loader: 'ts',
                                        contents:
                                            readFileSync(args.path, 'utf8')
                                                .replace(
                                                    '    const linkedPresentation = createLinkedReviewPresentation(',
                                                    '    const linkedPresentation = createLinkedReviewPresentation('
                                                )
                                                .replace(
                                                    '    const readFilterMetadata = (context:',
                                                    '    linkedReviewForTest = linkedPresentation;\n    const readFilterMetadata = (context:'
                                                ) +
                                            '\nlet linkedReviewForTest: ReturnType<typeof createLinkedReviewPresentation>;\nexport const linkedPresentationForTest = () => linkedReviewForTest;\nexport const acceptedReviewPageForTest = () => visitors[activeVisitor].screen;\n',
                                    })
                                );
                            },
                        },
                    ],
                });
                await assertBrowserInputs(probe.metafile, consumer);
                sourceProbe = await import(pathToFileURL(probeFile).href);
            } else
                await import(
                    `${pathToFileURL(outfile).href}?review=${revision}`
                );
            const document = window.document;
            const submit = () =>
                document
                    .querySelector('input[data-field-id="fld_review_title"]')
                    .closest('form')
                    .dispatchEvent(
                        new window.Event('submit', {
                            bubbles: true,
                            cancelable: true,
                        })
                    );
            const field = (id) =>
                document.querySelector(`[data-field-id="${id}"]`);
            const edit = (id, value) => {
                const input = field(id);
                input.value = value;
                input.dispatchEvent(
                    new window.Event('input', { bubbles: true })
                );
            };
            const saves = () =>
                fixture.state.calls.filter((call) => call.route === 'saveForm');
            const open = async () => {
                if (
                    multipagePercent ||
                    multipageTextLimit ||
                    durationMode === 'multi-page'
                ) {
                    const review = button(document, 'Review answers');
                    assert.equal(review.hidden, false);
                    assert.equal(review.disabled, false);
                    review.click();
                } else submit();
                await waitFor(
                    () =>
                        document.querySelector(
                            'dialog[data-form-review][open]'
                        ) !== null
                );
                const dialog = document.querySelector(
                    'dialog[data-form-review][open]'
                );
                assert.equal(document.activeElement, button(dialog, 'Edit'));
                assert.equal(
                    document.querySelector('#screen .fields').inert,
                    true
                );
                assert.equal(dialog.querySelectorAll('img,b,a').length, 0);
                return dialog;
            };
            document.getElementById('api-origin').value =
                'https://synthetic-sdk.invalid';
            document.getElementById('share-id').value =
                'privacy_share_synthetic';
            document.getElementById('connection-form').dispatchEvent(
                new window.Event('submit', {
                    bubbles: true,
                    cancelable: true,
                })
            );
            await waitFor(
                () =>
                    field('fld_review_title') !== null ||
                    (scenario.startsWith('refused-') &&
                        document
                            .getElementById('status')
                            .classList.contains('error'))
            );
            assert.equal(saves().length, 0);
            if (autoNumber) {
                const adjacent = field('fld_review_title');
                assert.equal(adjacent.value, 'Keep adjacent draft');
                assert.equal(adjacent.disabled, false);
                const sequence = field(sequenceId);
                const group = sequence.closest('[role="group"]');
                const checkPopulated = (
                    control,
                    label,
                    answer,
                    validation = ''
                ) => {
                    const group = control.closest('[role="group"]');
                    assert.equal(group.closest('[hidden], [inert]'), null);
                    assert.equal(group.getAttribute('aria-label'), label);
                    assert.equal(control.tagName, 'P');
                    assert.equal(control.textContent, answer);
                    assert.equal(
                        group.querySelector('.field-hint p').textContent,
                        sequenceHelp
                    );
                    assert.equal(
                        group.querySelector('[role="status"]').textContent,
                        validation
                    );
                    assert.equal(
                        group.querySelector(
                            'input, textarea, select, button, [tabindex], [contenteditable]'
                        ),
                        null
                    );
                };
                const checkSequence = () => {
                    assert.equal(field(sequenceId), sequence);
                    if (scenario === 'autonumber-null') {
                        assert.equal(group.hidden, true);
                        assert.equal(group.inert, true);
                        assert.equal(group.parentElement.style.display, 'none');
                        assert.equal(group.textContent, '');
                        assert.equal(group.hasAttribute('aria-label'), false);
                    } else if (scenario === 'autonumber-zero') {
                        checkPopulated(
                            sequence,
                            'Sequence',
                            '0',
                            sequenceError
                        );
                        const populated = field('fld_populated_sequence');
                        checkPopulated(populated, 'Populated sequence', '27');
                        assert.equal(
                            populated
                                .closest('[role="group"]')
                                .querySelector('script, [onclick], a[href]') ===
                                null,
                            true,
                            'Configured guidance must strip executable markup and URLs.'
                        );
                        checkPopulated(
                            field('fld_masked_sequence'),
                            'Masked sequence',
                            '••••••••'
                        );
                        const hidden = field('fld_hidden_sequence');
                        assert.ok(hidden.closest('[hidden]'));
                        assert.equal(hidden.textContent, '');
                    } else {
                        assert.equal(group, null);
                        assert.equal(sequence.tagName, 'TEXTAREA');
                        assert.equal(sequence.disabled, true);
                        assert.equal(sequence.value, '0');
                    }
                };
                checkSequence();
                const note =
                    scenario === 'autonumber-null'
                        ? 'Retained while empty'
                        : 'Adjacent dirty draft';
                edit('fld_review_title', note);
                await settled();
                assert.equal(field('fld_review_title'), adjacent);
                assert.equal(adjacent.value, note);
                checkSequence();
                assert.deepEqual(
                    fixture.state.calls.map((call) => call.route),
                    ['fetchExtensionForEndUser']
                );
                assert.deepEqual(linkedCalls, []);
                const displayed =
                    group === null ? sequence.value : sequence.textContent;
                const groupHidden = group?.hidden ?? null;
                document.getElementById('logout').click();
                await settled();
                assert.equal(sequence.isConnected, false);
                if (group !== null) {
                    assert.equal(group.textContent, '');
                    assert.equal(group.hidden, true);
                    assert.equal(group.hasAttribute('aria-label'), false);
                }
                assert.deepEqual(
                    fixture.state.calls.map((call) => call.route),
                    ['fetchExtensionForEndUser']
                );
                console.log(
                    '[packed root Form AutoNumber] ' +
                        JSON.stringify({
                            scenario,
                            sequence: initial[sequenceId],
                            displayed,
                            groupHidden,
                            adjacent: adjacent.value,
                            retired: !sequence.isConnected,
                            routes: fixture.state.calls.map(
                                (call) => call.route
                            ),
                        })
                );
            } else if (multipageTextLimit) {
                const capped = field('fld_review_title');
                const uncapped = field('fld_review_conditional');
                const secondPage = document.querySelector(
                    '[data-form-page-field-id="fld_review_readonly"]'
                );
                assert.equal(capped.value, 'Preloaded value');
                assert.equal(capped.maxLength, 4);
                assert.equal(uncapped.hasAttribute('maxlength'), false);
                edit('fld_review_title', 'ABCDE');
                edit('fld_review_conditional', 'ABCDE');
                assert.equal(capped.value, 'ABCD');
                assert.equal(uncapped.value, 'ABCDE');

                assert.ok(secondPage.closest('[hidden]'));
                const choice = field('fld_review_single');
                assert.ok(choice instanceof window.HTMLSelectElement);
                assert.equal(choice.disabled, false);
                assert.equal(choice.value, '');
                let scrolled = 0;
                choice.scrollIntoView = () => scrolled++;
                button(document, 'Next').click();
                assert.ok(secondPage.closest('[hidden]'));
                const choiceLink = document.querySelector(
                    '[aria-label="Form pages"] [role="alert"] a'
                );
                assert.equal(choiceLink?.textContent, 'Required choice');
                choiceLink.click();
                assert.equal(document.activeElement, choice);
                assert.equal(scrolled, 1);
                assert.equal(choice.value, '');
                assert.deepEqual(
                    fixture.state.calls.map(({ route }) => route),
                    ['fetchExtensionForEndUser']
                );
                choice.value = 'First';
                choice.dispatchEvent(
                    new window.Event('change', { bubbles: true })
                );
                button(document, 'Next').click();
                await waitFor(() => secondPage.closest('[hidden]') === null);
                assert.equal(saves().length, 0);
                const dialog = await open();
                for (const [id, value] of [
                    ['fld_review_title', 'ABCD'],
                    ['fld_review_conditional', 'ABCDE'],
                ]) {
                    const row = dialog.querySelector(
                        `[data-review-field-id="${id}"]`
                    );
                    assert.equal(row.nextElementSibling.textContent, value);
                }
                assert.equal(saves().length, 0);
                button(dialog, 'Confirm').click();
                await waitFor(() => saves().length === 1);
                await settled();
                assert.equal(saves().length, 1);
                assert.deepEqual(saves()[0].input.formRecord.data, {
                    ...initial,
                    fld_review_title: 'ABCD',
                    fld_review_conditional: 'ABCDE',
                    fld_review_single: 'First',
                });
            } else if (
                scenario === 'unsupported-section' ||
                scenario.startsWith('refused-')
            ) {
                // Some malformed native shapes are rejected by existing load
                // controls before Review can mount; retain that earlier refusal.
                if (field('fld_review_title')) submit();
                await settled();
                assert.ok(
                    document.querySelector('dialog') === null,
                    'Packed Review refusal must keep dialog closed.'
                );
                assert(
                    document
                        .getElementById('status')
                        .classList.contains('error')
                );
                assert(
                    !document
                        .getElementById('status')
                        .textContent.includes('Private')
                );
                if (scenario.startsWith('refused-date-')) {
                    const statusNode = document.getElementById('status');
                    for (const raw of [
                        initial.fld_review_date,
                        initial.fld_review_datetime,
                    ]) {
                        assert(!statusNode.textContent.includes(raw));
                        for (const node of [
                            statusNode,
                            ...statusNode.querySelectorAll('*'),
                        ])
                            for (const attr of node.attributes)
                                assert(!attr.value.includes(raw));
                    }
                    assert.equal(
                        document.querySelector('[data-form-review]'),
                        null
                    );
                }
                assert.equal(saves().length, 0);
            } else if (scenario.startsWith('date-')) {
                const expectedData = structuredClone(initial);
                if (scenario === 'date-writable') {
                    edit('fld_review_date', '2024-03-01');
                    expectedData.fld_review_date = '2024-03-01';
                }
                let dialog = await open();
                const dateRow = dialog.querySelector(
                    '[data-review-field-id="fld_review_date"]'
                );
                assert.equal(
                    dateRow.nextElementSibling.textContent,
                    scenario === 'date-locale'
                        ? 'February 29, 2024'
                        : scenario === 'date-writable'
                          ? '2024-03-01'
                          : '2024-02-29'
                );
                if (
                    [
                        'date-only-zone',
                        'date-empty-client',
                        'date-hidden-client',
                    ].includes(scenario)
                )
                    assert.equal(
                        dialog.querySelector(
                            '[data-review-field-id="fld_review_datetime"]'
                        ),
                        null
                    );
                button(dialog, 'Edit').click();
                await settled();
                assert.equal(saves().length, 0);
                dialog = await open();
                dialog.dispatchEvent(
                    new window.Event('cancel', { cancelable: true })
                );
                await settled();
                assert.equal(saves().length, 0);
                dialog = await open();
                process.env.TZ =
                    scenario === 'date-client-unsupported-zone'
                        ? 'America/Coyhaique'
                        : 'America/Los_Angeles';
                button(dialog, 'Confirm').click();
                await settled();
                if (
                    [
                        'date-client-zone',
                        'date-client-unsupported-zone',
                    ].includes(scenario)
                ) {
                    assert.equal(saves().length, 0);
                    if (scenario === 'date-client-unsupported-zone') {
                        submit();
                        await settled();
                        assert.equal(document.querySelector('dialog'), null);
                        assert(
                            !document
                                .getElementById('status')
                                .textContent.includes(
                                    initial.fld_review_datetime
                                )
                        );
                        assert.equal(saves().length, 0);
                        process.env.TZ = 'America/Los_Angeles';
                    }
                    dialog = await open();
                    assert.equal(
                        dialog.querySelector(
                            '[data-review-field-id="fld_review_datetime"]'
                        ).nextElementSibling.textContent,
                        scenario === 'date-client-unsupported-zone'
                            ? '2024-07-01 05:00'
                            : '2026-03-08 03:30'
                    );
                    button(dialog, 'Confirm').click();
                }
                await waitFor(() => saves().length === 1);
                assert.deepEqual(
                    saves()[0].input.formRecord.data,
                    expectedData
                );
                assert.deepEqual(
                    saves()[0].input.formFieldIdsWithUnsavedChanges,
                    scenario === 'date-writable' ? ['fld_review_date'] : []
                );
                assert.equal(linkedCalls.length, 0);
            } else if (scenario.startsWith('linked-create-')) {
                if (scenario === 'linked-create-null') {
                    const createRating = field(rootRating.id);
                    assert.ok(createRating instanceof window.HTMLInputElement);
                    assert.equal(createRating.disabled, true);
                    assert.equal(createRating.value, '3');
                }
                let dialog = await open();
                for (const id of linkedFixture.ids)
                    assert.equal(
                        dialog.querySelector(`[data-review-field-id="${id}"]`),
                        null
                    );
                assert.equal(linkedCalls.length, 0);
                button(dialog, 'Edit').click();
                await settled();
                assert.equal(saves().length, 0);
                dialog = await open();
                dialog.dispatchEvent(
                    new window.Event('cancel', { cancelable: true })
                );
                await settled();
                assert.equal(saves().length, 0);
                dialog = await open();
                button(dialog, 'Confirm').click();
                await waitFor(() => saves().length === 1);
                assert.deepEqual(saves()[0].input.formRecord, {
                    type: 'create',
                    data: initial,
                });
                assert.deepEqual(
                    saves()[0].input.formFieldIdsWithUnsavedChanges,
                    []
                );
                assert.equal(linkedCalls.length, 0);
            } else if (scenario.startsWith('linked-')) {
                const generic = 'Selected record — details unavailable';
                const labels = (dialog) =>
                    linkedFixture.ids.map(
                        (id) =>
                            dialog.querySelector(
                                `[data-review-field-id="${id}"]`
                            ).nextElementSibling.textContent
                    );
                if (
                    scenario === 'linked-options' ||
                    scenario === 'linked-stale-options' ||
                    scenario === 'linked-rich-url'
                ) {
                    const searchButtons = [
                        ...document.querySelectorAll('button'),
                    ].filter((node) => node.textContent === 'Search choices');
                    assert.equal(searchButtons.length, 3);
                    searchButtons[0].click();
                    if (scenario === 'linked-stale-options') {
                        await waitFor(() => linkedCalls.length === 1);
                        const input = document.querySelector(
                            'input[placeholder="Search available linked records"]'
                        );
                        input.value = 'new search';
                        input.dispatchEvent(
                            new window.Event('input', { bubbles: true })
                        );
                        releaseLinked();
                    }
                    await waitFor(
                        () =>
                            linkedCalls.length === 1 &&
                            document
                                .getElementById('screen')
                                .getAttribute('aria-busy') === 'false'
                    );
                    assert.equal(
                        linkedCalls[0].linkedRecordFieldId,
                        'fld_review_link'
                    );
                    if (scenario === 'linked-options') {
                        for (const index of [1, 2]) {
                            searchButtons[index].click();
                            await waitFor(
                                () =>
                                    linkedCalls.length === index + 1 &&
                                    document
                                        .getElementById('screen')
                                        .getAttribute('aria-busy') === 'false'
                            );
                            assert.equal(
                                linkedCalls[index].linkedRecordFieldId,
                                linkedFixture.ids[index]
                            );
                        }
                    }
                }
                const expectedData = structuredClone(initial);
                if (scenario === 'linked-options') {
                    const searchButton = [
                        ...document.querySelectorAll('button'),
                    ].find((node) => node.textContent === 'Search choices');
                    const choiceInputs = [
                        ...searchButton.parentElement.querySelectorAll(
                            '.choice-list input[type="checkbox"]'
                        ),
                    ];
                    assert.equal(choiceInputs.length, 2);
                    assert.equal(choiceInputs[1].checked, false);
                    choiceInputs[1].checked = true;
                    choiceInputs[1].dispatchEvent(
                        new window.Event('change', { bubbles: true })
                    );
                    expectedData.fld_review_link = [
                        'rec_original',
                        'rec_missing',
                        'rec_new',
                    ];
                    assert.deepEqual(
                        JSON.parse(field('fld_review_link').value),
                        expectedData.fld_review_link
                    );
                }
                let dialog = await open();
                const expected =
                    scenario === 'linked-options'
                        ? [
                              '<b>Authorized name</b>',
                              generic,
                              '<b>Authorized name</b>',
                          ].join('\n')
                        : Array(3).fill(generic).join('\n');
                assert.deepEqual(labels(dialog), [
                    expected,
                    scenario === 'linked-options'
                        ? ['••••••••', generic, '••••••••'].join('\n')
                        : Array(3).fill(generic).join('\n'),
                    Array(3).fill(generic).join('\n'),
                ]);
                if (scenario === 'linked-rich-url') {
                    assert(!dialog.textContent.includes(richURL));
                    for (const node of [
                        dialog,
                        ...dialog.querySelectorAll('*'),
                    ])
                        for (const attribute of node.attributes)
                            assert(
                                !attribute.value.includes(richURL),
                                'raw rich-display URL is absent from every Review attribute'
                            );
                    assert.equal(
                        dialog.querySelector(
                            '[data-review-field-id="fld_review_link"]'
                        ).nextElementSibling.textContent,
                        Array(3).fill(generic).join('\n')
                    );
                }
                assert(!dialog.textContent.includes('PRIVATE'));
                assert.equal(dialog.querySelectorAll('b,a,img').length, 0);
                assert.equal(
                    linkedCalls.length,
                    scenario === 'linked-options'
                        ? 3
                        : ['linked-stale-options', 'linked-rich-url'].includes(
                                scenario
                            )
                          ? 1
                          : 0,
                    'Review performs zero linked reads'
                );
                button(dialog, 'Edit').click();
                await settled();
                assert.equal(saves().length, 0);
                dialog = await open();
                dialog.dispatchEvent(
                    new window.Event('cancel', { cancelable: true })
                );
                await settled();
                assert.equal(saves().length, 0);
                dialog = await open();
                if (scenario === 'linked-presentation-aba') {
                    const scope = sourceProbe.linkedPresentationForTest();
                    scope.acceptOptions(
                        'fld_review_link',
                        linkedFixture.options
                    );
                    scope.acceptOptions('fld_review_link', {
                        ...linkedFixture.options,
                        records: [],
                    });
                } else if (scenario === 'linked-detail-config') {
                    const page = sourceProbe.acceptedReviewPageForTest();
                    page.payload.linkedRecordFieldIdToDetailFields.fld_review_link[0].isHidden = true;
                    assert.equal(
                        sourceProbe
                            .linkedPresentationForTest()
                            .snapshot()
                            .current(),
                        false
                    );
                    page.payload.linkedRecordFieldIdToDetailFields.fld_review_link[0].isHidden = false;
                }
                button(dialog, 'Confirm').click();
                if (
                    [
                        'linked-presentation-aba',
                        'linked-detail-config',
                    ].includes(scenario)
                ) {
                    await settled();
                    assert.equal(saves().length, 0);
                    if (scenario === 'linked-detail-config') {
                        const old = field('fld_review_title');
                        button(document, 'Reload').click();
                        await waitFor(
                            () =>
                                field('fld_review_title') != null &&
                                field('fld_review_title') !== old
                        );
                    }
                    dialog = await open();
                    button(dialog, 'Confirm').click();
                }
                await waitFor(() => saves().length === 1);
                assert.deepEqual(saves()[0].input.formRecord, {
                    ...form.payload.formRecord,
                    data: expectedData,
                });
                assert.deepEqual(
                    saves()[0].input.formFieldIdsWithUnsavedChanges,
                    scenario === 'linked-options' ? ['fld_review_link'] : []
                );
                assert.deepEqual(saves()[0].input.context, {
                    type: 'direct-url',
                });
                assert.equal(
                    linkedCalls.length,
                    scenario === 'linked-options'
                        ? 3
                        : ['linked-stale-options', 'linked-rich-url'].includes(
                                scenario
                            )
                          ? 1
                          : 0
                );
            } else if (scenario === 'empty-multi-selection') {
                const dialog = await open();
                assert.equal(
                    dialog.querySelector(
                        '[data-review-field-id="fld_review_multi"]'
                    ),
                    null
                );
                button(dialog, 'Confirm').click();
                await waitFor(() => saves().length === 1);
                assert.deepEqual(saves()[0].input.formRecord.data, initial);
                assert.deepEqual(
                    saves()[0].input.formFieldIdsWithUnsavedChanges,
                    []
                );
            } else if (scenario === 'writable-ineligible-selection') {
                const select = field('fld_review_single');
                assert.equal(select.disabled, false);
                assert.equal(select.value, 'Second');
                const dialog = await open();
                const label = dialog.querySelector(
                    '[data-review-field-id="fld_review_single"]'
                );
                assert.equal(
                    label.nextElementSibling.textContent,
                    '<i>Label</i> (Second)'
                );
                button(dialog, 'Confirm').click();
                await waitFor(
                    () =>
                        saves().length === 1 &&
                        document
                            .getElementById('screen')
                            .getAttribute('aria-busy') === 'false'
                );
                assert.deepEqual(saves()[0].input.formRecord.data, initial);
                assert.deepEqual(
                    saves()[0].input.formFieldIdsWithUnsavedChanges,
                    []
                );
                select.value = 'First';
                select.dispatchEvent(
                    new window.Event('change', { bubbles: true })
                );
                assert.equal(select.value, 'First');
                assert(
                    ![...select.options].some(
                        (option) => option.value === 'Second'
                    ),
                    'ineligible removed selection is not offered as a new choice'
                );
                const forbidden = document.createElement('option');
                forbidden.value = 'Second';
                forbidden.textContent = 'Crafted unavailable option';
                select.append(forbidden);
                select.value = 'Second';
                select.dispatchEvent(
                    new window.Event('change', { bubbles: true })
                );
                assert.equal(
                    select.value,
                    'First',
                    'actual installed handler rejects newly selecting the restricted name'
                );
                assert.equal(saves().length, 1);
            } else if (durationMode) {
                const { job, writable, readOnly, zero } = durationReviewIds;
                if (durationMode === 'multi-page') {
                    assert.ok(field(writable).closest('[hidden]'));
                    button(document, 'Next').click();
                    await waitFor(
                        () => field(writable).closest('[hidden]') === null
                    );
                    assert.ok(field(job).closest('[hidden]'));
                }
                const durationRows = (dialog) =>
                    [...dialog.querySelectorAll('dt')].map((title) => [
                        title.dataset.reviewFieldId,
                        title.nextElementSibling.textContent,
                    ]);
                const expectedRows = [
                    [job, 'Pump maintenance'],
                    [writable, '1:01:01'],
                    [readOnly, '1:01:01'],
                    [zero, '0:00'],
                ];
                let dialog = await open();
                assert.deepEqual(durationRows(dialog), expectedRows);
                assert.equal(field(writable).value, '1:01:01');
                assert.equal(saves().length, 0);
                button(dialog, 'Edit').click();
                await settled();
                assert.equal(saves().length, 0);
                assert.equal(field(writable).value, '1:01:01');

                edit(writable, '1:00');
                expectedRows[1][1] = '1:00';
                dialog = await open();
                assert.deepEqual(durationRows(dialog), expectedRows);
                dialog.dispatchEvent(
                    new window.Event('cancel', { cancelable: true })
                );
                await settled();
                assert.equal(saves().length, 0);

                dialog = await open();
                assert.deepEqual(durationRows(dialog), expectedRows);
                const confirm = button(dialog, 'Confirm');
                confirm.click();
                confirm.click();
                await waitFor(() => saves().length === 1);
                await settled();
                assert.equal(saves().length, 1);
                assert.deepEqual(saves()[0].input.formRecord, {
                    ...form.payload.formRecord,
                    data: { ...initial, [writable]: 60 },
                });
                assert.deepEqual(
                    saves()[0].input.formFieldIdsWithUnsavedChanges,
                    [writable]
                );
                assert.equal(saves()[0].input.isComputeMode, false);
                assert.deepEqual(saves()[0].input.context, {
                    type: 'direct-url',
                });
            } else if (scenario === 'answers' || multipagePercent) {
                edit('fld_review_title', 'SecondExactReviewSecret');
                edit('fld_review_conditional', 'Edited conditional answer');
                field('fld_review_show').checked = false;
                field('fld_review_show').dispatchEvent(
                    new window.Event('input', { bubbles: true })
                );
                if (multipagePercent) {
                    const first = field('fld_review_title');
                    const second = document.querySelector(
                        `[data-form-page-field-id="${numericAnswers[0][0]}"]`
                    );
                    assert.ok(second);
                    assert.equal(first.closest('[hidden]'), null);
                    assert.ok(second.closest('[hidden]'));
                    assert.equal(
                        button(document, 'Review answers').hidden,
                        true
                    );
                    const next = button(document, 'Next');
                    assert.equal(next.hidden, false);
                    assert.equal(next.disabled, false);
                    next.click();
                    await waitFor(() => second.closest('[hidden]') === null);
                    assert.ok(first.closest('[hidden]'));
                    assert.equal(next.hidden, true);
                    assert.equal(fixture.state.calls.length, 1);
                    assert.equal(saves().length, 0);
                }
                const quantity = field(quantityId);
                assert.ok(quantity instanceof window.HTMLInputElement);
                assert.equal(quantity.type, 'text');
                assert.equal(quantity.disabled, false);
                assert.equal(quantity.closest('[hidden]'), null);
                assert.equal(quantity.value, '23,75');
                quantity.focus();
                assert.equal(document.activeElement, quantity);
                assert.equal(quantity.value, '23,75');
                edit(quantityId, '1234.5');
                assert.equal(quantity.value, '1234.5');
                assert.equal(quantity.getAttribute('aria-invalid'), 'true');
                assert.equal(saves().length, 0);
                edit(quantityId, quantityInput);
                assert.equal(quantity.getAttribute('aria-invalid'), 'false');
                assert.equal(document.activeElement, quantity);
                assert.equal(quantity.value, quantityInput);
                assert.equal(saves().length, 0);
                quantity.blur();
                assert.equal(quantity.value, expectedNumberRows[quantityId]);
                let dialog = await open();
                assert.deepEqual(
                    [...dialog.querySelectorAll('dt')].map(
                        (node) => node.textContent
                    ),
                    [
                        '<b>Semantic secret</b>',
                        'Plain readonly answer',
                        'Plain URL answer',
                        'Zero count',
                        'fld_review_single',
                        'fld_review_multi',
                        'Date answer',
                        'Date answer',
                        ...linkedFixture.ids,
                        ...numericReviewTitles,
                        currencyName,
                    ]
                );
                assert.deepEqual(
                    [...dialog.querySelectorAll('dd')]
                        .slice(0, -(numericReviewTitles.length + 1))
                        .map((node) => node.textContent),
                    [
                        '••••••••',
                        initial.fld_review_readonly,
                        initial.fld_review_url,
                        '0',
                        ...selectRows,
                        ...dateRows,
                        ...linkedFixture.ids.map(() =>
                            Array(3)
                                .fill('Selected record — details unavailable')
                                .join('\n')
                        ),
                    ]
                );
                const row = (id) =>
                    dialog.querySelector(`[data-review-field-id="${id}"]`);
                const rowText = (id) => row(id)?.nextElementSibling.textContent;
                const numberRows = () =>
                    Object.fromEntries(
                        configuredNumberAnswers.map(({ id }) => [
                            id,
                            rowText(id) ?? null,
                        ])
                    );
                const displayedNumbers = numberRows();
                assert.deepEqual(displayedNumbers, expectedNumberRows);
                const display = {
                    pages: multipagePercent ? 2 : 1,
                    quarter: rowText(numericAnswers[0][0]),
                    zero: rowText(numericAnswers[1][0]),
                    hasEmpty: row(numericAnswers[2][0]) !== null,
                    writable: rowText(writablePercentId),
                    readOnly: rowText(readOnlyPercentId),
                    writableZero: rowText(writableZeroId),
                    hasWritableEmpty: row(writableEmptyId) !== null,
                    ordinaryNumber: rowText(ordinaryNumberId),
                    numberZero: rowText('fld_review_number'),
                    currency: rowText(currencyId),
                };
                assert.equal(
                    dialog.textContent.includes('SecondExactReviewSecret'),
                    false
                );
                assert.equal(
                    dialog
                        .querySelector('dt')
                        .getAttribute('data-review-title-hidden'),
                    'true'
                );
                for (const label of dialog.querySelectorAll('dt'))
                    assert.equal(
                        label.nextElementSibling.getAttribute(
                            'aria-labelledby'
                        ),
                        label.id
                    );
                button(dialog, 'Edit').click();
                await settled();
                assert.equal(saves().length, 0);
                assert.equal(
                    field('fld_review_title').value,
                    'SecondExactReviewSecret'
                );
                const savesAfterEdit = saves().length;
                assert.equal(field(writablePercentId).value, '37.5');
                edit(writablePercentId, '42.5');
                dialog = await open();
                assert.equal(rowText(writablePercentId), '42.5%');
                assert.deepEqual(numberRows(), expectedNumberRows);
                dialog.dispatchEvent(
                    new window.Event('cancel', { cancelable: true })
                );
                await settled();
                assert.equal(saves().length, 0);
                const savesAfterCancel = saves().length;
                assert.equal(field(writablePercentId).value, '42.5');
                dialog = await open();
                const editedWritable = rowText(writablePercentId);
                assert.equal(editedWritable, '42.5%');
                assert.deepEqual(numberRows(), expectedNumberRows);
                assert.equal(
                    row(currencyId)?.nextElementSibling.textContent,
                    display.currency
                );
                const confirm = button(dialog, 'Confirm');
                confirm.click();
                confirm.click();
                submit();
                await waitFor(
                    () =>
                        saves().length === 1 &&
                        document
                            .getElementById('screen')
                            .getAttribute('aria-busy') === 'false'
                );
                await settled();
                assert.equal(saves().length, 1);
                assert.deepEqual(saves()[0].input.formRecord, {
                    type: 'edit',
                    tableId: fixture.state.expected.tableId,
                    recordId: fixture.state.expected.recordId,
                    data: {
                        ...initial,
                        fld_review_title: 'SecondExactReviewSecret',
                        fld_review_conditional: 'Edited conditional answer',
                        fld_review_show: false,
                        [writablePercentId]: editedPercent,
                        [quantityId]: editedQuantity,
                    },
                });
                assert.deepEqual(
                    [...saves()[0].input.formFieldIdsWithUnsavedChanges].sort(),
                    [
                        'fld_review_title',
                        'fld_review_conditional',
                        writablePercentId,
                        'fld_review_show',
                        quantityId,
                    ].sort()
                );
                assert.equal(saves()[0].input.isComputeMode, false);
                assert.deepEqual(saves()[0].input.context, {
                    type: 'direct-url',
                });
                assert.equal(document.querySelector('dialog'), null);
                percentDisplays.push(display);
                console.log(
                    '[packed review percent] ' +
                        JSON.stringify({
                            ...display,
                            savesAfterEdit,
                            savesAfterCancel,
                            savesAfterConfirm: saves().length,
                            savedCurrency:
                                saves()[0].input.formRecord.data[currencyId],
                            savedPercent: numericAnswers
                                .slice(0, 3)
                                .map(
                                    ([id]) =>
                                        saves()[0].input.formRecord.data[id]
                                ),
                            editedWritable,
                            savedWritable:
                                saves()[0].input.formRecord.data[
                                    writablePercentId
                                ],
                            savedReadOnly:
                                saves()[0].input.formRecord.data[
                                    readOnlyPercentId
                                ],
                            savedWritableZero:
                                saves()[0].input.formRecord.data[
                                    writableZeroId
                                ],
                            savedWritableEmpty:
                                saves()[0].input.formRecord.data[
                                    writableEmptyId
                                ],
                            savedOrdinaryNumber:
                                saves()[0].input.formRecord.data[
                                    ordinaryNumberId
                                ],
                            dirty: saves()[0].input
                                .formFieldIdsWithUnsavedChanges,
                        })
                );
                const saved = saves()[0].input;
                console.log(
                    '[packed review number] ' +
                        JSON.stringify({
                            pages: display.pages,
                            initialQuantity: initial[quantityId],
                            quantityInput,
                            displayedNumbers,
                            ordinaryNumber: display.ordinaryNumber,
                            savesAfterEdit,
                            savesAfterCancel,
                            savesAfterConfirm: saves().length,
                            savedNumbers: Object.fromEntries(
                                [
                                    ordinaryNumberId,
                                    ...Object.keys(expectedNumberRows),
                                ].map((id) => [id, saved.formRecord.data[id]])
                            ),
                            dirty: saved.formFieldIdsWithUnsavedChanges,
                        })
                );
                if (multipagePercent)
                    assert.deepEqual(
                        percentDisplays,
                        [1, 2].map((pages) => ({
                            pages,
                            quarter: '25%',
                            zero: '0%',
                            hasEmpty: false,
                            writable: '37.5%',
                            readOnly: '37.5%',
                            writableZero: '0.0%',
                            hasWritableEmpty: false,
                            ordinaryNumber: '0.375',
                            numberZero: '0',
                            currency: 'CHF 1.234,57',
                        })),
                        'Root Review must format Percent and Currency answers in both page modes.'
                    );
            } else if (scenario.startsWith('confirmed-')) {
                const originalControl = field('fld_review_title');
                const readCurrencyInputs = () =>
                    Object.fromEntries(
                        rootCurrencyAnswers.map(({ id, display, config }) => {
                            const input = field(id);
                            assert.ok(input instanceof window.HTMLInputElement);
                            const visible = input.closest('[hidden]') === null;
                            assert.equal(
                                visible,
                                config?.hideFieldIfEmpty !== true,
                                id
                            );
                            assert.equal(
                                input.disabled,
                                config?.readOnly !== false,
                                id
                            );
                            if (visible) assert.equal(input.value, display, id);
                            return [
                                id,
                                {
                                    display: visible ? input.value : null,
                                    visible,
                                    disabled: input.disabled,
                                },
                            ];
                        })
                    );
                const initialCurrency = rootCurrency
                    ? readCurrencyInputs()
                    : null;
                const originalCurrencyInputs = rootCurrency
                    ? rootCurrencyAnswers.map(({ id }) => field(id))
                    : [];
                const readRating = ({ id, name, value, icon, max }, color) => {
                    const rating = field(id);
                    const label = `${name}: ${value} out of ${max}`;
                    assert.equal(rating.getAttribute('role'), 'img');
                    assert.equal(rating.getAttribute('aria-label'), label);
                    assert.equal(rating.closest('[hidden], [inert]'), null);
                    assert.equal(rating.hasAttribute('tabindex'), false);
                    assert.equal(rating.querySelector('input, button'), null);
                    const glyphs = [...rating.querySelectorAll('svg')];
                    assert.equal(glyphs.length, max);
                    const fills = glyphs.map((glyph) => {
                        const path = glyph.querySelector('path');
                        assert.equal(glyph.getAttribute('aria-hidden'), 'true');
                        assert.equal(path.getAttribute('d'), ratingPaths[icon]);
                        return path.getAttribute('fill')?.toUpperCase();
                    });
                    assert.deepEqual(
                        fills,
                        Array.from({ length: max }, (_, index) =>
                            index < value ? color : '#E5E7EB'
                        )
                    );
                    return { label, fills };
                };
                const readRatings = () => [
                    readRating(rootRating, '#DC043B'),
                    readRating(alternateRating, '#166EE1'),
                ];
                let mountedRatings;
                let retiredRatings = [];
                if (rootCurrency) {
                    mountedRatings = readRatings();
                    retiredRatings = [
                        field(rootRating.id),
                        field(alternateRating.id),
                    ];
                    const editable = field(editableRatingId);
                    assert.ok(editable instanceof window.HTMLInputElement);
                    assert.equal(editable.disabled, false);
                    assert.equal(editable.value, '3');
                    const masked = field(maskedRatingId);
                    assert.ok(masked instanceof window.HTMLInputElement);
                    assert.equal(masked.disabled, true);
                    const hidden = field(hiddenRatingId);
                    assert.ok(hidden.closest('[hidden]'));
                    assert.equal(hidden.hasAttribute('aria-label'), false);
                    assert.equal(hidden.querySelector('svg'), null);
                    const [rating] = retiredRatings;
                    const before = document.activeElement;
                    let submits = 0;
                    const countSubmit = () => submits++;
                    const form = rating.closest('form');
                    form.addEventListener('submit', countSubmit);
                    const target = rating.querySelectorAll('svg')[4];
                    for (const type of ['mouseover', 'click'])
                        target.dispatchEvent(
                            new window.MouseEvent(type, { bubbles: true })
                        );
                    form.removeEventListener('submit', countSubmit);
                    assert.equal(submits, 0);
                    assert.equal(document.activeElement, before);
                    assert.deepEqual(readRatings(), mountedRatings);
                    assert.deepEqual(
                        fixture.state.calls.map(({ route }) => route),
                        ['fetchExtensionForEndUser']
                    );
                }
                const dialog = await open();
                // Resolve the decision first, then change the actual starter
                // in the same turn before its await continuation dispatches.
                button(dialog, 'Confirm').click();
                if (scenario === 'confirmed-draft-revision') {
                    edit('fld_review_title', 'Different accepted answer');
                    edit('fld_review_title', initial.fld_review_title);
                } else if (scenario === 'confirmed-owner-aba') {
                    for (const identity of ['B', 'A']) {
                        document.getElementById('visitor').value = identity;
                        document
                            .getElementById('visitor')
                            .dispatchEvent(
                                new window.Event('change', { bubbles: true })
                            );
                    }
                } else if (scenario === 'confirmed-select-revision') {
                    const select =
                        field('fld_review_single').querySelector('select') ??
                        field('fld_review_single');
                    for (const value of ['Second', 'First']) {
                        select.value = value;
                        select.dispatchEvent(
                            new window.Event('change', { bubbles: true })
                        );
                    }
                } else if (scenario === 'confirmed-logout') {
                    document.getElementById('logout').click();
                    await settled();
                    assert.equal(saves().length, 0);
                    button(document, 'Reload').click();
                } else if (
                    scenario.endsWith('-config') ||
                    scenario === 'linked-presentation-aba'
                ) {
                    const config =
                        sourceProbe.acceptedReviewPageForTest().payload
                            .fieldIdsToSchemas.fld_review_single.miniExtConfig;
                    if (scenario === 'confirmed-label-config')
                        config.conditionsForOptions[0].config.name =
                            'Updated label';
                    else config.enableConditionalOptions = false;
                } else button(document, 'Reload').click();
                await settled();
                await waitFor(() => field('fld_review_title') !== null);
                assert.equal(saves().length, 0);
                assert.equal(document.querySelector('dialog'), null);
                assert.equal(
                    field('fld_review_title').value,
                    initial.fld_review_title
                );
                if (
                    ![
                        'confirmed-draft-revision',
                        'confirmed-select-revision',
                    ].includes(scenario) &&
                    !scenario.endsWith('-config')
                )
                    assert.notEqual(field('fld_review_title'), originalControl);
                let currencyBeforeReview;
                if (rootCurrency) {
                    assert.ok(
                        originalCurrencyInputs.every(
                            (input) => !input.isConnected
                        )
                    );
                    assert.deepEqual(readCurrencyInputs(), initialCurrency);
                    for (const retired of retiredRatings) {
                        assert.equal(retired.isConnected, false);
                        assert.equal(retired.hasAttribute('aria-label'), false);
                        assert.equal(retired.querySelector('svg'), null);
                    }
                    assert.deepEqual(readRatings(), mountedRatings);
                    edit('fld_review_title', currencyTitleEdit);
                    assert.equal(
                        field('fld_review_title').value,
                        currencyTitleEdit
                    );
                    currencyBeforeReview = readCurrencyInputs();
                    assert.deepEqual(currencyBeforeReview, initialCurrency);
                    assert.deepEqual(
                        fixture.state.calls.map(({ route }) => route),
                        ['fetchExtensionForEndUser', 'fetchExtensionForEndUser']
                    );
                }
                const fresh = await open();
                if (
                    scenario.endsWith('-config') ||
                    scenario === 'linked-presentation-aba'
                ) {
                    const label = fresh.querySelector(
                        '[data-review-field-id="fld_review_single"]'
                    );
                    assert.equal(
                        label.nextElementSibling.textContent,
                        scenario === 'confirmed-label-config'
                            ? 'Updated label'
                            : 'First'
                    );
                }
                button(fresh, 'Confirm').click();
                await waitFor(() => saves().length === 1);
                const expectedData = rootCurrency
                    ? { ...initial, fld_review_title: currencyTitleEdit }
                    : initial;
                assert.equal(
                    saves()[0].input.formRecord.data.fld_review_title,
                    expectedData.fld_review_title
                );
                assert.deepEqual(
                    saves()[0].input.formRecord.data,
                    expectedData
                );
                assert.deepEqual(
                    saves()[0].input.formFieldIdsWithUnsavedChanges,
                    scenario === 'confirmed-draft-revision' || rootCurrency
                        ? ['fld_review_title']
                        : scenario === 'confirmed-select-revision'
                          ? ['fld_review_single']
                          : []
                );
                if (rootCurrency) {
                    await settled();
                    assert.equal(saves().length, 1);
                    const saved = saves()[0].input;
                    assert.deepEqual(saved.context, { type: 'direct-url' });
                    const routes = fixture.state.calls.map(
                        ({ route }) => route
                    );
                    assert.deepEqual(routes, [
                        'fetchExtensionForEndUser',
                        'fetchExtensionForEndUser',
                        'saveForm',
                    ]);
                    console.log(
                        '[packed root form currency] ' +
                            JSON.stringify({
                                mounted: initialCurrency,
                                beforeReview: currencyBeforeReview,
                                staleInputsDetached: true,
                                savedTitle:
                                    saved.formRecord.data.fld_review_title,
                                savedCurrency: Object.fromEntries(
                                    rootCurrencyAnswers.map(({ id }) => [
                                        id,
                                        saved.formRecord.data[id],
                                    ])
                                ),
                                dirty: saved.formFieldIdsWithUnsavedChanges,
                                routes,
                            })
                    );
                    console.log(
                        '[packed root form rating] ' +
                            JSON.stringify({
                                mounted: mountedRatings,
                                staleGlyphsCleared: true,
                                savedRating:
                                    saved.formRecord.data[rootRating.id],
                                savedAlternate:
                                    saved.formRecord.data[alternateRating.id],
                                dirty: saved.formFieldIdsWithUnsavedChanges,
                                routes,
                            })
                    );
                }
            } else if (scenario === 'validation') {
                const dialog = await open();
                assert.equal(
                    [...dialog.querySelectorAll('dt')].some(
                        (node) =>
                            node.dataset.reviewFieldId === 'fld_review_title'
                    ),
                    false
                );
                button(dialog, 'Confirm').click();
                await waitFor(() =>
                    document
                        .querySelector('.error-list')
                        .textContent.includes(
                            fixture.state.expected.validationMessage
                        )
                );
                assert.equal(saves().length, 1);
                assert.deepEqual(saves()[0].input.formRecord.data, initial);
                assert.deepEqual(
                    saves()[0].input.formFieldIdsWithUnsavedChanges,
                    []
                );
                assert.equal(field('fld_review_title').value, '');
                edit('fld_review_title', 'Repaired required answer');
                button(await open(), 'Edit').click();
                await settled();
                assert.equal(saves().length, 1);
                assert.equal(
                    field('fld_review_title').value,
                    'Repaired required answer'
                );
            } else {
                button(await open(), 'Confirm').click();
                await waitFor(() => saves().length === 1);
                if (scenario === 'cancelled-held') {
                    await waitFor(() => fixture.state.pending.length === 1);
                    button(document, 'Cancel request').click();
                    await settled();
                    assert.equal(fixture.state.abortCounts.save, 1);
                    const release = fixture.addressControls.find(
                        ([label]) => label === 'Release held review Save'
                    );
                    assert(release, 'late-response release control is present');
                    release[1]();
                }
                await waitFor(
                    () =>
                        document
                            .getElementById('screen')
                            .getAttribute('aria-busy') === 'false'
                );
                await settled();
                submit();
                await settled();
                assert.equal(saves().length, 1);
                assert.equal(document.querySelector('dialog'), null);
                assert.equal(button(document, 'Save').disabled, true);
                assert.equal(
                    field('fld_review_title').closest('.fields').inert,
                    true,
                    'settled unknown/cancelled Review Save retains recovery inertness'
                );
                assert.equal(
                    field('fld_review_title').value,
                    initial.fld_review_title
                );
                assert.deepEqual(saves()[0].input.formRecord.data, initial);
                assert.deepEqual(
                    saves()[0].input.formFieldIdsWithUnsavedChanges,
                    []
                );
                if (scenario === 'unknown-transport')
                    assert.match(
                        document.querySelector('.error-list').textContent,
                        /may have completed/
                    );
                else {
                    assert.deepEqual(
                        fixture.state.events.filter(
                            (event) => event.type === 'review-save-released'
                        ),
                        [{ type: 'review-save-released', id: 'review-save-1' }]
                    );
                    assert.deepEqual(
                        fixture.state.events.filter(
                            (event) => event.type === 'review-save-settled'
                        ),
                        [
                            {
                                type: 'review-save-settled',
                                id: 'review-save-1',
                                aborted: true,
                            },
                        ]
                    );
                }
            }
            assert.deepEqual(fixture.state.unexpected, []);
            assert.deepEqual(form.payload.formRecord.data, initial);
            assert.equal(
                fixture.state.calls.filter((call) => call.route !== 'saveForm')
                    .length,
                [
                    'confirmed-reload',
                    'confirmed-logout',
                    'linked-detail-config',
                ].includes(scenario)
                    ? 2
                    : 1
            );
            console.log(
                `[packed review ${revision + 1}/${scenarios.length}] ${scenario}: passed`
            );
        } catch (error) {
            throw new Error(`Packed review scenario failed: ${scenario}`, {
                cause: error,
            });
        } finally {
            if (previousTZ === undefined) delete process.env.TZ;
            else process.env.TZ = previousTZ;
            for (const [key, descriptor] of previous) {
                if (descriptor)
                    Object.defineProperty(globalThis, key, descriptor);
                else Reflect.deleteProperty(globalThis, key);
            }
            if (autoNumber) window.close();
            else await window.happyDOM.close();
        }
    }
    return { checks: scenarios.length };
}

/** Actual copied starter: hidden canonical blanks compose with current Review. */
export async function checkBrowserCombinedEmptyReviewExample({
    consumerDirectory,
    happyDomModulePath,
}) {
    const consumer = realpathSync(consumerDirectory);
    const require = createRequire(import.meta.url);
    const { Window } = require(happyDomModulePath);
    const outfile = join(
        consumer,
        '.generated/combined-empty-review-checks.mjs'
    );
    const bundled = await build({
        absWorkingDir: consumer,
        entryPoints: [join(consumer, 'src/main.ts')],
        bundle: true,
        platform: 'browser',
        format: 'esm',
        outfile,
        logLevel: 'silent',
        metafile: true,
    });
    await assertBrowserInputs(bundled.metafile, consumer);
    assert(
        Object.keys(bundled.metafile.inputs).some((path) =>
            path.endsWith('src/review.ts')
        )
    );
    assert(
        Object.keys(bundled.metafile.inputs).some((path) =>
            path.endsWith('dist/esm/forms/visibility.js')
        )
    );
    for (const [index, scenario] of [
        'hide-empty-review',
        'hide-empty-review-malformed',
    ].entries()) {
        const fixture = createHideEmptyReviewFixture(scenario);
        const initial = structuredClone(fixture.state.expected.initial);
        const window = new Window({
            url: 'https://combined-review.example.test',
            settings: {
                disableCSSFileLoading: true,
                disableJavaScriptFileLoading: true,
            },
        });
        window.document.write(
            readFileSync(join(consumer, 'index.html'), 'utf8').replace(
                /<script\b[^>]*>[\s\S]*?<\/script>/g,
                ''
            )
        );
        const globals = {
            document: window.document,
            location: window.location,
            HTMLElement: window.HTMLElement,
            HTMLInputElement: window.HTMLInputElement,
            HTMLSelectElement: window.HTMLSelectElement,
            HTMLButtonElement: window.HTMLButtonElement,
            fetch: fixture.fetch,
        };
        const previous = Object.keys(globals).map((key) => [
            key,
            Object.getOwnPropertyDescriptor(globalThis, key),
        ]);
        Object.assign(globalThis, globals);
        try {
            await import(`${pathToFileURL(outfile).href}?combined=${index}`);
            const doc = window.document;
            const field = (id) => {
                const control = doc.querySelector(`[data-field-id="${id}"]`);
                assert(control);
                return control;
            };
            const saves = () =>
                fixture.state.calls.filter((call) => call.route === 'saveForm');
            const submit = () =>
                field('fld_empty_tail')
                    .closest('form')
                    .dispatchEvent(
                        new window.Event('submit', {
                            bubbles: true,
                            cancelable: true,
                        })
                    );
            const open = async () => {
                submit();
                await waitFor(
                    () =>
                        doc.querySelector('dialog[data-form-review][open]') !==
                        null
                );
                const dialog = doc.querySelector(
                    'dialog[data-form-review][open]'
                );
                assert.equal(doc.activeElement, button(dialog, 'Edit'));
                assert.equal(doc.querySelector('#screen .fields').inert, true);
                assert.deepEqual(
                    [...dialog.querySelectorAll('dt')].map(
                        (node) => node.dataset.reviewFieldId
                    ),
                    ['fld_empty_locked', 'fld_empty_tail']
                );
                assert.deepEqual(
                    [...dialog.querySelectorAll('dd')].map(
                        (node) => node.textContent
                    ),
                    [
                        'Retained readonly native answer',
                        'Accepted combined sibling',
                    ]
                );
                assert.equal(dialog.querySelectorAll('img,b,a').length, 0);
                for (const label of dialog.querySelectorAll('dt'))
                    assert.equal(
                        label.nextElementSibling.getAttribute(
                            'aria-labelledby'
                        ),
                        label.id
                    );
                return dialog;
            };
            doc.getElementById('api-origin').value =
                'https://synthetic-sdk.invalid';
            doc.getElementById('share-id').value = 'privacy_share_synthetic';
            doc.getElementById('connection-form').dispatchEvent(
                new window.Event('submit', { bubbles: true, cancelable: true })
            );
            await waitFor(
                () =>
                    doc.querySelector('[data-field-id="fld_empty_tail"]') !==
                        null &&
                    doc.getElementById('screen').getAttribute('aria-busy') ===
                        'false'
            );
            assert.equal(
                doc.querySelectorAll('#screen [data-field-id]').length,
                13
            );
            for (const id of fixture.state.expected.blankFieldIds) {
                const shown = field(id).closest('[hidden]') === null;
                assert.equal(
                    shown,
                    scenario === 'hide-empty-review-malformed' &&
                        id === 'fld_empty_barcode'
                );
            }
            assert.equal(field('fld_empty_locked').disabled, true);
            assert.equal(
                doc.querySelector('form.card > p[role="alert"]').hidden,
                true
            );
            assert.equal(saves().length, 0);
            field('fld_empty_tail').value = 'Accepted combined sibling';
            field('fld_empty_tail').dispatchEvent(
                new window.Event('input', { bubbles: true })
            );
            if (scenario === 'hide-empty-review-malformed') {
                submit();
                await waitFor(() =>
                    doc
                        .getElementById('status')
                        .textContent.includes('Review is unavailable')
                );
                assert.equal(doc.querySelector('dialog'), null);
                assert.equal(saves().length, 0);
                assert.equal(doc.querySelector('#screen .fields').inert, false);
                assert.equal(
                    doc.querySelector('form.card > p[role="alert"]').hidden,
                    true
                );
                assert.equal(
                    field('fld_empty_barcode').value,
                    initial.fld_empty_barcode
                );
                assert.equal(
                    field('fld_empty_tail').value,
                    'Accepted combined sibling'
                );
                assert.equal(
                    doc
                        .getElementById('status')
                        .textContent.includes('PrivateCombinedMalformed'),
                    false
                );
                await settled();
                assert.equal(saves().length, 0);
                assert.deepEqual(
                    fixture.state.calls.map((call) => call.route),
                    ['fetchExtensionForEndUser']
                );
            } else {
                let dialog = await open();
                assert.equal(saves().length, 0);
                button(dialog, 'Edit').click();
                await settled();
                assert.equal(saves().length, 0);
                assert.equal(doc.querySelector('dialog'), null);
                assert.equal(
                    field('fld_empty_tail').value,
                    'Accepted combined sibling'
                );
                dialog = await open();
                dialog.dispatchEvent(
                    new window.Event('cancel', { cancelable: true })
                );
                await settled();
                assert.equal(saves().length, 0);
                assert.equal(doc.querySelector('dialog'), null);
                dialog = await open();
                button(dialog, 'Confirm').click();
                await waitFor(
                    () =>
                        saves().length === 1 &&
                        doc
                            .getElementById('screen')
                            .getAttribute('aria-busy') === 'false' &&
                        doc
                            .getElementById('status')
                            .textContent.includes('validation errors')
                );
                await settled();
                assert.equal(saves().length, 1);
                const call = saves()[0];
                assert.equal(call.method, 'POST');
                assert.equal(
                    call.input.extensionAccessToken,
                    'FAKE_SYNTHETIC_HIDE_EMPTY_TOKEN'
                );
                assert.deepEqual(call.input.formRecord, {
                    type: 'edit',
                    tableId: fixture.state.expected.tableId,
                    recordId: fixture.state.expected.recordId,
                    data: {
                        ...initial,
                        fld_empty_tail: 'Accepted combined sibling',
                    },
                });
                assert.deepEqual(call.input.formFieldIdsWithUnsavedChanges, [
                    ...fixture.state.expected.blankFieldIds,
                    'fld_empty_tail',
                ]);
                assert.deepEqual(call.input.context, { type: 'direct-url' });
                assert.equal(call.input.isComputeMode, false);
                assert.deepEqual(
                    call.input.conditionalLinkedRecordFieldIdsToFilteringValues,
                    {}
                );
                const validationText =
                    doc.querySelector('.error-list').textContent;
                assert(
                    validationText.includes(
                        'A field needs attention before saving.'
                    )
                );
                assert(!validationText.includes('Hidden required answer'));
                assert(
                    !validationText.includes(
                        fixture.state.expected.validationMessage
                    )
                );
                assert.equal(doc.querySelector('dialog'), null);
                assert.deepEqual(
                    fixture.state.calls.map((entry) => entry.route),
                    ['fetchExtensionForEndUser', 'saveForm']
                );
            }
            assert.deepEqual(fixture.state.expected.initial, initial);
            assert.deepEqual(fixture.state.unexpected, []);
            assert(
                fixture.state.calls.every(
                    (call) => call.credentialsMode === 'omit'
                )
            );
        } finally {
            for (const [key, descriptor] of previous) {
                if (descriptor)
                    Object.defineProperty(globalThis, key, descriptor);
                else Reflect.deleteProperty(globalThis, key);
            }
            await window.happyDOM.close();
        }
    }
    return { checks: 2 };
}
