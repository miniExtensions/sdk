# Formula evaluation

`@miniextensions/sdk/formulas` evaluates expressions locally. It implements a
subset of Airtable-style formulas; it does not promise complete Airtable formula
compatibility or fetch Airtable records.

## Hosted duration input compatibility

`isDurationInputText` and `parseDurationInputSeconds` share the existing hosted
clock editor's permissive grammar and conversion. Empty and `-` drafts are
admitted; colon drafts and overflowing clock segments retain Moment's existing
normalization. Empty input converts to `null`; bare numbers use minutes for
`h:mm` and seconds for the other duration formats. Fractions retain up to three
decimal places at editor admission. Call the validator before conversion: the
converter alone deliberately preserves legacy zero results for some unsupported
strings. The strict SDK bound duration model remains unchanged.

```ts
import {
    isDurationInputText,
    parseDurationInputSeconds,
} from '@miniextensions/sdk/formulas';

const draft = '1:20.125';
if (isDurationInputText(draft)) {
    const nativeSeconds = parseDurationInputSeconds(draft, 'h:mm:ss.SSS');
    // Pass through the existing owner's current write policy.
}
```

Focus/blur display drafts, caret, permissions and native write ownership remain
with the caller. `getFormattedDuration(value, format, true)` formats stored native
seconds; the final argument must be explicit for that use.

## Basic use

```ts
import { FormulaRunner } from '@miniextensions/sdk/formulas';

const formula = new FormulaRunner('2 + 3 * 4');
const value = formula.run(); // 14
```

The constructor parses the expression. `run()` evaluates it and normally returns
a string or number. Construct one runner and replace its context when evaluating
the same formula against different records.

## Opt-in bounded parsing

Use a fresh `Lexer` and `Parser` for each parse when inspecting formulas from
untrusted sources:

```ts
import {
    Lexer,
    Parser,
    extractIdentifiersFromExpr,
} from '@miniextensions/sdk/formulas';

const tokens = new Lexer('{Price} + SUM({Tax})').tokenize({
    cache: false,
    maxTokens: 8192,
});
const expression = new Parser(tokens).parse({ cache: false, maxDepth: 48 });
const fields = extractIdentifiersFromExpr(expression); // ['Price', 'Tax']
```

`TokenizeOptions` and `ParseOptions` are exported types. Existing calls without
options keep their shared caches and unlimited token/depth defaults, including
`FormulaRunner` and `extractIdentifiersFromFormula`.

- `cache: false` skips both shared-cache reads and writes.
- `maxTokens` is a non-negative safe integer. Tokens count punctuation, operators,
  literals and identifiers; spaces and newlines do not count. Zero accepts only
  empty input or those whitespace characters. The lexer checks before scanning
  another token and also enforces the limit on cache hits.
- `maxDepth` is a positive safe integer measuring AST depth. A literal, identifier
  or empty call has depth 1. Each unary, grouping, binary or function-call parent
  adds one to its deepest child. Binary chains count even without parentheses.
  Parsing checks before recursive descent and as nodes are constructed, rather
  than traversing a completed tree afterward. A bounded parse always bypasses
  the shared AST cache, even with `cache: true`, so an older cached tree cannot
  evade the bound or require an unbounded validation walk.

Invalid limits throw `RangeError`. Exceeding a valid limit throws `RangeError`
with `Formula token limit exceeded` or `Formula depth limit exceeded`. Failed
parses do not populate the shared caches. Instances are stateful; use fresh
instances after failures as well as for subsequent calls.

These limits bound token count and expression nesting, not input character
length or evaluation time. Callers should separately limit source length before
lexing: a single string/reference token or whitespace span can still be long.
They do not impose execution limits on formula functions.

## Distinguishing values from formula faults

Use `runWithOutcome()` when a caller must distinguish data from an evaluation
fault. It evaluates the current expression once and returns the exported
`FormulaRunOutcome` union:

```ts
import {
    FormulaRunner,
    type FormulaRunOutcome,
} from '@miniextensions/sdk/formulas';

const result: FormulaRunOutcome = new FormulaRunner(
    'AND(1, REGEX_MATCH("sample", "["))'
).runWithOutcome();

if (result.type === 'error') {
    console.log(result.code); // 'runtime-error'
} else {
    console.log(result.value); // string or finite number
}
```

The error codes are `runtime-error` for recognized evaluation faults and invalid
converted results, and `non-finite-result` for numeric `NaN` or infinity. Numeric
faults keep that code when another expression consumes them. A literal
`'#ERROR!'`, including a returned text field with that value, remains a successful
text result. An explicit native computed `{error: string}` cell or array member
retains its fault provenance before readable formatting. Numeric error members
of actual computed arrays are also rejected before formatting can turn them into
text. This behavior does not change the shared readable-value formatter.

