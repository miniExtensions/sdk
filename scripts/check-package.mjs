import { runAgeQualifiedConsumerInstall } from './age-qualified-consumer-install.mjs';
import { checkPortalShellReactMatrix } from './portal-shell-consumer-checks.mjs';
import { checkReadonlyPortalListReactMatrix } from './readonly-portal-list-consumer-checks.mjs';
import { checkPortalPagingControlsReactMatrix } from './portal-paging-controls-consumer-checks.mjs';
import { checkSavedProgressReactMatrix } from './saved-progress-package-checks.mjs';
import {
    checkCanonicalFormConsumer,
    canonicalFormTypedConsumer,
} from './canonical-form-consumer-checks.mjs';
import {
    checkNativePortalKernelConsumer,
    checkNativePortalKernelReactMatrix,
    nativePortalKernelTypedConsumer,
} from './native-portal-kernel-consumer-checks.mjs';
import { checkKanbanReactMatrix } from './kanban-consumer-checks.mjs';
import { checkPortalGalleryReactMatrix } from './portal-gallery-consumer-checks.mjs';
import { checkNativeFormPagesReactMatrix } from './native-form-pages-consumer-checks.mjs';
import { checkReadonlyPortalGridReactMatrix } from './readonly-portal-grid-consumer-checks.mjs';
import { checkPortalVisitorQueryReactMatrix } from './portal-visitor-sort-consumer-checks.mjs';
import { checkCompleteLinkedFinderReactMatrix } from './complete-linked-finder-consumer-checks.mjs';
import { checkControlledRatingReactMatrix } from './controlled-rating-consumer-checks.mjs';
import { checkFormCaptchaReactMatrix } from './form-captcha-consumer-checks.mjs';
import { checkPrintableFormReactMatrix } from './printable-form-consumer-checks.mjs';
import { checkAutomaticPrefillReactMatrix } from './automatic-prefill-consumer-checks.mjs';
import { checkAttachmentPreviewReactMatrix } from './attachment-preview-consumer-checks.mjs';
import { checkCSVExportReactMatrix } from './csv-export-consumer-checks.mjs';
import { checkPortalSummaryCardsReactMatrix } from './portal-summary-cards-consumer-checks.mjs';
import {
    checkOrdinaryValidationConsumer,
    ordinaryValidationTypedConsumer,
} from './ordinary-validation-consumer-checks.mjs';
import { checkSignatureReactMatrix } from './signature-consumer-checks.mjs';
import { checkCustomerChatMatrix } from './customer-chat-consumer-checks.mjs';
import { checkCalendarReactMatrix } from './calendar-consumer-checks.mjs';
import { checkCompleteDateReactMatrix } from './complete-date-consumer-checks.mjs';
import { checkRecordCommentsReactMatrix } from './complete-record-comments-consumer-checks.mjs';
import { assertDateVendor } from './date-vendor-checks.mjs';
import { assertPortalSidebarVendor } from './portal-sidebar-vendor-checks.mjs';
import { assertSourcePackageBuild } from './source-package-checks.mjs';
import { documentAssetPaths } from './document-preview-assets.mjs';
import { checkCompleteAddressReactMatrix } from './complete-address-consumer-checks.mjs';
import { checkFormTrackingReactMatrix } from './form-tracking-consumer-checks.mjs';
import { checkBrowserFormTrackingDisclosure } from './browser-form-tracking-disclosure-checks.mjs';
import { checkFormHeaderReactMatrix } from './form-header-consumer-checks.mjs';
import { checkFormRecordActionsReactMatrix } from './form-record-actions-consumer-checks.mjs';
import { checkFormGroupReactMatrix } from './form-group-consumer-checks.mjs';
import { checkControlledLookupReactMatrix } from './controlled-lookup-consumer-checks.mjs';
import { checkComputedReactMatrix } from './computed-consumer-checks.mjs';
import { checkFieldPresentationReactMatrix } from './field-presentation-consumer-checks.mjs';
import { checkFormCompletionReactMatrix } from './form-completion-consumer-checks.mjs';
import { assertPhoneVendor } from './phone-vendor-checks.mjs';
import {
    checkNativeFormProgressConsumer,
    nativeFormProgressTypedConsumer,
} from './native-form-progress-consumer-checks.mjs';
import {
    checkAttachmentUploadAdmissionConsumer,
    attachmentUploadAdmissionTypedConsumer,
} from './attachment-upload-admission-consumer-checks.mjs';
import {
    checkBorrowedNativeLinkedBatchConsumer,
    borrowedNativeLinkedBatchTypedConsumer,
} from './borrowed-native-linked-batch-consumer-checks.mjs';
import {
    checkFormProgressConsumer,
    formProgressTypedConsumer,
} from './form-progress-consumer-checks.mjs';
import { checkFormProgressRecipe } from './form-progress-recipe-checks.mjs';
import {
    checkBorrowedAttachmentControllerConsumer,
    borrowedAttachmentControllerTypedConsumer,
} from './borrowed-attachment-controller-consumer-checks.mjs';
import {
    checkBorrowedNativeLinkedReadConsumer,
    borrowedNativeLinkedReadTypedConsumer,
} from './borrowed-native-linked-read-consumer-checks.mjs';
import {
    checkBorrowedLinkedChildConsumer,
    borrowedLinkedChildTypedConsumer,
} from './borrowed-linked-child-consumer-checks.mjs';
import {
    checkBorrowedButtonActionConsumer,
    borrowedButtonActionTypedConsumer,
} from './borrowed-button-action-consumer-checks.mjs';
import {
    checkButtonDispatchGateConsumer,
    buttonDispatchGateTypedConsumer,
} from './button-dispatch-gate-consumer-checks.mjs';
import {
    checkChildNavigationConsumer,
    childNavigationTypedConsumer,
    checkPortalSidePanelNavigationConsumer,
    portalSidePanelNavigationTypedConsumer,
} from './child-navigation-consumer-checks.mjs';
import {
    checkFormulaCompatibilityConsumer,
    formulaCompatibilityTypedConsumer,
} from './formula-compatibility-consumer-checks.mjs';
import {
    checkAddressRequestsConsumer,
    addressRequestsTypedConsumer,
} from './address-requests-consumer-checks.mjs';
import {
    checkPortalSummaryRefreshConsumer,
    portalSummaryRefreshTypedConsumer,
} from './portal-summary-refresh-consumer-checks.mjs';
import {
    checkPortalInlineEditQueueConsumer,
    portalInlineEditQueueTypedConsumer,
} from './portal-inline-edit-queue-consumer-checks.mjs';
import {
    checkDropdownFilterConsumer,
    dropdownFilterTypedConsumer,
} from './dropdown-filter-consumer-checks.mjs';
import {
    checkAttachmentInputConsumer,
    attachmentInputTypedConsumer,
    attachmentMetadataTypedConsumer,
} from './attachment-input-consumer-checks.mjs';
import {
    checkNativeLinkedRecordRowsConsumer,
    nativeLinkedRecordRowsTypedConsumer,
} from './native-linked-record-row-consumer-checks.mjs';
import {
    checkOrderedAttachmentUploadConsumer,
    orderedAttachmentUploadTypedConsumer,
} from './ordered-attachment-upload-consumer-checks.mjs';
import {
    checkCollaboratorSelectionConsumer,
    collaboratorSelectionTypedConsumer,
} from './collaborator-selection-consumer-checks.mjs';
import {
    checkSelectPresentationConsumer,
    selectPresentationTypedConsumer,
} from './select-presentation-consumer-checks.mjs';
import {
    checkRadioInputConsumer,
    radioInputTypedConsumer,
} from './radio-input-consumer-checks.mjs';
import {
    checkDateInputCompatibilityConsumer,
    dateInputCompatibilityTypedConsumer,
} from './date-input-compatibility-consumer-checks.mjs';
import {
    checkFileSelectionConsumer,
    fileSelectionTypedConsumer,
} from './file-selection-consumer-checks.mjs';
import {
    checkRecoverableImageConsumer,
    recoverableImageTypedConsumer,
    recoverableImageJsxConsumer,
} from './recoverable-image-consumer-checks.mjs';
import { checkNativeEditorReactMatrix } from './native-rich-text-editor-consumer-checks.mjs';
import { checkCompleteRichTextReactMatrix } from './complete-rich-text-consumer-checks.mjs';
import { checkCompleteLocalizedNumericReactMatrix } from './complete-localized-numeric-consumer-checks.mjs';
import { checkCompleteReadOnlyPhoneReactMatrix } from './complete-readonly-phone-consumer-checks.mjs';
import { checkCompleteReadOnlyTextReactMatrix } from './complete-readonly-text-consumer-checks.mjs';
import { checkCompleteClearableInputReactMatrix } from './complete-clearable-input-consumer-checks.mjs';
import { checkSingleLineTextReactMatrix } from './single-line-text-consumer-checks.mjs';
import { checkCompleteMultilineReactMatrix } from './complete-multiline-consumer-checks.mjs';
import { checkHTMLDescriptionReactMatrix } from './html-description-consumer-checks.mjs';
import { checkCompletePhoneReactMatrix } from './complete-phone-consumer-checks.mjs';
import { checkThemeReactMatrix } from './theme-consumer-checks.mjs';
import { checkCompleteDurationReactMatrix } from './complete-duration-consumer-checks.mjs';
import { checkSearchGateReactMatrix } from './search-gate-consumer-checks.mjs';
import { checkCompleteCalendlyReactMatrix } from './complete-calendly-consumer-checks.mjs';
import { checkCompleteBarcodeReactMatrix } from './complete-barcode-consumer-checks.mjs';
import { checkCompleteVerificationReactMatrix } from './complete-verification-consumer-checks.mjs';
import { checkInstalledCompleteExtensionPassword } from './complete-extension-password-consumer-checks.mjs';
import { checkInstalledLoginExistingValuesPicker } from './login-existing-values-consumer-checks.mjs';
import { checkImageAnnotationReactMatrix } from './image-annotation-consumer-checks.mjs';
import { checkPortalMapReactMatrix } from './portal-map-consumer-checks.mjs';
import {
    checkRichTextSerializationConsumer,
    richTextSerializationTypedConsumer,
} from './rich-text-serialization-consumer-checks.mjs';
import {
    checkDurationInputConsumer,
    durationInputTypedConsumer,
    splitDurationMomentConsumer,
    splitDurationMomentInstall,
} from './duration-input-consumer-checks.mjs';
import {
    checkSelectChoiceProjectionConsumer,
    selectProjectionTypedConsumer,
} from './select-choice-projection-consumer-checks.mjs';
import {
    checkPersonBadgeConsumer,
    personBadgeTypedConsumer,
    personBadgeJsxConsumer,
} from './person-badge-consumer-checks.mjs';
import {
    checkCalendlyBookingConsumer,
    calendlyBookingTypedConsumer,
    calendlyBookingJsxConsumer,
} from './calendly-booking-consumer-checks.mjs';
import {
    checkRatingInputConsumer,
    ratingInputTypedConsumer,
    ratingInputJsxConsumer,
} from './rating-input-consumer-checks.mjs';
import {
    checkTextInputConsumer,
    textInputTypedConsumer,
    textInputJsxConsumer,
} from './text-input-consumer-checks.mjs';
import {
    checkBarcodeConsumer,
    barcodeReactTypedConsumer,
} from './barcode-consumer-checks.mjs';
import {
    checkSingleCollaboratorConsumer,
    singleCollaboratorReactTypedConsumer,
    singleCollaboratorNodeTypedConsumer,
    singleCollaboratorConsumerCheckCount,
} from './single-collaborator-consumer-checks.mjs';
import {
    checkMultipleCollaboratorsConsumer,
    multipleCollaboratorsReactTypedConsumer,
    multipleCollaboratorsNodeTypedConsumer,
    multipleCollaboratorsConsumerCheckCount,
} from './multiple-collaborators-consumer-checks.mjs';
import {
    checkRichTextConsumer,
    richTextReactTypedConsumer,
    richTextNodeTypedConsumer,
    richTextConsumerCheckCount,
} from './rich-text-consumer-checks.mjs';
import {
    checkAiTextConsumer,
    checkBrowserAiTextExample,
    aiTextReactTypedConsumer,
    aiTextNodeTypedConsumer,
    aiTextConsumerCheckCount,
} from './ai-text-consumer-checks.mjs';
import {
    checkMultipleAttachmentsConsumer,
    multipleAttachmentsReactTypedConsumer,
    multipleAttachmentsNodeTypedConsumer,
    multipleAttachmentsConsumerCheckCount,
} from './multiple-attachments-consumer-checks.mjs';
import {
    runReadonlyAttachmentsReactConsumerChecks,
    readonlyAttachmentsReactConsumerCheckCount,
    readonlyAttachmentsReactTypedConsumer,
    readonlyAttachmentsNodeTypedConsumer,
} from './readonly-attachments-react-consumer-checks.mjs';
import {
    checkLookupConsumer,
    checkBrowserPlainTextLookupExample,
    lookupReactTypedConsumer,
} from './lookup-consumer-checks.mjs';
import {
    checkRollupConsumer,
    checkRollupReactMatrix,
    rollupReactTypedConsumer,
} from './rollup-consumer-checks.mjs';
import {
    checkFormulaConsumer,
    checkControlledFormulaReactMatrix,
    formulaReactTypedConsumer,
} from './formula-consumer-checks.mjs';
import {
    checkLinkedRecordsRendererConsumer,
    linkedRecordsReactTypedConsumer,
} from './linked-records-renderer-consumer-checks.mjs';
import { checkCheckboxReactMatrix } from './checkbox-consumer-checks.mjs';
import {
    checkMultipleSelectConsumer,
    multipleSelectReactTypedConsumer,
} from './multiple-select-consumer-checks.mjs';
import {
    checkCreatedTimeConsumer,
    createdTimeReactTypedConsumer,
} from './created-time-consumer-checks.mjs';
import { checkCreatedTimeReactMatrix } from './created-time-controlled-consumer-checks.mjs';
import { checkTextConsumer } from './text-consumer-checks.mjs';
import {
    checkReactSingleSelectConsumer,
    reactSingleSelectTypedConsumer,
    reactSingleSelectCommonJsTypedConsumer,
} from './react-single-select-consumer-checks.mjs';
import {
    checkLastModifiedTimeConsumer,
    lastModifiedTimeReactTypedConsumer,
} from './last-modified-time-consumer-checks.mjs';
import {
    checkLastModifiedByConsumer,
    lastModifiedByReactTypedConsumer,
} from './last-modified-by-consumer-checks.mjs';
import {
    checkCreatedByConsumer,
    createdByReactTypedConsumer,
} from './created-by-consumer-checks.mjs';
import {
    checkExternalSyncSourceConsumer,
    externalSyncSourceReactTypedConsumer,
} from './external-sync-source-consumer-checks.mjs';
import {
    checkMultilineTextConsumer,
    multilineTextReactTypedConsumer,
} from './multiline-text-consumer-checks.mjs';
import {
    checkPhoneNumberConsumer,
    phoneNumberReactTypedConsumer,
} from './phone-number-consumer-checks.mjs';
import {
    checkUrlConsumer,
    urlReactTypedConsumer,
} from './url-consumer-checks.mjs';
import {
    checkEmailConsumer,
    emailReactTypedConsumer,
} from './email-consumer-checks.mjs';
import { checkNumberConsumer } from './number-consumer-checks.mjs';
import {
    checkCountReactMatrix,
    countReactTypedConsumer,
} from './count-consumer-checks.mjs';
import {
    checkAutoNumberConsumer,
    autoNumberReactTypedConsumer,
} from './autonumber-consumer-checks.mjs';
import {
    checkRatingConsumer,
    ratingReactTypedConsumer,
} from './rating-consumer-checks.mjs';
import {
    checkPercentConsumer,
    percentReactTypedConsumer,
} from './percent-consumer-checks.mjs';
import {
    checkDateRendererConsumer,
    dateRendererReactTypedConsumer,
} from './date-renderer-consumer-checks.mjs';
import {
    checkDateTimeRendererConsumer,
    dateTimeRendererReactTypedConsumer,
} from './datetime-renderer-consumer-checks.mjs';
import {
    checkDurationRendererConsumer,
    durationRendererReactTypedConsumer,
} from './duration-renderer-consumer-checks.mjs';
import {
    checkCurrencyRendererConsumer,
    currencyRendererReactTypedConsumer,
} from './currency-renderer-consumer-checks.mjs';
import {
    checkPortalButtonCompositionConsumer,
    portalButtonCompositionTypedConsumer,
    portalButtonCompositionReactTypedConsumer,
} from './portal-button-composition-consumer-checks.mjs';
import {
    checkLinkedRecordsConsumer,
    linkedRecordsTypedConsumer,
} from './linked-records-consumer-checks.mjs';
import { checkLinkedRendererConsumer } from './linked-renderer-consumer-checks.mjs';
import {
    checkLinkedChildConsumer,
    linkedChildTypedConsumer,
} from './linked-child-consumer-checks.mjs';
import {
    checkLinkedChildEditConsumer,
    linkedChildEditTypedConsumer,
    linkedChildReactEditTypedConsumer,
} from './linked-child-edit-consumer-checks.mjs';
import {
    checkLinkedChildEditFreshnessConsumer,
    linkedChildEditFreshnessConsumerCheckCount,
} from './linked-child-edit-freshness-consumer-checks.mjs';
import { checkPortalLinkedPillConsumer } from './portal-linked-pill-consumer-checks.mjs';
import { checkCollaboratorValidationConsumer } from './collaborator-validation-consumer-checks.mjs';
import { checkConditionalPageValidationConsumer } from './conditional-page-validation-consumer-checks.mjs';
import { checkLeadingPageVisibilityConsumer } from './leading-page-visibility-consumer-checks.mjs';
import { checkSectionEmptyVisibilityConsumer } from './section-empty-visibility-consumer-checks.mjs';
import {
    checkCrossPageChoiceConsumer,
    crossPageChoiceTypedConsumer,
} from './cross-page-choice-consumer-checks.mjs';
import {
    checkSelectAvailabilityBridgeConsumer,
    selectAvailabilityBridgeTypedConsumer,
} from './select-availability-bridge-consumer-checks.mjs';
import { checkSelectAvailabilityBridgeRecipe } from './select-availability-bridge-recipe-checks.mjs';
import { checkSelectOptionDriverConsumer } from './select-option-driver-consumer-checks.mjs';
import { checkSingleSelectFormDriverConsumer } from './single-select-form-driver-consumer-checks.mjs';
import { checkSingleSelectFormDriverRecipe } from './single-select-form-driver-recipe-checks.mjs';
import { checkMultipleSelectFormDriverConsumer } from './multi-select-form-driver-consumer-checks.mjs';
import { checkMultipleSelectFormDriverRecipe } from './multi-select-form-driver-recipe-checks.mjs';
import { checkSelectedRecordPolicyConsumer } from './selected-record-policy-checks.mjs';
import {
    checkButtonReactMatrix,
    buttonTypedConsumer,
    buttonReactTypedConsumer,
} from './button-consumer-checks.mjs';
import { rendererTypeConsumer } from './renderer-type-consumer.mjs';
import {
    checkRendererConsumer,
    rendererTypedConsumer,
    rendererReactTypedConsumer,
} from './renderer-consumer-checks.mjs';
import {
    checkFormPageConsumer,
    formPageTypedConsumer,
} from './form-page-consumer-checks.mjs';
import { checkFormRequiredOpenConsumer } from './form-required-open-consumer-checks.mjs';
import {
    checkFormCompositionConsumer,
    formCompositionTypedConsumer,
} from './form-composition-consumer-checks.mjs';
import {
    checkPortalCompositionConsumer,
    portalCompositionTypedConsumer,
} from './portal-composition-consumer-checks.mjs';
import { checkPortalEditorConsumer } from './portal-editor-consumer-checks.mjs';
import { checkDateBindingConsumer } from './date-binding-consumer-checks.mjs';
import { checkDateRangeConsumer } from './date-range-consumer-checks.mjs';
import { checkFormDispositionConsumer } from './form-disposition-consumer-checks.mjs';
import { checkFormSaveIdentityConsumer } from './form-save-identity-consumer-checks.mjs';
import {
    checkLinkedProjectionConsumer,
    linkedProjectionTypedConsumer,
} from './linked-projection-consumer-checks.mjs';
import {
    checkFormSaveCoordinatorConsumer,
    formSaveCoordinatorTypedConsumer,
} from './form-save-coordinator-consumer-checks.mjs';
import { checkPortalOwnerConsumer } from './portal-owner-consumer-checks.mjs';
import {
    checkPortalViewAvailabilityConsumer,
    portalViewAvailabilityTypedConsumer,
} from './portal-view-availability-consumer-checks.mjs';
import {
    checkPortalReadFailureConsumer,
    checkPortalReadFailureRecipeConsumer,
    portalReadFailureTypedConsumer,
} from './portal-read-failure-consumer-checks.mjs';
import { checkSelectChoiceConsumer } from './select-choice-consumer-checks.mjs';
import { checkExistingAttachmentConsumer } from './existing-attachment-consumer-checks.mjs';
import { checkScalarBindingConsumer } from './scalar-binding-consumer-checks.mjs';
import {
    checkDurationBindingConsumer,
    durationTypedConsumer,
    durationReactTypedConsumer,
} from './duration-binding-consumer-checks.mjs';
import { checkReactBindingConsumer } from './react-binding-consumer-checks.mjs';
import { checkFieldBindingRecipe } from './field-binding-recipe-checks.mjs';
import { checkSelectConditions } from './select-condition-checks.mjs';
import { checkBrowserChildQueryExample } from './browser-child-query-example-checks.mjs';
import assert from 'node:assert/strict';
import { checkCompletePortalChartReactMatrix } from './complete-portal-chart-consumer-checks.mjs';
import { checkCompleteCollaboratorReactMatrix } from './complete-collaborator-consumer-checks.mjs';
import { assertAttachmentSliderDialogBundle } from './collaborator-picker-vendor-checks.mjs';
import { execPackageFileSync } from './package-manager-launch.mjs';
import {
    cpSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    readdirSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { build, stop } from 'esbuild';
import {
    assertBrowserInputs,
    assertBrowserRichTextAssets,
    assertInstalledArchive,
    assertPackedDocLinks,
} from './package-checks.mjs';
import { checkUiRecipes } from './ui-recipe-checks.mjs';
import { checkSelectAvailabilityRecipe } from './select-availability-recipe-checks.mjs';
import {
    checkAddressAutocompleteRecipe,
    checkAddressCompositionRecipe,
    checkBrowserAddressExample,
    checkBrowserAddressCompositionExample,
} from './address-autocomplete-recipe-checks.mjs';
import { checkFormRecipe } from './form-recipe-checks.mjs';
import { checkBorrowedNativeFormRecipe } from './borrowed-native-form-recipe-checks.mjs';
import { checkFormAttachmentRecipe } from './form-attachment-recipe-checks.mjs';
import { checkFormLinkedFilterRecipe } from './form-linked-filter-recipe-checks.mjs';
import { checkPortalRecipe } from './portal-recipe-checks.mjs';
import { checkPortalChildSaveRecipe } from './portal-child-save-recipe-checks.mjs';
import { checkAuthRecipe } from './auth-recipe-checks.mjs';
import { checkSessionRestoration } from './session-restoration-checks.mjs';
import { checkAdditionalRuntimeOperations } from './additional-runtime-recipe-checks.mjs';
import { checkFormConditions } from './form-conditions-checks.mjs';
import { checkScalarVisibilityRecipe } from './scalar-visibility-recipe-checks.mjs';
import {
    checkFormVisibilityRecipe,
    checkBrowserVisibilityExample,
    checkEditHideEmptyRecipe,
    checkBrowserEditHideEmptyExample,
} from './form-visibility-recipe-checks.mjs';
import { checkBrowserPortalExample } from './browser-portal-example-checks.mjs';
import { checkBrowserGridRichTextExample } from './browser-grid-rich-text-example-checks.mjs';
import { checkBrowserPortalChildTitleExample } from './browser-portal-child-title-example-checks.mjs';
import { checkBrowserSelectExample } from './browser-select-example-checks.mjs';
import { checkSectionProjectionRecipe } from './section-projection-recipe-checks.mjs';
import { checkFormPageReviewRecipe } from './form-page-review-recipe-checks.mjs';
import { checkFormReviewRecipe } from './form-review-recipe-checks.mjs';
import { runPackedTailChecks } from './packed-tail-checks.mjs';
import { checkLinkedReviewRecipe } from './linked-review-recipe-checks.mjs';
import { checkBrowserCombinedEmptyReviewExample } from './browser-review-example-checks.mjs';
import { checkBrowserLinkedFilterExample } from './browser-linked-filter-example-checks.mjs';
import { createHash } from 'node:crypto';
import { buildPrivacyBrowserProof } from './build-privacy-browser-proof.mjs';
import { assertGeneratedPortalPrivacyFixture } from './privacy-portal-fixture-checks.mjs';
import { retainCheckedPackage } from './retain-checked-package.mjs';
import { assertPublicDistribution } from './distribution-checks.mjs';
import { assertModuleFormatReceipt } from './module-format-checks.mjs';
import { enforceNpmReleaseAge } from './npm-release-age.mjs';

const require = createRequire(import.meta.url);
// Also inherited by the nested npm consumer checks. pnpm matrices retain their
// own independently verified 2880-minute policy.
console.log('Fresh npm consumers: release cutoff', enforceNpmReleaseAge());
const temporaryDirectory = realpathSync(
    mkdtempSync(join(tmpdir(), 'miniextensions-sdk-'))
);
// A sibling temp root has no generic consumer node_modules in its ancestry.
const browserKitDirectory = realpathSync(
    mkdtempSync(join(tmpdir(), 'miniextensions-browser-'))
);
const browserDirectory = join(browserKitDirectory, 'examples/browser');
const uiDirectory = realpathSync(
    mkdtempSync(join(tmpdir(), 'miniextensions-ui-'))
);
const packageMetadata = JSON.parse(readFileSync('package.json', 'utf8'));
let packageConsumerCleanupSafe = true;
let browserPortalChecks = 0;
let browserPortalSortChecks = 0;
let browserPortalFilterChecks = 0;
let browserSelectChecks = 0;
let browserLinkedFilterChecks = 0;
let browserChildQueryChecks = 0;
let browserVisibilityChecks = 0;
let browserEditHideEmptyChecks = 0;
let browserAddressChecks = 0;
let browserAddressCompositionChecks = 0;
let formReviewRecipeChecks = 0;
let formPageReviewRecipeChecks = 0;
let linkedReviewRecipeChecks = 0;
let attachmentReviewChecks = 0;
let browserAttachmentReviewChecks = 0;
let sectionProjectionChecks = 0;
let browserReviewChecks = 0;
let browserCombinedReviewChecks = 0;
const browserStarterFiles = [
    'README.md',
    'package.json',
    'package-lock.json',
    'tsconfig.json',
    'index.html',
    'styles.css',
    'build.mjs',
    'dev.mjs',
    'src/main.ts',
    'src/formDescription.ts',
    'src/progress.ts',
    'src/privacy.ts',
    'src/linkedChildPanel.ts',
    'src/fields.ts',
    'src/boundRichText.ts',
    'src/richTextEditor.ts',
    'src/dateLocales.ts',
    'src/ratingPresentation.ts',
    'src/customFieldRenderer.ts',
    'src/portal.ts',
    'src/portalChildTitle.ts',
    'src/loginExistingValues.ts',
    'src/portalDuplicate.ts',
    'src/confirmation.ts',
    'src/loginSignupCopy.ts',
    'src/review.ts',
    'src/linkedReview.ts',
    'src/linkedPickerPresentation.ts',
    'src/pendingFiles.ts',
    'src/attachmentPresentation.ts',
    'src/attachmentUpload.ts',
    'src/dom.ts',
    'src/drafts.ts',
    'src/recovery.ts',
    'src/linkedFilters.ts',
    'src/choiceAvailability.ts',
    'src/childQueries.ts',
    'src/portalSort.ts',
    'src/portalFilter.ts',
    'src/rememberedSession.ts',
].map((path) => `examples/browser/${path}`);

const completionStarterFiles = [
    'README.md',
    'main.ts',
    'index.html',
    'styles.css',
    'dev.mjs',
    'build.mjs',
    'tsconfig.json',
].map((path) => `examples/react-form-completion/${path}`);

const headerStarterFiles = completionStarterFiles.map((path) =>
    path.replace('react-form-completion/', 'react-form-header/')
);

const printableStarterFiles = [
    'README.md',
    'main.ts',
    'index.html',
    'dev.mjs',
    'build.mjs',
    'tsconfig.json',
].map((path) => `examples/react-printable-form/${path}`);

const linkedFinderStarterFiles = [
    'README.md',
    'main.ts',
    'consumer.cts',
    'index.html',
    'dev.mjs',
    'tsconfig.json',
].map((path) => `examples/react-complete-linked-finder/${path}`);

const summaryCardsStarterFiles = linkedFinderStarterFiles.map((path) =>
    path.replace('react-complete-linked-finder/', 'react-portal-summary-cards/')
);

const linkedChildCreateExampleFiles = ['README.md', 'main.ts'].map(
    (path) => `examples/react-linked-child-create/${path}`
);

function run(command, args, cwd = temporaryDirectory) {
    return execPackageFileSync(command, args, {
        cwd,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        env: {
            ...process.env,
            npm_config_cache: join(temporaryDirectory, 'npm-cache'),
        },
        timeout: 120000,
    });
}

try {
    // check:package also works alone; never pack leftover build output.
    run(process.execPath, ['scripts/build.mjs'], process.cwd());
    // Run One's cold-entry assertion on this fresh build, never leftover dist.
    for (const format of ['esm', 'cjs']) {
        const entry = new URL(
            `../dist/${format}/react/index.js`,
            import.meta.url
        ).href;
        run(
            process.execPath,
            [
                '--input-type=module',
                '-e',
                `
            import assert from 'node:assert/strict';
            import { createRequire } from 'node:module';
            import { fileURLToPath } from 'node:url';
            const require = createRequire(import.meta.url);
            assert.equal(typeof document, 'undefined');
            ${format === 'esm' ? `await import(${JSON.stringify(entry)});` : `require(fileURLToPath(${JSON.stringify(entry)}));`}
            const loaded = Object.keys(require.cache).filter(path => /[\\/]react-dom[\\/]/.test(path));
            assert.deepEqual(loaded, [], 'General React import initialized a DOM-dependent runtime');
            assert.equal(typeof document, 'undefined');
        `,
            ],
            process.cwd()
        );
    }
    console.log(
        'Fresh general React entries preserve consumer DOM bootstrap in ESM and CJS'
    );
    const sourcePackage = assertSourcePackageBuild(process.cwd());
    console.log(
        `SDK source preparation matches checkout: ${sourcePackage.declarations} declarations in ${sourcePackage.formats} formats`
    );
    const packed = JSON.parse(
        run(
            'npm',
            [
                'pack',
                '--json',
                '--ignore-scripts',
                '--pack-destination',
                temporaryDirectory,
            ],
            process.cwd()
        )
    )[0];
    const documentFiles = new Set(documentAssetPaths(process.cwd()));
    for (const { path } of packed.files) {
        assert(
            path === 'package.json' ||
                path === 'README.md' ||
                path === 'LICENSE' ||
                path === 'THIRD_PARTY_NOTICES.md' ||
                path === 'docs/formulas.md' ||
                path === 'docs/runtime.md' ||
                path === 'docs/ui.md' ||
                path === 'docs/forms.md' ||
                path === 'docs/canonical-form-frame.md' ||
                path === 'docs/saved-progress.md' ||
                path === 'docs/portal-shell.md' ||
                path === 'docs/field-bindings.md' ||
                path === 'docs/count.md' ||
                path === 'docs/formula.md' ||
                path === 'docs/rating.md' ||
                path === 'docs/form-captcha.md' ||
                path === 'docs/automatic-prefill.md' ||
                path === 'docs/printable-form.md' ||
                path === 'docs/portals.md' ||
                path === 'docs/readonly-portal-list.md' ||
                path === 'docs/native-portal-kernel.md' ||
                path === 'docs/native-portal-differential.md' ||
                path === 'docs/auth.md' ||
                path === 'docs/browser-lifecycle.md' ||
                path === 'docs/testing.md' ||
                path === 'docs/calendar.md' ||
                path === 'docs/portal-map.md' ||
                path === 'docs/complete-linked-finder.md' ||
                path === 'docs/complete-rich-text.md' ||
                path === 'docs/complete-record-comments.md' ||
                path === 'docs/signature.md' ||
                path === 'docs/single-line-text.md' ||
                path === 'docs/csv-export.md' ||
                path === 'docs/kanban.md' ||
                path === 'docs/portal-gallery.md' ||
                path === 'docs/native-form-pages.md' ||
                path === 'docs/readonly-portal-grid.md' ||
                path === 'docs/customer-chat.md' ||
                path === 'docs/image-annotation-markerjs2-license.txt' ||
                path === 'examples/react-image-annotation/README.md' ||
                path === 'examples/react-image-annotation/main.ts' ||
                path === 'docs/complete-collaborators.md' ||
                path === 'docs/controlled-select.md' ||
                path === 'docs/form-completion.md' ||
                path === 'docs/form-header.md' ||
                path === 'docs/form-submit.md' ||
                path === 'docs/field-presentation.md' ||
                path === 'docs/form-groups.md' ||
                path === 'docs/lookup.md' ||
                path === 'docs/computed-fields.md' ||
                headerStarterFiles.includes(path) ||
                linkedFinderStarterFiles.includes(path) ||
                linkedChildCreateExampleFiles.includes(path) ||
                summaryCardsStarterFiles.includes(path) ||
                completionStarterFiles.includes(path) ||
                printableStarterFiles.includes(path) ||
                browserStarterFiles.includes(path) ||
                documentFiles.has(path) ||
                path.startsWith('dist/esm/') ||
                path.startsWith('dist/cjs/') ||
                path.startsWith('dist/vendor/rich-markdown-editor/') ||
                path.startsWith('dist/vendor/phone-number-input/') ||
                [
                    'dist/vendor/date-time/index.cjs',
                    'dist/vendor/portal-sidebar/index.js',
                    'dist/vendor/portal-sidebar/index.d.ts',
                    'dist/vendor/portal-sidebar/resizer.d.ts',
                    'dist/vendor/portal-sidebar/package.json',
                    'dist/vendor/portal-sidebar/upstream.package.json',
                    'dist/vendor/portal-sidebar/LICENSE',
                    'dist/vendor/portal-sidebar/UPSTREAM.json',
                    'dist/vendor/date-time/index.d.cts',
                    'dist/vendor/date-time/LICENSE.txt',
                    'dist/vendor/date-time/ONCLICKOUTSIDE-LICENSE.txt',
                    'dist/vendor/date-time/UPSTREAM.json',
                    'dist/vendor/date-time/upstream.cjs',
                    'dist/vendor/date-time/upstream.css',
                    'dist/vendor/date-time/upstream.package.json',
                    'dist/vendor/headlessui-address/combobox.js',
                    'dist/vendor/headlessui-address/package.json',
                    'dist/vendor/headlessui-address/provenance.json',
                    'dist/vendor/headlessui-address/react-peer.js',
                    'dist/vendor/headlessui-address/sdk-runtime.d.ts',
                    'dist/vendor/headlessui-address/sdk-runtime.js',
                ].includes(path),
            `Unexpected packed file: ${path}`
        );
    }
    for (const path of [
        ...documentFiles,
        ...['esm', 'cjs'].flatMap((format) => [
            ...['PortalMap', 'PortalMapCard'].flatMap((name) => [
                `dist/${format}/react/${name}.js`,
                `dist/${format}/react/${name}.d.ts`,
            ]),
            `dist/${format}/react/portal-map.css`,
            `dist/${format}/react/map/GoogleMapsRuntime.js`,
            `dist/${format}/react/map/GoogleMapsRuntime.d.ts`,
            `dist/${format}/react/map/types.d.ts`,
            `dist/${format}/react/map/portal-map-vendor.json`,
            `dist/${format}/react/map/portal-map-upstream.json`,
            `dist/${format}/react/map/portal-map.LICENSES.txt`,
            ...['providerCoordinator', 'coordinates'].flatMap((name) => [
                `dist/${format}/portals/map/${name}.js`,
                `dist/${format}/portals/map/${name}.d.ts`,
            ]),
        ]),
        ...[
            'index.js',
            'index.d.ts',
            'resizer.d.ts',
            'package.json',
            'upstream.package.json',
            'LICENSE',
            'UPSTREAM.json',
        ].map((file) => `dist/vendor/portal-sidebar/${file}`),
        'docs/canonical-form-frame.md',
        'dist/esm/forms/canonicalFrame.js',
        'dist/esm/forms/canonicalFrame.d.ts',
        'dist/cjs/forms/canonicalFrame.js',
        'dist/cjs/forms/canonicalFrame.d.ts',
        'docs/browser-lifecycle.md',
        'docs/testing.md',
        'docs/calendar.md',
        'docs/portal-map.md',
        'docs/complete-linked-finder.md',
        ...linkedFinderStarterFiles,
        ...linkedChildCreateExampleFiles,
        'docs/count.md',
        'docs/formula.md',
        'docs/complete-record-comments.md',
        'docs/signature.md',
        'docs/single-line-text.md',
        'dist/esm/react/SingleLineTextField.js',
        'dist/esm/react/SingleLineTextField.d.ts',
        'dist/cjs/react/SingleLineTextField.js',
        'dist/cjs/react/SingleLineTextField.d.ts',
        'dist/esm/react/single-line-text.css',
        'dist/cjs/react/single-line-text.css',
        'dist/esm/react/url-field.css',
        'dist/cjs/react/url-field.css',
        'docs/customer-chat.md',
        'docs/image-annotation-markerjs2-license.txt',
        'examples/react-image-annotation/README.md',
        'examples/react-image-annotation/main.ts',
        'dist/esm/react/complete-date.css',
        'dist/cjs/react/complete-date.css',
        'dist/esm/react/calendar.css',
        'dist/cjs/react/calendar.css',
        'dist/esm/react/calendar-complete.css',
        'dist/cjs/react/calendar-complete.css',
        'dist/esm/react/CalendarRuntime.js',
        'dist/cjs/react/CalendarRuntime.js',
        'dist/esm/react/calendar/index.js',
        'dist/cjs/react/calendar/index.js',
        'dist/esm/react/calendar-vendor.json',
        'dist/cjs/react/calendar-vendor.json',
        'dist/esm/react/calendar.LICENSES.txt',
        'dist/cjs/react/calendar.LICENSES.txt',
        'dist/esm/react/date/index.js',
        'dist/cjs/react/date/index.js',
        'dist/esm/react/theme.css',
        'dist/cjs/react/theme.css',
        'dist/esm/react/button.css',
        'dist/cjs/react/button.css',
        'dist/esm/react/checkbox.css',
        'dist/cjs/react/checkbox.css',
        'dist/esm/react/single-select.css',
        'dist/cjs/react/single-select.css',
        'dist/esm/react/controlled-select.css',
        'dist/cjs/react/controlled-select.css',
        'dist/esm/react/lookup.css',
        'dist/cjs/react/lookup.css',
        'dist/esm/react/computed.css',
        'dist/cjs/react/computed.css',
        'docs/lookup.md',
        'docs/computed-fields.md',
        'docs/controlled-select.md',
        'dist/esm/react/rich-text.css',
        'dist/cjs/react/rich-text.css',
        'dist/esm/react/text.css',
        'dist/cjs/react/text.css',
        'dist/esm/react/number.css',
        'dist/cjs/react/number.css',
        'dist/esm/react/rating.css',
        'dist/cjs/react/rating.css',
        'docs/rating.md',
        'docs/form-captcha.md',
        'docs/automatic-prefill.md',
        ...['esm', 'cjs'].flatMap((format) => [
            `dist/${format}/forms/automaticPrefill.js`,
            `dist/${format}/forms/automaticPrefill.d.ts`,
            `dist/${format}/forms/automaticPrefillCoordinator.js`,
            `dist/${format}/forms/automaticPrefillCoordinator.d.ts`,
            `dist/${format}/react/AutomaticPrefillStatus.js`,
            `dist/${format}/react/AutomaticPrefillStatus.d.ts`,
            `dist/${format}/react/automatic-prefill.css`,
        ]),
        'docs/printable-form.md',
        ...printableStarterFiles,
        ...['esm', 'cjs'].flatMap((format) => [
            ...[
                'ReadonlyPrintDocumentView',
                'PrintableForm',
                'PrintableFormJobControls',
                'printableFormEngine',
            ].flatMap((name) => [
                `dist/${format}/react/${name}.js`,
                `dist/${format}/react/${name}.d.ts`,
            ]),
            ...[
                'readonlyPrintDocument',
                'printableForm',
                'printableDOM',
            ].flatMap((name) => [
                `dist/${format}/ui/${name}.js`,
                `dist/${format}/ui/${name}.d.ts`,
            ]),
            `dist/${format}/react/printable-form.css`,
        ]),
        'dist/esm/react/form-captcha.css',
        'dist/cjs/react/form-captcha.css',
        'dist/esm/react/FormCaptcha.js',
        'dist/cjs/react/FormCaptcha.js',
        'dist/esm/ui/recaptchaV2Provider.js',
        'dist/cjs/ui/recaptchaV2Provider.js',
        'dist/esm/react/localized-numeric.css',
        'dist/cjs/react/localized-numeric.css',
        'dist/esm/react/complete-duration.css',
        'dist/cjs/react/complete-duration.css',
        'dist/esm/react/attachment-preview.css',
        'dist/cjs/react/attachment-preview.css',
        ...['esm', 'cjs'].flatMap((format) => [
            `dist/${format}/react/attachment.js`,
            `dist/${format}/react/attachment.d.ts`,
            `dist/${format}/react/attachment-slider.js`,
            `dist/${format}/react/attachment-slider.d.ts`,
            `dist/${format}/react/AttachmentSlider.js`,
            `dist/${format}/react/AttachmentSlider.d.ts`,
            `dist/${format}/react/attachmentSliderDialogRuntime.js`,
            `dist/${format}/react/attachmentSliderDialogRuntime.d.ts`,
            `dist/${format}/react/attachment-slider.provenance.json`,
            `dist/${format}/react/attachment-slider.LICENSES.txt`,
        ]),
        'dist/esm/react/readonly-url-gallery.css',
        'dist/cjs/react/readonly-url-gallery.css',
        ...['esm', 'cjs'].flatMap((format) => [
            `dist/${format}/react/AttachmentDeviceInput.js`,
            `dist/${format}/react/AttachmentDeviceInput.d.ts`,
            `dist/${format}/react/attachment-device-input.css`,
            `dist/${format}/react/AttachmentUrlInput.js`,
            `dist/${format}/react/AttachmentUrlInput.d.ts`,
            `dist/${format}/react/attachment-url-input.css`,
            `dist/${format}/react/AttachmentUploadProgress.js`,
            `dist/${format}/react/AttachmentUploadProgress.d.ts`,
            `dist/${format}/react/AttachmentUploadDialog.js`,
            `dist/${format}/react/AttachmentUploadDialog.d.ts`,
            `dist/${format}/react/attachment-upload-progress.css`,
        ]),
        ...['esm', 'cjs'].flatMap((format) => [
            `dist/${format}/react/PortalVisitorViewButtons.js`,
            `dist/${format}/react/PortalVisitorViewButtons.d.ts`,
            `dist/${format}/react/portal-visitor-view-buttons.css`,
        ]),
        'dist/esm/react/portal-shell.css',
        'dist/cjs/react/portal-shell.css',
        'docs/portal-shell.md',
        'dist/esm/react/search-gate.css',
        'dist/cjs/react/search-gate.css',
        'dist/esm/react/complete-portal-chart.css',
        'dist/cjs/react/complete-portal-chart.css',
        'dist/esm/react/portal-summary-cards.css',
        'dist/cjs/react/portal-summary-cards.css',
        'dist/esm/react/readonly-portal-list.css',
        'dist/cjs/react/readonly-portal-list.css',
        'docs/readonly-portal-list.md',
        'dist/esm/react/portal-gallery.css',
        'dist/esm/react/readonly-portal-grid.css',
        'dist/cjs/react/portal-gallery.css',
        'dist/esm/react/form-pages.css',
        'dist/cjs/react/form-pages.css',
        'docs/native-form-pages.md',
        'dist/cjs/react/readonly-portal-grid.css',
        ...['esm', 'cjs'].flatMap((format) => [
            `dist/${format}/react/PortalGridSingleLineTextCell.js`,
            `dist/${format}/react/PortalGridSingleLineTextCell.d.ts`,
            `dist/${format}/react/PortalGridMultilineTextCell.js`,
            `dist/${format}/react/PortalGridMultilineTextCell.d.ts`,
            `dist/${format}/react/PortalGridEmailCell.js`,
            `dist/${format}/react/PortalGridEmailCell.d.ts`,
            `dist/${format}/react/PortalGridPhoneNumberCell.js`,
            `dist/${format}/react/PortalGridPhoneNumberCell.d.ts`,
            `dist/${format}/react/portal-grid-single-line-text-cell.css`,
            `dist/${format}/react/PortalGridEmptyCell.js`,
            `dist/${format}/react/PortalGridEmptyCell.d.ts`,
            `dist/${format}/react/portal-grid-empty-cell.css`,
            `dist/${format}/react/PortalGridRatingCell.js`,
            `dist/${format}/react/PortalGridRatingCell.d.ts`,
            `dist/${format}/react/PortalGridButtonCell.js`,
            `dist/${format}/react/PortalGridButtonCell.d.ts`,
            `dist/${format}/react/PortalGridSingleSelectCell.js`,
            `dist/${format}/react/PortalGridSingleSelectCell.d.ts`,
            `dist/${format}/react/PortalGridMultipleSelectCell.js`,
            `dist/${format}/react/PortalGridMultipleSelectCell.d.ts`,
            `dist/${format}/react/PortalGridCellShell.js`,
        ]),
        ...summaryCardsStarterFiles,
        'dist/esm/react/complete-collaborators.css',
        'dist/cjs/react/complete-collaborators.css',
        'dist/esm/react/complete-calendly.css',
        'dist/cjs/react/complete-calendly.css',
        'dist/esm/react/complete-record-comments.css',
        'dist/cjs/react/complete-record-comments.css',
        'dist/esm/react/form-completion.css',
        'dist/cjs/react/form-completion.css',
        'docs/form-completion.md',
        'docs/form-header.md',
        'docs/form-submit.md',
        'docs/field-presentation.md',
        'docs/form-groups.md',
        'dist/esm/react/form-group.css',
        'dist/cjs/react/form-group.css',
        'docs/csv-export.md',
        'dist/esm/react/csv-export.css',
        'dist/cjs/react/csv-export.css',
        'docs/kanban.md',
        'docs/portal-gallery.md',
        'docs/readonly-portal-grid.md',
        'dist/esm/react/kanban.css',
        'dist/cjs/react/kanban.css',
        ...headerStarterFiles,
        'dist/esm/react/form-header.css',
        'dist/cjs/react/form-header.css',
        ...completionStarterFiles,
        'dist/esm/react/barcode.css',
        'dist/cjs/react/barcode.css',
        'dist/esm/react/complete-barcode-scanner.css',
        'dist/cjs/react/complete-barcode-scanner.css',
        'dist/esm/react/complete-verification.css',
        'dist/cjs/react/complete-verification.css',
        'dist/esm/react/complete-extension-password.css',
        'dist/cjs/react/complete-extension-password.css',
        'dist/esm/react/CompleteExtensionPasswordScreen.js',
        'dist/esm/react/CompleteExtensionPasswordScreen.d.ts',
        'dist/cjs/react/CompleteExtensionPasswordScreen.js',
        'dist/cjs/react/CompleteExtensionPasswordScreen.d.ts',
        'dist/esm/react/login-existing-values-picker.css',
        'dist/cjs/react/login-existing-values-picker.css',
        'dist/esm/react/login-signup-confirmation-dialog.css',
        'dist/cjs/react/login-signup-confirmation-dialog.css',
        'dist/esm/react/LoginExistingValuesPicker.js',
        'dist/esm/react/LoginExistingValuesPicker.d.ts',
        'dist/cjs/react/LoginExistingValuesPicker.js',
        'dist/cjs/react/LoginExistingValuesPicker.d.ts',
        'dist/esm/react/complete-image-annotation.css',
        'dist/cjs/react/complete-image-annotation.css',
        'dist/esm/react/complete-readonly-text.css',
        'dist/cjs/react/complete-readonly-text.css',
        'dist/esm/react/complete-clearable-text-input.css',
        'dist/cjs/react/complete-clearable-text-input.css',
        'dist/esm/react/AddressField.js',
        'dist/esm/react/AddressField.d.ts',
        'dist/cjs/react/AddressField.js',
        'dist/cjs/react/AddressField.d.ts',
        'dist/esm/react/address-field.css',
        'dist/cjs/react/address-field.css',
        'dist/esm/react/signature.css',
        'dist/cjs/react/signature.css',
        'dist/esm/react/complete-address.css',
        'dist/cjs/react/complete-address.css',
        'dist/esm/react/complete-multiline.css',
        'dist/cjs/react/complete-multiline.css',
        'dist/esm/react/form-submit.css',
        'dist/cjs/react/form-submit.css',
        'dist/esm/react/form-record-actions.css',
        'dist/cjs/react/form-record-actions.css',
        'dist/esm/react/field-presentation.css',
        'dist/cjs/react/field-presentation.css',
        'dist/esm/react/complete-checkbox.css',
        'dist/cjs/react/complete-checkbox.css',
        'dist/esm/react/html-description.css',
        'dist/cjs/react/html-description.css',
        'dist/esm/react/date.css',
        'dist/cjs/react/date.css',
        'dist/esm/react/datetime.css',
        'dist/cjs/react/datetime.css',
        'dist/esm/react/duration.css',
        'dist/cjs/react/duration.css',
        'dist/esm/react/currency.css',
        'dist/cjs/react/currency.css',
        'dist/esm/react/multiple-select.css',
        'dist/cjs/react/multiple-select.css',
        'dist/esm/react/linked-records.css',
        'dist/cjs/react/linked-records.css',
        'dist/esm/react/complete-linked-finder.css',
        'dist/cjs/react/complete-linked-finder.css',
        ...browserStarterFiles,
    ]) {
        assert(
            packed.files.some((file) => file.path === path),
            `Missing shipped browser starter file: ${path}`
        );
    }
    const packedArchive = join(temporaryDirectory, packed.filename);
    const installConsumer = (directory) =>
        run(
            'npm',
            [
                'install',
                '--save-exact',
                '--ignore-scripts',
                '--no-audit',
                '--no-fund',
                packedArchive,
                'host-moment@npm:moment@2.30.1',
            ],
            directory
        );
    writeFileSync(
        join(temporaryDirectory, 'package.json'),
        JSON.stringify({ private: true, type: 'module' })
    );
    installConsumer(temporaryDirectory);
    const installedPackage = join(
        temporaryDirectory,
        'node_modules/@miniextensions/sdk'
    );
    await assertInstalledArchive(temporaryDirectory, packedArchive, packed);
    assertAttachmentSliderDialogBundle(installedPackage);
    const splitDurationDirectory = mkdtempSync(
        join(tmpdir(), 'miniextensions-duration-split-')
    );
    try {
        writeFileSync(
            join(splitDurationDirectory, 'package.json'),
            JSON.stringify({
                private: true,
                type: 'module',
                ...splitDurationMomentInstall,
            })
        );
        installConsumer(splitDurationDirectory);
        await assertInstalledArchive(
            splitDurationDirectory,
            packedArchive,
            packed
        );
        const splitDurationFilename = 'duration-split-moment-consumer.mjs';
        writeFileSync(
            join(splitDurationDirectory, splitDurationFilename),
            splitDurationMomentConsumer
        );
        for (const format of ['esm', 'cjs']) {
            run(
                process.execPath,
                [splitDurationFilename, format],
                splitDurationDirectory
            );
        }
        console.log(
            'Installed Duration blur passed with split Moment in ESM and CJS.'
        );
    } finally {
        rmSync(splitDurationDirectory, { recursive: true, force: true });
    }
    assertModuleFormatReceipt(installedPackage);
    assertDateVendor(installedPackage, 'dist/vendor/date-time');
    assertPortalSidebarVendor(installedPackage, 'dist/vendor/portal-sidebar');
    const installedPhone = assertPhoneVendor(
        join(installedPackage, 'dist/vendor/phone-number-input')
    );
    assert.equal(installedPhone.packages, 8);
    assert.equal(installedPhone.runtimeFiles, 111);
    assert.equal(installedPhone.privateFiles, 148);
    assert.equal(installedPhone.rewrites, 34);
    await assertPublicDistribution(
        installedPackage,
        packed.files.map(({ path }) => path),
        JSON.parse(
            readFileSync(
                'src/runtime/contracts/generated.provenance.json',
                'utf8'
            )
        ),
        JSON.parse(
            readFileSync(
                'src/runtime/contracts/postgres.generated.provenance.json',
                'utf8'
            )
        )
    );
    await assertPackedDocLinks(
        installedPackage,
        packed.files.map(({ path }) => path)
    );

    // Compile the actual shipped quickstart against installed declarations.
    const runtimeGuide = readFileSync(
        join(installedPackage, 'docs/runtime.md'),
        'utf8'
    );
    const quickstart = runtimeGuide
        .split('## Packaged Form quickstart\n')[1]
        ?.match(/```ts\n([\s\S]*?)\n```/)?.[1];
    assert(quickstart, 'Missing packaged Form quickstart');
    const guideExamples = [...runtimeGuide.matchAll(/```ts\n([\s\S]*?)\n```/g)]
        .map(([, code]) => code)
        .join('\n');
    writeFileSync(join(temporaryDirectory, 'runtime-guide.ts'), guideExamples);
    run(process.execPath, [
        require.resolve('typescript/bin/tsc'),
        '--noEmit',
        '--strict',
        '--skipLibCheck',
        'false',
        '--target',
        'ES2022',
        '--module',
        'ESNext',
        '--moduleResolution',
        'Bundler',
        'runtime-guide.ts',
    ]);
    const uiGuide = readFileSync(join(installedPackage, 'docs/ui.md'), 'utf8');
    const uiGuideSources = [...uiGuide.matchAll(/```ts\n([\s\S]*?)\n```/g)].map(
        ([, code], index) => {
            const filename = `ui-guide-${index}.ts`;
            writeFileSync(join(temporaryDirectory, filename), code);
            return filename;
        }
    );
    assert(uiGuideSources.length > 0, 'Missing complete UI guide examples');
    run(process.execPath, [
        require.resolve('typescript/bin/tsc'),
        '--noEmit',
        '--strict',
        '--target',
        'ES2022',
        '--module',
        'ESNext',
        '--moduleResolution',
        'Bundler',
        ...uiGuideSources,
    ]);

    await checkUiRecipes({
        consumerDirectory: temporaryDirectory,
        guideSources: uiGuideSources,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    const selectAvailabilityRecipeChecks = await checkSelectAvailabilityRecipe({
        consumerDirectory: temporaryDirectory,
        guideSources: uiGuideSources,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    const addressAutocompleteRecipe = await checkAddressAutocompleteRecipe({
        consumerDirectory: temporaryDirectory,
        guideSources: uiGuideSources,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    const addressCompositionRecipe = await checkAddressCompositionRecipe({
        consumerDirectory: temporaryDirectory,
        guideSources: uiGuideSources,
        happyDomModulePath: require.resolve('happy-dom'),
    });

    const formsGuide = readFileSync(
        join(installedPackage, 'docs/forms.md'),
        'utf8'
    );
    // The guide imports starter source without installing its development dependencies.
    const browserStarterManifest = JSON.parse(
        readFileSync(
            join(installedPackage, 'examples/browser/package.json'),
            'utf8'
        )
    );
    const uaParserTypes = '@types/ua-parser-js';
    run('npm', [
        'install',
        '--save-dev',
        '--save-exact',
        '--ignore-scripts',
        '--no-audit',
        '--no-fund',
        `${uaParserTypes}@${browserStarterManifest.devDependencies[uaParserTypes]}`,
    ]);
    // Typecheck local recipe imports against the exact archive's shipped source.
    cpSync(
        join(installedPackage, 'examples/browser/src'),
        join(temporaryDirectory, 'src'),
        { recursive: true }
    );
    const formsGuideSources = [
        ...formsGuide.matchAll(/```ts\n([\s\S]*?)\n```/g),
    ].map(([, code], index) => {
        const filename = `forms-guide-${index}.ts`;
        writeFileSync(join(temporaryDirectory, filename), code);
        return filename;
    });
    assert(
        formsGuideSources.length > 0,
        'Missing complete Form helper recipes'
    );
    run(process.execPath, [
        require.resolve('typescript/bin/tsc'),
        '--noEmit',
        '--strict',
        '--target',
        'ES2022',
        '--module',
        'ESNext',
        '--moduleResolution',
        'Bundler',
        ...formsGuideSources,
    ]);
    await checkFormRecipe({
        consumerDirectory: temporaryDirectory,
        guideSources: formsGuideSources,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(
        await checkFormProgressRecipe({
            consumerDirectory: temporaryDirectory,
            guideSources: formsGuideSources,
            typescriptBin: require.resolve('typescript/bin/tsc'),
        }),
        2
    );
    const borrowedNativeFormRecipe = await checkBorrowedNativeFormRecipe({
        consumerDirectory: temporaryDirectory,
        guideSources: formsGuideSources,
    });
    console.log(
        `Borrowed native Form recipe: ${borrowedNativeFormRecipe.checks} installed checks passed.`
    );
    const attachmentRecipe = await checkFormAttachmentRecipe({
        consumerDirectory: temporaryDirectory,
        guideSources: formsGuideSources,
    });
    const linkedFilterRecipe = await checkFormLinkedFilterRecipe({
        consumerDirectory: temporaryDirectory,
        guideSources: formsGuideSources,
    });
    const scalarVisibilityRecipe = await checkScalarVisibilityRecipe({
        consumerDirectory: temporaryDirectory,
        guideSources: formsGuideSources,
    });
    const formVisibilityRecipe = await checkFormVisibilityRecipe({
        consumerDirectory: temporaryDirectory,
        guideSources: formsGuideSources,
    });
    const editHideEmptyRecipe = await checkEditHideEmptyRecipe({
        consumerDirectory: temporaryDirectory,
    });

    const portalsGuide = readFileSync(
        join(installedPackage, 'docs/portals.md'),
        'utf8'
    );
    const portalsReactGuideSources = [];
    const portalsGuideSources = [
        ...portalsGuide.matchAll(/```ts\n([\s\S]*?)\n```/g),
    ].map(([, code], index) => {
        const filename = code.includes(
            'export function createPortalScreenOwner('
        )
            ? 'portal-owner.ts'
            : `portals-guide-${index}.ts`;
        writeFileSync(join(temporaryDirectory, filename), code);
        if (
            /\b(?:from\s*|(?:import|require)\s*(?:\(\s*)?)['"](?:react(?:-dom)?(?:\/[^'"]*)?|@miniextensions\/sdk\/react(?:\/[^'"]*)?)['"]/.test(
                code
            )
        )
            portalsReactGuideSources.push(filename);
        return filename;
    });
    assert(portalsGuideSources.length > 0, 'Missing complete Portal recipes');
    run(process.execPath, [
        require.resolve('typescript/bin/tsc'),
        '--noEmit',
        '--strict',
        '--target',
        'ES2022',
        '--module',
        'ESNext',
        '--moduleResolution',
        'Bundler',
        ...portalsGuideSources.filter(
            (filename) => !portalsReactGuideSources.includes(filename)
        ),
    ]);
    // Keep the complete exact-doc provenance input, including deferred React
    // blocks; this headless recipe runner executes only its named owner block.
    const portalRecipe = await checkPortalRecipe({
        consumerDirectory: temporaryDirectory,
        guideSources: portalsGuideSources,
    });
    assert.equal(
        await checkPortalChildSaveRecipe({
            consumerDirectory: temporaryDirectory,
            guideSources: portalsGuideSources,
        }),
        2
    );

    const formulasGuide = readFileSync(
        join(installedPackage, 'docs/formulas.md'),
        'utf8'
    );
    const formulasGuideSources = [
        ...formulasGuide.matchAll(/```ts\n([\s\S]*?)\n```/g),
    ].map(([, code], index) => {
        const filename = `formulas-guide-${index}.ts`;
        writeFileSync(join(temporaryDirectory, filename), code);
        return filename;
    });
    assert(formulasGuideSources.length > 0, 'Missing formula context recipes');

    const fieldKindsConsumer = `
import { AirtableFieldType } from '@miniextensions/sdk/field-types';
if (AirtableFieldType.NUMBER !== 'number' || AirtableFieldType.MANUAL_SORT !== 'manualSort') throw new Error('Field kind values changed');
export const numericKind = AirtableFieldType.NUMBER;
`;
    writeFileSync(
        join(temporaryDirectory, 'field-kinds.mjs'),
        fieldKindsConsumer
    );
    run(process.execPath, ['field-kinds.mjs']);
    const fieldKindsBundle = await build({
        stdin: { contents: fieldKindsConsumer, resolveDir: temporaryDirectory },
        bundle: true,
        platform: 'browser',
        format: 'esm',
        write: false,
        metafile: true,
    });
    assert(
        Object.keys(fieldKindsBundle.metafile.inputs).every(
            (path) =>
                path === '<stdin>' ||
                /\/dist\/esm\/(field-types|formulas\/types)\.js$/.test(path)
        ),
        'Field kinds browser entry must not load the formula runtime'
    );

    const parserChecks = String.raw`
// Preserve deep-input compatibility through installed entry points.
for (const [prefix, suffix, depth] of [['-', '', 8000], ['(', ')', 500], ['SUM(', ')', 500]]) {
    const source = prefix.repeat(depth) + '1' + suffix.repeat(depth);
    const tokens = new Lexer(source).tokenize();
    const expression = new Parser(tokens).parse();
    if (!expression || new Parser(tokens).parse() !== expression) throw new Error('Default parser compatibility failed');
    if (new Parser(tokens).parse({cache:false}) === expression) throw new Error('Unbounded parser bypass failed');
}
const boundedTokens = new Lexer('{Price}+SUM({Tax})').tokenize({cache:false,maxTokens:8192});
const boundedExpr = new Parser(boundedTokens).parse({cache:false,maxDepth:48});
if (extractIdentifiersFromExpr(boundedExpr).join(',') !== 'Price,Tax') throw new Error('Bounded installed parser lost identifiers');
function expectParserLimit(action, message) {
    try { action(); } catch (error) {
        if (error instanceof RangeError && error.message === message) return;
        throw error;
    }
    throw new Error('Installed parser limit was not enforced');
}
if (new Lexer('1 '.repeat(8192)).tokenize({cache:false,maxTokens:8192}).length !== 8192) throw new Error('Exact token boundary failed');
expectParserLimit(() => new Lexer('1 "unterminated').tokenize({cache:false,maxTokens:1}), 'Formula token limit exceeded');
const exactDepth = new Lexer('-'.repeat(47)+'1').tokenize({cache:false});
new Parser(exactDepth).parse({cache:false,maxDepth:48});
expectParserLimit(() => new Parser(new Lexer('-'.repeat(20000)+'1').tokenize({cache:false})).parse({cache:false,maxDepth:48}), 'Formula depth limit exceeded');
const sharedTokens = new Lexer('{InstalledCacheWitness}+7').tokenize();
if (new Lexer('{InstalledCacheWitness}+7').tokenize({cache:false}) === sharedTokens) throw new Error('Lexer bypass read cache');
const uncachedExpr = new Parser(sharedTokens).parse({cache:false});
const sharedExpr = new Parser(sharedTokens).parse();
if (uncachedExpr === sharedExpr || new Parser(sharedTokens).parse({cache:false}) === sharedExpr) throw new Error('Parser bypass touched cache');
expectParserLimit(() => new Parser(sharedTokens).parse({maxDepth:1}), 'Formula depth limit exceeded');
`;
    const formattingChecks = String.raw`
for (const [input, expected] of [
    ['', ''], ['Alpha', 'Alpha'], ['North, West', '"North, West"'],
    ['Say "hello"', '"Say ""hello"""'],
]) {
    if (formatMultiSelectValue(input) !== expected) throw new Error('Multi-select formatting failed');
}
for (const [input, expected] of [
    ['', ''], ['**Hello** [world](https://example.com)', 'Hello [world](https://example.com)'],
    ['**Hello** [world](https://example.com)', 'Hello [world](https://example.com)'],
    ['\nFirst\n\n\nSecond\n \nThird\nFourth\nFifth\nSixth\n', 'First\n\nSecond\n\nThird\n\nFourth\n\nFifth\n\nSixth'],
    ['Before\n~~~\n**literal**\n<code>literal</code>\n~~~\nAfter\nLast\nTail', 'Before\n\n**literal**\n\n<code>literal</code>\n\nAfter\n\nLast\n\nTail'],
    ['#1042\n## C#\n## Heading ##', '#1042\n\nC#\n\nHeading'],
    ['# Title\n**bold** and _italic_\n[link](https://example.com)\n![image](https://example.com/image.png)\n<b>HTML</b>\n~~Last~~', 'Title\n\nbold and italic\n\n[link](https://example.com)\n\n![image](https://example.com/image.png)\n\nHTML\n\nLast'],
]) {
    for (let call = 0; call < 2; call++) {
        if (removeMarkdown(input) !== expected) throw new Error('Markdown display formatting failed');
    }
}
for (const count of [1, 2, 3, 4, 5, 6, 7, 10, 11]) {
    const paragraphs = Array.from({length: count}, (_, i) => 'Paragraph '+(i+1));
    const input = paragraphs.join('\n');
    const expected = paragraphs.join('\n\n');
    const richTextArgs = {
        airtableFieldConfig: {type: AirtableFieldType.RICH_TEXT},
        value: input, source: {type:'airtableMock',linkedTableStates:{}}, fieldName: 'Markdown display',
    };
    for (let call = 0; call < 2; call++) {
        if (removeMarkdown(input) !== expected) throw new Error('Installed Markdown lost line '+count);
        if (convertAirtableValueToPrimitive(richTextArgs) !== expected) throw new Error('Installed rich-text conversion lost line '+count);
    }
    const formatted = '\n  **'+input+'**\r\n\n';
    if (convertAirtableValueToPrimitive({...richTextArgs,value:formatted,doNotRemoveMarkdownFormatting:true}) !== formatted) {
        throw new Error('Installed rich-text formatting passthrough changed');
    }
}
for (const [format, expected] of [
    ['h:mm', '-1:01'], ['h:mm:ss', '-1:01:20'],
    ['h:mm:ss.S', '-1:01:20.4'], ['h:mm:ss.SS', '-1:01:20.40'],
    ['h:mm:ss.SSS', '-1:01:20.400'],
]) {
    if (getFormattedDuration('-3680.4', format, true) !== expected) throw new Error('Native duration formatting failed');
}
if (getFormattedDuration('', 'h:mm') !== '') throw new Error('Empty duration formatting failed');
if (getFormattedDuration('60', 'h:mm') !== '1:00') throw new Error('Default duration minutes failed');
if (getFormattedDuration('60', 'h:mm', true) !== '0:01') throw new Error('Explicit duration seconds failed');
// Native seconds must stay exact even when scaled milliseconds lose precision.
for (const [seconds, expected] of [
    ['1750556789899184', '486265774971:59:44.0'],
    ['1750556789900099', '486265774972:14:59.0'],
    ['-1750556789899184', '-486265774971:59:44.0'],
    ['-1750556789900099', '-486265774972:14:59.0'],
    ['9007199254740871', '2501999792983:34:31.0'],
    [String(1750556789900094.25), '486265774972:14:54.3'],
    ['1750556789900094.5', '486265774972:14:54.5'],
    ['-1750556789900094.5', '-486265774972:14:54.5'],
    [String(1750556789900094.75), '486265774972:14:54.8'],
    [String(2 ** 33 * 3600 + 59.9375), '8589934592:00:59.9'],
    [String(2 ** 33 * 3600 + 59.96875), '8589934592:01:00.0'],
    [String(2 ** 33 * 3600 + 3599.96875), '8589934593:00:00.0'],
    [String(-(2 ** 33 * 3600 + 3599.96875)), '-8589934593:00:00.0'],
    ['4.05', '0:04.1'],
    ['59.94', '0:59.9'],
    ['59.95', '1:00.0'],
    ['-59.95', '-1:00.0'],
    ['3599.95', '1:00:00.0'],
    ['-0.04', '-0:00.0'],
    ['-0', '0:00.0'],
]) {
    const display = getFormattedDuration(seconds, 'h:mm:ss.S', true);
    if (display !== expected) throw new Error('Native duration tenths for ' + seconds + ': expected ' + expected + ', received ' + display);
}
`;
    const originTransportChecks = `
const originCheckTimer = setTimeout(() => {console.error('Installed origin checks did not complete');process.exitCode=1;},10000);
(async () => {
    const input = {shareId:'share_origin_synthetic',recordId:null,query:{},context:{type:'direct-url'}};
    for (const apiOrigin of [undefined, 'https://private-deployment.example/']) {
        const expected = new URL(apiOrigin === undefined ? DEFAULT_API_ORIGIN : apiOrigin).origin;
        const calls = [];
        const client = createMiniExtensionsClient({apiOrigin,fetch:async (url,init) => {
            const target = new URL(String(url));
            if (target.origin !== expected || init?.credentials !== 'omit') throw new Error('Installed origin/credential routing mismatch');
            calls.push(target);
            return new Response(JSON.stringify(target.pathname.startsWith('/api/trpc/') ? {result:{data:{}}} : {}),{headers:{'Content-Type':'application/json'}});
        }});
        if (calls.length !== 0) throw new Error('Installed client constructed with I/O');
        await client.loadExtension(input);
        await client.portals.getUserRecord({extensionAccessToken:'SYNTHETIC_ORIGIN_TOKEN'});
        if (calls.length !== 2 || !calls[0].pathname.startsWith('/api/v1') || !calls[1].pathname.startsWith('/api/trpc/')) throw new Error('Installed transport coverage mismatch');
    }
    const calls = [];
    const client = createMiniExtensionsClient({apiOrigin:'https://private-deployment.example',fetch:async url => {
        calls.push(new URL(String(url)).origin);
        throw new Error('Synthetic deployment failure');
    }});
    let rejected = false;
    try {await client.loadExtension(input);} catch {rejected = true;}
    if (!rejected || calls.length !== 1 || calls[0] !== 'https://private-deployment.example') throw new Error('Installed deployment failure changed origin or was replayed');
    console.log('Installed runtime origin defaults: default/override v1+tRPC and no-fallback checks passed on '+process.version);
})().catch(error => {console.error(error);process.exitCode=1;}).finally(() => clearTimeout(originCheckTimer));
`;
    const originProofSuccess =
        'Installed runtime origin defaults: default/override v1+tRPC and no-fallback checks passed on ' +
        process.version;
    const consumer = `
import { FormulaRunner, Lexer, Parser, extractIdentifiersFromExpr, AirtableFieldType, convertAirtableValueToPrimitive, formatMultiSelectValue, removeMarkdown, getFormattedDuration } from '@miniextensions/sdk/formulas';
import { AirtableFieldType as PublicFieldType } from '@miniextensions/sdk/field-types';
if (PublicFieldType !== AirtableFieldType) throw new Error('ESM field enum identity changed');
import { createMiniExtensionsClient, DEFAULT_API_ORIGIN, generateLoginCredentialKey, withExtensionPassword, withLoginToken } from '@miniextensions/sdk';
if (DEFAULT_API_ORIGIN !== 'https://web.miniextensions.com') throw new Error('ESM public API origin default changed');
for (const options of [undefined, {}, {apiOrigin:undefined}]) {
    if (Object.keys(createMiniExtensionsClient(options).getSession()).length !== 0) throw new Error('ESM default client construction failed');
}
const client = createMiniExtensionsClient({ apiOrigin: 'https://api.example.com' });
client.setSession(withExtensionPassword({}, { extensionId: 'extExample', encryptedExtensionPassword: 'password-token' }));
client.setSession(withLoginToken(client.getSession(), { extensionId: 'extExample', tableId: 'tblExample', loginFieldNames: ['Email'], encryptedLoginToken: 'login-token' }));
if (Object.keys(client.getSession()).length !== 2) throw new Error('Session helper failed');
const keyScope = {extensionId:'extOne',tableId:'tblOne',loginFieldNames:Object.freeze(['Email','Email','Access'])};
if (generateLoginCredentialKey(keyScope) !== 'QWNjZXNzRW1haWxFbWFpbHRibE9uZWV4dE9uZQ%3D%3D') throw new Error('Installed credential key compatibility changed');
interface NumericOptions { precision: number; }
const numericOptions: NumericOptions = { precision: 0 };
const runner = new FormulaRunner('{Quantity} * 3');
runner.context = {
    record: { id: 'recExample', fields: { fldQuantity: 4 } },
    airtableFields: [{
        id: 'fldQuantity', name: 'Quantity', isPrimaryField: true,
        config: { type: AirtableFieldType.NUMBER, options: numericOptions }
    }],
    linkedTableLoadingStates: {}
};
if (runner.run() !== 12) throw new Error('Formula context did not resolve');
export const result = runner.run();
export const display: string = formatMultiSelectValue(removeMarkdown('**Alpha**')) + getFormattedDuration('60', 'h:mm', true);
`;
    const javascriptConsumer = consumer
        .replace(
            'interface NumericOptions { precision: number; }\nconst numericOptions: NumericOptions',
            'const numericOptions'
        )
        .replace('export const display: string', 'export const display');
    writeFileSync(
        join(temporaryDirectory, 'consumer.mjs'),
        javascriptConsumer + formattingChecks + parserChecks
    );
    run(process.execPath, ['consumer.mjs']);

    writeFileSync(
        join(temporaryDirectory, 'consumer.cjs'),
        `const before = new Set(Object.keys(require.cache));
const { AirtableFieldType } = require('@miniextensions/sdk/field-types');
const loaded = Object.keys(require.cache).filter(path => !before.has(path));
if (!loaded.every(path => path.endsWith('/dist/cjs/field-types.js') || path.endsWith('/dist/cjs/formulas/types.js'))) throw new Error('Field kinds CommonJS entry loaded the formula runtime');
const { FormulaRunner, Lexer, Parser, extractIdentifiersFromExpr, AirtableFieldType: FormulaFieldType, convertAirtableValueToPrimitive, formatMultiSelectValue, removeMarkdown, getFormattedDuration } = require('@miniextensions/sdk/formulas');
if (AirtableFieldType !== FormulaFieldType) throw new Error('CommonJS field enum identity changed');
const { createMiniExtensionsClient, DEFAULT_API_ORIGIN, generateLoginCredentialKey } = require('@miniextensions/sdk');
if (generateLoginCredentialKey({extensionId:'extOne',tableId:'tblOne',loginFieldNames:['\\uffff']}) !== '77%2B%2FdGJsT25lZXh0T25l') throw new Error('CommonJS credential key compatibility changed');
if (DEFAULT_API_ORIGIN !== 'https://web.miniextensions.com') throw new Error('CommonJS public API origin default changed');
for (const options of [undefined, {}, {apiOrigin:undefined}]) {
    if (Object.keys(createMiniExtensionsClient(options).getSession()).length !== 0) throw new Error('CommonJS default client construction failed');
}
if (Object.keys(createMiniExtensionsClient({ apiOrigin: 'https://api.example.com' }).getSession()).length !== 0) throw new Error('CommonJS runtime client failed');
if (new FormulaRunner('2 + 3 * 4').run() !== 14) throw new Error('CommonJS formula evaluation failed');
${formattingChecks}
${parserChecks}`
    );
    run(process.execPath, ['consumer.cjs']);

    // Node-only transport probes must not enter the shared browser VM bundle.
    for (const [file, imports] of [
        [
            'origin-defaults.mjs',
            "import {createMiniExtensionsClient,DEFAULT_API_ORIGIN} from '@miniextensions/sdk';\n",
        ],
        [
            'origin-defaults.cjs',
            "const {createMiniExtensionsClient,DEFAULT_API_ORIGIN}=require('@miniextensions/sdk');\n",
        ],
    ]) {
        writeFileSync(
            join(temporaryDirectory, file),
            imports + originTransportChecks
        );
        assert(
            run(process.execPath, [file])
                .split('\n')
                .includes(originProofSuccess)
        );
        console.log(file + ': ' + originProofSuccess);
    }

    // Start cold with a deliberately small stack: a warm/default-stack process
    // can hide recursive unary parsing failures on other Node builds.
    const unaryChecks = `
const tokens = new Lexer('-'.repeat(8000) + '1').tokenize({cache:false});
for (const maxDepth of [undefined, 8001]) {
    let expression = new Parser(tokens).parse({cache:false,maxDepth});
    for (let index = 0; index < 8000; index++) {
        assert.ok(expression instanceof Unary);
        assert.strictEqual(expression.operator, tokens[index]);
        expression = expression.left;
    }
    assert.ok(expression instanceof Literal);
    assert.equal(expression.value, 1);
}
assert.throws(() => new Parser(tokens).parse({maxDepth:8000}), {
    name: 'RangeError', message: 'Formula depth limit exceeded'
});
`;
    for (const [extension, imports] of [
        [
            'mjs',
            "import assert from 'node:assert/strict'; import {Lexer, Parser, Unary, Literal} from '@miniextensions/sdk/formulas';",
        ],
        [
            'cjs',
            "const assert = require('node:assert/strict'); const {Lexer, Parser, Unary, Literal} = require('@miniextensions/sdk/formulas');",
        ],
    ]) {
        const filename = `unary-cold.${extension}`;
        writeFileSync(
            join(temporaryDirectory, filename),
            imports + unaryChecks
        );
        run(process.execPath, ['--stack-size=256', filename]);
        // Grouping/calls must also start cold; unary-chain warmup can mask a
        // larger frame reducing the existing non-unary recursion capacity.
        for (const [kind, prefix, depth, maxDepth] of [
            ['groups', '(', 950],
            ['calls', 'SUM(', 950],
            ['unary-groups', '-(', 850],
            ['unary-calls', '-SUM(', 850],
            ['double-unary-groups', '--(', 780],
            ['double-unary-calls', '--SUM(', 780],
            ['triple-unary-groups', '---(', 710],
            ['triple-unary-calls', '---SUM(', 710],
            ['bounded-unary-groups', '-(', 700, 1401],
            ['bounded-unary-calls', '-SUM(', 700, 1401],
            ['bounded-double-unary-groups', '--(', 600, 1801],
            ['bounded-double-unary-calls', '--SUM(', 600, 1801],
        ]) {
            const nestedFilename = `${kind}-cold.${extension}`;
            writeFileSync(
                join(temporaryDirectory, nestedFilename),
                imports +
                    `
const tokens = new Lexer(${JSON.stringify(prefix)}.repeat(${depth}) + '1' + ')'.repeat(${depth})).tokenize();
const maxDepth = ${maxDepth};
const expression = new Parser(tokens).parse({maxDepth});
assert.ok(expression);
if (maxDepth === undefined) {
    assert.strictEqual(new Parser(tokens).parse(), expression);
} else {
    assert.throws(() => new Parser(tokens).parse({maxDepth:maxDepth-1}), {
        name: 'RangeError', message: 'Formula depth limit exceeded'
    });
}
assert.notStrictEqual(new Parser(tokens).parse({cache:false,maxDepth}), expression);
`
            );
            // High nesting is not a portable default-stack promise. Keep an
            // explicit common budget plus the Linux x64 regression witness.
            const stackSizes =
                process.platform === 'linux' && process.arch === 'x64'
                    ? [2048, 984]
                    : [2048];
            for (const stackSize of stackSizes)
                run(process.execPath, [
                    `--stack-size=${stackSize}`,
                    nestedFilename,
                ]);
        }
    }

    for (const dependency of ['react', 'react-dom', 'vue', 'happy-dom']) {
        assert(
            !existsSync(join(temporaryDirectory, 'node_modules', dependency)),
            `UI/test dependency leaked into package consumers: ${dependency}`
        );
    }
    const uiConsumer = `
import { createSelectionModel, createSelectControl, mountSelectionControl, createFormLinkedRecordLoader, createPortalLinkedRecordLoader } from '@miniextensions/sdk/ui';
if ([createSelectControl, mountSelectionControl, createFormLinkedRecordLoader, createPortalLinkedRecordLoader].some(value => typeof value !== 'function')) throw new Error('Missing public UI export');
const selection = createSelectionModel({ multiple: true, options: [{ value: 'one', label: 'One' }, { value: 'two', label: 'Two' }] });
selection.choose(['one', 'two']);
if (selection.getState().value.join(',') !== 'one,two') throw new Error('Packed selection model failed');
selection.destroy();
`;
    writeFileSync(join(temporaryDirectory, 'ui-consumer.mjs'), uiConsumer);
    run(process.execPath, ['ui-consumer.mjs']);
    writeFileSync(
        join(temporaryDirectory, 'ui-consumer.cjs'),
        `const { createSelectionModel, createSelectControl } = require('@miniextensions/sdk/ui');
if (typeof createSelectControl !== 'function') throw new Error('Missing CJS UI export');
const selection = createSelectionModel({options:[{value:'one',label:'One'}]});
selection.choose(['one']);
if (selection.getState().value[0] !== 'one') throw new Error('Packed CJS selection failed');
selection.destroy();\n`
    );
    run(process.execPath, ['ui-consumer.cjs']);

    const formsConsumer = `
import { FormDraftStore, openLoadedFormDraft, createFormSaveInput, normalizeFormSaveResult, describeLoadedFormFields, createFormController, checkIfFormUrlIsValid } from '@miniextensions/sdk/forms';
if ([openLoadedFormDraft, createFormSaveInput, normalizeFormSaveResult, describeLoadedFormFields, createFormController].some(value => typeof value !== 'function')) throw new Error('Missing Form helper export');
if (checkIfFormUrlIsValid('example.test:8080/path') !== true || checkIfFormUrlIsValid('https://person@example.test') !== false) throw new Error('Packed Form URL predicate failed');
const store = new FormDraftStore();
const draft = store.open({extensionId:'extExample',recordId:null,parent:null},{fldExample:['Design']},[]);
store.write(draft,'fldExample',['Design','Support']);
if (store.snapshot(draft)?.data.fldExample.join(',') !== 'Design,Support') throw new Error('Packed Form draft failed');
store.clear();
if (store.snapshot(draft) !== null) throw new Error('Packed Form draft did not expire');
`;
    writeFileSync(
        join(temporaryDirectory, 'forms-consumer.mjs'),
        formsConsumer
    );
    run(process.execPath, ['forms-consumer.mjs']);
    writeFileSync(
        join(temporaryDirectory, 'forms-consumer.cjs'),
        `const { FormDraftStore, createFormController, checkIfFormUrlIsValid } = require('@miniextensions/sdk/forms');
if (typeof createFormController !== 'function') throw new Error('Missing CommonJS Form controller export');
if (checkIfFormUrlIsValid('mailto:person@example.test') !== true || checkIfFormUrlIsValid('javascript:alert(1)') !== false) throw new Error('CommonJS Form URL predicate failed');
const store = new FormDraftStore();
const draft = store.open({extensionId:'extExample',recordId:null,parent:null},{fldExample:'Draft'},[]);
if (store.snapshot(draft)?.data.fldExample !== 'Draft') throw new Error('CommonJS Form draft failed');
store.clear();\n`
    );
    run(process.execPath, ['forms-consumer.cjs']);

    const portalsConsumer = `
import { createPortalCollection, PortalCollectionError, getPortalMapCoordinates, createPortalMapProviderCoordinator, createPortalMapProviderOwnerScope } from '@miniextensions/sdk/portals';
if ([createPortalCollection, PortalCollectionError, getPortalMapCoordinates, createPortalMapProviderCoordinator, createPortalMapProviderOwnerScope].some(value => typeof value !== 'function')) throw new Error('Missing Portal collection export');
export const helperType = typeof createPortalCollection;
export const mapCoordinates = getPortalMapCoordinates('0', '180');
if (JSON.stringify(mapCoordinates) !== JSON.stringify({lat:0,lng:180})) throw new Error('Packed pure Map coordinates failed');
`;
    writeFileSync(
        join(temporaryDirectory, 'portals-consumer.mjs'),
        portalsConsumer
    );
    run(process.execPath, ['portals-consumer.mjs']);
    writeFileSync(
        join(temporaryDirectory, 'portals-consumer.cjs'),
        `const { createPortalCollection, PortalCollectionError, getPortalMapCoordinates, createPortalMapProviderCoordinator, createPortalMapProviderOwnerScope } = require('@miniextensions/sdk/portals');
if (JSON.stringify(getPortalMapCoordinates('0','180')) !== JSON.stringify({lat:0,lng:180})) throw new Error('CommonJS pure Map coordinates failed');
if ([createPortalCollection, PortalCollectionError, getPortalMapCoordinates, createPortalMapProviderCoordinator, createPortalMapProviderOwnerScope].some(value => typeof value !== 'function')) throw new Error('Missing CommonJS Portal collection export');\n`
    );
    run(process.execPath, ['portals-consumer.cjs']);

    const authPage = {
        extensionScreen: 'password',
        extensionId: 'extension_example',
        language: 'en',
        themeColor: 'blue',
        enableCommentsOnChildForms: false,
        workspaceId: 'workspace_example',
        extensionOwnerUID: 'owner_example',
        faviconUrl: null,
        googleAnalyticsMeasurementId: null,
        isStarterExtension: false,
        payload: {
            baseId: 'base_example',
            loggedInUserCanEditExtension: false,
            showMiniExtensionsBranding: true,
            onFreePlan: true,
            trialExpiresAtUnixEpoch: null,
        },
    };
    const authConsumerBody = `
const flow = createAuthFlow({
    client: createMiniExtensionsClient({apiOrigin:'https://api.example.com'}),
    page: ${JSON.stringify(authPage)},
    getScope: () => ({ownerId:'visitor_example',revision:0})
});
if (!flow.isCurrent() || flow.screen !== 'password') throw new Error('Packed auth flow failed');
flow.destroy();
export const disposed = !flow.isCurrent();
if (!disposed) throw new Error('Packed auth flow did not dispose');
`;
    writeFileSync(
        join(temporaryDirectory, 'auth-consumer.mjs'),
        `import { createAuthFlow } from '@miniextensions/sdk/auth';
import { createMiniExtensionsClient } from '@miniextensions/sdk';
${authConsumerBody}`
    );
    run(process.execPath, ['auth-consumer.mjs']);
    writeFileSync(
        join(temporaryDirectory, 'auth-consumer.cjs'),
        `const { createAuthFlow } = require('@miniextensions/sdk/auth');
const { createMiniExtensionsClient } = require('@miniextensions/sdk');
${authConsumerBody.replace('export const disposed', 'const disposed')}`
    );
    run(process.execPath, ['auth-consumer.cjs']);

    const declarationConsumer =
        consumer +
        rendererTypeConsumer +
        buttonTypedConsumer +
        portalButtonCompositionTypedConsumer +
        durationTypedConsumer +
        portalViewAvailabilityTypedConsumer +
        portalReadFailureTypedConsumer +
        `
import { loadExtensionWithCapabilities, createCachedDeviceFingerprintProvider, getDeviceFingerprint, requiresFormDeviceFingerprint, LimitedFormLoadError } from '@miniextensions/sdk';
import type { LoadExtensionInput, LoadExtensionResult, DeviceFingerprintProvider } from '@miniextensions/sdk';
export async function checkLimitedFormLoad(client: MiniExtensionsClient, input: LoadExtensionInput) {
    const provider: DeviceFingerprintProvider = createCachedDeviceFingerprintProvider(async () => ({version:1, visitorId:'synthetic-installed-visitor-0001'}));
    const identity = await getDeviceFingerprint(provider);
    const result: LoadExtensionResult = await loadExtensionWithCapabilities({client, input, provider, isCurrent: () => true});
    if (result.extensionScreen === 'form_loaded') requiresFormDeviceFingerprint(input.context, result.payload);
    const error = new LimitedFormLoadError('retired');
    // @ts-expect-error host currentness is required
    loadExtensionWithCapabilities({client, input, provider});
    return {identity, result, error};
}
import type { DurationFormat } from '@miniextensions/sdk/formulas';
const publicDurationFormat: DurationFormat = 'h:mm:ss.SSS';
export const durationDisplay: string = getFormattedDuration('1.234', publicDurationFormat, true);
// @ts-expect-error unsupported duration display formats are not public inputs
const unsupportedDurationFormat: DurationFormat = 'mm:ss';
const publicNumber: PublicFieldType.NUMBER = AirtableFieldType.NUMBER;
const formulaNumber: AirtableFieldType.NUMBER = PublicFieldType.NUMBER;
// @ts-expect-error unrelated field kinds must not satisfy numeric enum members
const invalidNumber: PublicFieldType.NUMBER = PublicFieldType.DATE;
import type { ListConditionalFilterPrimaryValuesInput, ConditionalFilterPrimaryValue, ConditionalFilterData, ListAddressPredictionsInput, AddressPrediction, GetFormattedAddressInput, TriggerConfiguredButtonWebhookInput, ConfiguredButtonWebhookSource, TriggerConfiguredButtonWebhookResult } from '@miniextensions/sdk';
export async function checkAdditionalRuntimeTypes(client: MiniExtensionsClient, signal: AbortSignal) {
    const filterData: ConditionalFilterData = {previousFilterFieldId:'fldCountry', previousFilterPrimaryValue:'United States'};
    const conditional: ListConditionalFilterPrimaryValuesInput = {extensionAccessToken:'formToken',linkedRecordsFilterFieldId:'fldRegion',mainTableLinkedRecordsFieldId:'fldProjects',searchTerm:'North',filterData,urlSearchValue:null};
    const values = await client.linkedRecords.listConditionalFilterPrimaryValues(conditional, {signal,session:{visitor:'requestVisitor'}});
    const first: ConditionalFilterPrimaryValue | undefined = values.primaryValues[0];
    const prefill: ConditionalFilterPrimaryValue | null = values.prefillValue;
    const address: ListAddressPredictionsInput = {extensionAccessToken:'formToken',fieldId:'fldAddress',addressFieldValue:'12 Main'};
    const predictions: AddressPrediction[] = await client.addresses.listPredictions(address, {signal});
    const place: GetFormattedAddressInput = {extensionAccessToken:'formToken',fieldId:'fldAddress',placeId:predictions[0]?.placeId ?? 'placeExample'};
    const formatted: string = await client.addresses.getFormattedAddress(place, {signal});
    const current: ConfiguredButtonWebhookSource = {type:'current-record',recordId:'recCurrent'};
    const linked: ConfiguredButtonWebhookSource = {type:'linked-record',linkedRecordId:'recChild',linkedTableId:'tblChildren',parentLinkedRecordFieldId:'fldChildren',selectedCustomViewId:null};
    const button: TriggerConfiguredButtonWebhookInput = {extensionAccessToken:'formToken',fieldId:'fldButton',source:current};
    const result: TriggerConfiguredButtonWebhookResult = await client.buttons.triggerWebhook(button, {signal});
    await client.buttons.triggerWebhook({...button,source:linked}, {signal});
    // @ts-expect-error only configured current-record and linked-record sources are supported
    const arbitrary: ConfiguredButtonWebhookSource = {type:'url',url:'https://other.example'};
    // @ts-expect-error linked source requires the configured outer parent field ID
    const missingParent: ConfiguredButtonWebhookSource = {type:'linked-record',linkedRecordId:'recChild',linkedTableId:'tblChildren'};
    // @ts-expect-error callers do not supply a webhook URL or HTTP method
    const redirected: TriggerConfiguredButtonWebhookInput = {extensionAccessToken:'formToken',fieldId:'fldButton',source:current,url:'https://other.example',method:'POST'};
    return [first?.recordId,prefill?.stringValue,formatted,result.success,arbitrary,missingParent,redirected];
}
import { createSelectControl, mountSelectionControl, createSelectionModel, createFormLinkedRecordLoader, createPortalLinkedRecordLoader, type SelectionLoader } from '@miniextensions/sdk/ui';
import type { MiniExtensionsClient, ListFormLinkedRecordOptionsInput, ListPortalLinkedRecordOptionsInput } from '@miniextensions/sdk';
export function checkUiTypes(field: RuntimeFieldSchema, host: HTMLElement, client: MiniExtensionsClient, form: Omit<ListFormLinkedRecordOptionsInput, 'filter'|'offset'>, portal: Omit<ListPortalLinkedRecordOptionsInput, 'filter'|'offset'>) {
    const native = createSelectControl({field, value: null, onChange: value => void value});
    host.append(native.element);
    const formLoader: SelectionLoader = createFormLinkedRecordLoader({client, input: form, linkedTableId: 'tblExample'});
    const portalLoader: SelectionLoader = createPortalLinkedRecordLoader({client, input: portal, linkedTableId: 'tblExample'});
    const model = createSelectionModel({multiple: true, loadOptions: formLoader});
    const linked = mountSelectionControl(model, {label: 'Projects', formatLabel: option => option.label});
    host.append(linked.element);
    model.reset({loadOptions: portalLoader});
    linked.destroy(); model.destroy(); native.destroy();
}
${formSaveCoordinatorTypedConsumer}
${linkedProjectionTypedConsumer}
import type { FormLoadedResult, RuntimeFieldSchema } from '@miniextensions/sdk';
import { FormDraftStore, openLoadedFormDraft, createFormSaveInput, normalizeFormSaveResult, describeLoadedFormFields, createFormController, checkIfFormUrlIsValid, type FormSaveOptions, type FormOwnerScope } from '@miniextensions/sdk/forms';
const formUrlValid: boolean = checkIfFormUrlIsValid('example.test');
// @ts-expect-error URL syntax predicate requires a string
checkIfFormUrlIsValid(null);
// @ts-expect-error URL syntax predicate returns a boolean, not a replacement href
const formUrlHref: string = checkIfFormUrlIsValid('example.test');
void [formUrlValid, formUrlHref];
export function checkFormHelpers(loaded: FormLoadedResult, client: MiniExtensionsClient, options: FormSaveOptions, getScope: () => FormOwnerScope) {
    const store = new FormDraftStore<AirtableValue>();
    const draft = openLoadedFormDraft({store, loaded});
    const snapshot = store.snapshot(draft);
    if (snapshot !== null) createFormSaveInput({loaded, draft: snapshot, options});
    const descriptors = describeLoadedFormFields(loaded);
    const controller = createFormController({client, loaded, saveOptions: options, getScope, store});
    controller.subscribe(state => void state.validationErrors);
    controller.write(descriptors[0]?.fieldId ?? 'fldExample', ['Design']);
    controller.save().then(result => normalizeFormSaveResult(result.raw, loaded));
    controller.destroy();
}
import type { AirtableValue } from '@miniextensions/sdk';
import type { PortalLoadedResult } from '@miniextensions/sdk';
import { createPortalCollection, type PortalCollectionCriteria, type PortalOwnerScope, type PortalReadOptions, type PortalChildFormRequest, type PortalCollectionSnapshot } from '@miniextensions/sdk/portals';
export async function checkPortalHelpers(portal: PortalLoadedResult, client: MiniExtensionsClient, criteria: PortalCollectionCriteria, getScope: () => PortalOwnerScope, options: PortalReadOptions) {
    const collection = createPortalCollection({client, portal, portalFieldId: 'fldExample', criteria, getScope});
    const outcome = await collection.readFirst(options);
    if (outcome.type === 'loaded' && collection.isCurrent()) {
        const snapshot: PortalCollectionSnapshot = outcome.snapshot;
        const child: PortalChildFormRequest = collection.childFormRequest({access: {type: 'edit', recordId: snapshot.recordIds[0] ?? 'recExample'}, configuredChildExtensionId: 'childExample', query: {}, clientTimeZone: 'UTC', deviceFingerprint: {version: 1, visitorId: null}});
        if (child.isCurrent()) void child.saveContext;
    }
    await collection.readNext(options);
    collection.destroy();
}
import { createAuthFlow, type AuthOwnerScope } from '@miniextensions/sdk/auth';
import type { PasswordRequiredResult, LoginPageResult } from '@miniextensions/sdk';
export async function checkAuthTypes(page: PasswordRequiredResult | LoginPageResult, client: MiniExtensionsClient, getScope: () => AuthOwnerScope) {
    const flow = createAuthFlow({client, page, getScope});
    try {
        if (flow.screen === 'password') {
            const result = await flow.verifyPassword({extensionPassword:'Entered password'});
            if (result.type === 'correct' && flow.isCurrent()) flow.applySession(result.grant);
        } else {
            const result = await flow.login({loginCredentials:{Email:'person@example.test'},loginRecordId:'recExample',fallbackPhoneVerificationNumber:'+15555550100'});
            if (result.type === 'found-record' && flow.isCurrent()) flow.applySession(result.grant);
            if (result.type === 'verification-message-sent' && flow.isCurrent()) {
                const grant = await flow.confirmVerificationCode({challenge:result.challenge,verificationCode:'123456'});
                if (flow.isCurrent()) flow.applySession(grant);
            }
        }
    } finally { flow.destroy(); }
}
export async function checkSignupTypes(page: LoginPageResult, client: MiniExtensionsClient, getScope: () => AuthOwnerScope) {
    const flow = createAuthFlow({client,page,getScope});
    try { const result = await flow.signUp({signUpCredentials:{Email:'person@example.test'}}); return result.ok; }
    finally { flow.destroy(); }
}
export function renderChoiceNames(field: RuntimeFieldSchema): string[] {
    const config = field.airtableField.config;
    switch (config.type) {
        case AirtableFieldType.SINGLE_SELECT:
        case AirtableFieldType.MULTIPLE_SELECTS:
        case AirtableFieldType.EXTERNAL_SYNC_SOURCE:
            return config.options?.choices.map((choice) => {
                const color: string | undefined = choice.color;
                const newOption: boolean | undefined = choice.newOption;
                return choice.id + choice.name + (color ?? '') + (newOption ?? false);
            }) ?? [];
        case AirtableFieldType.SINGLE_COLLABORATOR:
        case AirtableFieldType.MULTIPLE_COLLABORATORS:
        case AirtableFieldType.CREATED_BY:
        case AirtableFieldType.LAST_MODIFIED_BY:
            return config.options?.choices.map((choice) => {
                const avatar: string | undefined = choice.profilePicUrl;
                return choice.id + choice.name + choice.email + (avatar ?? '');
            }) ?? [];
        default:
            return [];
    }
}
export function renderAttachmentPreview(extension: FormLoadedResult): {
    url: string | undefined;
    width: number | undefined;
    height: number | undefined;
} {
    const attachment = extension.payload.persistedAddOnlyAttachmentValuesByFieldId?.fldFiles?.[0];
    const small = attachment?.thumbnails?.small;
    const large = attachment?.thumbnails?.large;
    const full = attachment?.thumbnails?.full;
    return {
        url: large?.url ?? small?.url ?? full?.url,
        width: large?.width,
        height: large?.height,
    };
}
import type { RuntimeTableStates } from '@miniextensions/sdk';
import type { AirtableField as FormulaField, InterpreterContext } from '@miniextensions/sdk/formulas';
type FormulaLinkedStates = RuntimeTableStates | PortalLoadedResult['payload']['initialLinkedTableStates'];
function formulaLinkedStates(states: FormulaLinkedStates): InterpreterContext['linkedTableLoadingStates'] {
    const linked: InterpreterContext['linkedTableLoadingStates'] = {};
    for (const [tableId, state] of Object.entries(states)) {
        linked[tableId] = {type: 'loaded', data: {state}};
    }
    return linked;
}
export function checkLoadedFormFormula(form: FormLoadedResult, linkedStates: RuntimeTableStates) {
    const airtableFields: InterpreterContext['airtableFields'] =
        Object.values(form.payload.fieldIdsToSchemas).map(({airtableField}) => airtableField);
    if (form.payload.formRecord.type !== 'edit') return;
    const formula = new FormulaRunner('{Quantity} * 3');
    formula.context = {
        record: {id: form.payload.formRecord.recordId, fields: form.payload.formRecord.data},
        airtableFields,
        linkedTableLoadingStates: formulaLinkedStates(linkedStates),
    };
    return formula.run();
}
export function checkLoadedPortalFormula(portal: PortalLoadedResult, linkedStates: FormulaLinkedStates = portal.payload.initialLinkedTableStates) {
    const airtableFields: InterpreterContext['airtableFields'] = portal.payload.usersTableFields;
    const formula = new FormulaRunner('{Quantity} * 3');
    formula.context = {
        record: {id: portal.payload.formRecord.recordId, fields: portal.payload.formRecord.data},
        airtableFields,
        linkedTableLoadingStates: formulaLinkedStates(linkedStates),
    };
    return formula.run();
}
export function narrowFormulaNumber(config: FormulaField['config']): number | null {
    if (config.type === AirtableFieldType.NUMBER || config.type === AirtableFieldType.PERCENT) {
        return config.options.precision;
    }
    return null;
}
const enumFormulaConfig: FormulaField['config'] = {type: AirtableFieldType.NUMBER, options: {precision: 2}};
const literalFormulaConfig: FormulaField['config'] = {type: 'formula', options: {isValid: true, result: {type: 'currency', options: {precision: 2, symbol: '$'}}}};
// @ts-expect-error numeric fields require their options; they cannot enter the unformatted fallback
const missingNumberOptions: FormulaField['config'] = {type: 'number'};
// @ts-expect-error date fields require a date format
const missingDateFormat: FormulaField['config'] = {type: 'date', options: {dateFormat: {}}};
// @ts-expect-error linked-record fields require their linked table ID
const missingLinkedTable: FormulaField['config'] = {type: 'multipleRecordLinks', options: {}};
// @ts-expect-error a valid computed field requires its result config
const missingComputedResult: FormulaField['config'] = {type: 'formula', options: {isValid: true, result: null}};
// @ts-expect-error nested computed results retain currency's required symbol
const missingNestedSymbol: FormulaField['config'] = {type: 'rollup', options: {isValid: true, result: {type: 'currency', options: {precision: 2}}}};
// @ts-expect-error field discriminators remain a finite set
const unknownFormulaKind: FormulaField['config'] = {type: 'futureField'};
void [enumFormulaConfig, literalFormulaConfig, missingNumberOptions, missingDateFormat, missingLinkedTable, missingComputedResult, missingNestedSymbol, unknownFormulaKind];
`;

    const sourceEnvelopeFixture = readFileSync(
        'test/runtimeSourceEnvelope.types.ts',
        'utf8'
    );
    assert(sourceEnvelopeFixture.includes("'../src/runtime/index.js'"));
    const sourceEnvelopeConsumer = sourceEnvelopeFixture.replace(
        "'../src/runtime/index.js'",
        "'@miniextensions/sdk'"
    );
    const nativeProgressExactOptionalConsumer = readFileSync(
        'scripts/native-form-progress-exact-optional-consumer.types.ts.txt',
        'utf8'
    );
    const postgresMetadataConsumer = readFileSync(
        'scripts/postgres-public-consumer.types.ts.txt',
        'utf8'
    );
    for (const [filename, module, moduleResolution] of [
        ['consumer.mts', 'NodeNext', 'NodeNext'],
        ['consumer.cts', 'NodeNext', 'NodeNext'],
        ['browser-consumer.ts', 'ESNext', 'Bundler'],
    ]) {
        writeFileSync(
            join(temporaryDirectory, filename),
            declarationConsumer +
                borrowedNativeLinkedBatchTypedConsumer +
                attachmentMetadataTypedConsumer +
                orderedAttachmentUploadTypedConsumer +
                attachmentUploadAdmissionTypedConsumer +
                borrowedAttachmentControllerTypedConsumer +
                borrowedNativeLinkedReadTypedConsumer +
                portalInlineEditQueueTypedConsumer +
                formulaCompatibilityTypedConsumer +
                nativeLinkedRecordRowsTypedConsumer +
                collaboratorSelectionTypedConsumer +
                childNavigationTypedConsumer +
                borrowedLinkedChildTypedConsumer +
                formProgressTypedConsumer +
                nativeFormProgressTypedConsumer +
                nativePortalKernelTypedConsumer +
                ordinaryValidationTypedConsumer +
                canonicalFormTypedConsumer +
                borrowedFormRenderTypedConsumer +
                buttonDispatchGateTypedConsumer +
                borrowedButtonActionTypedConsumer +
                `
const tokenOptions: import('@miniextensions/sdk/formulas').TokenizeOptions = {cache:false,maxTokens:8192};
const parseOptions: import('@miniextensions/sdk/formulas').ParseOptions = {cache:false,maxDepth:48};
new Parser(new Lexer('{Price}').tokenize(tokenOptions)).parse(parseOptions);
// @ts-expect-error token limits are numeric
new Lexer('1').tokenize({maxTokens:'8192'});
// @ts-expect-error depth limits are numeric
new Parser([]).parse({maxDepth:'48'});
`
        );
        const linkedRecordsFilename = `linked-records-${filename}`;
        writeFileSync(
            join(temporaryDirectory, linkedRecordsFilename),
            linkedRecordsTypedConsumer
        );
        const linkedChildFilename = `linked-child-${filename}`;
        writeFileSync(
            join(temporaryDirectory, linkedChildFilename),
            linkedChildTypedConsumer
        );
        const linkedChildEditFilename = `linked-child-edit-${filename}`;
        writeFileSync(
            join(temporaryDirectory, linkedChildEditFilename),
            linkedChildEditTypedConsumer
        );
        const rendererFilename = `renderers-${filename}`;
        writeFileSync(
            join(temporaryDirectory, rendererFilename),
            rendererTypedConsumer
        );
        const pageFilename = `form-pages-${filename}`;
        writeFileSync(
            join(temporaryDirectory, pageFilename),
            formPageTypedConsumer
        );
        const sourceEnvelopeFilename = `source-envelope-${filename}`;
        writeFileSync(
            join(temporaryDirectory, sourceEnvelopeFilename),
            sourceEnvelopeConsumer
        );
        const postgresMetadataFilename = `postgres-metadata-${filename}`;
        writeFileSync(
            join(temporaryDirectory, postgresMetadataFilename),
            postgresMetadataConsumer
        );
        run(process.execPath, [
            require.resolve('typescript/bin/tsc'),
            '--noEmit',
            '--strict',
            '--skipLibCheck',
            'false',
            '--target',
            'ES2022',
            '--module',
            module,
            '--moduleResolution',
            moduleResolution,
            filename,
            rendererFilename,
            linkedRecordsFilename,
            linkedChildFilename,
            linkedChildEditFilename,
            pageFilename,
            sourceEnvelopeFilename,
            postgresMetadataFilename,
            ...formulasGuideSources,
        ]);
        const exactOptionalFilename = `native-progress-exact-optional-${filename}`;
        writeFileSync(
            join(temporaryDirectory, exactOptionalFilename),
            nativeProgressExactOptionalConsumer
        );
        run(process.execPath, [
            require.resolve('typescript/bin/tsc'),
            '--noEmit',
            '--strict',
            '--exactOptionalPropertyTypes',
            '--skipLibCheck',
            'false',
            '--target',
            'ES2022',
            '--module',
            module,
            '--moduleResolution',
            moduleResolution,
            exactOptionalFilename,
            postgresMetadataFilename,
        ]);
    }

    console.log(
        'Installed headless declarations: NodeNext .mts/.cts and Bundler passed with React absent; native progress also checked with exact optional properties.'
    );

    const postgresRuntimeConsumer = readFileSync(
        'scripts/postgres-public-runtime-consumer.js.txt',
        'utf8'
    );
    for (const format of ['esm', 'cjs']) {
        const filename =
            format === 'esm'
                ? 'postgres-runtime-consumer.mjs'
                : 'postgres-runtime-consumer.cjs';
        writeFileSync(
            join(temporaryDirectory, filename),
            (format === 'esm'
                ? "import assert from 'node:assert/strict';\nimport * as SDK from '@miniextensions/sdk';\n"
                : "const assert = require('node:assert/strict');\nconst SDK = require('@miniextensions/sdk');\n") +
                postgresRuntimeConsumer
        );
        run(process.execPath, [filename]);
    }

    const bundled = await build({
        entryPoints: [join(temporaryDirectory, 'consumer.mjs')],
        bundle: true,
        platform: 'browser',
        format: 'iife',
        globalName: 'miniExtensionsFormulaExample',
        write: false,
        logLevel: 'silent',
        metafile: true,
    });
    assert(
        !Object.keys(bundled.metafile.inputs).some((path) => {
            const normalized = path.replace(/\\/g, '/');
            return (
                /\/sdk\/dist\/(?:esm|cjs)\/(?:ui|forms|portals|auth|react)\//.test(
                    normalized
                ) ||
                /(?:^|\/)node_modules\/(?:react|react-dom)(?:\/|$)/.test(
                    normalized
                )
            );
        }),
        'Core consumer unexpectedly bundled optional UI/Form/Portal/Auth/React helpers'
    );
    const browserContext = { URL, TextEncoder, fetch };
    runInNewContext(bundled.outputFiles[0].text, browserContext, {
        timeout: 10000,
    });
    assert.equal(browserContext.miniExtensionsFormulaExample.result, 12);

    const portalBundle = await build({
        absWorkingDir: temporaryDirectory,
        entryPoints: ['portals-consumer.mjs'],
        bundle: true,
        platform: 'browser',
        format: 'iife',
        globalName: 'miniExtensionsPortalExample',
        write: false,
        logLevel: 'silent',
        metafile: true,
    });
    await assertBrowserInputs(portalBundle.metafile, temporaryDirectory);
    assert(
        !Object.keys(portalBundle.metafile.inputs).some(
            (path) =>
                /(?:^|[/\\])(?:react|react-dom|@react-google-maps|@googlemaps)(?:[/\\]|$)/.test(
                    path
                ) || /dist[/\\](?:esm|cjs)[/\\]react[/\\]/.test(path)
        ),
        'Headless Portals must not acquire React/provider modules'
    );
    const portalBrowserContext = { URL, TextEncoder, fetch };
    runInNewContext(portalBundle.outputFiles[0].text, portalBrowserContext, {
        timeout: 10000,
    });
    assert.equal(
        portalBrowserContext.miniExtensionsPortalExample.helperType,
        'function'
    );

    assert.equal(
        await checkNativePortalKernelConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );

    // React is an optional host framework, never an SDK dependency. Check the
    // actual documented recipe only after proving dependency-free UI imports.
    const singleLineRecipes = [
        ...readFileSync(
            join(installedPackage, 'docs/single-line-text.md'),
            'utf8'
        ).matchAll(/```tsx\n([\s\S]*?)\n```/g),
    ];
    assert(singleLineRecipes.length > 0, 'Missing shipped Single-line recipes');
    const reactRecipes = [
        ...uiGuide.matchAll(/```tsx\n([\s\S]*?)\n```/g),
        ...singleLineRecipes,
    ];
    assert(reactRecipes.length > 0, 'Missing React mount/dispose recipe');
    runAgeQualifiedConsumerInstall(run, [
        'install',
        '--ignore-scripts',
        '--no-audit',
        '--no-fund',
        '--package-lock=false',
        'react@19.2.0',
        'react-dom@19.2.0',
        '@types/react@19.2.2',
        '@types/react-dom@19.2.2',
    ]);
    assert.equal(
        await checkPortalSidePanelNavigationConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    for (const extension of ['mts', 'cts']) {
        const filename = `text-input-consumer.${extension}`;
        const reactEditFilename = `linked-child-react-edit-consumer.${extension}`;
        writeFileSync(
            join(temporaryDirectory, filename),
            textInputTypedConsumer +
                radioInputTypedConsumer +
                selectPresentationTypedConsumer +
                attachmentInputTypedConsumer +
                dropdownFilterTypedConsumer +
                addressRequestsTypedConsumer +
                portalSummaryRefreshTypedConsumer +
                ratingInputTypedConsumer +
                calendlyBookingTypedConsumer +
                personBadgeTypedConsumer +
                selectProjectionTypedConsumer +
                richTextSerializationTypedConsumer +
                durationInputTypedConsumer +
                dateInputCompatibilityTypedConsumer +
                recoverableImageTypedConsumer +
                fileSelectionTypedConsumer +
                borrowedFormRenderReactTypedConsumer +
                portalSidePanelNavigationTypedConsumer
        );
        writeFileSync(
            join(temporaryDirectory, reactEditFilename),
            linkedChildReactEditTypedConsumer
        );
        run(process.execPath, [
            require.resolve('typescript/bin/tsc'),
            '--noEmit',
            '--strict',
            '--skipLibCheck',
            'false',
            '--target',
            'ES2022',
            '--module',
            'NodeNext',
            '--moduleResolution',
            'NodeNext',
            filename,
            reactEditFilename,
        ]);
    }
    const reactSources = reactRecipes.map(([, code], index) => {
        const filename = `ui-react-${index}.tsx`;
        writeFileSync(join(temporaryDirectory, filename), code);
        return filename;
    });
    // These exact Portal doc blocks retain strict compilation, after the normal
    // optional React peers/types have been installed in this consumer.
    reactSources.push(...portalsReactGuideSources);
    writeFileSync(
        join(temporaryDirectory, 'field-bindings-react.tsx'),
        `
import { TextField, NumberField, CheckboxField, SelectField, LinkedField, AttachmentField, AttachmentDialog } from '@miniextensions/sdk/react';
import { AttachmentField as NativeAttachmentField, type AttachmentFieldProps as NativeAttachmentFieldProps } from '@miniextensions/sdk/react/attachment';
import type { FormFieldBinding, FormAttachmentController } from '@miniextensions/sdk/forms';
export function NativeAttachment<Upload>(props: NativeAttachmentFieldProps<Upload>) {
    return <NativeAttachmentField {...props} />;
}
export function Fields({binding, attachment}: {binding: FormFieldBinding; attachment: FormAttachmentController}) {
    return <AttachmentDialog onClose={() => {}}>
        <TextField binding={binding} render={({snapshot, binding}) => <input value={typeof snapshot.value === 'string' ? snapshot.value : ''} onChange={e => binding.setValue(e.currentTarget.value)} />} />
        <NumberField binding={binding} /><CheckboxField binding={binding} />
        <SelectField binding={binding} /><LinkedField binding={binding} />
        <AttachmentField binding={binding} controller={attachment} render={({attachment, controller}) => <button disabled={attachment.busy} onClick={() => void controller.upload()}>Upload</button>} />
    </AttachmentDialog>;
}
`
    );
    reactSources.push('field-bindings-react.tsx');
    writeFileSync(
        join(temporaryDirectory, 'text-input-consumer.tsx'),
        textInputJsxConsumer +
            ratingInputJsxConsumer +
            calendlyBookingJsxConsumer +
            personBadgeJsxConsumer +
            recoverableImageJsxConsumer +
            borrowedFormRenderReactTypedConsumer +
            portalSidePanelNavigationTypedConsumer
    );
    reactSources.push('text-input-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'multiple-select-react-consumer.tsx'),
        multipleSelectReactTypedConsumer
    );
    reactSources.push('multiple-select-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'linked-records-react-consumer.tsx'),
        linkedRecordsReactTypedConsumer
    );
    reactSources.push('linked-records-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'button-react-consumer.tsx'),
        buttonReactTypedConsumer
    );
    reactSources.push('button-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'renderer-react-consumer.tsx'),
        rendererReactTypedConsumer
    );
    reactSources.push('renderer-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'single-select-react-consumer.tsx'),
        reactSingleSelectTypedConsumer
    );
    reactSources.push('single-select-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'single-select-react-consumer.cts'),
        reactSingleSelectCommonJsTypedConsumer
    );
    run(process.execPath, [
        require.resolve('typescript/bin/tsc'),
        '--noEmit',
        '--strict',
        '--target',
        'ES2022',
        '--module',
        'NodeNext',
        '--moduleResolution',
        'NodeNext',
        'single-select-react-consumer.cts',
    ]);
    writeFileSync(
        join(temporaryDirectory, 'last-modified-time-react-consumer.tsx'),
        lastModifiedTimeReactTypedConsumer
    );
    reactSources.push('last-modified-time-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'created-time-react-consumer.tsx'),
        createdTimeReactTypedConsumer
    );
    reactSources.push('created-time-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'last-modified-by-react-consumer.tsx'),
        lastModifiedByReactTypedConsumer
    );
    reactSources.push('last-modified-by-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'created-by-react-consumer.tsx'),
        createdByReactTypedConsumer
    );
    reactSources.push('created-by-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'external-sync-source-react-consumer.tsx'),
        externalSyncSourceReactTypedConsumer
    );
    reactSources.push('external-sync-source-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'count-react-consumer.tsx'),
        countReactTypedConsumer
    );
    reactSources.push('count-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'formula-react-consumer.tsx'),
        formulaReactTypedConsumer
    );
    reactSources.push('formula-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'rollup-react-consumer.tsx'),
        rollupReactTypedConsumer
    );
    reactSources.push('rollup-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'lookup-react-consumer.tsx'),
        lookupReactTypedConsumer
    );
    reactSources.push('lookup-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'barcode-react-consumer.tsx'),
        barcodeReactTypedConsumer
    );
    reactSources.push('barcode-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'single-collaborator-react-consumer.tsx'),
        singleCollaboratorReactTypedConsumer
    );
    reactSources.push('single-collaborator-react-consumer.tsx');
    for (const extension of ['mts', 'cts']) {
        const source = `single-collaborator-node-consumer.${extension}`;
        writeFileSync(
            join(temporaryDirectory, source),
            singleCollaboratorNodeTypedConsumer
        );
        run(process.execPath, [
            require.resolve('typescript/bin/tsc'),
            '--noEmit',
            '--strict',
            '--target',
            'ES2022',
            '--module',
            'NodeNext',
            '--moduleResolution',
            'NodeNext',
            source,
        ]);
    }
    writeFileSync(
        join(temporaryDirectory, 'multiple-collaborators-react-consumer.tsx'),
        multipleCollaboratorsReactTypedConsumer
    );
    reactSources.push('multiple-collaborators-react-consumer.tsx');
    for (const extension of ['mts', 'cts']) {
        const source = `multiple-collaborators-node-consumer.${extension}`;
        writeFileSync(
            join(temporaryDirectory, source),
            multipleCollaboratorsNodeTypedConsumer
        );
        run(process.execPath, [
            require.resolve('typescript/bin/tsc'),
            '--noEmit',
            '--strict',
            '--target',
            'ES2022',
            '--module',
            'NodeNext',
            '--moduleResolution',
            'NodeNext',
            source,
        ]);
    }
    writeFileSync(
        join(temporaryDirectory, 'rich-text-react-consumer.tsx'),
        richTextReactTypedConsumer
    );
    reactSources.push('rich-text-react-consumer.tsx');
    for (const extension of ['mts', 'cts']) {
        const source = `rich-text-node-consumer.${extension}`;
        writeFileSync(
            join(temporaryDirectory, source),
            richTextNodeTypedConsumer
        );
        run(process.execPath, [
            require.resolve('typescript/bin/tsc'),
            '--noEmit',
            '--strict',
            '--target',
            'ES2022',
            '--module',
            'NodeNext',
            '--moduleResolution',
            'NodeNext',
            source,
        ]);
    }
    writeFileSync(
        join(temporaryDirectory, 'ai-text-react-consumer.tsx'),
        aiTextReactTypedConsumer
    );
    reactSources.push('ai-text-react-consumer.tsx');
    for (const extension of ['mts', 'cts']) {
        const source = `ai-text-node-consumer.${extension}`;
        writeFileSync(
            join(temporaryDirectory, source),
            aiTextNodeTypedConsumer
        );
        run(process.execPath, [
            require.resolve('typescript/bin/tsc'),
            '--noEmit',
            '--strict',
            '--target',
            'ES2022',
            '--module',
            'NodeNext',
            '--moduleResolution',
            'NodeNext',
            source,
        ]);
    }
    writeFileSync(
        join(temporaryDirectory, 'multiple-attachments-react-consumer.tsx'),
        multipleAttachmentsReactTypedConsumer
    );
    reactSources.push('multiple-attachments-react-consumer.tsx');
    for (const extension of ['mts', 'cts']) {
        const source = `multiple-attachments-node-consumer.${extension}`;
        writeFileSync(
            join(temporaryDirectory, source),
            multipleAttachmentsNodeTypedConsumer
        );
        run(process.execPath, [
            require.resolve('typescript/bin/tsc'),
            '--noEmit',
            '--strict',
            '--target',
            'ES2022',
            '--module',
            'NodeNext',
            '--moduleResolution',
            'NodeNext',
            source,
        ]);
    }
    writeFileSync(
        join(temporaryDirectory, 'readonly-attachments-react-consumer.tsx'),
        readonlyAttachmentsReactTypedConsumer
    );
    reactSources.push('readonly-attachments-react-consumer.tsx');
    for (const extension of ['mts', 'cts']) {
        const source = `readonly-attachments-react-node-consumer.${extension}`;
        writeFileSync(
            join(temporaryDirectory, source),
            readonlyAttachmentsNodeTypedConsumer
        );
        run(process.execPath, [
            require.resolve('typescript/bin/tsc'),
            '--noEmit',
            '--strict',
            '--target',
            'ES2022',
            '--module',
            'NodeNext',
            '--moduleResolution',
            'NodeNext',
            source,
        ]);
    }
    writeFileSync(
        join(temporaryDirectory, 'autonumber-react-consumer.tsx'),
        autoNumberReactTypedConsumer
    );
    reactSources.push('autonumber-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'rating-react-consumer.tsx'),
        ratingReactTypedConsumer
    );
    reactSources.push('rating-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'multiline-text-react-consumer.tsx'),
        multilineTextReactTypedConsumer
    );
    reactSources.push('multiline-text-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'percent-react-consumer.tsx'),
        percentReactTypedConsumer
    );
    reactSources.push('percent-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'phone-number-react-consumer.tsx'),
        phoneNumberReactTypedConsumer
    );
    reactSources.push('phone-number-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'url-react-consumer.tsx'),
        urlReactTypedConsumer
    );
    reactSources.push('url-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'email-react-consumer.tsx'),
        emailReactTypedConsumer
    );
    reactSources.push('email-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'duration-react-consumer.tsx'),
        durationReactTypedConsumer
    );
    reactSources.push('duration-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'date-renderer-react-consumer.tsx'),
        dateRendererReactTypedConsumer
    );
    reactSources.push('date-renderer-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'datetime-renderer-react-consumer.tsx'),
        dateTimeRendererReactTypedConsumer
    );
    reactSources.push('datetime-renderer-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'duration-renderer-react-consumer.tsx'),
        durationRendererReactTypedConsumer
    );
    reactSources.push('duration-renderer-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'currency-renderer-react-consumer.tsx'),
        currencyRendererReactTypedConsumer
    );
    reactSources.push('currency-renderer-react-consumer.tsx');
    writeFileSync(
        join(temporaryDirectory, 'form-composition-consumer.ts'),
        formCompositionTypedConsumer
    );
    reactSources.push('form-composition-consumer.ts');
    writeFileSync(
        join(temporaryDirectory, 'cross-page-choice-consumer.ts'),
        crossPageChoiceTypedConsumer
    );
    reactSources.push('cross-page-choice-consumer.ts');
    writeFileSync(
        join(temporaryDirectory, 'select-availability-bridge-consumer.ts'),
        selectAvailabilityBridgeTypedConsumer
    );
    reactSources.push('select-availability-bridge-consumer.ts');
    writeFileSync(
        join(temporaryDirectory, 'portal-composition-consumer.ts'),
        portalCompositionTypedConsumer
    );
    reactSources.push('portal-composition-consumer.ts');
    writeFileSync(
        join(temporaryDirectory, 'portal-button-composition-consumer.ts'),
        portalButtonCompositionReactTypedConsumer
    );
    reactSources.push('portal-button-composition-consumer.ts');
    const linkedChildRecipes = [
        ...formsGuide.matchAll(/```tsx\n([\s\S]*?)\n```/g),
    ].filter(([, code]) =>
        code.includes('export function createLinkedChildPanel(')
    );
    assert.equal(
        linkedChildRecipes.length,
        1,
        'Missing shipped linked-child panel'
    );
    writeFileSync(
        join(temporaryDirectory, 'linked-child-guide.tsx'),
        linkedChildRecipes[0][1]
    );
    reactSources.push('linked-child-guide.tsx');
    const compositionRecipes = [
        ...readFileSync(
            join(installedPackage, 'docs/field-bindings.md'),
            'utf8'
        ).matchAll(/```(ts|tsx)\n([\s\S]*?)\n```/g),
    ].filter(
        ([, , code]) =>
            code.includes('export function createFormPresentation(') ||
            code.includes('export function CustomForm(')
    );
    assert.equal(
        compositionRecipes.length,
        2,
        'Missing shipped Form composition recipes'
    );
    for (const [, language, code] of compositionRecipes) {
        const path = `form-composition-guide-${reactSources.length}.${language}`;
        writeFileSync(join(temporaryDirectory, path), code);
        reactSources.push(path);
    }
    const portalCompositionRecipes = [
        ...readFileSync(
            join(installedPackage, 'docs/field-bindings.md'),
            'utf8'
        ).matchAll(/```(ts|tsx)\n([\s\S]*?)\n```/g),
    ].filter(
        ([, , code]) =>
            code.includes('export function createPortalPresentation(') ||
            code.includes('export function CustomPortal(')
    );
    assert.equal(
        portalCompositionRecipes.length,
        2,
        'Missing shipped Portal composition recipes'
    );
    for (const [, language, code] of portalCompositionRecipes) {
        const path = `portal-composition-guide-${reactSources.length}.${language}`;
        writeFileSync(join(temporaryDirectory, path), code);
        reactSources.push(path);
    }
    run(process.execPath, [
        require.resolve('typescript/bin/tsc'),
        '--noEmit',
        '--strict',
        '--target',
        'ES2022',
        '--module',
        'ESNext',
        '--moduleResolution',
        'Bundler',
        '--jsx',
        'react-jsx',
        ...reactSources,
    ]);

    console.log(
        'Installed React declarations: NodeNext .mts/.cts and Bundler passed.'
    );

    assert.equal(
        await checkPortalEditorConsumer({
            consumerDirectory: temporaryDirectory,
            happyDomModulePath: require.resolve('happy-dom'),
        }),
        25
    );
    // Resolve CSS and React through the installed archive, not checkout aliases.
    for (const name of [
        'button',
        'checkbox',
        'multiple-select',
        'linked-records',
        'single-select',
        'text',
        'last-modified-time',
        'last-modified-by',
        'created-by',
        'created-time',
        'external-sync-source',
        'multiline-text',
        'phone-number',
        'url',
        'number',
        'autonumber',
        'rating',
        'percent',
        'count',
        'date',
        'datetime',
        'duration',
        'email',
        'currency',
    ]) {
        const stylesheet =
            name === 'last-modified-time'
                ? 'datetime'
                : ['autonumber', 'percent', 'rating', 'count'].includes(name)
                  ? 'number'
                  : [
                          'email',
                          'url',
                          'phone-number',
                          'multiline-text',
                          'last-modified-by',
                          'created-by',
                          'external-sync-source',
                      ].includes(name)
                    ? 'text'
                    : name === 'created-time'
                      ? 'datetime'
                      : name;
        if (name === 'autonumber') {
            const sources = [
                '.gitignore',
                'README.md',
                'build.mjs',
                'dev.mjs',
                'index.html',
                'main.ts',
                'styles.css',
            ].map((file) => `examples/react-autonumber/${file}`);
            for (const path of sources)
                assert(
                    existsSync(join(process.cwd(), path)),
                    `Missing AutoNumber example source: ${path}`
                );
            const generated = ['index.html', 'main.js', 'main.css'].map(
                (file) => `examples/react-autonumber/.generated/${file}`
            );
            assert.deepEqual(
                run(
                    'git',
                    ['check-ignore', '--no-index', ...generated],
                    process.cwd()
                )
                    .trim()
                    .split(/\r?\n/),
                generated,
                'AutoNumber preview outputs must remain ignored'
            );
            assert.throws(
                () =>
                    run(
                        'git',
                        ['check-ignore', '--no-index', ...sources],
                        process.cwd()
                    ),
                (error) =>
                    error.status === 1 &&
                    String(error.stdout ?? '').trim() === '',
                'AutoNumber example sources must remain unignored'
            );
        }
        if (name === 'currency') {
            const sourcePaths = [
                '.gitignore',
                'README.md',
                'dev.mjs',
                'index.html',
                'main.ts',
                'styles.css',
                'tsconfig.json',
            ].map((file) => `examples/react-currency/${file}`);
            for (const path of sourcePaths)
                assert(
                    existsSync(join(process.cwd(), path)),
                    `Missing Currency example source: ${path}`
                );
            const generatedPaths = ['index.html', 'main.js', 'main.css'].map(
                (file) => `examples/react-currency/.generated/${file}`
            );
            assert.deepEqual(
                run(
                    'git',
                    ['check-ignore', '--no-index', ...generatedPaths],
                    process.cwd()
                )
                    .trim()
                    .split(/\r?\n/),
                generatedPaths,
                'Currency preview outputs must remain ignored'
            );
            assert.throws(
                () =>
                    run(
                        'git',
                        ['check-ignore', '--no-index', ...sourcePaths],
                        process.cwd()
                    ),
                (error) =>
                    error.status === 1 &&
                    String(error.stdout ?? '').trim() === '',
                'Currency example sources must remain unignored'
            );
        }
        if (name === 'count') {
            const sources = [
                '.gitignore',
                'README.md',
                'dev.mjs',
                'index.html',
                'main.ts',
                'styles.css',
                'tsconfig.json',
            ].map((file) => `examples/react-count/${file}`);
            for (const path of sources)
                assert(
                    existsSync(join(process.cwd(), path)),
                    `Missing Count example source: ${path}`
                );
            assert.deepEqual(
                run(
                    'git',
                    ['ls-files', '--error-unmatch', ...sources],
                    process.cwd()
                )
                    .trim()
                    .split(/\r?\n/),
                sources,
                'Count example sources must remain tracked'
            );
            const generated = ['index.html', 'main.js', 'main.css'].map(
                (file) => `examples/react-count/.generated/${file}`
            );
            assert.deepEqual(
                run(
                    'git',
                    ['check-ignore', '--no-index', ...generated],
                    process.cwd()
                )
                    .trim()
                    .split(/\r?\n/),
                generated,
                'Count preview outputs must remain ignored'
            );
            assert.throws(
                () =>
                    run(
                        'git',
                        ['check-ignore', '--no-index', ...sources],
                        process.cwd()
                    ),
                (error) =>
                    error.status === 1 &&
                    String(error.stdout ?? '').trim() === '',
                'Count example sources must remain unignored'
            );
        }
        if (name === 'single-select') {
            const sources = [
                '.gitignore',
                'README.md',
                'dev.mjs',
                'index.html',
                'main.ts',
                'styles.css',
                'tsconfig.json',
            ].map((file) => `examples/react-single-select/${file}`);
            for (const path of sources)
                assert(
                    existsSync(join(process.cwd(), path)),
                    `Missing Single Select example source: ${path}`
                );
            assert.deepEqual(
                run(
                    'git',
                    ['ls-files', '--error-unmatch', ...sources],
                    process.cwd()
                )
                    .trim()
                    .split(/\r?\n/),
                sources,
                'Single Select example sources must remain tracked'
            );
            const generated = ['index.html', 'main.js', 'main.css'].map(
                (file) => `examples/react-single-select/.generated/${file}`
            );
            assert.deepEqual(
                run(
                    'git',
                    ['check-ignore', '--no-index', ...generated],
                    process.cwd()
                )
                    .trim()
                    .split(/\r?\n/),
                generated,
                'Single Select preview outputs must remain ignored'
            );
            assert.throws(
                () =>
                    run(
                        'git',
                        ['check-ignore', '--no-index', ...sources],
                        process.cwd()
                    ),
                (error) =>
                    error.status === 1 &&
                    String(error.stdout ?? '').trim() === '',
                'Single Select example sources must remain unignored'
            );
        }
        if (name === 'last-modified-time') {
            const sources = [
                '.gitignore',
                'README.md',
                'dev.mjs',
                'index.html',
                'main.ts',
                'styles.css',
                'tsconfig.json',
            ].map((file) => `examples/react-last-modified-time/${file}`);
            for (const path of sources)
                assert(
                    existsSync(join(process.cwd(), path)),
                    `Missing Last Modified Time example source: ${path}`
                );
            assert.deepEqual(
                run(
                    'git',
                    ['ls-files', '--error-unmatch', ...sources],
                    process.cwd()
                )
                    .trim()
                    .split(/\r?\n/),
                sources,
                'Last Modified Time example sources must remain tracked'
            );
            const generated = ['index.html', 'main.js', 'main.css'].map(
                (file) => `examples/react-last-modified-time/.generated/${file}`
            );
            assert.deepEqual(
                run(
                    'git',
                    ['check-ignore', '--no-index', ...generated],
                    process.cwd()
                )
                    .trim()
                    .split(/\r?\n/),
                generated,
                'Last Modified Time preview outputs must remain ignored'
            );
            assert.throws(
                () =>
                    run(
                        'git',
                        ['check-ignore', '--no-index', ...sources],
                        process.cwd()
                    ),
                (error) =>
                    error.status === 1 &&
                    String(error.stdout ?? '').trim() === '',
                'Last Modified Time example sources must remain unignored'
            );
        }
        if (name === 'created-time') {
            const sources = [
                '.gitignore',
                'README.md',
                'dev.mjs',
                'index.html',
                'main.ts',
                'styles.css',
                'tsconfig.json',
            ].map((file) => `examples/react-created-time/${file}`);
            for (const path of sources)
                assert(
                    existsSync(join(process.cwd(), path)),
                    `Missing Created Time example source: ${path}`
                );
            assert.deepEqual(
                run(
                    'git',
                    ['ls-files', '--error-unmatch', ...sources],
                    process.cwd()
                )
                    .trim()
                    .split(/\r?\n/),
                sources,
                'Created Time example sources must remain tracked'
            );
            const generated = ['index.html', 'main.js', 'main.css'].map(
                (file) => `examples/react-created-time/.generated/${file}`
            );
            assert.deepEqual(
                run(
                    'git',
                    ['check-ignore', '--no-index', ...generated],
                    process.cwd()
                )
                    .trim()
                    .split(/\r?\n/),
                generated,
                'Created Time preview outputs must remain ignored'
            );
            assert.throws(
                () =>
                    run(
                        'git',
                        ['check-ignore', '--no-index', ...sources],
                        process.cwd()
                    ),
                (error) =>
                    error.status === 1 &&
                    String(error.stdout ?? '').trim() === '',
                'Created Time example sources must remain unignored'
            );
        }
        if (name === 'last-modified-by') {
            const sources = [
                '.gitignore',
                'README.md',
                'dev.mjs',
                'index.html',
                'main.ts',
                'styles.css',
                'tsconfig.json',
            ].map((file) => `examples/react-last-modified-by/${file}`);
            for (const path of sources)
                assert(
                    existsSync(join(process.cwd(), path)),
                    `Missing Last Modified By example source: ${path}`
                );
            assert.deepEqual(
                run(
                    'git',
                    ['ls-files', '--error-unmatch', ...sources],
                    process.cwd()
                )
                    .trim()
                    .split(/\r?\n/),
                sources,
                'Last Modified By example sources must remain tracked'
            );
            const generated = ['index.html', 'main.js', 'main.css'].map(
                (file) => `examples/react-last-modified-by/.generated/${file}`
            );
            assert.deepEqual(
                run(
                    'git',
                    ['check-ignore', '--no-index', ...generated],
                    process.cwd()
                )
                    .trim()
                    .split(/\r?\n/),
                generated,
                'Last Modified By preview outputs must remain ignored'
            );
            assert.throws(
                () =>
                    run(
                        'git',
                        ['check-ignore', '--no-index', ...sources],
                        process.cwd()
                    ),
                (error) =>
                    error.status === 1 &&
                    String(error.stdout ?? '').trim() === '',
                'Last Modified By example sources must remain unignored'
            );
        }
        if (name === 'created-by') {
            const sources = [
                '.gitignore',
                'README.md',
                'dev.mjs',
                'index.html',
                'main.ts',
                'styles.css',
                'tsconfig.json',
            ].map((file) => `examples/react-created-by/${file}`);
            for (const path of sources)
                assert(
                    existsSync(join(process.cwd(), path)),
                    `Missing Created By example source: ${path}`
                );
            assert.deepEqual(
                run(
                    'git',
                    ['ls-files', '--error-unmatch', ...sources],
                    process.cwd()
                )
                    .trim()
                    .split(/\r?\n/),
                sources,
                'Created By example sources must remain tracked'
            );
            const generated = ['index.html', 'main.js', 'main.css'].map(
                (file) => `examples/react-created-by/.generated/${file}`
            );
            assert.deepEqual(
                run(
                    'git',
                    ['check-ignore', '--no-index', ...generated],
                    process.cwd()
                )
                    .trim()
                    .split(/\r?\n/),
                generated,
                'Created By preview outputs must remain ignored'
            );
            assert.throws(
                () =>
                    run(
                        'git',
                        ['check-ignore', '--no-index', ...sources],
                        process.cwd()
                    ),
                (error) =>
                    error.status === 1 &&
                    String(error.stdout ?? '').trim() === '',
                'Created By example sources must remain unignored'
            );
        }
        if (name === 'external-sync-source') {
            const sources = [
                '.gitignore',
                'README.md',
                'dev.mjs',
                'index.html',
                'main.ts',
                'styles.css',
                'tsconfig.json',
            ].map((file) => `examples/react-external-sync-source/${file}`);
            for (const path of sources)
                assert(
                    existsSync(join(process.cwd(), path)),
                    `Missing External Sync Source example source: ${path}`
                );
            assert.deepEqual(
                run(
                    'git',
                    ['ls-files', '--error-unmatch', ...sources],
                    process.cwd()
                )
                    .trim()
                    .split(/\r?\n/),
                sources,
                'External Sync Source example sources must remain tracked'
            );
            const generated = ['index.html', 'main.js', 'main.css'].map(
                (file) =>
                    `examples/react-external-sync-source/.generated/${file}`
            );
            assert.deepEqual(
                run(
                    'git',
                    ['check-ignore', '--no-index', ...generated],
                    process.cwd()
                )
                    .trim()
                    .split(/\r?\n/),
                generated,
                'External Sync Source preview outputs must remain ignored'
            );
            assert.throws(
                () =>
                    run(
                        'git',
                        ['check-ignore', '--no-index', ...sources],
                        process.cwd()
                    ),
                (error) =>
                    error.status === 1 &&
                    String(error.stdout ?? '').trim() === '',
                'External Sync Source example sources must remain unignored'
            );
        }
        const exampleDirectory = join(temporaryDirectory, `${name}-example`);
        mkdirSync(exampleDirectory);
        const exampleFiles = ['main.ts', 'styles.css'];
        if (name === 'email') exampleFiles.push('owners.ts');
        for (const file of exampleFiles) {
            cpSync(
                join(process.cwd(), `examples/react-${name}`, file),
                join(exampleDirectory, file)
            );
        }
        run(process.execPath, [
            require.resolve('typescript/bin/tsc'),
            '--noEmit',
            '--strict',
            '--target',
            'ES2022',
            '--module',
            'NodeNext',
            '--moduleResolution',
            'NodeNext',
            `${name}-example/main.ts`,
        ]);
        const exampleBundle = await build({
            absWorkingDir: temporaryDirectory,
            entryPoints: [`${name}-example/main.ts`],
            bundle: true,
            platform: 'browser',
            format: 'esm',
            target: 'es2022',
            outdir: `${name}-example/dist`,
            write: false,
        });
        assert(
            exampleBundle.outputFiles.some(
                (file) =>
                    file.path.endsWith('.css') &&
                    file.text.includes(`.mx-sdk-${stylesheet}`)
            )
        );
        assert.equal(
            readFileSync(
                join(installedPackage, `dist/esm/react/${stylesheet}.css`),
                'utf8'
            ),
            readFileSync(
                join(installedPackage, `dist/cjs/react/${stylesheet}.css`),
                'utf8'
            )
        );
    }
    // Retire the completed browser/example build service before the matrices.
    await stop();
    const portalShellProof = checkPortalShellReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
        esbuildModulePath: require.resolve('esbuild'),
    });
    await stop();
    assert.equal(portalShellProof.versions.length, 2);
    assert.equal(portalShellProof.cleanup, 'completed');
    const readonlyPortalListProof = checkReadonlyPortalListReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
        esbuildModulePath: require.resolve('esbuild'),
    });
    await stop();
    assert.equal(readonlyPortalListProof.versions.length, 2);
    assert.equal(readonlyPortalListProof.cleanup, 'completed');
    const portalPagingControlsProof = checkPortalPagingControlsReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        happyDomModulePath: require.resolve('happy-dom'),
        typescriptBin: require.resolve('typescript/bin/tsc'),
    });
    assert.equal(portalPagingControlsProof.results.length, 4);
    assert.equal(portalPagingControlsProof.cleanup, 'completed');
    const nativePortalKernelProof = checkNativePortalKernelReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
    });
    await stop();
    assert.equal(nativePortalKernelProof.versions.length, 2);
    assert.equal(nativePortalKernelProof.cleanup, 'completed');

    const savedProgressProof = checkSavedProgressReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
        esbuildModulePath: require.resolve('esbuild'),
    });
    await stop();
    assert.equal(savedProgressProof.versions.length, 2);
    assert.equal(savedProgressProof.cleanup, 'completed');
    const customerChatProof = checkCustomerChatMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(customerChatProof.versions.length, 2);
    assert.equal(customerChatProof.cleanup, 'completed');
    const buttonProof = checkButtonReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
        esbuildModulePath: require.resolve('esbuild'),
    });
    await stop();
    assert.equal(buttonProof.versions.length, 2);
    assert.equal(buttonProof.cleanup, 'completed');
    const checkboxProof = checkCheckboxReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
        esbuildModulePath: require.resolve('esbuild'),
    });
    await stop();
    assert.equal(checkboxProof.versions.length, 2);
    assert.equal(checkboxProof.cleanup, 'completed');
    const linkedRecordsRendererProof = await checkLinkedRecordsRendererConsumer(
        {
            consumerDirectory: temporaryDirectory,
            happyDomModulePath: require.resolve('happy-dom'),
        }
    );
    assert.equal(linkedRecordsRendererProof.checks, 12);
    console.log(
        `Installed bounded Linked Records renderer, Form/Grid/List declarations, CSS and example: ${linkedRecordsRendererProof.checks} ESM/CJS groups passed.`
    );
    const multipleSelectProof = await checkMultipleSelectConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(multipleSelectProof.checks, 4);
    console.log(
        `Installed Multiple Select component, Form/Grid/List declarations, CSS and example: ${multipleSelectProof.checks} ESM/CJS groups passed.`
    );
    const singleSelectProof = await checkReactSingleSelectConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(singleSelectProof.checks, 24);
    console.log(
        `Installed Single Select renderer, native choice drafts, explicit Add Choice/Save, accepted Portal surfaces, CSS and local example: ${singleSelectProof.checks} ESM/CJS groups passed; synthetic owners only.`
    );
    const lastModifiedTimeProof = await checkLastModifiedTimeConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(lastModifiedTimeProof.checks, 20);
    console.log(
        `Installed Last Modified Time renderer, validity-gated native timestamps, shared DateTime CSS and local example: ${lastModifiedTimeProof.checks} ESM/CJS groups passed; synthetic owners only.`
    );
    const createdTimeProof = await checkCreatedTimeConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(createdTimeProof.checks, 20);
    console.log(
        `Installed Created Time renderer, readonly native timestamp text, shared DateTime CSS and local example: ${createdTimeProof.checks} ESM/CJS groups passed; synthetic owners only.`
    );
    const lastModifiedByProof = await checkLastModifiedByConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(lastModifiedByProof.checks, 28);
    console.log(
        `Installed Last Modified By binding/helper and controlled readonly display: ${lastModifiedByProof.checks} ESM/CJS groups (20 legacy plus 8 controlled) passed; synthetic owners only.`
    );
    const createdByProof = await checkCreatedByConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(createdByProof.checks, 28);
    console.log(
        `Installed Created By binding/helper and controlled readonly display: ${createdByProof.checks} ESM/CJS groups (20 legacy plus 8 controlled) passed; synthetic owners only.`
    );
    const externalSyncSourceProof = await checkExternalSyncSourceConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(externalSyncSourceProof.checks, 24);
    console.log(
        `Installed External Sync Source renderer, readonly SDK strings, shared Text CSS and local example: ${externalSyncSourceProof.checks} ESM/CJS groups passed; synthetic owners only.`
    );
    const textProof = await checkTextConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(textProof.checks, 8);
    console.log(
        `Installed Text renderer, binding, CSS and local example: ${textProof.checks} ESM/CJS groups passed; synthetic drafts only.`
    );
    const multilineTextProof = await checkMultilineTextConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(multilineTextProof.checks, 20);
    console.log(
        `Installed Multiline Text renderer, binding, shared Text CSS and local example: ${multilineTextProof.checks} ESM/CJS groups passed; synthetic drafts only.`
    );
    const phoneNumberProof = await checkPhoneNumberConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(phoneNumberProof.checks, 12);
    console.log(
        `Installed Phone Number renderer, binding, shared Text CSS and local example: ${phoneNumberProof.checks} ESM/CJS groups passed; synthetic drafts only.`
    );
    const urlProof = await checkUrlConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(urlProof.checks, 16);
    console.log(
        `Installed URL renderer, binding, controlled and read-only field, CSS and local example: ${urlProof.checks} ESM/CJS groups passed; synthetic drafts only.`
    );
    const emailProof = await checkEmailConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    // Preserve the twelve legacy groups plus three controlled groups per format.
    assert.equal(emailProof.checks, 18);
    console.log(
        `Installed Email renderer, binding, controlled input, shared Text CSS and local example: ${emailProof.checks} ESM/CJS groups passed; synthetic drafts only.`
    );
    const numberProof = await checkNumberConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(numberProof.checks, 8);
    console.log(
        `Installed Number renderer, scalar binding, CSS and local example: ${numberProof.checks} ESM/CJS groups passed; synthetic drafts only.`
    );
    const formulaProof = await checkFormulaConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(formulaProof.checks, 26);
    const controlledFormulaMatrix = await checkControlledFormulaReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
    });
    await stop();
    assert.equal(controlledFormulaMatrix.profiles.length, 4);
    console.log(
        `Installed Formula presentation: ${formulaProof.checks} ESM/CJS scenarios passed; synthetic owners only.`
    );
    const rollupProof = await checkRollupConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(rollupProof.checks, 40);
    const rollupMatrix = checkRollupReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(rollupMatrix.versions.length, 2);
    console.log(
        `Installed Rollup presentation: ${rollupProof.checks} ESM/CJS scenarios passed; synthetic owners only.`
    );
    const lookupProof = await checkLookupConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(lookupProof.checks, 44);
    console.log(
        `Installed Lookup presentation: ${lookupProof.checks} ESM/CJS scenarios passed; synthetic owners only.`
    );
    const barcodeProof = await checkBarcodeConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(barcodeProof.checks, 60);
    console.log(
        `Installed Barcode presentation: ${barcodeProof.checks} ESM/CJS scenarios passed; synthetic owners only.`
    );
    const singleCollaboratorProof = await checkSingleCollaboratorConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(
        singleCollaboratorProof.checks,
        singleCollaboratorConsumerCheckCount
    );
    console.log(
        `Installed Single Collaborator presentation: ${singleCollaboratorProof.checks} ESM/CJS scenarios passed; synthetic owners only.`
    );
    const multipleCollaboratorsProof = await checkMultipleCollaboratorsConsumer(
        {
            consumerDirectory: temporaryDirectory,
            happyDomModulePath: require.resolve('happy-dom'),
        }
    );
    assert.equal(
        multipleCollaboratorsProof.checks,
        multipleCollaboratorsConsumerCheckCount
    );
    console.log(
        `Installed Multiple Collaborators presentation: ${multipleCollaboratorsProof.checks} ESM/CJS scenarios passed; synthetic owners only.`
    );
    const richTextProof = await checkRichTextConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
        mode: 'public-export',
    });
    assert.equal(richTextProof.checks, richTextConsumerCheckCount);
    assert.equal(richTextProof.publicExportVerified, true);
    console.log(
        `Installed Rich Text literal presentation: ${richTextProof.checks} public-export ESM/CJS scenarios passed; synthetic owners only.`
    );
    const aiTextProof = await checkAiTextConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
        mode: 'public-export',
    });
    assert.equal(aiTextProof.checks, aiTextConsumerCheckCount);
    assert.equal(aiTextProof.publicExportVerified, true);
    console.log(
        `Installed AI Text literal presentation: ${aiTextProof.checks} public-export ESM/CJS scenarios passed; synthetic owners only.`
    );
    const multipleAttachmentsProof = await checkMultipleAttachmentsConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
        mode: 'public-export',
    });
    assert.equal(
        multipleAttachmentsProof.checks,
        multipleAttachmentsConsumerCheckCount
    );
    assert.equal(multipleAttachmentsProof.publicExportVerified, true);
    console.log(
        `Installed Multiple Attachments adapter: ${multipleAttachmentsProof.checks} public-export ESM/CJS scenarios passed; synthetic owners only.`
    );
    const readonlyAttachmentsProof =
        await runReadonlyAttachmentsReactConsumerChecks({
            consumerDirectory: temporaryDirectory,
            happyDomModulePath: require.resolve('happy-dom'),
            mode: 'public-export',
        });
    assert.equal(
        readonlyAttachmentsProof.checks,
        readonlyAttachmentsReactConsumerCheckCount
    );
    assert.equal(readonlyAttachmentsProof.publicExportVerified, true);
    console.log(
        `Installed read-only attachment presentation: ${readonlyAttachmentsProof.checks} public-export ESM/CJS scenarios passed; synthetic owners only.`
    );
    const countProof = checkCountReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(countProof.versions.length, 2);
    assert.equal(countProof.cleanup, 'completed');
    console.log(
        'Installed Count React18/19: packed ESM/CJS, strict NodeNext/Bundler declarations, public CSS and 20 regression groups per version passed.'
    );
    const autoNumberProof = await checkAutoNumberConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(autoNumberProof.checks, 16);
    console.log(
        `Installed AutoNumber renderer, readonly owners, shared Number CSS and local example: ${autoNumberProof.checks} ESM/CJS groups passed; synthetic data only.`
    );
    const ratingProof = await checkRatingConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(ratingProof.checks, 24);
    const controlledRatingProof = await checkControlledRatingReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(controlledRatingProof.profiles.length, 2);
    assert.equal(controlledRatingProof.cleanup, 'completed');
    const formCaptchaProof = await checkFormCaptchaReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(formCaptchaProof.profiles.length, 2);
    assert.equal(formCaptchaProof.cleanup, 'completed');
    const printableProof = await checkPrintableFormReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        packedMetadata: packed,
        typescriptBin: require.resolve('typescript/bin/tsc'),
    });
    await stop();
    assert.equal(printableProof.profiles.length, 2);
    assert.equal(printableProof.cleanup, 'completed');
    const automaticPrefillProof = await checkAutomaticPrefillReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        packedMetadata: packed,
        typescriptBin: require.resolve('typescript/bin/tsc'),
    });
    await stop();
    assert.equal(automaticPrefillProof.profiles.length, 2);
    assert.equal(automaticPrefillProof.cleanup, 'completed');
    const automaticPrefillExecutions = automaticPrefillProof.profiles
        .flatMap(({ formats }) => formats)
        .reduce((total, { tests }) => total + tests, 0);
    const printableExecutions = printableProof.profiles
        .flatMap(({ formats }) => formats)
        .reduce((total, { tests }) => total + tests, 0);
    console.log(
        `Installed automatic-prefill React18/19 public ESM/CJS, types, CSS, SSR and ${automaticPrefillExecutions} original focused runtime executions passed; native allocation oracle remains separate.`
    );
    console.log(
        `Installed Printable Form React18/19 public ESM/CJS, types, CSS, SSR and ${printableExecutions} runtime tests passed. Actual browser print preview/Cancel remains separate.`
    );
    console.log(
        'Installed Form CAPTCHA React18/19 ESM/CJS/types/CSS/SSR/hydration and synthetic lifecycle checks passed. Native integration remains separate.'
    );
    console.log(
        `Installed Rating renderer, native scalar, shared Number CSS and local example: ${ratingProof.checks} ESM/CJS groups passed; synthetic drafts only.`
    );
    const percentProof = await checkPercentConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(percentProof.checks, 18);
    console.log(
        `Installed Percent renderer, native scalar, shared Number CSS and local example: ${percentProof.checks} ESM/CJS groups passed; synthetic drafts only.`
    );
    const dateRendererProof = await checkDateRendererConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(dateRendererProof.checks, 16);
    console.log(
        `Installed Date renderer, binding, CSS and local example: ${dateRendererProof.checks} ESM/CJS groups passed; synthetic drafts only.`
    );
    const dateTimeRendererProof = await checkDateTimeRendererConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(dateTimeRendererProof.checks, 18);
    console.log(
        `Installed DateTime renderer, binding, CSS and local example: ${dateTimeRendererProof.checks} ESM/CJS groups passed; synthetic drafts only.`
    );
    const durationRendererProof = await checkDurationRendererConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(durationRendererProof.checks, 80);
    console.log(
        `Installed Duration renderer, binding, CSS and local example: ${durationRendererProof.checks} ESM/CJS groups across five formats passed; synthetic drafts only.`
    );
    const currencyRendererProof = await checkCurrencyRendererConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(currencyRendererProof.checks, 20);
    console.log(
        `Installed Currency renderer, binding, CSS and local example: ${currencyRendererProof.checks} ESM/CJS groups passed; synthetic drafts only.`
    );
    const linkedRecordsProof = await checkLinkedRecordsConsumer({
        consumerDirectory: temporaryDirectory,
    });
    assert.equal(linkedRecordsProof.checks, 12);
    console.log(
        `Installed rich linked records: ${linkedRecordsProof.checks} ESM/CJS groups passed; synthetic transport only.`
    );
    const linkedChildProof = await checkLinkedChildConsumer({
        consumerDirectory: temporaryDirectory,
    });
    assert.equal(linkedChildProof, 68);
    console.log(
        `Installed configured linked-child create: ${linkedChildProof} ESM/CJS and React groups passed; synthetic Save dispatch only.`
    );
    const linkedChildEditProof = await checkLinkedChildEditConsumer({
        consumerDirectory: temporaryDirectory,
    });
    assert.equal(linkedChildEditProof, 40);
    console.log(
        `Installed configured linked-child edit: ${linkedChildEditProof} ESM/CJS and React groups passed; synthetic Save dispatch only.`
    );
    const editFreshnessProof = await checkLinkedChildEditFreshnessConsumer({
        consumerDirectory: temporaryDirectory,
    });
    assert.equal(
        editFreshnessProof,
        linkedChildEditFreshnessConsumerCheckCount
    );
    console.log(
        `Installed linked-child Edit freshness: ${editFreshnessProof} ESM/CJS and React groups passed; synthetic Save dispatch only.`
    );
    const selectedPolicyProof = await checkSelectedRecordPolicyConsumer({
        consumerDirectory: temporaryDirectory,
    });
    assert.equal(
        selectedPolicyProof.checks,
        selectedPolicyProof.fixtureCases * 2 +
            selectedPolicyProof.lifecycleGroups
    );
    assert.equal(selectedPolicyProof.aliasChecks, 14);
    assert.equal(selectedPolicyProof.calendarChecks, 8);
    console.log(
        `Installed selected-record policy: ${selectedPolicyProof.checks} ESM/CJS fixture and lifecycle groups plus ${selectedPolicyProof.aliasChecks} dependency-alias and ${selectedPolicyProof.calendarChecks} calendar checks passed; synthetic transport only.`
    );
    const rendererProof = await checkRendererConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(rendererProof.checks, 15);
    console.log(
        `Installed renderer hosts: all 33 slots and ${rendererProof.checks} owner/remount groups passed; synthetic transport only.`
    );
    const linkedRendererProof = await checkLinkedRendererConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(linkedRendererProof.checks, 16);
    const portalPillProof = await checkPortalLinkedPillConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(portalPillProof.checks, 53);
    console.log(
        `Installed Portal linked pills: ${portalPillProof.checks} ESM/CJS and shipped React recipe groups passed; synthetic DOM/transport only.`
    );
    console.log(
        `Installed Form linked renderer bridge: ${linkedRendererProof.checks} ESM/CJS and shipped React recipe groups passed; synthetic transport only.`
    );
    assert.equal(
        await checkFormCompositionConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        32
    );
    const conditionalValidationChecks =
        await checkConditionalPageValidationConsumer({
            consumerDirectory: temporaryDirectory,
        });
    assert.equal(conditionalValidationChecks, 126);
    console.log(
        `Installed configured conditional validation: ${conditionalValidationChecks} ESM/CJS, canonical and shipped React recipe checkpoints passed; synthetic dispatch only.`
    );
    const leadingPageVisibilityChecks =
        await checkLeadingPageVisibilityConsumer({
            consumerDirectory: temporaryDirectory,
        });
    assert.equal(leadingPageVisibilityChecks, 12);
    console.log(
        `Installed leading-page visibility: ${leadingPageVisibilityChecks} ESM/CJS checkpoints passed; synthetic Save dispatch only.`
    );
    const sectionEmptyVisibilityChecks =
        await checkSectionEmptyVisibilityConsumer({
            consumerDirectory: temporaryDirectory,
        });
    assert.equal(sectionEmptyVisibilityChecks, 18);
    console.log(
        `Installed ordinary-section empty visibility: ${sectionEmptyVisibilityChecks} ESM/CJS checkpoints passed; synthetic Save dispatch only.`
    );
    const crossPageChoiceChecks = await checkCrossPageChoiceConsumer({
        consumerDirectory: temporaryDirectory,
    });
    assert.equal(crossPageChoiceChecks, 76);
    const selectAvailabilityBridgeChecks =
        await checkSelectAvailabilityBridgeConsumer({
            consumerDirectory: temporaryDirectory,
        });
    const selectOptionDriverChecks = await checkSelectOptionDriverConsumer({
        consumerDirectory: temporaryDirectory,
    });
    assert.equal(selectOptionDriverChecks, 384);
    console.log(
        `Installed select-driven option eligibility: ${selectOptionDriverChecks} ESM/CJS canonical and Form-owner checkpoints passed; synthetic transport only.`
    );
    const selectAvailabilityBridgeRecipeChecks =
        await checkSelectAvailabilityBridgeRecipe({
            consumerDirectory: temporaryDirectory,
            happyDomModulePath: require.resolve('happy-dom'),
        });
    console.log(
        `Installed select-availability bridge: ${selectAvailabilityBridgeChecks} ESM/CJS groups and ${selectAvailabilityBridgeRecipeChecks} shipped React/custom-renderer groups passed; synthetic DOM/transport only.`
    );
    const singleSelectFormDriverChecks =
        await checkSingleSelectFormDriverConsumer({
            consumerDirectory: temporaryDirectory,
        });
    assert.equal(singleSelectFormDriverChecks, 220);
    let singleSelectFormDriverRecipeChecks = 0;
    for (const flavor of ['esm', 'cjs']) {
        const result = await checkSingleSelectFormDriverRecipe({
            consumerDirectory: temporaryDirectory,
            flavor,
        });
        assert.equal(result.checks, 42);
        singleSelectFormDriverRecipeChecks += result.checks;
    }
    console.log(
        `Installed single-select Form drivers: ${singleSelectFormDriverChecks} ESM/CJS groups and ${singleSelectFormDriverRecipeChecks} actual shipped AirtableForm recipe groups passed; synthetic DOM/transport only.`
    );
    const multipleSelectFormDriverChecks =
        await checkMultipleSelectFormDriverConsumer({
            consumerDirectory: temporaryDirectory,
        });
    assert.equal(multipleSelectFormDriverChecks, 332);
    let multipleSelectFormDriverRecipeChecks = 0;
    for (const flavor of ['esm', 'cjs']) {
        const result = await checkMultipleSelectFormDriverRecipe({
            consumerDirectory: temporaryDirectory,
            flavor,
        });
        assert.equal(result.checks, 46);
        multipleSelectFormDriverRecipeChecks += result.checks;
    }
    console.log(
        `Installed multi-select Form drivers: ${multipleSelectFormDriverChecks} ESM/CJS groups and ${multipleSelectFormDriverRecipeChecks} actual shipped AirtableForm recipe groups passed; synthetic DOM/transport only.`
    );
    assert.equal(
        await checkPortalCompositionConsumer({
            consumerDirectory: temporaryDirectory,
            happyDomModulePath: require.resolve('happy-dom'),
        }),
        37
    );
    const portalButtonCompositionProof =
        await checkPortalButtonCompositionConsumer({
            consumerDirectory: temporaryDirectory,
            happyDomModulePath: require.resolve('happy-dom'),
        });
    assert.equal(portalButtonCompositionProof.checks, 66);
    const reactBindingProof = await checkReactBindingConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(reactBindingProof.checks, 1);
    assert.equal(
        await checkBorrowedNativeLinkedBatchConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    const nativeEditorMatrix = checkNativeEditorReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(nativeEditorMatrix.versions.length, 2);
    assert.equal(nativeEditorMatrix.cleanup, 'completed');
    const completeEditorMatrix = checkCompleteRichTextReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(completeEditorMatrix.versions.length, 2);
    assert.equal(completeEditorMatrix.cleanup, 'completed');
    const numericMatrix = checkCompleteLocalizedNumericReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(numericMatrix.versions.length, 2);
    assert.equal(numericMatrix.cleanup, 'completed');
    const readOnlyPhoneMatrix = checkCompleteReadOnlyPhoneReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(readOnlyPhoneMatrix.versions.length, 2);
    assert.equal(readOnlyPhoneMatrix.cleanup, 'completed');
    const readOnlyTextMatrix = checkCompleteReadOnlyTextReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(readOnlyTextMatrix.versions.length, 2);
    assert.equal(readOnlyTextMatrix.cleanup, 'completed');
    const clearableInputMatrix = checkCompleteClearableInputReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(clearableInputMatrix.versions.length, 2);
    assert.equal(clearableInputMatrix.cleanup, 'completed');
    const singleLineTextMatrix = checkSingleLineTextReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(singleLineTextMatrix.versions.length, 2);
    assert.equal(singleLineTextMatrix.cleanup, 'completed');
    const completeMultilineMatrix = checkCompleteMultilineReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(completeMultilineMatrix.versions.length, 2);
    assert.equal(completeMultilineMatrix.cleanup, 'completed');
    const fieldPresentationMatrix = checkFieldPresentationReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
        esbuildModulePath: require.resolve('esbuild'),
    });
    await stop();
    assert.equal(fieldPresentationMatrix.versions.length, 2);
    assert.equal(fieldPresentationMatrix.cleanup, 'completed');
    const kanbanMatrix = checkKanbanReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
        esbuildModulePath: require.resolve('esbuild'),
    });
    await stop();
    assert.equal(kanbanMatrix.versions.length, 2);
    assert.equal(kanbanMatrix.cleanup, 'completed');
    const csvExportMatrix = checkCSVExportReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
        esbuildModulePath: require.resolve('esbuild'),
    });
    await stop();
    assert.equal(csvExportMatrix.versions.length, 2);
    assert.equal(csvExportMatrix.cleanup, 'completed');
    const formGroupMatrix = checkFormGroupReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
        esbuildModulePath: require.resolve('esbuild'),
    });
    await stop();
    assert.equal(formGroupMatrix.versions.length, 2);
    assert.equal(formGroupMatrix.cleanup, 'completed');
    const linkedFinderMatrix = checkCompleteLinkedFinderReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(linkedFinderMatrix.profiles.length, 4);
    assert.equal(linkedFinderMatrix.cleanup, 'completed');
    const attachmentPreviewMatrix = checkAttachmentPreviewReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
    });
    await stop();
    assert.equal(attachmentPreviewMatrix.profiles.length, 4);
    assert.equal(attachmentPreviewMatrix.cleanup, 'completed');
    const portalChartMatrix = checkCompletePortalChartReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
    });
    await stop();
    assert.equal(portalChartMatrix.profiles.length, 4);
    assert.equal(portalChartMatrix.cleanup, 'completed');
    const summaryCardsMatrix = checkPortalSummaryCardsReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
        esbuildModulePath: require.resolve('esbuild'),
    });
    await stop();
    assert.equal(summaryCardsMatrix.versions.length, 2);
    assert.equal(summaryCardsMatrix.cleanup, 'completed');
    const trackingMatrix = checkFormTrackingReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
        esbuildModulePath: require.resolve('esbuild'),
    });
    await stop();
    assert.equal(trackingMatrix.profiles.length, 4);
    assert.equal(trackingMatrix.cleanup, 'completed');
    const collaboratorMatrix = checkCompleteCollaboratorReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
        esbuildModulePath: require.resolve('esbuild'),
    });
    await stop();
    assert.equal(collaboratorMatrix.profiles.length, 4);
    assert.equal(collaboratorMatrix.cleanup, 'completed');
    const controlledLookupMatrix = checkControlledLookupReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
        esbuildModulePath: require.resolve('esbuild'),
    });
    await stop();
    assert.equal(controlledLookupMatrix.profiles.length, 4);
    assert.equal(controlledLookupMatrix.cleanup, 'completed');
    const computedMatrix = checkComputedReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
        esbuildModulePath: require.resolve('esbuild'),
    });
    await stop();
    assert.equal(computedMatrix.profiles.length, 4);
    assert.equal(computedMatrix.cleanup, 'completed');
    const htmlDescriptionMatrix = checkHTMLDescriptionReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
        esbuildModulePath: require.resolve('esbuild'),
    });
    await stop();
    assert.equal(htmlDescriptionMatrix.profiles.length, 8);
    assert.equal(htmlDescriptionMatrix.cleanup, 'completed');
    const phoneMatrix = checkCompletePhoneReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(phoneMatrix.versions.length, 2);
    assert.equal(phoneMatrix.cleanup, 'completed');
    const themeMatrix = checkThemeReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(themeMatrix.versions.length, 2);
    assert.equal(themeMatrix.cleanup, 'completed');
    const createdTimeMatrix = await checkCreatedTimeReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(createdTimeMatrix.versions.length, 2);
    assert.equal(createdTimeMatrix.cleanup, 'completed');
    const modifiedTimeMatrix = await checkCreatedTimeReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
        field: 'lastModifiedTime',
    });
    await stop();
    assert.equal(modifiedTimeMatrix.versions.length, 2);
    assert.equal(modifiedTimeMatrix.cleanup, 'completed');
    const dateMatrix = await checkCompleteDateReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(dateMatrix.versions.length, 2);
    assert.equal(dateMatrix.cleanup, 'completed');
    const calendarMatrix = checkCalendarReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(calendarMatrix.versions.length, 2);
    assert.equal(calendarMatrix.cleanup, 'completed');
    const durationMatrix = checkCompleteDurationReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(durationMatrix.versions.length, 2);
    assert.equal(durationMatrix.cleanup, 'completed');
    const searchGateMatrix = checkSearchGateReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(searchGateMatrix.versions.length, 2);
    assert.equal(searchGateMatrix.cleanup, 'completed');
    const recordCommentsMatrix = checkRecordCommentsReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(recordCommentsMatrix.versions.length, 2);
    assert.equal(recordCommentsMatrix.cleanup, 'completed');
    const calendlyWidgetMatrix = checkCompleteCalendlyReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(calendlyWidgetMatrix.versions.length, 2);
    assert.equal(calendlyWidgetMatrix.cleanup, 'completed');
    const signatureMatrix = checkSignatureReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(signatureMatrix.versions.length, 2);
    assert.equal(signatureMatrix.cleanup, 'completed');
    const addressMatrix = checkCompleteAddressReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(addressMatrix.versions.length, 2);
    assert.equal(addressMatrix.cleanup, 'completed');
    const barcodeMatrix = checkCompleteBarcodeReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    await stop();
    assert.equal(barcodeMatrix.versions.length, 2);
    assert.equal(barcodeMatrix.cleanup, 'completed');
    const verificationMatrix = checkCompleteVerificationReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
        checkInstalledConsumer(consumer) {
            checkInstalledLoginExistingValuesPicker(consumer);
            const password = checkInstalledCompleteExtensionPassword(consumer);
            assert.deepEqual(password.formats, ['esm', 'cjs']);
            assert.equal(password.cleanup, 'completed');
        },
    });
    await stop();
    assert.equal(verificationMatrix.versions.length, 2);
    assert.equal(verificationMatrix.cleanup, 'completed');
    const annotationMatrix = checkImageAnnotationReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
    });
    await stop();
    assert.equal(annotationMatrix.versions.length, 2);
    assert.equal(annotationMatrix.cleanup, 'completed');
    const portalMapMatrix = checkPortalMapReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
    });
    await stop();
    assert.deepEqual(
        portalMapMatrix.versions.map(({ react }) => react),
        ['18.3.1', '19.2.0']
    );
    assert.deepEqual(
        portalMapMatrix.headless.profiles.map(({ format }) => format),
        ['esm', 'cjs']
    );
    for (const version of portalMapMatrix.versions) {
        assert.equal(version.frozenLockUnchanged, true);
        assert.equal(version.policyUnchanged, true);
        assert.deepEqual(
            version.profiles.map(({ format }) => format),
            ['esm', 'cjs']
        );
        for (const profile of version.profiles) {
            assert.equal(profile.groups, 5);
            assert.equal(profile.noGoogleOrDOM, true);
            assert.equal(profile.providerAcquisitions, 0);
            assert.equal(profile.loaderConstructions, 0);
            assert.equal(profile.networkRequests, 0);
        }
    }
    assert.equal(portalMapMatrix.cleanup, 'completed');
    const headerMatrix = checkFormHeaderReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
        esbuildModulePath: require.resolve('esbuild'),
    });
    await stop();
    assert.equal(headerMatrix.versions.length, 2);
    assert.equal(headerMatrix.cleanup, 'completed');
    const recordActionsMatrix = checkFormRecordActionsReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(recordActionsMatrix.versions.length, 2);
    assert.equal(recordActionsMatrix.cleanup, 'completed');
    const completionMatrix = checkFormCompletionReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
        happyDomModulePath: require.resolve('happy-dom'),
        esbuildModulePath: require.resolve('esbuild'),
    });
    await stop();
    assert.equal(completionMatrix.versions.length, 2);
    assert.equal(completionMatrix.cleanup, 'completed');
    assert.equal(
        await checkSelectPresentationConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    assert.equal(
        await checkAttachmentUploadAdmissionConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    assert.equal(
        await checkBorrowedNativeLinkedReadConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    assert.equal(
        await checkBorrowedAttachmentControllerConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    assert.equal(
        await checkOrderedAttachmentUploadConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    assert.equal(
        await checkAttachmentInputConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    assert.equal(
        await checkBorrowedButtonActionConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    assert.equal(
        await checkButtonDispatchGateConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    assert.equal(
        await checkBorrowedFormRenderConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    assert.equal(
        checkOrdinaryValidationConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        870
    );
    assert.equal(
        await checkCanonicalFormConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    assert.equal(
        await checkNativeFormProgressConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    assert.equal(
        await checkFormProgressConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    assert.equal(
        await checkBorrowedLinkedChildConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    assert.equal(
        await checkChildNavigationConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    assert.equal(
        await checkNativeLinkedRecordRowsConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    await checkPortalInlineEditQueueConsumer({
        consumerDirectory: temporaryDirectory,
    });
    assert.equal(
        await checkCollaboratorSelectionConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    console.log(
        'Installed collaborator selection: public ESM/CommonJS runtime groups and strict ESM/CJS NodeNext plus Bundler declarations passed.'
    );
    assert.equal(
        await checkPortalSummaryRefreshConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    assert.equal(
        await checkDropdownFilterConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    assert.equal(
        await checkFormulaCompatibilityConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    console.log(
        'Installed formula host compatibility: ESM/CommonJS runtime, Moment2.30.1/2.31.0 and strict NodeNext/Bundler declarations passed.'
    );
    assert.equal(
        await checkAddressRequestsConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    writeFileSync(
        join(temporaryDirectory, 'address-requests-bundler-consumer.ts'),
        addressRequestsTypedConsumer
    );
    run(process.execPath, [
        require.resolve('typescript/bin/tsc'),
        '--noEmit',
        '--strict',
        '--skipLibCheck',
        'false',
        '--target',
        'ES2022',
        '--module',
        'ESNext',
        '--moduleResolution',
        'Bundler',
        'address-requests-bundler-consumer.ts',
    ]);
    console.log(
        'Installed address request lifecycle: ESM/CommonJS runtime and strict NodeNext/Bundler consumers passed.'
    );
    assert.equal(
        await checkRadioInputConsumer({
            consumerDirectory: temporaryDirectory,
            happyDomModulePath: require.resolve('happy-dom'),
        }),
        2
    );
    assert.equal(
        await checkDateInputCompatibilityConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    assert.equal(
        await checkDurationInputConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    assert.equal(
        await checkFileSelectionConsumer({
            consumerDirectory: temporaryDirectory,
            happyDomModulePath: require.resolve('happy-dom'),
        }),
        2
    );
    assert.equal(
        await checkRecoverableImageConsumer({
            consumerDirectory: temporaryDirectory,
            happyDomModulePath: require.resolve('happy-dom'),
        }),
        2
    );
    assert.equal(
        await checkTextInputConsumer({
            consumerDirectory: temporaryDirectory,
            happyDomModulePath: require.resolve('happy-dom'),
        }),
        2
    );
    assert.equal(
        await checkRichTextSerializationConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    assert.equal(
        await checkSelectChoiceProjectionConsumer({
            consumerDirectory: temporaryDirectory,
        }),
        2
    );
    assert.equal(
        await checkPersonBadgeConsumer({
            consumerDirectory: temporaryDirectory,
            happyDomModulePath: require.resolve('happy-dom'),
        }),
        2
    );
    assert.equal(
        await checkCalendlyBookingConsumer({
            consumerDirectory: temporaryDirectory,
            happyDomModulePath: require.resolve('happy-dom'),
        }),
        2
    );
    console.log(
        'Installed TextInput/InputClearButton ESM/CommonJS native props/ref/action and strict declaration checks passed.'
    );
    assert.equal(
        await checkRatingInputConsumer({
            consumerDirectory: temporaryDirectory,
            happyDomModulePath: require.resolve('happy-dom'),
        }),
        2
    );
    console.log(
        'Installed RatingInput ESM/CommonJS native/ref/grid/repair actions and strict declaration checks passed.'
    );
    const portalOwnerProof = await checkPortalOwnerConsumer({
        consumerDirectory: temporaryDirectory,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(portalOwnerProof.checks, 19);
    console.log('Installed Portal owner checkpoints: 19');
    const portalViewAvailabilityChecks = checkPortalViewAvailabilityConsumer({
        consumerDirectory: temporaryDirectory,
        run,
    });
    assert.equal(portalViewAvailabilityChecks, 16);
    console.log(
        `Installed Portal view availability: ${portalViewAvailabilityChecks} ESM/CommonJS behavior groups passed; strict NodeNext/Bundler declarations checked.`
    );
    const portalReadFailureChecks = checkPortalReadFailureConsumer({
        consumerDirectory: temporaryDirectory,
        run,
    });
    assert.equal(portalReadFailureChecks, 16);
    console.log(
        `Installed Portal read failures: ${portalReadFailureChecks} ESM/CommonJS groups passed; strict NodeNext/Bundler declarations checked; synthetic transport only.`
    );
    const portalReadFailureRecipeChecks =
        await checkPortalReadFailureRecipeConsumer({
            consumerDirectory: temporaryDirectory,
            happyDomModulePath: require.resolve('happy-dom'),
        });
    assert.equal(portalReadFailureRecipeChecks, 3);
    console.log(
        `Installed Portal read failure host recipe: ${portalReadFailureRecipeChecks} actual PortalList/custom-render groups passed; synthetic DOM/transport only.`
    );

    const authGuide = readFileSync(
        join(installedPackage, 'docs/auth.md'),
        'utf8'
    );
    const authGuideSources = [
        ...authGuide.matchAll(/```(ts|tsx)\n([\s\S]*?)\n```/g),
    ].map(([, language, code], index) => {
        const filename = `auth-guide-${index}.${language}`;
        writeFileSync(join(temporaryDirectory, filename), code);
        return filename;
    });
    assert(authGuideSources.length > 0, 'Missing copyable auth recipes');
    run(process.execPath, [
        require.resolve('typescript/bin/tsc'),
        '--noEmit',
        '--strict',
        '--target',
        'ES2022',
        '--module',
        'ESNext',
        '--moduleResolution',
        'Bundler',
        '--jsx',
        'react-jsx',
        ...authGuideSources,
    ]);
    const authRecipeChecks = await checkAuthRecipe({
        consumerDirectory: temporaryDirectory,
        guideSources: authGuideSources,
        happyDomModulePath: require.resolve('happy-dom'),
    });
    assert.equal(authRecipeChecks.checks, 19);
    assert.equal(
        await checkSessionRestoration({
            consumerDirectory: temporaryDirectory,
            authPage,
            happyDomModulePath: require.resolve('happy-dom'),
        }),
        39
    );
    const authBundled = await build({
        absWorkingDir: temporaryDirectory,
        entryPoints: [join(temporaryDirectory, 'auth-consumer.mjs')],
        bundle: true,
        platform: 'browser',
        format: 'iife',
        globalName: 'miniExtensionsAuthExample',
        write: false,
        logLevel: 'silent',
        metafile: true,
    });
    await assertBrowserInputs(authBundled.metafile, temporaryDirectory);
    const authBrowserContext = {
        URL,
        TextEncoder,
        fetch,
        AbortController,
        DOMException,
        structuredClone,
    };
    runInNewContext(authBundled.outputFiles[0].text, authBrowserContext, {
        timeout: 10000,
    });
    assert.equal(authBrowserContext.miniExtensionsAuthExample.disposed, true);

    for (const [example, directory] of [
        ['browser', browserDirectory],
        ['ui-selection', uiDirectory],
    ]) {
        mkdirSync(directory, { recursive: true });
        const exampleSource = resolve(
            example === 'browser'
                ? join(installedPackage, 'examples/browser')
                : `examples/${example}`
        );
        cpSync(exampleSource, directory, {
            recursive: true,
            // The shipped starter itself lives under the installed package's
            // node_modules. Exclude generated/dependency paths only within it.
            filter: (path) =>
                !/(?:^|[/\\])(?:node_modules|\.generated)(?:[/\\]|$)/.test(
                    relative(exampleSource, path)
                ),
        });
        if (example === 'browser') {
            await checkDateRangeConsumer({
                consumerDirectory: temporaryDirectory,
            });
            const collaboratorValidationProof =
                await checkCollaboratorValidationConsumer({
                    consumerDirectory: temporaryDirectory,
                    happyDomModulePath: require.resolve('happy-dom'),
                });
            assert.equal(collaboratorValidationProof.checks, 94);
            assert.equal(
                await checkFormPageConsumer({
                    consumerDirectory: temporaryDirectory,
                }),
                1124
            );
            assert.equal(
                await checkFormRequiredOpenConsumer({
                    consumerDirectory: temporaryDirectory,
                }),
                2
            );
            assert.equal(
                await checkFormDispositionConsumer({
                    consumerDirectory: temporaryDirectory,
                }),
                19
            );
            assert.equal(
                await checkFormSaveCoordinatorConsumer({
                    consumerDirectory: temporaryDirectory,
                    run,
                }),
                2
            );
            assert.deepEqual(
                checkLinkedProjectionConsumer({
                    consumerDirectory: temporaryDirectory,
                    run,
                }),
                { formats: 2, comparisons: 156, refusals: 12 }
            );
            const formSaveIdentityProof = await checkFormSaveIdentityConsumer({
                consumerDirectory: temporaryDirectory,
            });
            assert.equal(formSaveIdentityProof, 36);
            console.log(
                `Installed Form Save response identity: ${formSaveIdentityProof} ESM/CJS checkpoints passed; synthetic transport only.`
            );
            // A customer copies only the shipped starter and documentation,
            // then installs the supplied TGZ. No checkout source/dist is copied.
            const copiedDocs = packed.files
                .map(({ path }) => path)
                .filter(
                    (path) =>
                        path.startsWith('docs/') ||
                        headerStarterFiles.includes(path) ||
                        linkedFinderStarterFiles.includes(path) ||
                        linkedChildCreateExampleFiles.includes(path) ||
                        summaryCardsStarterFiles.includes(path) ||
                        completionStarterFiles.includes(path) ||
                        [
                            'README.md',
                            'LICENSE',
                            'THIRD_PARTY_NOTICES.md',
                        ].includes(path)
                );
            for (const path of copiedDocs) {
                const destination = join(browserKitDirectory, path);
                mkdirSync(join(destination, '..'), { recursive: true });
                cpSync(join(installedPackage, path), destination, {
                    recursive: true,
                });
            }
            for (const path of browserStarterFiles) {
                assert.deepEqual(
                    readFileSync(join(browserKitDirectory, path)),
                    readFileSync(join(installedPackage, path)),
                    `Copied starter differs from shipped file: ${path}`
                );
            }
            await assertPackedDocLinks(browserKitDirectory, [
                ...copiedDocs,
                ...browserStarterFiles,
            ]);
        }
        const archivePath = join(temporaryDirectory, packed.filename);
        const archiveSpec = `file:${archivePath}`;
        const browserManifestPath = join(directory, 'package.json');
        const browserLockPath = join(directory, 'package-lock.json');
        const browserManifest = JSON.parse(
            readFileSync(browserManifestPath, 'utf8')
        );
        const browserLock = JSON.parse(readFileSync(browserLockPath, 'utf8'));
        for (const [name, spec] of Object.entries({
            ...browserManifest.dependencies,
            ...browserManifest.devDependencies,
        })) {
            assert(
                name === packageMetadata.name || /^\d+\.\d+\.\d+$/.test(spec),
                `Browser dependency must be pinned to the registry: ${name}`
            );
        }
        if (example === 'browser') {
            // Execute the customer command, including npm's replacement of the
            // stale same-version SDK file pin and integrity in the shipped lock.
            const registryPins = (lock) =>
                Object.fromEntries(
                    Object.entries(lock.packages)
                        .filter(([, entry]) =>
                            /^https?:/.test(entry.resolved ?? '')
                        )
                        .map(([path, entry]) => [
                            path,
                            {
                                version: entry.version,
                                resolved: entry.resolved,
                                integrity: entry.integrity,
                            },
                        ])
                );
            run(
                'npm',
                [
                    'install',
                    '--ignore-scripts',
                    '--no-audit',
                    '--no-fund',
                    archivePath,
                ],
                directory
            );
            assert.deepEqual(
                registryPins(JSON.parse(readFileSync(browserLockPath, 'utf8'))),
                registryPins(browserLock),
                'Customer install changed committed registry resolutions'
            );
        } else {
            // The unshipped UI sandbox keeps its existing frozen-lock route.
            browserManifest.dependencies[packageMetadata.name] = archiveSpec;
            browserLock.packages[''].dependencies[packageMetadata.name] =
                archiveSpec;
            browserLock.packages[`node_modules/${packageMetadata.name}`] = {
                version: packageMetadata.version,
                resolved: archiveSpec,
                integrity: packed.integrity,
                license: packageMetadata.license,
                dependencies: packageMetadata.dependencies,
                engines: packageMetadata.engines,
            };
            writeFileSync(browserManifestPath, JSON.stringify(browserManifest));
            writeFileSync(browserLockPath, JSON.stringify(browserLock));
            run(
                'npm',
                ['ci', '--ignore-scripts', '--no-audit', '--no-fund'],
                directory
            );
        }
        await assertInstalledArchive(directory, archivePath, packed);
        const compiled = new Set(
            run('npm', ['run', 'typecheck', '--', '--listFiles'], directory)
                .split(/\r?\n/)
                .map((path) => resolve(path))
        );
        await assertBrowserInputs(
            {
                inputs: Object.fromEntries(
                    [...compiled]
                        .filter((path) => path.endsWith('.ts'))
                        .map((path) => [path, {}])
                ),
            },
            directory
        );
        function checkExampleSources(directory) {
            for (const entry of readdirSync(directory, {
                withFileTypes: true,
            })) {
                const path = join(directory, entry.name);
                if (entry.isDirectory()) checkExampleSources(path);
                else if (path.endsWith('.ts')) {
                    assert(
                        compiled.has(path),
                        `Example source not compiled: ${path}`
                    );
                }
            }
        }
        checkExampleSources(join(directory, 'src'));
        run('npm', ['run', 'build'], directory);
        const metadata = JSON.parse(
            readFileSync(join(directory, '.generated/metafile.json'), 'utf8')
        );
        await assertBrowserInputs(metadata, directory);
        const outputFiles = ['main.js', 'index.html', 'styles.css'];
        if (example === 'browser') {
            const editor = JSON.parse(
                readFileSync(
                    join(
                        directory,
                        '.generated/rich-text-editor.metafile.json'
                    ),
                    'utf8'
                )
            );
            await assertBrowserRichTextAssets(metadata, editor, directory);
            outputFiles.push(
                'rich-text-editor.js',
                'rich-text-editor.js.map',
                'rich-text-editor.css'
            );
        }
        for (const filename of outputFiles) {
            assert(
                readFileSync(join(directory, '.generated', filename)).length >
                    0,
                `Missing browser build output: ${filename}`
            );
        }
        if (example === 'browser') {
            const childTitles = await checkBrowserPortalChildTitleExample({
                generatedDirectory: join(directory, '.generated'),
                happyDomModulePath: require.resolve('happy-dom'),
            });
            assert.equal(childTitles.length, 13);
            console.log(
                'Installed browser starter Portal child titles:',
                JSON.stringify(childTitles)
            );
            const gridRichTextStarter = await checkBrowserGridRichTextExample({
                generatedDirectory: join(directory, '.generated'),
                happyDomModulePath: require.resolve('happy-dom'),
            });
            assert.equal(gridRichTextStarter.length, 9);
            console.log(
                'Installed browser starter Grid Rich Text:',
                JSON.stringify(gridRichTextStarter)
            );
            const lookupStarter = await checkBrowserPlainTextLookupExample({
                generatedDirectory: join(directory, '.generated'),
                happyDomModulePath: require.resolve('happy-dom'),
            });
            assert.equal(lookupStarter.length, 10);
            const aiTextStarter = await checkBrowserAiTextExample({
                generatedDirectory: join(directory, '.generated'),
                happyDomModulePath: require.resolve('happy-dom'),
            });
            assert.equal(aiTextStarter.length, 4);
            console.log(
                'Installed browser starter AI Text: four root Form cases passed, including scoped Save validation and the French empty answer.'
            );
            await checkDurationBindingConsumer({
                consumerDirectory: temporaryDirectory,
                starterDirectory: directory,
                happyDomModulePath: require.resolve('happy-dom'),
            });
            assert.equal(
                await checkDateBindingConsumer({
                    consumerDirectory: temporaryDirectory,
                    starterDirectory: directory,
                    happyDomModulePath: require.resolve('happy-dom'),
                }),
                18
            );
            assert.equal(
                await checkScalarBindingConsumer({
                    consumerDirectory: temporaryDirectory,
                    starterDirectory: directory,
                    happyDomModulePath: require.resolve('happy-dom'),
                }),
                17
            );
            assert.equal(
                await checkExistingAttachmentConsumer({
                    consumerDirectory: temporaryDirectory,
                    happyDomModulePath: require.resolve('happy-dom'),
                }),
                16
            );
            assert.equal(
                await checkSelectChoiceConsumer({
                    consumerDirectory: temporaryDirectory,
                    happyDomModulePath: require.resolve('happy-dom'),
                }),
                35
            );
            await checkFieldBindingRecipe({
                consumerDirectory: directory,
                happyDomModulePath: require.resolve('happy-dom'),
            });
            const result = await checkBrowserPortalExample({
                consumerDirectory: directory,
                happyDomModulePath: require.resolve('happy-dom'),
            });
            browserPortalChecks = result.checks;
            browserPortalSortChecks = result.sortChecks;
            browserPortalFilterChecks = result.filterChecks;
            const selectResult = await checkBrowserSelectExample({
                consumerDirectory: directory,
                happyDomModulePath: require.resolve('happy-dom'),
            });
            browserSelectChecks = selectResult.checks;
            const linkedFilterResult = await checkBrowserLinkedFilterExample({
                consumerDirectory: directory,
                happyDomModulePath: require.resolve('happy-dom'),
            });
            browserLinkedFilterChecks = linkedFilterResult.checks;
            browserChildQueryChecks = (
                await checkBrowserChildQueryExample({
                    consumerDirectory: directory,
                    happyDomModulePath: require.resolve('happy-dom'),
                })
            ).checks;
            const visibilityResult = await checkBrowserVisibilityExample({
                consumerDirectory: directory,
                happyDomModulePath: require.resolve('happy-dom'),
            });
            browserVisibilityChecks = visibilityResult.checks;
            const emptyVisibilityResult =
                await checkBrowserEditHideEmptyExample({
                    consumerDirectory: directory,
                    happyDomModulePath: require.resolve('happy-dom'),
                });
            browserEditHideEmptyChecks = emptyVisibilityResult.checks;
            const addressResult = await checkBrowserAddressExample({
                consumerDirectory: directory,
                happyDomModulePath: require.resolve('happy-dom'),
            });
            browserAddressChecks = addressResult.checks;
            const addressCompositionResult =
                await checkBrowserAddressCompositionExample({
                    consumerDirectory: directory,
                    happyDomModulePath: require.resolve('happy-dom'),
                });
            browserAddressCompositionChecks = addressCompositionResult.checks;
            const sectionProjection = await checkSectionProjectionRecipe({
                consumerDirectory: temporaryDirectory,
                guideSources: formsGuideSources,
                browserDirectory: directory,
                happyDomModulePath: require.resolve('happy-dom'),
            });
            sectionProjectionChecks = sectionProjection.checks;
            const reviewRecipe = await checkFormReviewRecipe({
                consumerDirectory: directory,
                happyDomModulePath: require.resolve('happy-dom'),
            });
            formReviewRecipeChecks = reviewRecipe.checks;
            formPageReviewRecipeChecks = (
                await checkFormPageReviewRecipe({
                    consumerDirectory: directory,
                    happyDomModulePath: require.resolve('happy-dom'),
                })
            ).checks;
            linkedReviewRecipeChecks = (
                await checkLinkedReviewRecipe({ consumerDirectory: directory })
            ).checks;
            let tail;
            try {
                tail = await runPackedTailChecks({
                    consumerDirectory: directory,
                    happyDomModulePath: require.resolve('happy-dom'),
                });
            } catch (error) {
                if (error.cleanupSafe === false)
                    packageConsumerCleanupSafe = false;
                throw error;
            }
            const attachmentReview = tail.attachment;
            attachmentReviewChecks = attachmentReview.checks;
            browserAttachmentReviewChecks = attachmentReview.browserChecks;
            const reviewExample = tail.review;
            browserReviewChecks = reviewExample.checks;
            const combinedReview = await checkBrowserCombinedEmptyReviewExample(
                {
                    consumerDirectory: directory,
                    happyDomModulePath: require.resolve('happy-dom'),
                }
            );
            browserCombinedReviewChecks = combinedReview.checks;
            const trackingDisclosure = await checkBrowserFormTrackingDisclosure(
                {
                    consumerDirectory: directory,
                    happyDomModulePath: require.resolve('happy-dom'),
                }
            );
            console.log(
                `${trackingDisclosure.checks} actual packed browser Form tracking disclosure cases`
            );
        }
    }

    function checkPortableOutput(directory) {
        for (const entry of readdirSync(directory, { withFileTypes: true })) {
            const path = join(directory, entry.name);
            if (entry.isDirectory()) {
                checkPortableOutput(path);
            } else if (
                entry.name.endsWith('.js') ||
                entry.name.endsWith('.ts')
            ) {
                assert.doesNotMatch(
                    readFileSync(path, 'utf8'),
                    /@type-system\/|['"]@\/|\/Users\//,
                    `Non-portable package reference: ${entry.name}`
                );
            }
        }
    }
    checkPortableOutput(
        join(temporaryDirectory, 'node_modules/@miniextensions/sdk/dist')
    );
    if (
        process.env.SDK_CHECKED_ARTIFACT_DIR ||
        process.env.SDK_BROWSER_PROOF_ARTIFACT_DIR
    ) {
        const [commit, tree] = run(
            'git',
            ['rev-parse', 'HEAD', 'HEAD^{tree}'],
            process.cwd()
        )
            .trim()
            .split('\n');
        const ci = {
            repository: process.env.GITHUB_REPOSITORY,
            event: process.env.GITHUB_EVENT_NAME,
            runId: process.env.GITHUB_RUN_ID,
            runAttempt: process.env.GITHUB_RUN_ATTEMPT,
            workflowSha: process.env.GITHUB_SHA,
            pullRequestHeadSha: process.env.SDK_PR_HEAD_SHA || undefined,
        };
        if (process.env.SDK_CHECKED_ARTIFACT_DIR) {
            retainCheckedPackage({
                archivePath: join(temporaryDirectory, packed.filename),
                packed,
                installedPackage,
                outputDirectory: process.env.SDK_CHECKED_ARTIFACT_DIR,
                source: { commit, tree },
                ci: {
                    repository: process.env.GITHUB_REPOSITORY,
                    event: process.env.GITHUB_EVENT_NAME,
                    runId: process.env.GITHUB_RUN_ID,
                    runAttempt: process.env.GITHUB_RUN_ATTEMPT,
                    workflowSha: process.env.GITHUB_SHA,
                    pullRequestHeadSha:
                        process.env.SDK_PR_HEAD_SHA || undefined,
                },
                browserPortalChecks,
            });
        }
        if (process.env.SDK_BROWSER_PROOF_ARTIFACT_DIR) {
            const result = await buildPrivacyBrowserProof({
                browserConsumerDirectory: browserDirectory,
                authConsumerDirectory: temporaryDirectory,
                outputDirectory: process.env.SDK_BROWSER_PROOF_ARTIFACT_DIR,
                source: { commit, tree },
                ci,
                packageSha256: createHash('sha256')
                    .update(
                        readFileSync(join(temporaryDirectory, packed.filename))
                    )
                    .digest('hex'),
            });
            await assertGeneratedPortalPrivacyFixture(result.outputDirectory);
            console.log(
                `Synthetic manual browser fixture generated (${result.manifestSha256}); Portal fixture checks passed; browser execution pending`
            );
        }
    }
    const nativePagesProof = await checkNativeFormPagesReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
    });
    await stop();
    assert.equal(nativePagesProof.tests, 144);
    assert.equal(nativePagesProof.hydrationProfiles, 4);
    assert.equal(nativePagesProof.hydrationChecks, 52);
    assert.equal(nativePagesProof.cleanup, 'completed');
    console.log(
        'Installed live Form pages/Review qualification passed.',
        nativePagesProof
    );
    const gridProof = await checkReadonlyPortalGridReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
    });
    await stop();
    assert.equal(gridProof.profiles.length, 4);
    assert.equal(gridProof.dateTimeCases, 8);
    assert.equal(gridProof.tests, 96);
    assert.equal(gridProof.textCellTests, 32);
    assert.equal(gridProof.multilineCellTests, 20);
    assert.equal(gridProof.ratingCellTests, 32);
    assert.equal(gridProof.checkboxCellTests, 64);
    assert.equal(gridProof.phoneCellTests, 8);
    assert.equal(gridProof.buttonCellTests, 8);
    assert.equal(gridProof.singleSelectCellTests, 16);
    assert.equal(gridProof.linkedPillsTests, 8);
    console.log(
        'Installed readonly Portal Grid DateTime assertions passed.',
        gridProof.profiles.map(({ react, format, dateTime }) => ({
            react,
            format,
            timezones: dateTime.map(({ timezone }) => timezone),
        }))
    );
    console.log(
        'Installed readonly Portal Grid React18/19 ESM/CJS/NodeNext/Bundler/SSR/CSS/lifecycle assertions passed.'
    );
    const gridCurrencyArchive = join(temporaryDirectory, packed.filename);
    const gridCurrencySha256 = createHash('sha256')
        .update(readFileSync(gridCurrencyArchive))
        .digest('hex');
    // The standalone runner bounds each install and test, then cleans up its consumers.
    const gridCurrencyProof = JSON.parse(
        execPackageFileSync(
            process.execPath,
            [
                'scripts/check-readonly-portal-grid-currency.mjs',
                gridCurrencyArchive,
                gridCurrencySha256,
            ],
            {
                cwd: process.cwd(),
                encoding: 'utf8',
                env: {
                    ...process.env,
                    npm_config_cache: join(temporaryDirectory, 'npm-cache'),
                },
            }
        )
    );
    const gridCurrencyProfiles = gridCurrencyProof.profiles.map(
        ({ react, format, cases }) => ({ react, format, cases })
    );
    assert.deepEqual(gridCurrencyProfiles, [
        { react: '18.3.1', format: 'esm', cases: 1 },
        { react: '18.3.1', format: 'cjs', cases: 1 },
        { react: '19.2.0', format: 'esm', cases: 1 },
        { react: '19.2.0', format: 'cjs', cases: 1 },
    ]);
    assert.equal(gridCurrencyProof.package.sha256, gridCurrencySha256);
    assert.equal(gridCurrencyProof.cleanup.temporaryConsumersRemoved, true);
    console.log(
        `Installed readonly Portal Grid Currency assertions passed (${gridCurrencySha256}).`,
        gridCurrencyProfiles
    );
    const visitorQueryProof = checkPortalVisitorQueryReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
    });
    await stop();
    assert.equal(visitorQueryProof.tests, 400);
    console.log(
        'Installed Portal visitor Sort, Search, view buttons and quick/advanced Filter qualification passed.',
        visitorQueryProof
    );
    const galleryProof = await checkPortalGalleryReactMatrix({
        archivePath: join(temporaryDirectory, packed.filename),
        typescriptBin: require.resolve('typescript/bin/tsc'),
    });
    await stop();
    assert.equal(galleryProof.tests, 112);
    console.log(
        'Installed Portal Gallery React18/19 ESM/CJS/types/SSR/styles and source lifecycle assertions passed.',
        galleryProof
    );
    const additionalRuntimeChecks = await checkAdditionalRuntimeOperations({
        consumerDirectory: temporaryDirectory,
    });
    const selectConditionsChecks = checkSelectConditions({
        consumerDirectory: temporaryDirectory,
        run,
    });
    console.log(
        `Installed select compiler: ${selectConditionsChecks} checks passed.`
    );
    const formConditionsChecks = checkFormConditions({
        consumerDirectory: temporaryDirectory,
        run,
        typescriptBin: require.resolve('typescript/bin/tsc'),
    });
    console.log(
        `${browserCombinedReviewChecks} actual packed browser combined empty-hiding/Review cases`
    );
    console.log(
        `${packageMetadata.name}: packed core/UI/Form/Portal/Auth ESM/CommonJS and optional React renderer consumers, declarations, installed React StrictMode/remount and synthetic picker-cancel group, doc links/recipes (7 UI, 4 Form, ${attachmentRecipe.checks} attachment, ${linkedFilterRecipe.checks} cascade, ${portalRecipe.checks} Portal and ${authRecipeChecks.checks} Auth cases), ${additionalRuntimeChecks.checks} additional runtime transport cases, ${browserPortalChecks} actual packed browser Portal cases, ${browserPortalSortChecks} actual installed Portal-sort recipe/starter cases, ${browserPortalFilterChecks} installed scalar-filter groups, ${browserSelectChecks} actual packed browser select cases, ${browserLinkedFilterChecks} actual packed browser linked-filter cases, ${browserChildQueryChecks} actual packed Portal-child query cases, ${selectAvailabilityRecipeChecks} actual installed configured-choice recipe cases, ${browserVisibilityChecks} actual packed browser field-visibility cases, ${formVisibilityRecipe.checks} installed one-page field-visibility recipe cases, ${editHideEmptyRecipe.checks} installed edit empty-hiding checkpoints, ${browserEditHideEmptyChecks} actual packed browser edit empty-hiding cases, ${addressAutocompleteRecipe.checks} actual installed address recipe checkpoints, ${browserAddressChecks} actual packed browser address checkpoints, ${addressCompositionRecipe.checks} actual installed address DOM-composition checkpoints and ${browserAddressCompositionChecks} actual packed browser address DOM-composition checkpoints (no OS IME proof), ${sectionProjectionChecks} canonical/installed section-projection checks, ${attachmentReviewChecks} installed attachment-review checkpoints and ${browserAttachmentReviewChecks} copied-starter attachment-review cases, ${linkedReviewRecipeChecks} installed linked-review checkpoints, ${formPageReviewRecipeChecks} installed multipage Review row/dialog cases, ${formReviewRecipeChecks} actual installed prepared-review recipe checkpoints, ${browserReviewChecks} actual packed browser prepared-review cases, ${scalarVisibilityRecipe.checks} actual installed scalar visibility recipe cases, ${formConditionsChecks.checks} installed scalar compiler/formula outcome cases with ${formConditionsChecks.typedConsumers} strict declaration consumers, and full browser/UI examples typecheck/build passed (${packed.integrity})`
    );
} finally {
    try {
        await stop();
    } finally {
        if (packageConsumerCleanupSafe) {
            rmSync(temporaryDirectory, { recursive: true, force: true });
            rmSync(browserKitDirectory, { recursive: true, force: true });
            rmSync(uiDirectory, { recursive: true, force: true });
        } else {
            console.error(
                'Packed-tail process cleanup is unconfirmed; temporary package consumers were retained:',
                { temporaryDirectory, browserKitDirectory, uiDirectory }
            );
        }
    }
}
import {
    checkBorrowedFormRenderConsumer,
    borrowedFormRenderTypedConsumer,
    borrowedFormRenderReactTypedConsumer,
} from './borrowed-form-render-consumer-checks.mjs';
