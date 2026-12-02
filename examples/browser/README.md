# Custom Form and Portal example

This is a small TypeScript browser application. It imports the SDK from a
packed archive installed in its own project, then serves the application at a
different origin from miniExtensions. The main bundle runs without React.
An editable Rich Text field on a direct Form for an existing record loads
a separate editor bundle and stylesheet. Both bundles use the installed SDK
archive.

## Run from the supplied archive

This development-preview example ships in the built SDK TGZ; it is not an npm
release. A source checkout must be [installed, checked and packed](../../README.md#build-an-archive-from-source) first. Follow the
[copy and run instructions](../../docs/browser-lifecycle.md#copy-and-run) to
extract `examples/browser` and `docs` into the same customer project, then run:

```sh
cd customer-app/examples/browser
npm install --ignore-scripts --no-audit --no-fund /absolute/path/to/miniextensions-sdk-0.1.0-alpha.0.tgz
npm run typecheck
npm run build
npm run dev
```

The explicit archive argument replaces the original checkout-relative SDK
dependency and refreshes its lockfile integrity. The copied project needs no
private checkout or root SDK source/build output. Keep the copied documentation
at `customer-app/docs` so this README's relative guide links resolve.

## Run from a source checkout

Use Node.js 22 or newer. From the SDK repository root:

```sh
pnpm install --frozen-lockfile
pnpm pack
cd examples/browser
npm install --ignore-scripts --no-audit --no-fund ../../miniextensions-sdk-0.1.0-alpha.0.tgz
npm run typecheck
npm run build
npm run dev
```

Open `http://127.0.0.1:34851`. To choose another local port:

```sh
npm run dev -- --port 34852
```

The example's dependency points to the SDK archive in the repository root.
Name that archive explicitly on the first install too: the committed lockfile
describes an older build of the same preview version. Bare `npm install` can
fail with `EINTEGRITY`; the explicit archive argument refreshes its integrity.
After changing the SDK, pack it again and reinstall that archive:

```sh
npm install ../../miniextensions-sdk-0.1.0-alpha.0.tgz
```

The development server watches the example's TypeScript files. Reload the
browser after a change; it does not automatically replay requests.

`npm run build` produces the browser bundles and static assets in `.generated`
and exits. It starts no server or watch loop. From the SDK repository root,
`pnpm check` also copies this example from the installed packed SDK into an
isolated customer project, installs the exact archive with the customer
command, then typechecks and builds it. That check does not reuse an existing
installation or copy checkout source into the customer. It verifies the archive
pin/integrity, committed registry resolutions and copied documentation links. It also
executes the actual copied Portal example against that installed archive to
check pagination, criteria retirement, child context and visitor transitions.

## Connect

1. Publish a Form or Portal in miniExtensions.
2. Enter the extension's stored `extension.shareId`. The API origin starts at
   `https://web.miniextensions.com`; for another deployment, replace the input
   with its exact API origin in your installed application. Keep private
   overrides out of public source and shared artifacts. Clearing the input is
   invalid; it does not silently reconnect to the public service. Follow
   [runtime configuration prerequisites](../../README.md#obtain-the-actual-runtime-configuration)
   to obtain it from a default-domain public link or your workspace
   administrator/deployment owner. A custom-domain slug is not the Share ID;
   this starter cannot resolve that slug for you. Use a durable API origin for
   a continuing application; a PR preview may be retired after merge.
3. Choose **Connect and load**. An optional record ID opens a direct Form edit
   if that Form permits it.

**Disconnect** clears both visitor sessions. The SDK sends cross-origin
requests with `credentials: 'omit'` and explicit visitor credentials. The API
deployment must allow its public tRPC routes and `miniext-context` header from
this example's origin; the client uses the existing v1 and tRPC endpoints.

## Form workflow

Published manual Forms with `multiPageFormMode: 'multi-page'` use the SDK's
existing page owner. Enabled frontend section headers
start pages; leading fields form the first page. Back keeps the same mounted
controls and native draft. Page titles are plain text; rich section descriptions
remain application-owned. Next validates the current page and skips pages
whose fields are all conditionally hidden. Enter advances before the final
page. Neither navigation action reads or saves a record.

With final Review disabled, only the final available page shows Save. It validates every page against the
current native draft, including earlier required answers revealed by later
edits, then uses the existing Save/recovery path once. Hidden answers remain in
the native payload. A pending file must be uploaded or explicitly cleared
before navigation. An uncertain Save continues to require explicit inspection.
With `promptUserBeforeSubmission: true`, the final available page instead shows
**Review answers**. Its bounded Review uses the same native draft and existing
answer presenter. **Edit**, Escape and cancelling the request return to the same
page and mounted controls without saving or clearing opted-in remembered answers.
**Confirm** keeps all-page validation and completes remembered-answer cleanup
before the existing single Save path. Ordinary required-answer errors may be reviewed;
they still prevent dispatch. Incomplete raw input and pending files block Review.
Compute and automatic submission remain unsupported.

The page renders field-ID controls from the published payload. It supports
text, email, URL, phone, multiline/rich text, numbers, currency, percentages,
dates, checkbox, and select inputs. DateTime inputs retain an explicit ISO
string; there is no implicit timezone conversion. Complex and computed values
are displayed intact rather than converted to text for saving.

Select controls use the published choice-ID allowlist and numeric maximum,
retain existing unavailable choice names for removal, and keep custom labels
separate from saved native names. A nonempty allowlist disables **Add a choice**
even when a retained `allowAddingNewOptions` flag is true. In a supported one-page or multipage Form,
configured choice conditions use the installed bounded scalar helper.
Unsupported predicates show an unavailable status; the projection limits
below apply.

After an accepted Save, fixed feedback shows the record was saved and reports
an update-link email only when the result includes that notification. A failed
update-link email remains a post-submission warning; it does not undo the Save
or offer a replay. Other email/text warnings use fixed copy. Unknown metadata
never becomes a recipient, link or raw response message. Rejected, uncertain or
retired responses cannot supply this success feedback. This does not enable a
Compute/Save and Continue workflow, send email or change normal Save options.

When a published editable, unmasked single-line text field enables address
autocomplete, typing reads suggestions after an 800 ms debounce. Choose
a suggestion to accept its description, then its formatted address if that
selection is still current. Accepted edits respect the published character
limit. Failed suggestion reads keep the native draft available for manual
entry and offer an explicit retry. Hiding an address field or suspending the
Form retires its pending address reads without clearing accepted values or
submitting a Save.

Unfinished composing text stays in the address input without a character cap
or suggestion request until composition ends. Arrow keys, Enter and Escape
remain available to the composition; ordinary keyboard selection resumes
after the final text commits. The synthetic DOM-event proof does not establish
OS IME integration.

Arrow keys show a contrasting highlight while input focus stays in place;
Enter accepts that highlighted suggestion without submitting the Form.
The existing Google-backed results display the official Google Maps logo
outside the selectable listbox, inside its bordered suggestions container.
The unchanged embedded PNG displays at 98 × 18 pixels on white with the
required clear space; closing suggestions hides their attribution too.
Custom Content Security Policies must allow `data:` in `img-src`. Keep
the attribution visible with these results and use a different presenter for
non-Google adapters. See [asset provenance and policies](../../THIRD_PARTY_NOTICES.md#google-maps-attribution-asset).

The example imports its draft store and load/save helpers from
`@miniextensions/sdk/forms` in the installed archive. `src/main.ts` owns visitor
revisions, requests, cancellation, and when to discard drafts.

When the published `promptUserBeforeSubmission` setting is true, **Save** on a
one-page Form or **Review answers** on the final manual page opens
**Review your answers** before the final submission. **Edit**, Escape and closing
the dialog preserve the native draft and perform no Save. **Confirm** submits
the captured full native values and dirty IDs once through the existing Save
runner. A validation response preserves your draft and displays the server's
errors; an unknown outcome keeps submission blocked until explicit inspection.
Review may open with an empty required answer: the server remains authoritative
for required, readonly, computed and conditional-field validation.

This review recipe supports one-page and manually paged Forms with scalar section
conditions, containing direct
single-line/multiline text, email, URL, phone, number, currency, percent, rating,
checkbox, barcode, single-select, multi-select and conservatively presented linked-record fields, including readonly answers. It presents
plain text in published field order, omits canonical empty/conditionally hidden
answers, and masks nonempty single-line passwords and password-masked physical
Number answers as `••••••••`. Either defined, non-false `obscurePassword` or
`maskPasswordOnLoginScreen` flag keeps Number answers masked, including unknown
flag values. Recovery reference rows omit those fields entirely, using the same
conservative exclusion as remembered create progress. This presentation policy
does not change native numeric Save values or dirty field IDs. A visually
hidden title retains its semantic accessible name. Numeric zero remains a
review answer; unchecked checkboxes, zero ratings and blank barcode text do not.
Manual root Form Review presents physical Duration answers using their configured
clock format, including zero. Blank Duration answers are omitted and Save keeps
the original numeric seconds.
URLs are displayed as text, with no link or embedded content.
Barcode answers keep the starter's existing readonly display; review adds no
barcode editor.

Review uses the installed canonical scalar section projection as a separate copy;
it never sends that projection as the Save record. Preparing review makes the
fields inert and retires pending address prediction/detail intents before
capture. Confirmation belongs to the current visitor/client/session, loaded
Form, configuration/context, draft handle and actual draft revision. An edit,
including edit-away-and-back, Reload, Discard, disconnect or owner transition
invalidates it. Returning to Edit permits fresh typing without repeating an old
address query. Compute/automatic submission, linked filters,
lookup/computed fields, rich text and other unsupported complex
renderers remain outside this recipe; unavailable review blocks submission
instead of presenting an incomplete preview.

Select Review maps exact native choice names through the complete installed
`getSelectFieldPolicy(schema).options`, never through current availability,
IDs or display labels. Known selected choices remain visible when currently
ineligible. Configured labels and duplicate-label disambiguation follow that
helper; unknown names retain their exact bytes plus ` (unavailable)` (additional
starter wording: canonical selected presentation returns the native name alone).
Multi-select answers preserve order and duplicate values, one plain-text line
per selection. Individual names are never trimmed; malformed nonempty values
block Review with a generic diagnostic. Review labels never become Save values.
Select condition drivers and rich edit-empty-hiding remain unsupported.

Linked Review preserves every native selected ID occurrence in order, including
duplicates. It never derives labels from IDs or option DOM text and makes no
request. One render-owned presentation scope accepts existing selected-record
hydration only for each field's original IDs and exact linked table; it accepts
option records only for the requested field after the adapter's existing owner,
search, generation and filter checks. The table-wide record cache is never a
label authority. Unfiltered initial selections without an accepted read remain
`Selected record — details unavailable` per occurrence.

A plain-text label requires complete field-specific detail policy, a unique
configured or physical primary included in those details, unambiguous returned
metadata and an explicitly supported plain scalar primary. Hidden, missing,
blank, rich (including configured attachment/button display), URL, object or
ambiguous presentation remains generic; secondary
fields are never used. Single-line password policy produces a fixed mask before
reading the value. Labels are detached presentation copies, never draft values.
This conservative fallback is narrower than canonical rich linked rendering.

Accepted presentation replacement advances an epoch. Confirm checks that epoch
and the captured detail/display configuration, in addition to the existing Form,
draft, session and owner fences. Configuration/owner replacement retires the
render scope, including A→B→A; a newly loaded Form must accept its own reads.
An observed in-place policy change permanently retires old labels until reload.
Canonical null, missing, blank and empty-array linked answers are omitted;
nonempty linked values must be dense arrays of nonblank IDs. Linked condition drivers, active linked filters and edit-mode
`hideFieldIfEmpty` remain unsupported. Save still submits the complete untouched
native snapshot and dirty IDs, including hidden and unrendered values.

Attachment Review uses `getFormAttachmentPolicy` on the original loaded Form
and complete native answer before any readonly presentation override. Canonical
null/missing/blank/empty-array answers are omitted first. Only visible policy rows
are shown, in native order with duplicates. `hideAttachmentName: false` explicitly
enables exact filenames. Omitted, null or other hiding settings produce
`Attachment`; only explicit filename display with a blank/missing filename
produces `Attachment — filename unavailable`. Hidden persisted add-only rows produce no
lines or counts. Nonempty writable add-only answers without the persisted baseline
refuse Review, following the opt-in helper's deliberately conservative policy.
Readonly answers do not acquire add-only restrictions by being reviewed. Existing
answers are not subjected to upload admission limits or producer-mode checks.

Review provides no attachment URLs, thumbnails, metadata, Open/Download actions,
navigation or uploads. Save retains all native values and metadata, including
hidden rows. This is a plain-text summary, not canonical rich-renderer parity.
The Form-specific attachment editor also uses the original loaded policy and
complete native answer. It shows only visible plain-text summaries, with filenames
only on explicit opt-in; unavailable or malformed presentation is generic. It
never serializes attachment JSON, URLs or metadata into the Form DOM. Portal's
shared field controls are unchanged. Recovery retains a generic attachment notice
per attempt, never attachment filenames or raw attachment field titles; scalar
recovery and password suppression retain their existing behavior.

The native file input is hidden visually and from accessibility presentation.
An explicit **Choose a file** button activates that same input; a generic status
reports selection without a filename. This does not claim OS chooser cancellation
or comprehensive accessibility acceptance from synthetic tests. Upload, Clear,
Review and Save remain explicit actions. Initial readonly/computed fields still
skip upload controls. Each explicit Upload now checks fresh mode, readonly/computed, MIME, size and
capacity policy against the authoritative complete native draft, including hidden
persisted rows. Admission requires both a null batch error and accepted file index 0. Hidden/blocked fields, an active request or Review, malformed native answers and
unavailable policy refuse before any request or uncertain journal attempt. Clear
and cancellation remain available independently of admission.

After upload, the exact active unknown/unacknowledged attempt, owner, session,
client, token, accepted load, parent, observed configuration epoch and native draft
handle/revision must still match. A second fresh policy/admission pass and returned
attachment/full-array validation precede one synchronous draft append. The attempt
is marked accepted before presentation refresh; a presentation error cannot replay
the completed upload. A newer File selection alone does not veto that append and
is never cleared by the earlier upload's generation-bound clearing.

If remote bytes return but cannot safely enter the draft, the outcome remains
unknown: no append, success claim, automatic retry or remote cleanup. Reopen and
inspect before deciding on another action. Policy checks cover metadata only, not
folders, byte content or readability. The backend remains authoritative. Observed
configuration/session transitions are epoch-fenced, including observed A→B→A;
unobserved in-place replacement/restoration is not detected.

Selected unsent files block Review until explicitly uploaded or cleared. A generic, nameless Clear
action appears only while selections are pending, outside conditionally hidden
field wrappers, and clears all current pending selections. Selection, explicit
clear and accepted programmatic clear advance a render-owned revision; an upload
response may clear only its captured File identity and selection generation.
Newer selections survive older accepted uploads. Cancelled, uncertain or stale
outcomes keep selections without replay. An uploaded native answer still requires
explicit Save; Review never describes it as an already saved record attachment.
Confirm additionally fences the persisted baseline and observed configuration
changes, including observed change-and-restoration. It does not detect an
unobserved in-place configuration A→B→A. Packed tests use synthetic validation
responses; they establish exact dispatch, not persistence or native-browser proof.

One-page field conditions use the installed Form visibility helpers with the
complete accepted native draft. Direct scalar drivers recompute presentation
after accepted edits, including readonly targets and configured frontend
section propagation. Hidden controls retain their native values and dirty IDs
for Save. Explicit edit-mode `hideFieldIfEmpty` supports the flat direct scalar
subset, including readonly targets: null/blank values, unchecked checkboxes,
rating zero and blank barcode text hide; ordinary numeric zero stays visible.
The flag is inactive in create mode. Unsupported predicates, computed/linked
drivers, richer empty-hiding targets and section contexts with active empty
hiding show an unavailable-field message and block Save until resolved.
See the [visibility contract](../../docs/forms.md#one-page-conditional-field-visibility)
for lookup defaults, preview and section boundaries. This is presentation;
the server still enforces its published rules.

Field visibility and configured choice availability both recompute after
accepted edits while retaining the native draft. Their record contracts
differ: field predicates use the complete unfiltered draft, while choice
predicates need a separate conditional-record projection. The starter uses
`createScalarFormRecordProjection` for absent, explicit `one-page` or `multi-page` mode
with direct scalar dependencies: every field predicate reads the complete
accepted draft, then condition-hidden IDs are removed only from an evaluation
copy. Hiding or revealing a driver recomputes choice availability while all
native values and dirty IDs remain available for Save. Canonical section
projection recognizes retained titles even when displayed headers are disabled;
screen visibility still honors the enable flag. Active linked filters and
referenced linked/lookup/computed drivers remain unsupported. Section plus
active edit empty hiding remains blocked. Pass the published order verbatim;
see the [projection recipe](../../docs/forms.md#one-page-conditional-field-visibility).
Frontend visibility results never replace the choice projection.

- Choose **Save** to submit. Server validation is shown next to the Form; a
  failed validation keeps your values. A successful standalone create disables
  repeated submission until you choose **Reload**.
- Unsaved values, selected links, created choices, and completed upload
  references survive Visitor A/B switching and returning from a child Form to
  its Portal. Drafts belong to the visitor, Form, record, and parent Portal
  field. **Discard draft** resets only that Form to its loaded values without
  saving. For eligible create progress, it first clears the matching stored
  token, including a previous page's slot while remembering is unchecked; a
  cleanup refusal keeps the current draft. It does not undo a completed upload
  or a created Airtable choice.
- Linked fields offer an authorized search and paginated selection. Selecting
  choices only edits the local draft; **Save** writes the relationship.
- Configured conditional linked filters expose **Load conditional filters**.
  This explicit action shares one token-only metadata read per loaded Form,
  resolves root/direct URL prefills from the server, including when filter
  controls are configured hidden. Search each visible filter by its
  current linked-table name and choose a returned record. Choices retain both
  native record IDs and exact primary-value strings, including duplicate labels.
  Changing an earlier choice clears downstream filter choices, linked options
  and paging; it preserves the raw linked-record draft. **Search choices** uses
  the copied filter map, and **Save** nests that map under the outer linked field.
- Attachment fields let you select and upload a file. Uploading creates a file
  at the authorized destination; **Save** attaches its returned value to the
  record. There is no upload or submission retry.
- Configured editable records expose **Delete this record** with confirmation.
- Existing Portal child records can load and add comments when the parent
  permits comments.

The custom renderer deliberately leaves advanced presentation to your app:
conditional field or choice presentation beyond the bounded contracts above,
multi-page navigation beyond the manual workflow above, signatures, calendar pickers, custom validation presentation, and
CAPTCHA widgets. The server still enforces those extension rules. To use a
CAPTCHA-enabled Form, integrate the configured widget and supply its token in
`captchaVal`; this example supplies `null`. It does not disable the Form's
configuration.

The conditional-filter integration supports unique configured field IDs with
current fields/names returned by the Form-authorized metadata read. Name
references, duplicate IDs, malformed rules, or missing metadata are explicitly
unavailable; it does not guess schema or emulate the native renderer's skipped
descriptors. This presentation limitation preserves each original
`disableAddingIfConditionalFilterIsEmpty` and
`disableRemovingIfConditionalFilterIsEmpty` rule independently: a missing,
null, or empty primary value blocks only the configured transition. With both
flags false, the existing authorized option read and local link changes remain
available. Server validation or sanitization still decides which relationships
can be saved, so a successful save alone does not prove a proposed link was
accepted. Read-only and computed fields keep their existing restrictions.

Connect forwards only browser URL `prefill_*` keys into the root/direct load,
preserving decoded strings and repeated keys as arrays. A filter prefill key
uses its current linked-table field name. Only a scalar string is supported,
and only the returned `prefillValue` resolves a selection. Repeated values are
reported as unsupported. Click **Load conditional filters** before reading
options or saving a hidden-prefill Form; the button remains visible in hidden
mode. Portal child cascades use captured configured child-context prefills
and accepted child static overrides, as described below. Raw root/browser URL
keys remain outside child authority. There is no automatic metadata retry, discovery paging cursor,
new schema read, or additional mutation permission.

Custom static and dynamic Form headers also belong to your app. Render them
from the published settings and record metadata when needed. This example uses
`extensionName`, falling back to “Custom Form”.

### Configured linked-child actions

A standalone direct-URL root Form offers **Create linked record** for an
eligible configured modal child. **Load selected records** explicitly hydrates
the current native selection; only the SDK's returned eligible IDs offer
**Edit linked record**. These actions are independent of finder visibility.
An eligible child Edit also remains available when the parent link is readonly
or full. Mounting the controls never reads or saves a record.

A Portal-opened Edit Form can also hydrate its own selected records and open
one configured Related Edit. Returning from that child restores the exact
Edit opener and retains the enclosing Form draft.

The child pane borrows the SDK owner's bindings and page owner. It retains
mounted inputs while typing and supports one-page and manual multipage child
Forms through **Child Back** and **Child Next**. Without configured Review,
**Save child** validates and submits the child once through the existing owner,
then reconciles the current parent native draft. Save the parent separately to
persist its linked selection. **Cancel child** closes only that intent. Child validation keeps
the current inputs; unknown and saved-but-not-reconciled outcomes remain
blocked with explicit inspection guidance, including after Cancel. Parent
Save, Discard, Delete and page navigation wait for the active child.

For supported [configured child Review](../../docs/forms.md#configured-linked-child-review),
**Review child** opens a plain-text dialog on the final visible page of a
one-page or manual multipage child. **Edit** or Escape returns to the current
child answers without Save; a fresh explicit Review opens the dialog again.
One deliberate **Confirm** validates all pages and delegates one Save through
the existing child owner, retaining its recovery and parent reconciliation path.
Saving the parent remains a separate action.

The SDK refuses nested Create, further child actions, computed-field Review,
automatic workflows, Compute, captcha and unsupported linked-filter settings.
Child linked fields use their existing native controls. Attachments use the
conservative readonly label
presentation; this pane adds no upload action. No child action automatically
saves the parent or retries an uncertain child Save.

## Portal workflow

Choose a configured linked table and view, then **Load records**. The actual
linked-table read both returns the visible records and establishes the
server's permitted actions for those records. The example does not manufacture
edit capabilities or bypass a custom view.

The example imports its collection and child-request helpers from
`@miniextensions/sdk/portals`. Each collection captures the selected table,
view and search criteria; changing them retires its reads and child plans.
The shipped [single-field sorting recipe](../../docs/portals.md#single-field-sorting-recipe)
is reused by this starter. **Apply sort** preserves owned filters/search and
retires records, paging and child actions until explicit **Load records**.
**Use configured order** sends `[]`; richer saved sorts require explicit
replacement. Eligible fields use accepted visible metadata/effective primary,
not hidden sort-only fields or guessed schemas. The single direct scalar/select filter
recipe below shares the same owned criteria lifecycle; richer filtering remains
outside this editor.
Only records in its accepted main list can open an edit child. Nested labels
and cached records do not grant that access.

Portal attachment cells and their readonly inline previews use the returned
detail's display configuration, which already combines child defaults followed
by published Portal detail overrides. Only `hideAttachmentName: false` opts into
filenames; absent, null or malformed policy stays generic. Child Form settings
still govern existing inline write eligibility, and never override that display
policy to reveal a filename. Returned hidden details are omitted, empty custom
titles are retained, and details without returned physical schema are skipped.
The null custom-detail map keeps the legacy projection; a non-null map without
the selected table key means no details.

These plain-text previews expose no attachment JSON, URLs, thumbnails, metadata
or Open/Download actions. Malformed answers receive a generic unavailable message.
Opening or submitting a preview makes no request and provides no **Save cell**;
use **Close** or the child Form for changes. Native arrays, duplicates, order and
metadata remain untouched. This is deliberately narrower than canonical rich
attachment rendering and does not classify persisted add-only rows or synthesize
a Form policy. Shared renderers and non-attachment inline edits are unchanged.

The table selector also accepts a valid lookup whose result is linked records.
It uses that result's target table while keeping the outer Portal field ID for
reads and configured existing-child edits. Lookup tables do not offer create or
parent unlink actions in this starter. Invalid or non-linked lookup results
are omitted; this does not convert a computed lookup into a writable link.

- **Search** loads page one. **Next page** appends the next opaque offset and
  merges the returned table data without duplicating rows. After a failed or
  cancelled page request, choose **Load records** before paging or opening a
  child. Returned filter/sort cleanup displays the exact proposed replacements.
  **Review criteria cleanup** asks for explicit acceptance, patches only returned
  properties, and awaits the next **Load records**. Sort and filter cleanup may
  require separate acceptance; cancellation and stale confirmations do nothing.
- **Open Form** loads the configured edit child for a returned record.
  **Create record** loads the configured create child and preserves the inverse
  link to the Portal user. Loading either Form makes no write.
- An acknowledged child **Delete** retires the cached Portal rows, paging cursor
  and child actions. Choose **Reload**, then **Load records**, to obtain the
  current parent and permitted records. The starter makes no automatic read or
  repeated Delete. Cancelling the confirmation preserves the current Form and
  Portal. A retained Back control from an older Form cannot navigate away from
  a replacement Form opened after Reload. The current Back control remains usable
  when the child has lost write authority. A lost or cancelled Delete response can
  still leave its outcome unknown;
  this acknowledged-success cleanup does not establish Delete replay protection.

Child filter-prefill snapshots belong to the dispatched plan and accepted Form
load. Create cascades use configured dynamic prefills plus static child overrides;
the parent prefill toggle suppresses only the dynamic source. Edit children use
an empty query. Parent browser/root queries and raw request-query keys never enter
child cascades or Save. Save sends dynamic-only values with the last duplicate
winning, preserving the modal parent context and full native draft; the backend
uses token-bound load provenance. Cascade duplicate arrays are a conservative
refusal, not canonical last-value parity. Static keys replace whole dynamic values.

Reopening, owner replacement, returning to the Portal, or successful Save/delete
retires those snapshots. Reads require explicit Load/Search; failed prefills permit
explicit Load retry, while user edits prevent old prefill replay. Malformed settings
show a diagnostic without pruning native data or denying otherwise-allowed edits.

- Editable Grid views expose **Edit cell** and an explicit **Save cell**. Linked
  cells use the Portal's authorized selector. After saving, the current Portal
  user's record is refreshed. Choose **Load records** before paging or opening
  a child again. If that refresh fails or returns no user record, the cell Save
  remains complete; choose **Reload** before taking another action. Reload never
  repeats that Save.
- Inline select cells use the same static policy control as Forms: configured
  choice IDs limit new selections, saved values remain native choice names,
  and numeric maxima permit removal from an existing over-limit value.
  Unchanged saves retain native selection order. The effective child Form
  field config takes precedence over detail config. There is no inline Add
  Choice action or conditional option-visibility evaluator. A cached draft
  survives A → B → A, but its expired owner cannot save; **Load records** fetches
  a fresh view before opening another editor. Cancelled, replaced and disposed
  editors cannot dispatch.
- The canonical Portal route blocks inline edits for nonempty conditional
  fields/options or active linked filters. This includes option entries that
  only customize a label, even with `enableConditionalOptions` disabled. The
  starter omits their inline action; use an eligible configured child Form for
  its select labels and draft workflow. Full conditional presentation remains
  application-owned.
- Configured unlink actions require confirmation. The example retires that
  parent token before dispatching unlink; use **Reload** before taking another
  action, including after failure or cancellation.
- Kanban views with a configured single-select category offer **Move category**.
  Category changes only occur after that button is selected.

This example presents table data with its declared visible detail fields. It
does not recreate the hosted Portal's Gallery, Calendar, Map, or Chart
presenters, conditional view presentation, advanced filter builder, or custom
menu. Those interfaces can call the same typed runtime APIs.

After a child Form Save, a refreshed parent record must match the loaded
Portal's parent ID before its fields are adopted. A mismatch preserves the
known child Save success, retires the cached Portal and requires explicit
**Reload**. Retained controls cannot revive that Portal or replay the Save;
there is no automatic refresh request. Matching parent fields remain an
authoritative replacement, including an empty object.

## Optional create progress in this tab

Drafts are memory-only by default. An anonymous root direct-URL create Form can
offer **Remember selected answers in this tab** when its published
`saveFormProgress` setting is true. The loaded Form must have a concrete table
and published version; edit records, parent/child contexts, authenticated
visitors, prepared recovery and unknown operations are excluded.

The option and every **Remember …** field checkbox start unchecked. Choose
only nonsensitive answers you want retained in this tab. The starter reads an
answer for storage only after current owner/schema/configuration checks and
explicit selection of a visible, unmasked, noncomputed, writable supported
scalar field. It supports single-line/multiline text, ordinary numeric families
and checkboxes. Files, linked records, selects, computed/read-only answers,
hidden/masked fields and unsupported values are excluded. Entered credentials,
verification codes and recovery references do not belong in progress storage;
an ordinary text field cannot automatically identify sensitive content.

Answers use per-tab `sessionStorage` in a nonsecret namespace bound to the
application/API origins, share, visitor's anonymous owner, extension, table and
published version. They are not encrypted: same-origin scripts can read them,
and duplicating a tab may copy them. This option is separate from remembering
an encrypted login credential below.

After a page refresh, reconnect to the same anonymous context and opt in again.
The app does not restore answers automatically. Select fields and choose
**Restore remembered answers**, or explicitly **Discard remembered answers**.
Restore requires a pristine accepted draft. If you have edited current answers,
they are retained; explicitly Reload to replace those inputs before restoring.
Restore filters the selected answers through current field eligibility, sends
them in the existing direct-URL load `context.localStorageRecord`, and accepts
a fresh server response only while the same owner and configuration remain
current. The returned server values and rules replace the draft; stored
answers are never merged over that response locally.

Writes and removal require working browser Web Locks; there is no unlocked
fallback. Concurrent progress is compared with both its draft and write IDs,
so an older owner cannot remove a newer stored incarnation. Missing/denied
storage or locks and conflicts show fixed feedback rather than claiming that
answers were remembered or discarded.

The Form's **Discard draft** inspects the matching slot left by a previous page
even while remembering is unchecked. **Clear this visitor's session** captures
matching SDK-owned progress slot identities for that visitor on the current
application origin; **Disconnect** does so for both visitors. This snapshot is
taken before namespace rotation or asynchronous lock waits. Exact draft/write-token
removal preserves a successor created after capture and unrelated visitor or
storage entries. Failed reads, malformed matching owned slots and cleanup
failures show fixed incomplete-cleanup feedback. They do not produce an
all-answers-cleared promise.

Before an admitted create **Save** is sent, progress is suspended, queued work
settles and the exact stored copy is removed. An existing slot is inspected
even when remembering is unchecked after a refresh. If it cannot be read or
cleared safely, Save is blocked. Confirmed server validation or a known
pre-dispatch refusal may resume remembering; an unknown dispatched Save does
not. Inspect the server outcome before another create. Progress never persists
the recovery journal or establishes that an unknown create failed.

See [optional create-Form progress](../../docs/forms.md#optional-create-form-progress)
for the helper's compare-and-set tokens, ownership and failure contract. This
is not edit-Form persistence, cross-tab synchronization or live persistence
verification.

## Authentication and visitor isolation

Password verification and login return credentials without changing the SDK's
session. This example's **Verify and use password**, **Log in and use session**,
and **Confirm and use session** actions explicitly apply successful credentials
to the active visitor, then load the authenticated screen without another click.
The SDK's session application remains read-free; this continuation belongs to
the app's successful user-submit handler. If the load fails, **Reload** retries
only that read using the applied session. It never repeats login, password
verification, code confirmation or sign-up.

Visitor A and Visitor B have separate clients and session maps. Switching
visitors cancels pending UI work; a response from a different visitor or older
session cannot populate the active visitor's screen or session. Returning to
a cached Portal keeps its inline draft, but requires **Load records** before
paging or opening another child Form. Sessions are memory-only by default. To opt in, check **Remember each visitor’s
login in this tab** before **Connect and load**. Only the server-encrypted login
or extension-password credential is stored in `sessionStorage`, isolated by
visitor, API origin, path context and share ID. Hosted miniExtensions cookies
cannot authenticate either visitor. Do not opt in on a shared tab: same-origin
scripts can access session storage, and a browser may copy it when duplicating a tab.

After refreshing the page, reenter the same connection settings and opt in again.
The app first loads the published authentication configuration, then validates the
remembered credential with a fresh read before showing the Form or Portal. A
revoked credential returns to login. A transport or storage failure shows
**Retry session restoration** and **Continue with login**; neither action is
automatic, and a failed check does not authenticate the visitor. Cancelled or
superseded checks cannot apply a late session. Failed remembering preserves a
successful memory login and displays the storage error.

**Clear this visitor’s session** forgets only that visitor’s remembered entries
for this connection and disables restoration for that visitor until you reconnect
and opt in again, even if storage removal fails. **Disconnect** forgets both visitors for this connection;
unrelated storage is preserved. If storage cannot be cleared, the app reports it
instead of promising that the remembered credential is gone. Reconnecting to a
different share does not erase the former share’s remembered entry; reconnect to
that share and clear its session to forget it. Authentication remembering never
persists Form answers, files, entered passwords, verification codes or
uncertain-write journals; the separate create-progress option above stores
only explicitly selected eligible scalar answers. Choosing
Reload still replaces drafts only after a successful read. Reconnecting with
remembering unchecked explicitly forgets the previously opted-in connection;
if storage cannot be cleared, reconnect is refused with an explanation.
Failed cleanup remains owned even after logout disables restoration or
Disconnect clears the in-memory connection. Later logout, unchecked reconnect
or Disconnect retries those scoped removals, including after connecting to a
different share. A removal failure is never reported as successful forgetting.

Restoration supports one authentication gate ending in a Form or Portal. A
password followed by another login screen requires explicit authentication;
this starter does not promise restoration of a multi-gate chain.

A successful **Reload** replaces that visitor's drafts with the freshly loaded
screen; a failed or cancelled reload retains them. Successful save or deletion
clears only the affected draft. Logout, authentication changes, reconnecting,
and disconnecting clear the corresponding visitor's drafts with its session.
The separate document-local recovery journal keeps unknown create attempts
nonreplayable across these app actions; clearing a draft/session is not evidence
that its dispatched create did not commit.

**Clear this visitor's session** and **Disconnect** also remove the document
journal's retained reference input for both visitor slots. Its uncertain-operation
guards remain, so anonymous reconnect cannot reveal those earlier labels,
values or attachment names or repeat an uncertain create. Same-person **Reload**
keeps the reference input available for inspection.

The example cancels pending requests when visitors or connections change.
Cancelling a network request cannot undo an already committed server write.
Inspect the records after cancellation or a network failure before submitting
again.

## Unknown create recovery

After a dispatched create loses its response, inspect current authorized
records and deliberately select one to load its configured edit Form. Do not
infer success from a title, QA marker or matching row. Missing, multiple or
unavailable records leave the original outcome unknown.

The original attempt stays nonreplayable. With an explicit acknowledgement that
it may already have committed, the user can start a separate blank draft with
a new operation ID. This does not prove exactly-once creation or automatically
repeat the old request. The journal is document-local; a page refresh does not
recover its history. See the
[integrated recovery flow](../../docs/browser-lifecycle.md#inspect-an-unknown-create)
before adapting it to a production application.

## Adapt it

- `src/main.ts` owns connection, visitors, authentication, Form drafts and
  saves, file uploads, and comments.
- `src/portalSort.ts` is the reusable typed DOM sorting recipe; it starts no requests.
- `src/portal.ts` binds collection criteria and renders helper snapshots and
  child requests. It also owns Grid edits, selectors, unlink, and Kanban
  category changes.
- `src/fields.ts` is the replaceable field renderer. Values and dirty lists use
  Airtable field IDs; login credentials use the configured field names.
- `src/linkedChildPanel.ts` hosts the SDK-owned configured child actions and
  borrows the child bindings and page owner.
- `src/recovery.ts` keeps safe document-local operation metadata separate from
  draft/session clearing. It does not store credentials or signed upload URLs.
- `dev.mjs` bundles the installed SDK and serves three local static assets.

Use the [runtime guide](../../docs/runtime.md) for full method contracts and
production application session ownership. Use normal published extension
configuration to change access; the existing server handlers retain visitor
permissions and all record, field and action checks.

### One direct scalar Portal filter

The starter reuses the shipped typed `src/portalFilter.ts` recipe alongside
`src/portalSort.ts`; both own one accepted criteria epoch and retire together.
See [the scalar/select filter boundary](../../docs/portals.md#one-direct-scalar-filter-recipe)
for exact configuration presence, projection, compiler and replacement rules.
Apply never reads automatically. Richer criteria remain untouched until explicit
replacement; cleanup still requires a current explicit confirmation. This slice
supports single- and multi-select conditions with exact choice IDs and plain
canonical names, plus scalar answers. It does not edit dates, relations, computed
fields or nested condition groups. Visible supported fields and configured
dropdown select fields form a union; hiding quick dropdowns does not change
condition eligibility. Unknown saved choices preserve the complete original AST
until explicit replacement or accepted cleanup. The native labeled select
controls have synthetic DOM coverage; no browser keyboard proof is claimed.

Prepared Review also admits bounded date and dateTime native strings. See the
[date grammar, format and timezone limits](../../docs/ui.md#prepared-form-review-in-the-browser-starter).
This does not change the date editor or add a localized picker. Date-only skipped
calendar-day normalization is refused; displayed client-zone dateTime answers
bind their captured timezone through Confirm. No formatter output replaces Save data.