`ISERROR(...)` can handle recognized formula faults and returns numeric `1`.
Function arguments remain eager, including unselected `IF` branches. Neither
method catches unknown-field errors, unsupported-function errors, parser errors,
or unrelated exceptions such as an invalid `REGEX_REPLACE` pattern. An invalid
`REGEX_MATCH` pattern is a recognized formula runtime fault.

`run()` retains the legacy outer `'#ERROR!'` representation for recognized
faults and still returns top-level numeric `NaN` or infinity. Those numeric values
propagate as faults when consumed by logic, arithmetic, comparisons,
concatenation, unary minus, or supported function calls. For example, `-1 / 0`
still returns numeric negative infinity, while `-(1 / 0)` consumes infinity and
returns `'#ERROR!'`. Bare invalid date conversions or missing `IF` results can
still return legacy `null` or `undefined`; `runWithOutcome()` rejects them as
`runtime-error`, as does consuming them in another expression. Replacing the
context does not retain an earlier outcome or error state.

## Migrating an existing host evaluator

The optional third constructor argument, `FormulaInterpreterOptions`, lets an
existing host reuse the evaluator without changing its older `run()` behavior:

```ts
import { FormulaRunner } from '@miniextensions/sdk/formulas';

const hostValues = new Map<string | number, string>([['Title', 'Hello']]);
const formula = new FormulaRunner('{Title}', false, {
    legacyRuntime: true,
    resolveFieldReference: (identifier) => {
        const nativeValue = hostValues.get(identifier);
        return { nativeValue, toPrimitive: () => nativeValue ?? '' };
    },
});
formula.run(); // 'Hello'
```

`legacyRuntime: true` preserves permissive consumption of non-finite numbers,
missing results and invalid dates; `REGEX_MATCH` returns its marker as data,
and `ISERROR` classifies the first returned argument. Arguments remain eager,
and ordinary exceptions still escape. Without a resolver, legacy references
also retain inherited name-key precedence and readable native error text.
The option is explicit compatibility for migrating a host, rather than the
default for new integrations.

`resolveFieldReference` owns field lookup and returns a
`FormulaFieldReferenceResolution`: `{ nativeValue, toPrimitive }`. Capture the
native cell once and close the conversion callback over that captured value.
Both methods use the same snapshot, including with no SDK context or an
identifier absent from SDK metadata; the host owns missing-field policy. Strict
evaluation checks native errors and numeric/special non-finite values in `nativeValue`
before invoking `toPrimitive()`. The SDK does not look up the cell again.
Provide the actual native value when fault provenance matters: returning
error-marker text as `nativeValue` supplies ordinary text data, so the
evaluator cannot recover an omitted native fault.

Pass `dateRuntime` when migrating a host that already owns a Moment runtime.
Date functions then retain that runtime's locale and timezone defaults in both
methods. Omit it for the SDK's existing date runtime.

`runWithOutcome()` keeps strict consumption rules even when legacy `run()` is
selected. It uses the same resolver and context without mutating the runner's
mode or input data. `Interpreter` accepts the same third argument, including
for integrations that use the exported AST visitor API.

## Field references and context

```ts
import {
    AirtableFieldType,
    FormulaRunner,
    type InterpreterContext,
} from '@miniextensions/sdk/formulas';

const context: InterpreterContext = {
    record: {
        id: 'recExample',
        fields: { fldQuantity: 4 },
    },
    airtableFields: [
        {
            id: 'fldQuantity',
            name: 'Quantity',
            isPrimaryField: true,
            config: {
                type: AirtableFieldType.NUMBER,
                options: { precision: 0 },
            },
        },
    ],
    linkedTableLoadingStates: {},
};

const formula = new FormulaRunner('{Quantity} * 3');
formula.context = context;
console.log(formula.run()); // 12
```

References can use a field name or ID. Record values may be keyed by either. If
both are present, the current engine prefers the name-keyed value. Linked-record
primary values prefer field IDs, with name-keyed fallback.

When assigning `runner.context`, the SDK uses `context.airtableFields` to
interpret bare references containing `+`, `-`, `*`, or `/`. An exact field
name or ID keeps its original meaning. For example, `Net-Price` still reads the
field named `Net-Price` when it exists. Otherwise, the same spelling subtracts
`Price` from `Net`, and `Price*Quantity` multiplies the two fields. Use
`{Net-Price}` for an explicit field lookup, or `{Net}-{Price}` to always subtract.
If an entire bare token does not match a field, the SDK interprets its arithmetic
without matching field names partway through that token. Put braces around a
literal operand in such an expression, as in `Price+{Net-Price}`.

