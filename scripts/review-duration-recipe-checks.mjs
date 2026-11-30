export const durationReviewIds = {
    job: 'fld_review_title',
    writable: 'fld_review_duration_writable',
    readOnly: 'fld_review_duration_readonly',
    zero: 'fld_review_duration_zero',
    empty: 'fld_review_duration_empty',
};

/** Isolate the physical Duration case in a copy of the retained root fixture. */
export function setDurationReviewAnswers(form, mode) {
    const { payload } = form;
    const job = payload.fieldIdsToSchemas[durationReviewIds.job];
    job.airtableField.name = 'Job';
    job.miniExtConfig = {};
    const answers = [
        [durationReviewIds.writable, 'Elapsed', 3661, false],
        [durationReviewIds.readOnly, 'Elapsed (read-only)', 3661, true],
        [durationReviewIds.zero, 'Zero elapsed', 0, false],
        [durationReviewIds.empty, 'Empty elapsed', null, false],
    ];
    const schemas = [
        job,
        ...answers.map(([id, name, , readOnly], index) => ({
            fieldType: 'duration',
            airtableField: {
                id,
                name,
                description: null,
                isComputed: false,
                isPrimaryField: false,
                config: {
                    type: 'duration',
                    options: { durationFormat: 'h:mm:ss' },
                },
            },
            miniExtConfig: {
                readOnly,
                ...(mode === 'multi-page' && index === 0
                    ? { headerSectionTitle: 'Time entry' }
                    : {}),
            },
        })),
    ];
    payload.publicFields.state.multiPageFormMode = mode;
    payload.fieldIdsInForm = schemas.map(
        ({ airtableField }) => airtableField.id
    );
    payload.fieldIdsToSchemas = Object.fromEntries(
        schemas.map((schema) => [schema.airtableField.id, schema])
    );
    payload.fieldNamesToSchemas = Object.fromEntries(
        schemas.map((schema) => [schema.airtableField.name, schema])
    );
    payload.formRecord.data = Object.fromEntries([
        [durationReviewIds.job, 'Pump maintenance'],
        ...answers.map(([id, , value]) => [id, value]),
    ]);
}