Use `extractIdentifiersFromFormula(source, context.airtableFields)` to get the
dependencies selected for a schema, or `extractIdentifiersFromExpr(runner.expr)`
after assigning that context. Reassign the context after changing field names or
IDs. A previously captured AST continues to represent the parse at the time it
was captured. For arithmetic, the one-argument extractor and direct Lexer/Parser
calls keep their original grammar. Before context is available, the runner uses the
original parse when it is valid. A compact-only expression can be parsed before
context and is checked again when a schema is assigned. A failed assignment
keeps the previous binding. If a formula already parsed with the original
grammar and its arithmetic interpretation is invalid, the runner keeps the
original parse and evaluation-time lookup. Runners using a custom
`resolveFieldReference` keep the original grammar because that resolver can
provide names absent from SDK metadata.

Inside a function, a comma after a bare field can separate arguments, as in
`IF(Stock, 1, 0)` or `IF(Stock,1,0)`. Schema-aware parsing keeps an exact
legacy comma-bearing name or ID, including a previously resolved arithmetic
operand. An existing separator inside a compact arithmetic run preserves its
arithmetic scope, as in `IF(Stock+{Level},Price*Qty , 0)`. Use braces to make a comma-bearing
reference explicit, or write `IF({Stock},{Price}*{Qty},0)` to multiply the two
fields even when the schema contains a field named `Qty,0`. The schema-less
extractor keeps a compact identifier that already parsed, so use the schema
overload when you need the same dependencies as the bound runner.

Schema-aware evaluation also recognizes compact equality between two bare
field references, as in `Packed=Ordered`. An exact field name or ID with that
spelling keeps its literal meaning. Use `{Packed}={Ordered}` to make equality
explicit. The one-argument dependency extractor keeps `Packed=Ordered` as a
single reference.

Linked-record labels require supplied linked-table metadata and records. The
engine uses record IDs when that context is unavailable. It performs no network
request to fill missing data.

Unknown fields throw by default. `new FormulaRunner(source, true)` instead
evaluates an unknown field as an empty string. Field references and `RECORD_ID()`
require a context.

## Loaded Form and Portal metadata

Loaded metadata can be passed directly, using its JSON field discriminators or
the existing `AirtableFieldType` constants. Keep computed `options.result`
metadata intact: the runner converts the returned cell value; it does not
recompute an Airtable formula or write a computed field.

These functions are application recipes. API linked-table states need the
engine's loaded-state envelope. Use states from the same current visitor and
loaded context; the runner never fetches missing linked records.

```ts
import type {
    AirtableValue,
    FormLoadedResult,
    PortalLoadedResult,
    RuntimeTableStates,
} from '@miniextensions/sdk';
import type { FormDraftSnapshot } from '@miniextensions/sdk/forms';
import type { InterpreterContext } from '@miniextensions/sdk/formulas';

type FormulaLinkedStates =
    | RuntimeTableStates
    | PortalLoadedResult['payload']['initialLinkedTableStates'];

function formulaLinkedStates(
    states: FormulaLinkedStates
): InterpreterContext['linkedTableLoadingStates'] {
    const linked: InterpreterContext['linkedTableLoadingStates'] = {};
    for (const [tableId, state] of Object.entries(states)) {
        linked[tableId] = { type: 'loaded', data: { state } };
    }
    return linked;
}

function formFormulaContext(
    form: FormLoadedResult,
    draft: FormDraftSnapshot<AirtableValue>,
    linkedStates: FormulaLinkedStates,
    unsavedRecordId: string
): InterpreterContext {
    return {
        record: {
            id:
                form.payload.formRecord.type === 'edit'
                    ? form.payload.formRecord.recordId
                    : unsavedRecordId,
            fields: { ...form.payload.formRecord.data, ...draft.data },
        },
        airtableFields: Object.values(form.payload.fieldIdsToSchemas).map(
            ({ airtableField }) => airtableField
        ),
        linkedTableLoadingStates: formulaLinkedStates(linkedStates),
    };
}

function portalFormulaContext(
    portal: PortalLoadedResult,
    linkedStates: FormulaLinkedStates = portal.payload.initialLinkedTableStates
): InterpreterContext {
    return {
        record: {
            id: portal.payload.formRecord.recordId,
            fields: portal.payload.formRecord.data,
        },
        airtableFields: portal.payload.usersTableFields,
        linkedTableLoadingStates: formulaLinkedStates(linkedStates),
    };
}
```

Assign the returned context to `runner.context`. Rebuild it from the current
`FormDraftStore.snapshot(handle)` or controller `getState().draft` after an
accepted edit; discard it on visitor/context changes. For an unsaved create,
choose a stable application identity for `unsavedRecordId`; it is a preview
identity, not a persisted Airtable record ID. After saving, reload canonical
computed values before relying on them in a new evaluation.

## Supported functions

| Category | Functions                                                                            |
| -------- | ------------------------------------------------------------------------------------ |
| Record   | `RECORD_ID`                                                                          |
| Text     | `FIND`, `SEARCH`, `LOWER`, `TRIM`, `LEN`, `REGEX_MATCH`, `REGEX_REPLACE`, `VALUE`    |
| Logic    | `AND`, `OR`, `NOT`, `TRUE`, `FALSE`, `IF`, `ISERROR`                                 |
| Dates    | `IS_BEFORE`, `IS_AFTER`, `DATESTR`, `TODAY`, `WEEKDAY`, `DATEADD`, `DATETIME_FORMAT` |

The parser also supports grouping, unary minus, arithmetic (`+`, `-`, `*`, `/`),
concatenation (`&`), and comparisons (`=`, `!=`, `<`, `<=`, `>`, `>=`). String
literals can use single or double quotes. Function names are case sensitive.

## Existing semantics

- Arithmetic operations round their results. For example, `3 / 2` evaluates to
  `2`.
- Function arguments evaluate eagerly, including both branches of `IF`.
- Boolean operations return numeric `1` or `0`.
- Top-level invalid numeric operations may return `NaN` or infinity through
  `run()`. Consuming them propagates a formula fault; recognized runtime faults
  return the outer string `'#ERROR!'`. Unknown-field, unsupported-function and
  unrelated syntax exceptions still throw.
- `FormulaRunner.isErrorValue` identifies numeric `NaN` and infinity. It does
  not classify the string `'#ERROR!'` as an error. `isFalsyValue` also recognizes
  zero, false, empty strings, and empty arrays.
- Date field values are evaluated in UTC. `TODAY()` uses the execution
  environment's local calendar date, so results may differ between server and
  browser timezones.
- Strict `WEEKDAY(date, "Monday")` numbers Monday as 0. `WEEKDAY(date)` and
  `WEEKDAY(date, "Sunday")` number Sunday as 0. Legacy `run()` retains
  Sunday-based numbering.
- Array values join with `', '`. Multi-select values use the engine's existing
  quote escaping.

The typed outcome method is additive. The propagation rules above prevent a
recognized fault from turning into truthy text or a successful comparison;
ordinary marker strings keep their existing data semantics.

The public `GetReadableStringSource` context also accepts
`dateParsing: 'local' | 'utc'` for readable-value conversion. Omitted or `utc`
keeps the existing UTC parsing; `local` interprets date-only and zoneless
dateTime strings in the execution environment's timezone before applying the
field's configured output format/timezone. The option follows timestamp,
formula and lookup result conversion. Portal child-create query prefills use
`local` to match canonical browser formatting. FormulaRunner's existing
context and default date semantics remain unchanged.

## Inspecting references

```ts
import { extractIdentifiersFromFormula } from '@miniextensions/sdk/formulas';

extractIdentifiersFromFormula('{Quantity} + {Price}');
// ['Quantity', 'Price']
```

The engine classes and AST types are exported for integrations that inspect a
compiled formula. Identifier extraction preserves traversal order and duplicate
references.

## Field kinds without the formula runtime

Import the documented field-kind enum without loading the evaluator or its
formatting dependencies:

```ts
import { AirtableFieldType } from '@miniextensions/sdk/field-types';

const numericKind: AirtableFieldType.NUMBER = AirtableFieldType.NUMBER;
```

This is the same enum object exported by `@miniextensions/sdk/formulas`, including
all existing values and their order. Consumers retain their own eligibility
filters; the export includes `MANUAL_SORT` (`manualSort`). Member documentation
is preserved in the published declarations.

## Shared display helpers

The formulas subpath also exposes the existing formatting primitives:

```ts
import {
    formatMultiSelectValue,
    removeMarkdown,
    getFormattedDuration,
    type DurationFormat,
} from '@miniextensions/sdk/formulas';

formatMultiSelectValue('North, West'); // '"North, West"'
removeMarkdown('**Hello** [world](https://example.com)'); // 'Hello [world](https://example.com)'
const format: DurationFormat = 'h:mm:ss.SS';
getFormattedDuration('-3680.4', format, true); // '-1:01:20.40'
```

`formatMultiSelectValue` doubles embedded double quotes and wraps an option
containing a comma or double quote. It formats one option, not a complete CSV
file or an escaped formula string.

`removeMarkdown` produces readable display text using the same conversion as
formula field values. It preserves Markdown link/image syntax. It is not an
HTML sanitizer.

`getFormattedDuration(input, format, isSeconds = false)` preserves the existing
Airtable-style display rounding and negative sign behavior. An empty input
returns an empty string. Pass `true` for native numeric seconds; otherwise
`h:mm` interprets numeric input as minutes, while the other formats use seconds.
Supported formats are `h:mm`, `h:mm:ss`, `h:mm:ss.S`, `h:mm:ss.SS`, and
`h:mm:ss.SSS`. This helper formats values; it does not validate editable partial
input or replace a duration field model.
