import {
    ControlledSingleSelectField,
    ControlledMultipleSelectsField,
    type ControlledSingleSelectFieldProps,
    type ControlledMultipleSelectsFieldProps,
} from './ControlledSelectField.js';
export type {
    ControlledSelectChoice,
    SelectEditOwner,
    ControlledSelectLabels,
    ControlledSelectCommonProps,
    ControlledSingleSelectFieldProps,
    ControlledMultipleSelectsFieldProps,
} from './ControlledSelectField.js';
import {
    CompleteDurationField,
    type CompleteDurationFieldProps,
} from './CompleteDurationField.js';
import {
    CompleteLocalizedNumericField,
    type CompleteLocalizedNumericRendererProps,
    type CompleteLocalizedNumericFieldOptions,
} from './CompleteLocalizedNumericField.js';
import {
    ControlledCheckboxField,
    type ControlledCheckboxFieldProps,
} from './ControlledCheckboxField.js';
export type {
    ControlledCheckboxFieldProps,
    CheckboxCalendlyOptions,
} from './ControlledCheckboxField.js';
export {
    CompleteAddressAutocomplete,
    type CompleteAddressAutocompleteProps,
    type AddressAutocompleteLabels,
} from './CompleteAddressAutocomplete.js';
export { AddressField } from './AddressField.js';
export type {
    AddressFieldProps,
    AutocompleteAddressFieldProps,
    ManualAddressFieldProps,
    ReadOnlyAddressFieldProps,
    AddressFieldScannerOptions,
} from './AddressField.js';
export {
    useAddressAutocomplete,
    type AddressAutocompleteIdentity,
    type AddressAutocompleteLifecycleProps,
} from './useAddressAutocomplete.js';
export {
    CompleteReadOnlyTextField,
    type CompleteReadOnlyTextFieldProps,
    type CompleteReadOnlyTextLanguage,
    type CompleteReadOnlyTextSize,
    type CompleteReadOnlyTextLayout,
} from './CompleteReadOnlyTextField.js';
import type {
    PortalPresentationSnapshot,
    PortalPresentationSource,
    BorrowedPortalRenderSnapshot,
} from '../ui/borrowedPortalRenderScope.js';
import {
    ReadonlyPortalGrid,
    type ReadonlyPortalGridProps,
} from './ReadonlyPortalGrid.js';
import {
    CompletePhoneNumberField,
    type CompletePhoneNumberFieldProps,
} from './CompletePhoneNumberField.js';
import {
    ConfiguredUrlField,
    type ControlledUrlFieldProps,
    type ReadOnlyUrlFieldProps,
} from './ControlledUrlField.js';
import {
    ControlledEmailField,
    type ControlledEmailFieldProps,
} from './ControlledEmailField.js';
export type {
    ControlledEmailFieldProps,
    EmailEditOwner,
} from './ControlledEmailField.js';
export {
    CompletePhoneNumberField,
    type CompletePhoneNumberFieldProps,
    type CompletePhoneEditOwner,
    type CompletePhoneCommit,
    type CompletePhoneEditOwner as PhoneEditOwner,
    type CompletePhoneCommit as PhoneCommit,
} from './CompletePhoneNumberField.js';
export {
    CompleteReadOnlyPhoneNumberField,
    CompleteReadOnlyPhoneNumberField as ReadOnlyPhoneNumberField,
    type CompleteReadOnlyPhoneNumberFieldProps,
    type CompleteReadOnlyPhoneNumberFieldProps as ReadOnlyPhoneNumberFieldProps,
} from './CompleteReadOnlyPhoneNumberField.js';
export { RadioInput, type RadioInputProps } from './RadioInput.js';
export {
    RecoverableImage,
    type RecoverableImageProps,
} from './RecoverableImage.js';
export {
    ImageAnnotationField,
    CompleteImageAnnotationField,
    type ImageAnnotationFieldProps,
    type ImageAnnotationFieldLabels,
    type ImageAnnotationRequest,
} from './CompleteImageAnnotationField.js';
export type {
    ImageAnnotationOwner,
    ImageAnnotationStorage,
    ImageAnnotationAppend,
    ImageAnnotationSource,
    ImageAnnotationFailure,
    AnnotatedImage,
} from './imageAnnotationSession.js';
export type {
    ImageAnnotationTool,
    ImageAnnotationEditorLabels,
} from './imageAnnotationMarkerDriver.js';
export {
    NativeRichTextEditor,
    type NativeRichTextEditorHandle,
    type NativeRichTextEditorRenderProps,
    type NativeRichTextEditorProps,
} from './NativeRichTextEditor.js';
export {
    CompleteRichTextEditor,
    type CompleteRichTextEditorProps,
} from './CompleteRichTextEditor.js';
export { PersonBadge, type PersonBadgeProps } from './PersonBadge.js';
export {
    composeCalendlyUrl,
    useCalendlyBooking,
    type CalendlyUrlOptions,
    type CalendlyBookingOptions,
    type CalendlyBookingSession,
    type CalendlyBooking,
} from './CalendlyBooking.js';
export {
    CompleteCalendlyWidget,
    type CompleteCalendlyWidgetProps,
    type CompleteCalendlyWidgetLabels,
} from './CompleteCalendlyWidget.js';
export {
    CompleteVerificationScreen,
    type CompleteVerificationScreenProps,
    type CompleteVerificationScreenLabels,
    type CompleteVerificationErrorPart,
    type CompleteVerificationErrorPresentation,
} from './CompleteVerificationScreen.js';
export {
    CompleteExtensionPasswordScreen,
    type CompleteExtensionPasswordScreenProps,
    type CompleteExtensionPasswordScreenLabels,
    type CompleteExtensionPasswordScreenResult,
} from './CompleteExtensionPasswordScreen.js';
export {
    LoginExistingValuesPicker,
    type LoginExistingValuesOwner,
    type LoginExistingValuesRequest,
    type LoginExistingValuesPage,
    type LoginExistingValuesLabels,
    type LoginExistingValuesPickerProps,
} from './LoginExistingValuesPicker.js';
export {
    LoginSignupConfirmationDialog,
    type LoginSignupConfirmationCopy,
    type LoginSignupConfirmationDialogProps,
} from './LoginSignupConfirmationDialog.js';
export { ActionButton, type ActionButtonProps } from './ActionButton.js';
export { LiteralText, type LiteralTextProps } from './LiteralText.js';
export {
    RatingInput,
    type RatingInputProps,
    type RatingIconState,
    type RatingWarningState,
} from './RatingInput.js';
export {
    TextareaInput,
    type TextareaInputProps,
    type TextareaAutoSize,
} from './TextareaInput.js';
export {
    InputClearButton,
    type InputClearButtonProps,
} from './InputClearButton.js';
export { TextInput, type TextInputProps } from './TextInput.js';
export {
    CompleteClearableTextInput,
    CompleteDeferredClearableTextInput,
    resolveCurrentClearableInputMobile,
    type CompleteClearableTextInputProps,
    type CompleteDeferredClearableTextInputProps,
} from './CompleteClearableTextInput.js';
export {
    CompleteMultilineTextField,
    type CompleteMultilineTextFieldProps,
} from './CompleteMultilineTextField.js';
export {
    CompleteDurationField,
    type CompleteDurationFieldProps,
} from './CompleteDurationField.js';
export {
    ReadOnlyDurationField,
    type ReadOnlyDurationFieldProps,
} from './ReadOnlyDurationField.js';
export {
    useDurationInputAdapter,
    type DurationInputAdapterProps,
    type DurationInputOwnership,
} from './useDurationInputAdapter.js';
export {
    useLocalizedNumericInputAdapter,
    type LocalizedNumericInputAdapterProps,
} from './useLocalizedNumericInputAdapter.js';
export {
    CompleteLocalizedNumericField,
    renderCompleteLocalizedNumericField,
    type CompleteLocalizedNumericFieldProps,
    type CompleteLocalizedNumericFieldOptions,
    type CompleteLocalizedNumericRendererProps,
} from './CompleteLocalizedNumericField.js';
import {
    createElement,
    Fragment,
    useMemo,
    useState,
    useRef,
    useEffect,
    useLayoutEffect,
    useId,
    useSyncExternalStore,
    type ReactNode,
    type ChangeEvent,
    type KeyboardEvent,
    type MouseEvent,
    type PointerEvent,
} from 'react';
import { dispatchField } from '../ui/rendererRegistry.js';
import { FieldRendererSource } from './fieldRendererSource.js';
export {
    BarcodeField,
    BindingBarcodeField,
    type BindingBarcodeFieldProps,
    type ControlledBarcodeFieldProps,
    renderBarcodeField,
    type BarcodeFieldProps,
    type BarcodeFieldOptions,
} from './BarcodeField.js';
export {
    SingleCollaboratorField,
    BindingSingleCollaboratorField,
    type BindingSingleCollaboratorFieldProps,
    type ControlledSingleCollaboratorFieldProps,
    renderSingleCollaboratorField,
    type SingleCollaboratorFieldProps,
    type SingleCollaboratorFieldOptions,
} from './SingleCollaboratorField.js';
export {
    CompleteSingleCollaboratorField,
    CompleteMultipleCollaboratorsField,
    CollaboratorBadge,
    CollaboratorAvatar,
    type CompleteCollaborator,
    type CompleteCollaboratorEditOwner,
    type CompleteSingleCollaboratorFieldProps,
    type CompleteMultipleCollaboratorsFieldProps,
    type CompleteCollaboratorLabels,
    type CollaboratorAvatarPolicy,
    type CollaboratorImageSource,
    type CollaboratorBadgeProps,
    type CollaboratorAvatarProps,
} from './CompleteCollaboratorField.js';
export {
    MultipleCollaboratorsField,
    BindingMultipleCollaboratorsField,
    type BindingMultipleCollaboratorsFieldProps,
    type ControlledMultipleCollaboratorsFieldProps,
    renderMultipleCollaboratorsField,
    type MultipleCollaboratorsFieldProps,
    type MultipleCollaboratorsFieldOptions,
} from './MultipleCollaboratorsField.js';
export {
    RichTextField,
    renderRichTextField,
    type RichTextFieldProps,
    type BindingRichTextFieldProps,
    type ControlledRichTextFieldProps,
    type RichTextFieldOptions,
} from './RichTextField.js';
export {
    AiTextField,
    renderAiTextField,
    type AiTextFieldProps,
    type BindingAiTextFieldProps,
    type ControlledAiTextFieldProps,
    type AiTextFieldOptions,
} from './AiTextField.js';
export {
    MultipleAttachmentsField,
    renderMultipleAttachmentsField,
    type MultipleAttachmentsFieldProps,
    type MultipleAttachmentsFieldOptions,
} from './MultipleAttachmentsField.js';
export {
    AttachmentDeviceInput,
    type AttachmentDeviceInputLabels,
    type AttachmentDeviceInputProps,
} from './AttachmentDeviceInput.js';
export {
    AttachmentUrlInput,
    type AttachmentUrlDraft,
    type AttachmentUrlInputLabels,
    type AttachmentUrlInputProps,
} from './AttachmentUrlInput.js';
export {
    AttachmentUploadProgress,
    type AttachmentUploadProgressLabels,
    type AttachmentUploadProgressProps,
} from './AttachmentUploadProgress.js';
export {
    ReadonlyAttachmentsField,
    renderReadonlyAttachmentsField,
    type ReadonlyAttachmentsFieldProps,
    type ReadonlyAttachmentsFieldOptions,
} from './ReadonlyAttachmentsField.js';
import {
    SingleSelectControl,
    singleSelectConfiguration,
    singleSelectDisplayOptions,
    type SingleSelectFieldOptions,
} from './SingleSelectField.js';
export {
    renderSingleSelectField,
    type SingleSelectFieldOptions,
} from './SingleSelectField.js';
import { LookupControl, type LookupFieldOptions } from './LookupField.js';
export { renderLookupField, type LookupFieldOptions } from './LookupField.js';
import { ControlledLookupField } from './ControlledLookupField.js';
import type { ControlledLookupFieldProps } from './lookupFieldTypes.js';
export type {
    ControlledLookupFieldProps,
    LookupPresentationOwner,
    LookupPresentationState,
    LookupResultPresentation,
    LookupReadonlyCardLeaf,
    LookupReadonlyCardProjection,
    LookupReadonlyLinkedRow,
    LookupReadonlyLinkedCardRow,
    LookupReadonlyLinkedGridRow,
    LookupReadonlyLinkedCollection,
} from './lookupFieldTypes.js';
export {
    composeComputedPresentation,
    type ComputedPresentationProjection,
    type ComputedPresentationEntry,
} from './computedPresentation.js';
export {
    ComputedField,
    type ComputedFieldProps,
    type ComputedFormulaDisplay,
} from './ComputedField.js';
export {
    projectComputedFormulaDisplay,
    type ComputedFormulaProjection,
    type ComputedFormulaProjectionInput,
} from './computedFormulaProjection.js';
import {
    RollupControl,
    ControlledRollupField,
    type ControlledRollupFieldProps,
    type RollupFieldOptions,
} from './RollupField.js';
export type { ControlledRollupFieldProps } from './RollupField.js';
export { renderRollupField, type RollupFieldOptions } from './RollupField.js';
import {
    FormulaControl,
    ControlledFormulaField,
    type ControlledFormulaFieldProps,
    type FormulaFieldOptions,
} from './FormulaField.js';
export {
    renderFormulaField,
    type FormulaFieldOptions,
    type ControlledFormulaFieldProps,
} from './FormulaField.js';
export {
    ReadOnlyURLGallery,
    type ReadOnlyURLGalleryProps,
    type ReadOnlyURLGalleryEntry,
    type ReadOnlyURLGalleryLabels,
} from './ReadOnlyURLGallery.js';
import {
    renderMultipleRecordLinksField,
    renderPortalGridLinkedRecordsField,
} from './LinkedRecordsField.js';
export {
    renderMultipleRecordLinksField,
    type LinkedRecordsFieldOptions,
} from './LinkedRecordsField.js';
import {
    renderMultipleSelectsField,
    type MultipleSelectFieldOptions,
} from './MultipleSelectField.js';
export {
    renderMultipleSelectsField,
    type MultipleSelectFieldOptions,
} from './MultipleSelectField.js';
import {
    DateControl,
    dateConfiguration,
    type DateFieldOptions,
} from './DateField.js';
export { renderDateField, type DateFieldOptions } from './DateField.js';
import {
    TextControl,
    textConfiguration,
    type TextFieldOptions,
} from './TextField.js';
export {
    renderSingleLineTextField,
    type TextFieldOptions,
} from './TextField.js';
export {
    SingleLineTextField,
    type SingleLineTextFieldProps,
    type ControlledSingleLineTextFieldProps,
    type ReadOnlySingleLineTextFieldProps,
    type SingleLineTextAddressOptions,
    type SingleLineTextEditOwner,
} from './SingleLineTextField.js';
import {
    ControlledExternalSyncSourceField,
    type ControlledExternalSyncSourceFieldProps,
    type ExternalSyncSourceFieldOptions,
} from './ExternalSyncSourceField.js';
import {
    lastModifiedByName,
    renderControlledLastModifiedByField,
    type ControlledLastModifiedByFieldProps,
    type LastModifiedByFieldOptions,
} from './LastModifiedByField.js';
export {
    renderLastModifiedByField,
    type ControlledLastModifiedByFieldProps,
    type LastModifiedByFieldOptions,
} from './LastModifiedByField.js';
export {
    renderExternalSyncSourceField,
    type ExternalSyncSourceFieldOptions,
    type ControlledExternalSyncSourceFieldProps,
} from './ExternalSyncSourceField.js';
import {
    createdByName,
    renderControlledCreatedByField,
    type CreatedByFieldOptions,
    type ControlledCreatedByFieldProps,
} from './CreatedByField.js';
import type { CompleteCollaborator } from './CompleteCollaboratorField.js';
export {
    renderCreatedByField,
    type CreatedByFieldOptions,
    type ControlledCreatedByFieldProps,
} from './CreatedByField.js';
import {
    ControlledLastModifiedTimeField,
    type ControlledLastModifiedTimeFieldProps,
    lastModifiedTimeInput,
    type LastModifiedTimeFieldOptions,
} from './LastModifiedTimeField.js';
export {
    renderLastModifiedTimeField,
    type ControlledLastModifiedTimeFieldProps,
    type LastModifiedTimeFieldConfig,
    type LastModifiedTimeFieldOptions,
} from './LastModifiedTimeField.js';
import {
    ControlledCreatedTimeField,
    createdTimeInput,
    type ControlledCreatedTimeFieldProps,
    type CreatedTimeFieldOptions,
} from './CreatedTimeField.js';
export {
    renderCreatedTimeField,
    type ControlledCreatedTimeFieldProps,
    type CreatedTimeAttachmentOptions,
    type CreatedTimeDisplayOwner,
    type CreatedTimeResourceLabels,
    type DocumentThumbnailOptions,
    type DocumentThumbnailSource,
    type DocumentThumbnailLabels,
    type CreatedTimeFieldOptions,
} from './CreatedTimeField.js';
import {
    MultilineTextControl,
    multilineTextConfiguration,
    multilineTextUnavailable,
    type MultilineTextFieldOptions,
} from './MultilineTextField.js';
export {
    renderMultilineTextField,
    type MultilineTextFieldOptions,
} from './MultilineTextField.js';
export {
    renderPhoneNumberField,
    type PhoneNumberFieldOptions,
} from './PhoneNumberField.js';
export { renderUrlField, type UrlFieldOptions } from './UrlField.js';
export type {
    ControlledUrlFieldProps,
    ReadOnlyUrlFieldProps,
    UrlEditOwner,
} from './ControlledUrlField.js';
export { renderEmailField, type EmailFieldOptions } from './EmailField.js';
import {
    CheckboxControl,
    checkboxConfiguration,
    type CheckboxFieldOptions,
} from './CheckboxField.js';
export {
    CheckboxInput,
    renderCheckboxField,
    type CheckboxInputProps,
    type CheckboxFieldOptions,
} from './CheckboxField.js';
import {
    NumberControl,
    numberConfiguration,
    type NumberFieldOptions,
} from './NumberField.js';
export { renderNumberField, type NumberFieldOptions } from './NumberField.js';
import {
    countInput,
    ControlledCountField,
    type ControlledCountFieldProps,
    type CountFieldOptions,
} from './CountField.js';
export {
    renderCountField,
    type CountFieldOptions,
    type ControlledCountFieldProps,
} from './CountField.js';
import {
    ControlledAutoNumberField,
    type AutoNumberControlledProps,
} from './AutoNumberField.js';
export {
    renderAutoNumberField,
    type AutoNumberFieldOptions,
    type AutoNumberControlledProps,
} from './AutoNumberField.js';
import {
    renderOwnedRatingInput,
    type RatingFieldOptions,
} from './RatingField.js';
import {
    ControlledRatingField,
    type ControlledRatingFieldProps,
} from './ControlledRatingField.js';
export type { ControlledRatingFieldProps } from './ControlledRatingField.js';
export { renderRatingField, type RatingFieldOptions } from './RatingField.js';
export {
    renderPercentField,
    type PercentFieldOptions,
} from './PercentField.js';
import {
    ControlledCurrencyField,
    CurrencyControl,
    currencyConfiguration,
    type ControlledCurrencyFieldProps,
    type CurrencyFieldOptions,
} from './CurrencyField.js';
export {
    renderCurrencyField,
    type ControlledCurrencyFieldProps,
    type CurrencyFieldOptions,
} from './CurrencyField.js';
import {
    DurationControl,
    durationConfiguration,
    type DurationFieldOptions,
} from './DurationField.js';
export {
    renderDurationField,
    type DurationFieldOptions,
} from './DurationField.js';
import {
    DateTimeControl,
    dateTimeConfiguration,
    type DateTimeFieldOptions,
} from './DateTimeField.js';
export {
    renderDateTimeField,
    type DateTimeFieldOptions,
} from './DateTimeField.js';
import type {
    FormRenderScope,
    FormRenderSnapshot,
} from '../ui/formRenderScope.js';
import type { PortalRenderSnapshot } from '../ui/portalRenderScope.js';
import type { FormFieldBinding, FormFieldSnapshot } from '../forms/bindings.js';
import type {
    FormAttachmentController,
    FormAttachmentSnapshot,
} from '../forms/attachmentController.js';

export {
    PortalSearchGate,
    type PortalSearchGateProps,
    type PortalSearchGateDialogProps,
} from './PortalSearchGate.js';
export {
    usePortalSearchGate,
    type PortalSearchGateOptions,
} from './usePortalSearchGate.js';

/** A file chooser's bubbling cancel is not cancellation of its surrounding dialog. */
export function isDialogCancellation(event: {
    target: unknown;
    currentTarget: unknown;
}): boolean {
    return event.target === event.currentTarget;
}

/** Optional shell. Picker cancellation never closes it or changes the pending queue. */
export function AttachmentDialog({
    children,
    onClose,
}: {
    children: ReactNode;
    onClose(): void;
}): ReactNode {
    const dialog = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const node = dialog.current;
        if (node == null) return;
        node.showModal();
        return () => node.close();
    }, []);
    return createElement(
        'dialog',
        {
            ref: dialog,
            onCancel: (
                event: import('react').SyntheticEvent<HTMLDialogElement>
            ) => {
                event.preventDefault();
                if (!isDialogCancellation(event)) return;
                onClose();
            },
        },
        children,
        createElement('button', { type: 'button', onClick: onClose }, 'Close')
    );
}

export type AttachmentRenderState = FieldRenderState & {
    attachment: FormAttachmentSnapshot;
    controller: FormAttachmentController;
};
export type AttachmentFieldProps = {
    binding: FormFieldBinding;
    controller: FormAttachmentController;
    render?(state: AttachmentRenderState): ReactNode;
};

type AttachmentRemovePointer = { pointerId: number; pointerType: string };

/** Unmount removes subscriptions, never the owner-held queue or uncertainty journal. */
export function AttachmentField({
    binding,
    controller,
    render,
}: AttachmentFieldProps): ReactNode {
    const snapshot = useFieldBinding(binding);
    const input = useRef<HTMLInputElement>(null);
    // A native chooser can finish after this field binds to another record.
    const [inputOwner, setInputOwner] = useState({
        binding,
        controller,
        generation: 0,
    });
    if (
        inputOwner.binding !== binding ||
        inputOwner.controller !== controller
    ) {
        setInputOwner({
            binding,
            controller,
            generation: inputOwner.generation + 1,
        });
    }
    const section = useRef<HTMLElement>(null);
    const choose = useRef<HTMLButtonElement>(null);
    const upload = useRef<HTMLButtonElement>(null);
    const cancel = useRef<HTMLButtonElement>(null);
    const statusId = useId();
    // Focus belongs to this rendered owner, never to an asynchronous upload.
    const focus = useMemo<{ element: HTMLButtonElement | null }>(
        () => ({ element: null }),
        [binding, controller]
    );
    const store = useMemo(() => {
        let value = controller.getSnapshot();
        return {
            getSnapshot: () => value,
            subscribe: (notify: () => void) =>
                controller.subscribe((next) => {
                    value = next;
                    notify();
                }),
        };
    }, [controller]);
    const attachment = useSyncExternalStore(
        store.subscribe,
        store.getSnapshot,
        store.getSnapshot
    );
    // A held gesture belongs to the rendered attachment values and owner.
    const removePress = useMemo(
        () => ({
            pointers: new Map<
                string,
                { pointerId: number; button: HTMLButtonElement }
            >(),
            releasedPointer: null as AttachmentRemovePointer | null,
            space: null as HTMLButtonElement | null,
        }),
        [binding, controller, attachment.valuesRevision]
    );
    const takeRemovePointer = ({
        pointerId,
        pointerType,
    }: AttachmentRemovePointer) => {
        const press = removePress.pointers.get(pointerType);
        if (press?.pointerId !== pointerId) return;
        removePress.pointers.delete(pointerType);
        return press.button;
    };
    const removePressHandlers = {
        onPointerDown(event: PointerEvent<HTMLButtonElement>) {
            removePress.releasedPointer = null;
            if (event.isPrimary && event.button === 0)
                removePress.pointers.set(event.pointerType, {
                    pointerId: event.pointerId,
                    button: event.currentTarget,
                });
        },
        onPointerUp(event: PointerEvent<HTMLButtonElement>) {
            // Older browsers dispatch click as a MouseEvent.
            removePress.releasedPointer = {
                pointerId: event.pointerId,
                pointerType: event.pointerType,
            };
        },
        onPointerCancel(event: PointerEvent<HTMLButtonElement>) {
            takeRemovePointer(event);
        },
        onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
            if (event.key === ' ' && !event.repeat)
                removePress.space = event.currentTarget;
        },
        onKeyUp(event: KeyboardEvent<HTMLButtonElement>) {
            if (event.key !== ' ') return;
            const pressed = removePress.space;
            removePress.space = null;
            if (pressed !== event.currentTarget) event.preventDefault();
        },
        onBlur() {
            removePress.space = null;
        },
    };
    const removeOnClick = (
        event: MouseEvent<HTMLButtonElement>,
        nativeIndex: number
    ) => {
        const released = removePress.releasedPointer;
        removePress.releasedPointer = null;
        const click = event.nativeEvent;
        // Click-only activation covers Enter and assistive technology.
        if (
            event.detail > 0 ||
            ('pointerType' in click && click.pointerType !== '')
        ) {
            const pointer =
                'pointerId' in click &&
                typeof click.pointerId === 'number' &&
                'pointerType' in click &&
                typeof click.pointerType === 'string'
                    ? {
                          pointerId: click.pointerId,
                          pointerType: click.pointerType,
                      }
                    : released;
            if (!pointer || takeRemovePointer(pointer) !== event.currentTarget)
                return;
        }
        controller.remove(attachment.valuesRevision, nativeIndex);
    };
    useLayoutEffect(() => {
        const node = section.current;
        const previous = focus.element;
        if (node == null || previous == null) return;
        const active = node.ownerDocument.activeElement;
        if (
            active !== previous &&
            !(active === node.ownerDocument.body && !previous.isConnected)
        )
            return;
        if (previous.isConnected && !previous.disabled && !previous.hidden)
            return;
        const removals = Array.from(
            node.querySelectorAll<HTMLButtonElement>(
                'button[data-attachment-remove]:not(:disabled)'
            )
        );
        const index = previous.dataset.attachmentRemove;
        const nextRow =
            index == null
                ? null
                : (removals.find(
                      (button) =>
                          Number(button.dataset.attachmentRemove) >=
                          Number(index)
                  ) ?? removals.at(-1));
        const next =
            nextRow ??
            [
                attachment.busy ? cancel.current : upload.current,
                choose.current,
            ].find((button) => button && !button.disabled && !button.hidden);
        (next ?? node).focus();
    });
    if (render) return render({ snapshot, attachment, binding, controller });
    if (snapshot.retired || attachment.retired) return null;
    const visible = snapshot.visibility.type === 'visible';
    if (!visible && attachment.files.length === 0 && !attachment.busy)
        return null;
    const pending = `${attachment.files.length} pending ${
        attachment.files.length === 1 ? 'file' : 'files'
    }.`;
    const message =
        attachment.phase === 'uncertain'
            ? 'Upload outcome uncertain. Inspect the upload before continuing; it was not added or retried automatically.'
            : attachment.phase === 'uploading'
              ? 'Uploading one attachment. Wait for confirmation before uploading the next file.'
              : attachment.phase === 'accepted'
                ? 'Attachment accepted into the draft. Save to submit your changes.'
                : attachment.files.length > 0
                  ? 'Files selected. Upload each file explicitly, then Save.'
                  : 'No pending files. Choose files to begin.';
    const actions = {
        display: 'flex',
        flexWrap: 'wrap' as const,
        gap: '0.5rem',
        alignItems: 'center',
    };
    return createElement(
        'section',
        {
            ref: section,
            tabIndex: -1,
            'aria-label': visible
                ? (snapshot.field?.title ?? 'Attachments')
                : 'Pending attachment activity',
            'aria-describedby': statusId,
            style: {
                display: 'grid',
                gap: '0.75rem',
                padding: '1rem',
                border: '1px solid #cbd5e1',
                borderRadius: '0.5rem',
                minWidth: 0,
                overflowWrap: 'anywhere',
            },
            onFocusCapture: (
                event: import('react').FocusEvent<HTMLElement>
            ) => {
                focus.element =
                    event.target.tagName === 'BUTTON'
                        ? (event.target as HTMLButtonElement)
                        : null;
            },
            onBlurCapture: (event: import('react').FocusEvent<HTMLElement>) => {
                if (
                    event.relatedTarget &&
                    !event.currentTarget.contains(event.relatedTarget)
                )
                    focus.element = null;
            },
            onDragOver: (event: import('react').DragEvent<HTMLElement>) =>
                event.preventDefault(),
            onDrop: (event: import('react').DragEvent<HTMLElement>) => {
                event.preventDefault();
                controller.select(Array.from(event.dataTransfer.files));
            },
        },
        visible
            ? createElement(
                  'strong',
                  null,
                  snapshot.field?.title ?? 'Attachments'
              )
            : null,
        visible && attachment.rows.length > 0
            ? createElement(
                  'ul',
                  {
                      'aria-label': 'Existing attachments',
                      style: { margin: 0, paddingInlineStart: '1.5rem' },
                  },
                  ...attachment.rows.map((row) =>
                      createElement(
                          'li',
                          {
                              key: row.nativeIndex,
                              style: { paddingBlock: '0.25rem' },
                          },
                          createElement(
                              'div',
                              {
                                  style: {
                                      ...actions,
                                      justifyContent: 'space-between',
                                  },
                              },
                              createElement(
                                  'span',
                                  { style: { minWidth: 0 } },
                                  row.label
                              ),
                              createElement(
                                  'button',
                                  {
                                      type: 'button',
                                      'data-attachment-remove': row.nativeIndex,
                                      'aria-label': `Remove attachment ${row.nativeIndex + 1}`,
                                      disabled: !row.removeAllowed,
                                      ...removePressHandlers,
                                      onClick(
                                          event: MouseEvent<HTMLButtonElement>
                                      ) {
                                          removeOnClick(event, row.nativeIndex);
                                      },
                                  },
                                  'Remove attachment'
                              )
                          )
                      )
                  )
              )
            : null,
        visible && attachment.presentation === 'unavailable'
            ? createElement('p', null, 'Attachment presentation unavailable')
            : null,
        createElement('input', {
            key: inputOwner.generation,
            ref: input,
            type: 'file',
            hidden: true,
            multiple: true,
            onChange: (event: ChangeEvent<HTMLInputElement>) => {
                controller.select(Array.from(event.currentTarget.files ?? []));
                // The controller owns File identities; allow selecting the same file again.
                event.currentTarget.value = '';
            },
        }),
        createElement(
            'div',
            { id: statusId, role: 'status', 'aria-atomic': true },
            createElement(
                'p',
                { style: { margin: 0, fontWeight: 600 } },
                pending
            ),
            createElement('p', { style: { margin: '0.25rem 0 0' } }, message),
            attachment.error && attachment.phase !== 'uncertain'
                ? createElement(
                      'p',
                      { style: { margin: '0.25rem 0 0' } },
                      attachment.error
                  )
                : null
        ),
        attachment.busy
            ? createElement('progress', {
                  'aria-label':
                      attachment.phase === 'uncertain'
                          ? 'Awaiting upload outcome'
                          : 'Uploading attachment',
                  style: { width: '100%' },
              })
            : null,
        createElement(
            'div',
            { style: actions },
            createElement(
                'button',
                {
                    ref: choose,
                    type: 'button',
                    hidden: !visible,
                    'aria-describedby': statusId,
                    disabled:
                        (!snapshot.canEdit && !attachment.busy) ||
                        (attachment.phase === 'uncertain' && !attachment.busy),
                    onClick: () => input.current?.click(),
                },
                'Choose files'
            ),
            createElement(
                'button',
                {
                    ref: upload,
                    type: 'button',
                    hidden: !visible,
                    'aria-describedby': statusId,
                    disabled:
                        attachment.busy ||
                        attachment.phase === 'uncertain' ||
                        attachment.files.length === 0 ||
                        !snapshot.canEdit,
                    onClick: () => void controller.upload(),
                },
                'Upload next file'
            )
        ),
        createElement(
            'div',
            { style: actions },
            createElement(
                'button',
                {
                    type: 'button',
                    'aria-describedby': statusId,
                    disabled: attachment.files.length === 0,
                    onClick: () => controller.clear(),
                },
                'Clear pending files'
            ),
            createElement(
                'button',
                {
                    ref: cancel,
                    type: 'button',
                    'aria-describedby': statusId,
                    disabled: !attachment.busy,
                    onClick: () => controller.cancel(),
                },
                'Cancel upload'
            )
        )
    );
}

/** Cache detached snapshots: React requires stable identity between notifications. */
export function useFieldBinding(binding: FormFieldBinding): FormFieldSnapshot {
    const store = useMemo(() => {
        let snapshot = binding.getSnapshot();
        return {
            getSnapshot: () => snapshot,
            subscribe: (notify: () => void) =>
                binding.subscribe((next) => {
                    snapshot = next;
                    notify();
                }),
        };
    }, [binding]);
    return useSyncExternalStore(
        store.subscribe,
        store.getSnapshot,
        store.getSnapshot
    );
}
export type FieldRenderState = {
    snapshot: FormFieldSnapshot;
    binding: FormFieldBinding;
};
export type FieldProps = {
    binding: FormFieldBinding;
    render?(state: FieldRenderState): ReactNode;
};
const status = (snapshot: FormFieldSnapshot) =>
    createElement(
        'p',
        { role: 'status', 'aria-busy': snapshot.pending },
        snapshot.scalar?.error ??
            snapshot.error ??
            snapshot.validation.map((error) => error.errorMessage).join('\n')
    );
export type LastModifiedTimeFieldProps = FieldProps &
    LastModifiedTimeFieldOptions;
export type BindingLastModifiedTimeFieldProps = LastModifiedTimeFieldProps;
type BindingLastModifiedTimeComponentProps = LastModifiedTimeFieldProps & {
    [Key in Exclude<
        keyof ControlledLastModifiedTimeFieldProps,
        keyof LastModifiedTimeFieldProps
    >]?: never;
};
type LastModifiedTimeComponentProps =
    | BindingLastModifiedTimeComponentProps
    | ControlledLastModifiedTimeFieldProps;

/** Complete controlled display or the original readonly binding contract. */
export function LastModifiedTimeField(
    props: BindingLastModifiedTimeComponentProps
): ReactNode;
export function LastModifiedTimeField(
    props: ControlledLastModifiedTimeFieldProps
): ReactNode;
export function LastModifiedTimeField(
    props: LastModifiedTimeComponentProps
): ReactNode;
export function LastModifiedTimeField(
    props: LastModifiedTimeComponentProps
): ReactNode {
    return props.binding !== undefined
        ? createElement(BindingLastModifiedTimeField, props)
        : createElement(ControlledLastModifiedTimeField, props);
}

/** Valid supplied modification timestamps stay readonly without recomputation. */
export function BindingLastModifiedTimeField({
    binding,
    render,
    className,
    clearLabel,
}: LastModifiedTimeFieldProps): ReactNode {
    const snapshot = useFieldBinding(binding);
    if (render) return render({ snapshot, binding });
    if (snapshot.retired || snapshot.visibility.type !== 'visible') return null;
    const schema = snapshot.field?.schema;
    if (
        schema?.fieldType !== 'lastModifiedTime' ||
        schema.airtableField.config.type !== 'lastModifiedTime'
    )
        return createElement(
            'p',
            { role: 'status' },
            'This control supports Last Modified Time fields.'
        );
    return createElement(DateTimeControl, {
        ...dateTimeConfiguration(schema.miniExtConfig),
        className,
        clearLabel,
        title: snapshot.field?.title.trim()
            ? snapshot.field.title
            : schema.airtableField.name,
        input: lastModifiedTimeInput(
            snapshot.value,
            schema.airtableField.config
        ),
        disabled: true,
        pending: snapshot.pending,
        invalid: snapshot.error !== null || snapshot.validation.length > 0,
        feedback:
            snapshot.error ??
            snapshot.validation.map((error) => error.errorMessage).join('\n'),
        setInput: () => {},
        clear: () => {},
    });
}
export type CreatedTimeFieldProps = FieldProps & CreatedTimeFieldOptions;
export type BindingCreatedTimeFieldProps = CreatedTimeFieldProps;
type BindingCreatedTimeComponentProps = CreatedTimeFieldProps & {
    dateLanguage?: never;
    value?: never;
    dateConfig?: never;
    owner?: never;
    displayContext?: never;
    displayAsAttachments?: never;
    displayAsButton?: never;
};
type CreatedTimeComponentProps =
    | BindingCreatedTimeComponentProps
    | ControlledCreatedTimeFieldProps;

/** Controlled display or the explicitly retained raw-string binding adapter. */
export function CreatedTimeField(
    props: BindingCreatedTimeComponentProps
): ReactNode;
export function CreatedTimeField(
    props: ControlledCreatedTimeFieldProps
): ReactNode;
// The overloads retain JSX callback inference; the union also supports createElement.
export function CreatedTimeField(props: CreatedTimeComponentProps): ReactNode;
export function CreatedTimeField(props: CreatedTimeComponentProps): ReactNode {
    return props.binding !== undefined
        ? createElement(BindingCreatedTimeField, props)
        : createElement(ControlledCreatedTimeField, props);
}

/** The supplied creation timestamp stays readonly regardless of result metadata. */
export function BindingCreatedTimeField({
    binding,
    render,
    className,
    clearLabel,
}: CreatedTimeFieldProps): ReactNode {
    const snapshot = useFieldBinding(binding);
    if (render) return render({ snapshot, binding });
    if (snapshot.retired || snapshot.visibility.type !== 'visible') return null;
    const schema = snapshot.field?.schema;
    if (
        schema?.fieldType !== 'createdTime' ||
        schema.airtableField.config.type !== 'createdTime'
    )
        return createElement(
            'p',
            { role: 'status' },
            'This control supports Created Time fields.'
        );
    return createElement(DateTimeControl, {
        ...dateTimeConfiguration(schema.miniExtConfig),
        className,
        clearLabel,
        title: snapshot.field?.title.trim()
            ? snapshot.field.title
            : schema.airtableField.name,
        input: createdTimeInput(snapshot.value),
        disabled: true,
        pending: snapshot.pending,
        invalid: snapshot.error !== null || snapshot.validation.length > 0,
        feedback:
            snapshot.error ??
            snapshot.validation.map((error) => error.errorMessage).join('\n'),
        setInput: () => {},
        clear: () => {},
    });
}
export type LastModifiedByFieldProps = FieldProps & LastModifiedByFieldOptions;
export type BindingLastModifiedByFieldProps = LastModifiedByFieldProps;
type BoundLastModifiedByComponentProps = LastModifiedByFieldProps & {
    [Key in Exclude<
        keyof ControlledLastModifiedByFieldProps,
        keyof LastModifiedByFieldProps
    >]?: never;
};
/** Complete readonly native display or the unchanged name-only binding contract. */
export function LastModifiedByField<T extends CompleteCollaborator>(
    props: ControlledLastModifiedByFieldProps<T>
): ReactNode;
export function LastModifiedByField(
    props: BoundLastModifiedByComponentProps
): ReactNode;
export function LastModifiedByField<T extends CompleteCollaborator>(
    props:
        | BoundLastModifiedByComponentProps
        | ControlledLastModifiedByFieldProps<T>
): ReactNode;
export function LastModifiedByField<T extends CompleteCollaborator>(
    props:
        | BoundLastModifiedByComponentProps
        | ControlledLastModifiedByFieldProps<T>
): ReactNode {
    return props.mode === 'controlled'
        ? renderControlledLastModifiedByField(props)
        : createElement(BoundLastModifiedByField, props);
}
/** The supplied modifier name stays readonly regardless of forged editing state. */
function BoundLastModifiedByField({
    binding,
    render,
    className,
    clearLabel,
}: LastModifiedByFieldProps): ReactNode {
    const snapshot = useFieldBinding(binding);
    if (render) return render({ snapshot, binding });
    if (snapshot.retired || snapshot.visibility.type !== 'visible') return null;
    const schema = snapshot.field?.schema;
    if (
        schema?.fieldType !== 'lastModifiedBy' ||
        schema.airtableField.config.type !== 'lastModifiedBy'
    )
        return createElement(
            'p',
            { role: 'status' },
            'This control supports Last Modified By fields.'
        );
    return createElement(TextControl, {
        ...textConfiguration(schema.miniExtConfig),
        className,
        clearLabel,
        source: binding,
        title: snapshot.field?.title.trim()
            ? snapshot.field.title
            : schema.airtableField.name,
        value: lastModifiedByName(snapshot.value),
        disabled: true,
        pending: snapshot.pending,
        invalid: snapshot.error !== null || snapshot.validation.length > 0,
        feedback:
            snapshot.error ??
            snapshot.validation.map((error) => error.errorMessage).join('\n'),
        setValue: () => false,
    });
}
export type CreatedByFieldProps = FieldProps & CreatedByFieldOptions;
export type BindingCreatedByFieldProps = CreatedByFieldProps;
type BoundCreatedByComponentProps = CreatedByFieldProps & {
    [Key in Exclude<
        keyof ControlledCreatedByFieldProps,
        keyof CreatedByFieldProps
    >]?: never;
};
/** Complete readonly native display or the unchanged name-only binding contract. */
export function CreatedByField<T extends CompleteCollaborator>(
    props: ControlledCreatedByFieldProps<T>
): ReactNode;
export function CreatedByField(props: BoundCreatedByComponentProps): ReactNode;
export function CreatedByField<T extends CompleteCollaborator>(
    props: BoundCreatedByComponentProps | ControlledCreatedByFieldProps<T>
): ReactNode;
export function CreatedByField<T extends CompleteCollaborator>(
    props: BoundCreatedByComponentProps | ControlledCreatedByFieldProps<T>
): ReactNode {
    return props.mode === 'controlled'
        ? renderControlledCreatedByField(props)
        : createElement(BoundCreatedByField, props);
}
/** The supplied creator name stays readonly regardless of forged editing state. */
function BoundCreatedByField({
    binding,
    render,
    className,
    clearLabel,
}: CreatedByFieldProps): ReactNode {
    const snapshot = useFieldBinding(binding);
    if (render) return render({ snapshot, binding });
    if (snapshot.retired || snapshot.visibility.type !== 'visible') return null;
    const schema = snapshot.field?.schema;
    if (
        schema?.fieldType !== 'createdBy' ||
        schema.airtableField.config.type !== 'createdBy'
    )
        return createElement(
            'p',
            { role: 'status' },
            'This control supports Created By fields.'
        );
    return createElement(TextControl, {
        ...textConfiguration(schema.miniExtConfig),
        className,
        clearLabel,
        source: binding,
        title: snapshot.field?.title.trim()
            ? snapshot.field.title
            : schema.airtableField.name,
        value: createdByName(snapshot.value),
        disabled: true,
        pending: snapshot.pending,
        invalid: snapshot.error !== null || snapshot.validation.length > 0,
        feedback:
            snapshot.error ??
            snapshot.validation.map((error) => error.errorMessage).join('\n'),
        setValue: () => false,
    });
}
export type ExternalSyncSourceFieldProps = FieldProps &
    ExternalSyncSourceFieldOptions;
export type BindingExternalSyncSourceFieldProps = ExternalSyncSourceFieldProps;
type BoundExternalSyncSourceComponentProps = ExternalSyncSourceFieldProps & {
    [Key in Exclude<
        keyof ControlledExternalSyncSourceFieldProps,
        keyof ExternalSyncSourceFieldProps
    >]?: never;
};
type ExternalSyncSourceComponentProps =
    | BoundExternalSyncSourceComponentProps
    | ControlledExternalSyncSourceFieldProps;

/** Complete native-compatible display or the unchanged readonly binding contract. */
export function ExternalSyncSourceField(
    props: BoundExternalSyncSourceComponentProps
): ReactNode;
export function ExternalSyncSourceField(
    props: ControlledExternalSyncSourceFieldProps
): ReactNode;
export function ExternalSyncSourceField(
    props: ExternalSyncSourceComponentProps
): ReactNode;
export function ExternalSyncSourceField(
    props: ExternalSyncSourceComponentProps
): ReactNode {
    return props.mode === 'controlled'
        ? createElement(ControlledExternalSyncSourceField, props)
        : createElement(BoundExternalSyncSourceField, props);
}
/** The supplied source name stays readonly regardless of forged editing state. */
function BoundExternalSyncSourceField({
    binding,
    render,
    className,
    clearLabel,
}: BoundExternalSyncSourceComponentProps): ReactNode {
    const snapshot = useFieldBinding(binding);
    if (render) return render({ snapshot, binding });
    if (snapshot.retired || snapshot.visibility.type !== 'visible') return null;
    const schema = snapshot.field?.schema;
    if (
        schema?.fieldType !== 'externalSyncSource' ||
        schema.airtableField.config.type !== 'externalSyncSource'
    )
        return createElement(
            'p',
            { role: 'status' },
            'This control supports External Sync Source fields.'
        );
    return createElement(TextControl, {
        ...textConfiguration(schema.miniExtConfig),
        className,
        clearLabel,
        source: binding,
        title: snapshot.field?.title.trim()
            ? snapshot.field.title
            : schema.airtableField.name,
        value: typeof snapshot.value === 'string' ? snapshot.value : '',
        disabled: true,
        pending: snapshot.pending,
        invalid: snapshot.error !== null || snapshot.validation.length > 0,
        feedback:
            snapshot.error ??
            snapshot.validation.map((error) => error.errorMessage).join('\n'),
        setValue: () => false,
    });
}
export type FormulaFieldProps = FieldProps & FormulaFieldOptions;
/** Present the accepted computed answer without borrowing any binding actions. */
export function BindingFormulaField({
    binding,
    render,
    className,
}: FormulaFieldProps): ReactNode {
    const snapshot = useFieldBinding(binding);
    if (render) return render({ snapshot, binding });
    if (snapshot.retired || snapshot.visibility.type !== 'visible') return null;
    const schema = snapshot.field?.schema;
    if (
        schema?.fieldType !== 'formula' ||
        schema.airtableField.config.type !== 'formula'
    )
        return createElement(
            'p',
            { role: 'status' },
            'This control supports Formula fields.'
        );
    return createElement(FormulaControl, {
        field: schema.airtableField,
        title: snapshot.field?.title ?? '',
        value: snapshot.value,
        displayConfig: schema.miniExtConfig,
        pending: snapshot.pending,
        error: snapshot.error,
        validation: snapshot.validation,
        className,
    });
}
/** Additive rich-result API; published binding props retain their inert contract. */
export type FormulaFieldInputProps =
    | (FormulaFieldProps & { mode?: never })
    | ControlledFormulaFieldProps;
export function FormulaField(props: FormulaFieldInputProps): ReactNode {
    return props.mode === 'controlled'
        ? createElement(ControlledFormulaField, props)
        : createElement(BindingFormulaField, props);
}
export type LookupFieldProps = FieldProps & LookupFieldOptions;
export type LookupFieldInputProps =
    | (LookupFieldProps & { mode?: never })
    | ControlledLookupFieldProps;
/** Complete controlled results are additive; binding/slot results stay inert. */
export function LookupField(props: LookupFieldInputProps): ReactNode {
    return props.mode === 'controlled'
        ? createElement(ControlledLookupField, props)
        : createElement(BindingLookupField, props);
}
/** Present the accepted Lookup array without borrowing binding or linked actions. */
function BindingLookupField({
    binding,
    render,
    className,
}: LookupFieldProps): ReactNode {
    const snapshot = useFieldBinding(binding);
    if (render) return render({ snapshot, binding });
    if (snapshot.retired || snapshot.visibility.type !== 'visible') return null;
    const schema = snapshot.field?.schema;
    if (
        schema?.fieldType !== 'multipleLookupValues' ||
        schema.airtableField.config.type !== 'multipleLookupValues'
    )
        return createElement(
            'p',
            { role: 'status' },
            'This control supports Lookup fields.'
        );
    return createElement(LookupControl, {
        field: schema.airtableField,
        title: snapshot.field?.title ?? '',
        value: snapshot.value,
        displayConfig: schema.miniExtConfig,
        pending: snapshot.pending,
        error: snapshot.error,
        validation: snapshot.validation,
        className,
    });
}
/** Compatibility binding props retain the inert computed-answer contract. */
export type RollupFieldProps = FieldProps & RollupFieldOptions;
type BoundRollupComponentProps = RollupFieldProps & {
    mode?: never;
    isValid?: never;
    value?: never;
    language?: never;
    textSize?: never;
    layout?: never;
};
type RollupComponentProps =
    | BoundRollupComponentProps
    | ControlledRollupFieldProps;
export function RollupField(props: BoundRollupComponentProps): ReactNode;
export function RollupField(props: ControlledRollupFieldProps): ReactNode;
export function RollupField(props: RollupComponentProps): ReactNode;
export function RollupField(props: RollupComponentProps): ReactNode {
    return props.mode === 'controlled'
        ? createElement(ControlledRollupField, props)
        : createElement(BoundRollupField, props);
}
/** Present the accepted computed answer without borrowing any binding actions. */
function BoundRollupField({
    binding,
    render,
    className,
}: RollupFieldProps): ReactNode {
    const snapshot = useFieldBinding(binding);
    if (render) return render({ snapshot, binding });
    if (snapshot.retired || snapshot.visibility.type !== 'visible') return null;
    const schema = snapshot.field?.schema;
    if (
        schema?.fieldType !== 'rollup' ||
        schema.airtableField.config.type !== 'rollup'
    )
        return createElement(
            'p',
            { role: 'status' },
            'This control supports Rollup fields.'
        );
    return createElement(RollupControl, {
        field: schema.airtableField,
        title: snapshot.field?.title ?? '',
        value: snapshot.value,
        displayConfig: schema.miniExtConfig,
        pending: snapshot.pending,
        error: snapshot.error,
        validation: snapshot.validation,
        className,
    });
}
/** Existing binding contract; its native numeric and metadata semantics are unchanged. */
export type CountFieldProps = FieldProps & CountFieldOptions;
type CountFieldComponentProps =
    | (CountFieldProps & {
          value?: never;
          language?: never;
          textSize?: never;
          layout?: never;
      })
    | ControlledCountFieldProps;

/** Binding-owned control or controlled, already converted native presentation. */
export function CountField(props: CountFieldComponentProps): ReactNode {
    return props.binding !== undefined
        ? createElement(BindingCountField, props)
        : createElement(ControlledCountField, props);
}

/** Computed Count metadata and native values remain owned by the binding. */
function BindingCountField({
    binding,
    render,
    className,
}: CountFieldProps): ReactNode {
    const snapshot = useFieldBinding(binding);
    if (render) return render({ snapshot, binding });
    if (snapshot.retired || snapshot.visibility.type !== 'visible') return null;
    const schema = snapshot.field?.schema;
    if (
        schema?.fieldType !== 'count' ||
        schema.airtableField.config.type !== 'count'
    )
        return createElement(
            'p',
            { role: 'status' },
            'This control supports Count fields.'
        );
    return createElement(NumberControl, {
        ...numberConfiguration(schema.miniExtConfig),
        className,
        title: snapshot.field?.title.trim()
            ? snapshot.field.title
            : schema.airtableField.name,
        input: countInput(snapshot.value, schema.airtableField.config),
        disabled: true,
        pending: snapshot.pending,
        invalid: snapshot.error !== null || snapshot.validation.length > 0,
        feedback:
            snapshot.error ??
            snapshot.validation.map((error) => error.errorMessage).join('\n'),
        setInput: () => {},
    });
}
export type AutoNumberFieldProps = FieldProps & NumberFieldOptions;
/** Computed native numbers have no local input model or write action. */
export function BindingAutoNumberField({
    binding,
    render,
    className,
}: AutoNumberFieldProps): ReactNode {
    const snapshot = useFieldBinding(binding);
    if (render) return render({ snapshot, binding });
    if (snapshot.retired || snapshot.visibility.type !== 'visible') return null;
    const schema = snapshot.field?.schema;
    if (
        schema?.fieldType !== 'autoNumber' ||
        schema.airtableField.config.type !== 'autoNumber'
    )
        return status(snapshot);
    return createElement(NumberControl, {
        ...numberConfiguration(schema.miniExtConfig),
        className,
        title: snapshot.field?.title.trim()
            ? snapshot.field.title
            : schema.airtableField.name,
        input:
            typeof snapshot.value === 'number' &&
            Number.isFinite(snapshot.value)
                ? String(snapshot.value)
                : '',
        disabled: true,
        pending: snapshot.pending,
        invalid: snapshot.error !== null || snapshot.validation.length > 0,
        feedback:
            snapshot.error ??
            snapshot.validation.map((error) => error.errorMessage).join('\n'),
        setInput: () => {},
    });
}
/** Explicit binding mode; the historical props alias remains unchanged. */
export type AutoNumberBindingProps = AutoNumberFieldProps & {
    mode?: 'binding';
    value?: never;
    language?: never;
    textSize?: never;
    layout?: never;
};
type AutoNumberProps = AutoNumberControlledProps | AutoNumberBindingProps;

/** Complete controlled display or the original binding contract, selected explicitly. */
export function AutoNumberField(props: AutoNumberControlledProps): ReactNode;
export function AutoNumberField(props: AutoNumberBindingProps): ReactNode;
export function AutoNumberField(props: AutoNumberProps): ReactNode;
export function AutoNumberField(props: AutoNumberProps): ReactNode {
    return props.mode === 'controlled'
        ? createElement(ControlledAutoNumberField, props)
        : createElement(BindingAutoNumberField, props);
}
export type TextFieldProps = FieldProps & TextFieldOptions;
export function TextField({
    binding,
    render,
    className,
    clearLabel,
}: TextFieldProps): ReactNode {
    const snapshot = useFieldBinding(binding);
    if (render) return render({ snapshot, binding });
    if (snapshot.retired || snapshot.visibility.type !== 'visible') return null;
    const config = textConfiguration(snapshot.field?.schema.miniExtConfig);
    return createElement(TextControl, {
        ...config,
        className,
        clearLabel,
        source: binding,
        title: snapshot.field?.title.trim()
            ? snapshot.field.title
            : (snapshot.field?.schema.airtableField.name ?? ''),
        value: typeof snapshot.value === 'string' ? snapshot.value : '',
        disabled:
            config.configuredReadOnly || !snapshot.canEdit || snapshot.pending,
        pending: snapshot.pending,
        invalid:
            snapshot.scalar?.error != null ||
            snapshot.error !== null ||
            snapshot.validation.length > 0,
        feedback:
            snapshot.scalar?.error ??
            snapshot.error ??
            snapshot.validation.map((error) => error.errorMessage).join('\n'),
        setValue: (value) => binding.setValue(value).accepted,
    });
}
/** Plain multiline text borrows the owner setter and never submits on Enter. */
export type MultilineTextFieldProps = FieldProps & MultilineTextFieldOptions;
export function MultilineTextField({
    binding,
    render,
    className,
    clearLabel,
    autoSize,
}: MultilineTextFieldProps): ReactNode {
    const snapshot = useFieldBinding(binding);
    if (render) return render({ snapshot, binding });
    if (snapshot.retired || snapshot.visibility.type !== 'visible') return null;
    const title = snapshot.field?.title.trim()
        ? snapshot.field.title
        : (snapshot.field?.schema.airtableField.name ?? '');
    const config = multilineTextConfiguration(
        snapshot.field?.schema.miniExtConfig ?? null
    );
    const unavailable =
        snapshot.field?.schema.fieldType !== 'multilineText'
            ? 'This control supports plain multiline text fields.'
            : config.unavailable;
    if (unavailable)
        return multilineTextUnavailable(
            title,
            unavailable,
            className,
            config.showTitle
        );
    return createElement(MultilineTextControl, {
        ...config,
        className,
        clearLabel,
        autoSize,
        source: binding,
        title,
        value: typeof snapshot.value === 'string' ? snapshot.value : '',
        disabled:
            config.configuredReadOnly || !snapshot.canEdit || snapshot.pending,
        pending: snapshot.pending,
        invalid: snapshot.error !== null || snapshot.validation.length > 0,
        feedback:
            snapshot.error ??
            snapshot.validation.map((error) => error.errorMessage).join('\n'),
        setValue: (value) => binding.setValue(value).accepted,
    });
}
/** Binding callers retain their literal text contract. Controlled callers use
 * the complete editor with explicit host-owned value and edit authority. */
export type PhoneNumberFieldProps = TextFieldProps;
export type ControlledPhoneNumberFieldProps = CompletePhoneNumberFieldProps & {
    binding?: never;
    render?: never;
};
type PhoneNumberComponentProps =
    | (TextFieldProps & {
          value?: never;
          onValueChange?: never;
          commit?: never;
          owner?: never;
      })
    | ControlledPhoneNumberFieldProps;
export function PhoneNumberField(props: PhoneNumberComponentProps): ReactNode {
    return props.binding !== undefined
        ? createElement(TextField, props)
        : createElement(CompletePhoneNumberField, props);
}
/** Existing binding callers continue to edit literal text. */
export type UrlFieldProps = TextFieldProps;
type BoundUrlComponentProps = UrlFieldProps & { mode?: never };
type UrlComponentProps =
    | BoundUrlComponentProps
    | ControlledUrlFieldProps
    | ReadOnlyUrlFieldProps;

export function UrlField(props: BoundUrlComponentProps): ReactNode;
export function UrlField(props: ControlledUrlFieldProps): ReactNode;
export function UrlField(props: ReadOnlyUrlFieldProps): ReactNode;
export function UrlField(props: UrlComponentProps): ReactNode;
export function UrlField(props: UrlComponentProps): ReactNode {
    return createElement(
        ConfiguredUrlField,
        props.mode == null
            ? { mode: 'binding', content: createElement(TextField, props) }
            : props
    );
}
/** Binding callers retain their literal text contract. Controlled callers use
 * the complete email input; page/server owners still validate and save. */
export type EmailFieldProps = TextFieldProps;
type LegacyEmailComponentProps = EmailFieldProps & {
    mode?: never;
    value?: never;
    onChange?: never;
};
type ControlledEmailComponentProps = ControlledEmailFieldProps & {
    binding?: never;
    render?: never;
};
type EmailComponentProps =
    | LegacyEmailComponentProps
    | ControlledEmailComponentProps;
export function EmailField(props: LegacyEmailComponentProps): ReactNode;
export function EmailField(props: ControlledEmailComponentProps): ReactNode;
export function EmailField(props: EmailComponentProps): ReactNode;
export function EmailField(props: EmailComponentProps): ReactNode {
    return props.mode === 'controlled'
        ? createElement(ControlledEmailField, props)
        : createElement(TextField, props);
}
/** The controlled Number facade uses the existing localized numeric engine.
 * Binding callers retain their raw scalar grammar and native units. */
export type ControlledNumberFieldProps = {
    mode: 'controlled';
    field: Extract<
        CompleteLocalizedNumericRendererProps,
        { physicalKind: 'number' }
    >;
    options?: CompleteLocalizedNumericFieldOptions;
    binding?: never;
    render?: never;
};
type BoundNumberComponentProps = NumberFieldProps &
    DurationFieldOptions &
    CurrencyFieldOptions & {
        mode?: never;
        field?: never;
        options?: never;
    };
type NumberComponentProps =
    | BoundNumberComponentProps
    | ControlledNumberFieldProps;
export function NumberField(props: BoundNumberComponentProps): ReactNode;
export function NumberField(props: ControlledNumberFieldProps): ReactNode;
export function NumberField(props: NumberComponentProps): ReactNode;
export function NumberField(props: NumberComponentProps): ReactNode {
    if (props.mode === 'controlled')
        return props.field.physicalKind === 'number'
            ? createElement(CompleteLocalizedNumericField, props)
            : null;
    return createElement(BoundNumberField, props);
}
/** Numeric input uses native units, including fractional percent values. */
export type NumberFieldProps = FieldProps & NumberFieldOptions;
export type RatingFieldProps = NumberFieldProps &
    RatingFieldOptions & { mode?: never };
type RatingComponentProps = RatingFieldProps | ControlledRatingFieldProps;
/** Native numeric rating drafts stay with the accepted scalar owner. */
export function RatingField(props: RatingFieldProps): ReactNode;
export function RatingField(props: ControlledRatingFieldProps): ReactNode;
export function RatingField(props: RatingComponentProps): ReactNode;
export function RatingField(props: RatingComponentProps): ReactNode {
    if (props.mode === 'controlled')
        return createElement(ControlledRatingField, props);
    return props.iconInput
        ? createElement(BoundIconRatingField, props)
        : createElement(NumberField, props);
}
function BoundIconRatingField({
    binding,
    render,
    className,
    iconInput,
}: RatingFieldProps): ReactNode {
    const snapshot = useFieldBinding(binding);
    if (render) return render({ snapshot, binding });
    if (
        snapshot.retired ||
        snapshot.visibility.type !== 'visible' ||
        snapshot.field?.schema.fieldType !== 'rating' ||
        snapshot.scalar?.kind !== 'number' ||
        snapshot.scalar.retired
    )
        return null;
    const config = numberConfiguration(snapshot.field.schema.miniExtConfig);
    if (config.password)
        return createElement(NumberField, { binding, render, className });
    const title = snapshot.field.title.trim()
        ? snapshot.field.title
        : snapshot.field.schema.airtableField.name;
    return renderOwnedRatingInput({
        ...iconInput,
        className: className ?? iconInput?.className,
        title,
        showTitle: config.showTitle,
        value: typeof snapshot.value === 'number' ? snapshot.value : null,
        max: snapshot.field.schema.airtableField.config.options.max,
        disabled:
            config.configuredReadOnly ||
            !snapshot.canEdit ||
            !snapshot.scalar.canEdit ||
            snapshot.pending,
        inputProps: {
            ...iconInput?.inputProps,
            'aria-label': config.showTitle
                ? iconInput?.inputProps?.['aria-label']
                : title,
            'aria-invalid':
                !snapshot.scalar.valid ||
                snapshot.error !== null ||
                snapshot.validation.length > 0,
            'aria-busy': snapshot.pending,
            'aria-required': config.required || undefined,
        },
        feedback:
            snapshot.scalar.error ??
            snapshot.error ??
            snapshot.validation.map((error) => error.errorMessage).join('\n'),
        onChange: (value) =>
            binding.scalar?.setInput(value === null ? '' : String(value)),
    });
}
export type PercentFieldProps = NumberFieldProps;
/** Explicit physical-percent display units; the binding API remains raw fractions. */
export type ControlledPercentFieldProps = {
    mode: 'controlled';
    field: Extract<
        CompleteLocalizedNumericRendererProps,
        { physicalKind: 'percent' }
    >;
    options?: CompleteLocalizedNumericFieldOptions;
    binding?: never;
    render?: never;
};
type BoundPercentComponentProps = PercentFieldProps & {
    mode?: never;
    field?: never;
    options?: never;
};
type PercentComponentProps =
    | BoundPercentComponentProps
    | ControlledPercentFieldProps;
export type CurrencyFieldProps = FieldProps & CurrencyFieldOptions;
/** Compatible legacy binding props; controlled callers use ControlledDurationFieldProps. */
export type DurationFieldProps = FieldProps & DurationFieldOptions;
export type BindingDurationFieldProps = DurationFieldProps & {
    value?: never;
    onChange?: never;
    owner?: never;
};
export type ControlledDurationFieldProps = CompleteDurationFieldProps & {
    binding?: never;
    render?: never;
};
export type DurationFieldComponentProps =
    | BindingDurationFieldProps
    | ControlledDurationFieldProps;
function BoundNumberField({
    binding,
    render,
    className,
    clearLabel,
}: NumberFieldProps & DurationFieldOptions & CurrencyFieldOptions): ReactNode {
    const subscribed = useFieldBinding(binding);
    // Accepted duration metadata can change without a native write.
    const snapshot =
        subscribed.scalar?.kind === 'duration'
            ? binding.getSnapshot()
            : subscribed;
    if (render) return render({ snapshot, binding });
    if (
        snapshot.retired ||
        snapshot.visibility.type !== 'visible' ||
        !snapshot.scalar ||
        snapshot.scalar.kind === 'checkbox'
    )
        return null;
    if (
        snapshot.field?.schema.fieldType === 'number' ||
        snapshot.field?.schema.fieldType === 'percent' ||
        snapshot.field?.schema.fieldType === 'rating'
    ) {
        if (snapshot.scalar.retired || snapshot.scalar.kind !== 'number')
            return null;
        const config = numberConfiguration(snapshot.field.schema.miniExtConfig);
        return createElement(NumberControl, {
            ...config,
            className,
            title: snapshot.field.title.trim()
                ? snapshot.field.title
                : snapshot.field.schema.airtableField.name,
            input: snapshot.scalar.input,
            disabled:
                config.configuredReadOnly ||
                !snapshot.canEdit ||
                !snapshot.scalar.canEdit ||
                snapshot.pending,
            pending: snapshot.pending,
            invalid:
                !snapshot.scalar.valid ||
                snapshot.error !== null ||
                snapshot.validation.length > 0,
            feedback:
                snapshot.scalar.error ??
                snapshot.error ??
                snapshot.validation
                    .map((error) => error.errorMessage)
                    .join('\n'),
            setInput: (input) => binding.scalar?.setInput(input),
        });
    }
    if (snapshot.field?.schema.fieldType === 'currency') {
        if (snapshot.scalar.kind !== 'number' || snapshot.scalar.retired)
            return null;
        const config = currencyConfiguration(
            snapshot.field.schema.miniExtConfig
        );
        const metadata = snapshot.field.schema.airtableField.config;
        return createElement(CurrencyControl, {
            ...config,
            className,
            clearLabel,
            title: snapshot.field.title.trim()
                ? snapshot.field.title
                : snapshot.field.schema.airtableField.name,
            symbol: metadata.type === 'currency' ? metadata.options.symbol : '',
            input: snapshot.scalar.input,
            disabled:
                config.configuredReadOnly ||
                !snapshot.canEdit ||
                !snapshot.scalar.canEdit ||
                snapshot.pending,
            pending: snapshot.pending,
            invalid:
                !snapshot.scalar.valid ||
                snapshot.error !== null ||
                snapshot.validation.length > 0,
            feedback:
                snapshot.scalar.error ??
                snapshot.error ??
                snapshot.validation
                    .map((error) => error.errorMessage)
                    .join('\n'),
            setInput: (input) => binding.scalar?.setInput(input),
            clear: () => binding.scalar?.setInput(''),
        });
    }
    if (snapshot.field?.schema.fieldType === 'duration') {
        if (snapshot.scalar.kind !== 'duration' || snapshot.scalar.retired)
            return null;
        const config = durationConfiguration(
            snapshot.field.schema.miniExtConfig,
            undefined,
            snapshot.scalar.durationFormat
        );
        return createElement(DurationControl, {
            ...config,
            className,
            clearLabel,
            title: snapshot.field.title.trim()
                ? snapshot.field.title
                : snapshot.field.schema.airtableField.name,
            input: snapshot.scalar.input,
            disabled:
                config.configuredReadOnly ||
                !snapshot.canEdit ||
                !snapshot.scalar.canEdit ||
                snapshot.scalar.durationFormat === null ||
                typeof binding.scalar?.setFocused !== 'function' ||
                snapshot.pending,
            pending: snapshot.pending,
            invalid:
                !snapshot.scalar.valid ||
                snapshot.error !== null ||
                snapshot.validation.length > 0,
            feedback:
                snapshot.scalar.error ??
                snapshot.error ??
                snapshot.validation
                    .map((error) => error.errorMessage)
                    .join('\n'),
            setInput: (input) => binding.scalar?.setInput(input),
            setFocused: (focused) => binding.scalar?.setFocused?.(focused),
            clear: () => binding.scalar?.setInput(''),
        });
    }
    return createElement(
        'div',
        null,
        createElement(
            'label',
            null,
            snapshot.field?.title,
            createElement('input', {
                type: 'text',
                inputMode:
                    snapshot.scalar.kind === 'duration' ? 'text' : 'decimal',
                placeholder:
                    snapshot.scalar.kind === 'duration'
                        ? ((snapshot.field?.schema.miniExtConfig &&
                          'placeholderText' in
                              snapshot.field.schema.miniExtConfig
                              ? snapshot.field.schema.miniExtConfig
                                    .placeholderText
                              : undefined) ??
                          snapshot.scalar.durationFormat ??
                          undefined)
                        : undefined,
                value: snapshot.scalar.input,
                disabled: !snapshot.canEdit,
                'aria-invalid': !snapshot.scalar.valid,
                onFocus: () => binding.scalar?.setFocused?.(true),
                onBlur: () => binding.scalar?.setFocused?.(false),
                onChange: (event: ChangeEvent<HTMLInputElement>) =>
                    binding.scalar?.setInput(event.currentTarget.value),
            })
        ),
        status(snapshot)
    );
}
/** Controlled display units or the compatible raw-fraction binding contract. */
export function PercentField(props: BoundPercentComponentProps): ReactNode;
export function PercentField(props: ControlledPercentFieldProps): ReactNode;
export function PercentField(props: PercentComponentProps): ReactNode;
export function PercentField(props: PercentComponentProps): ReactNode {
    if (props.mode === 'controlled')
        return props.field.physicalKind === 'percent'
            ? createElement(CompleteLocalizedNumericField, props)
            : null;
    return createElement(NumberField, props);
}
type BoundCurrencyComponentProps = CurrencyFieldProps & {
    physicalKind?: never;
};
type CurrencyComponentProps =
    | BoundCurrencyComponentProps
    | ControlledCurrencyFieldProps;
/** Explicit controlled localization or the compatible raw binding contract. */
export function CurrencyField(props: BoundCurrencyComponentProps): ReactNode;
export function CurrencyField(props: ControlledCurrencyFieldProps): ReactNode;
export function CurrencyField(props: CurrencyComponentProps): ReactNode;
export function CurrencyField(props: CurrencyComponentProps): ReactNode {
    return props.physicalKind === 'currency'
        ? createElement(ControlledCurrencyField, props)
        : createElement(NumberField, props);
}
/** Complete controlled clock or compatible binding; the caller retains canonical writes and Save. */
export function DurationField(props: BindingDurationFieldProps): ReactNode;
export function DurationField(props: ControlledDurationFieldProps): ReactNode;
export function DurationField(props: DurationFieldComponentProps): ReactNode;
export function DurationField(props: DurationFieldComponentProps): ReactNode {
    return props.binding !== undefined
        ? createElement(NumberField, props)
        : createElement(CompleteDurationField, props);
}
export type BoundCheckboxFieldProps = FieldProps &
    CheckboxFieldOptions & {
        value?: never;
        onChange?: never;
        calendly?: never;
    };
export type CheckboxFieldProps =
    | BoundCheckboxFieldProps
    | ControlledCheckboxFieldProps;
/** Complete controlled field or compatible borrowed binding; neither saves implicitly. */
export function CheckboxField(props: CheckboxFieldProps): ReactNode {
    return props.binding !== undefined
        ? createElement(BoundCheckboxField, props)
        : createElement(ControlledCheckboxField, props);
}
function BoundCheckboxField({
    binding,
    render,
    className,
}: BoundCheckboxFieldProps): ReactNode {
    const snapshot = useFieldBinding(binding);
    if (render) return render({ snapshot, binding });
    if (
        snapshot.retired ||
        snapshot.visibility.type !== 'visible' ||
        snapshot.scalar?.kind !== 'checkbox' ||
        snapshot.scalar.retired ||
        snapshot.field?.schema.fieldType !== 'checkbox'
    )
        return null;
    const config = checkboxConfiguration(snapshot.field.schema.miniExtConfig);
    return createElement(CheckboxControl, {
        ...config,
        className,
        title: snapshot.field.title.trim()
            ? snapshot.field.title
            : snapshot.field.schema.airtableField.name,
        checked: snapshot.scalar.checked,
        disabled:
            config.disabled ||
            !snapshot.canEdit ||
            !snapshot.scalar.canEdit ||
            snapshot.pending,
        pending: snapshot.pending,
        invalid:
            !snapshot.scalar.valid ||
            snapshot.error !== null ||
            snapshot.validation.length > 0,
        feedback:
            snapshot.scalar.error ??
            snapshot.error ??
            snapshot.validation.map((error) => error.errorMessage).join('\n'),
        setChecked: (checked) => binding.scalar?.setChecked(checked) ?? false,
    });
}

export type MultipleSelectFieldProps = FieldProps & MultipleSelectFieldOptions;
/** Borrow a Form binding; the existing owner retains every selection policy. */
export function MultipleSelectField({
    binding,
    render,
    ...options
}: MultipleSelectFieldProps): ReactNode {
    const snapshot = useFieldBinding(binding);
    if (render) return render({ snapshot, binding });
    if (snapshot.retired || snapshot.visibility.type !== 'visible') return null;
    const schema = snapshot.field?.schema;
    if (
        schema?.fieldType !== 'multipleSelects' ||
        (snapshot.value != null &&
            (!Array.isArray(snapshot.value) ||
                !snapshot.value.every((value) => typeof value === 'string')))
    )
        return createElement(
            'p',
            { role: 'status' },
            'This control supports Multiple Select fields.'
        );
    const selection = binding.selection;
    const choice = binding.choiceCreation;
    const control = renderMultipleSelectsField(
        {
            physicalKind: 'multipleSelects',
            presentation: {
                type: 'physical',
                config: schema.airtableField.config,
            },
            fieldId: schema.airtableField.id,
            title: snapshot.field!.title,
            field: schema.airtableField,
            displayConfig: schema.miniExtConfig ?? null,
            writeConfig: schema.miniExtConfig ?? null,
            value: snapshot.value as readonly string[] | null | undefined,
            context: 'form',
            computed: schema.airtableField.isComputed === true,
            dirty: snapshot.dirty,
            pending: snapshot.pending,
            error: snapshot.error,
            validation: snapshot.validation,
            selectAvailability: snapshot.selectAvailability ?? undefined,
            capability: snapshot.readOnly
                ? { type: 'readonly' }
                : {
                      type: 'editable',
                      setValue: binding.setValue,
                      selection:
                          selection && snapshot.selection
                              ? {
                                    choose: selection.choose,
                                    toggle: selection.toggle,
                                    clear: selection.clear,
                                    setSearchInput: selection.setSearchInput,
                                    reload: selection.reload,
                                    loadMore: selection.loadMore,
                                    cancel: selection.cancel,
                                    state: {
                                        ...snapshot.selection,
                                        disabled:
                                            snapshot.selection.disabled ||
                                            !snapshot.canEdit,
                                    },
                                }
                              : undefined,
                      choice:
                          choice && snapshot.choiceCreation
                              ? {
                                    state: snapshot.choiceCreation,
                                    create: choice.create,
                                    cancel: choice.cancel,
                                }
                              : undefined,
                  },
        },
        options
    );
    return createElement(
        FieldRendererSource.Provider,
        { value: binding },
        control
    );
}

export type BindingSingleSelectFieldProps = FieldProps &
    Omit<SingleSelectFieldOptions, 'source'>;

function singleSelectBinding(
    binding: FormFieldBinding,
    snapshot: FormFieldSnapshot,
    options: Omit<SingleSelectFieldOptions, 'source'> = {}
): ReactNode {
    if (snapshot.retired || snapshot.visibility.type !== 'visible') return null;
    const schema = snapshot.field?.schema;
    if (
        schema?.fieldType !== 'singleSelect' ||
        schema.airtableField.config.type !== 'singleSelect'
    )
        return createElement(
            'p',
            { role: 'status' },
            'This control supports Single Select fields.'
        );
    const config = singleSelectConfiguration(schema.miniExtConfig);
    const model = binding.selection;
    const state = snapshot.selection;
    const selection =
        model && state?.multiple === false
            ? {
                  state,
                  choose: model.choose,
                  toggle: model.toggle,
                  clear: model.clear,
                  setSearchInput: model.setSearchInput,
                  reload: model.reload,
                  loadMore: model.loadMore,
                  cancel: model.cancel,
              }
            : undefined;
    const creator = binding.choiceCreation;
    const computed =
        snapshot.field?.isComputed === true ||
        schema.airtableField.isComputed === true;
    return createElement(SingleSelectControl, {
        ...config,
        ...options,
        source: binding,
        title: snapshot.field?.title.trim()
            ? snapshot.field.title
            : schema.airtableField.name,
        value: typeof snapshot.value === 'string' ? snapshot.value : '',
        displayOptions: config.password
            ? []
            : singleSelectDisplayOptions(
                  schema.airtableField,
                  schema.miniExtConfig
              ),
        selection,
        choice:
            selection &&
            creator &&
            snapshot.choiceCreation &&
            !computed &&
            !snapshot.readOnly &&
            !config.configuredReadOnly &&
            !config.password
                ? {
                      state: snapshot.choiceCreation,
                      create: creator.create,
                      cancel: creator.cancel,
                  }
                : undefined,
        availability: snapshot.selectAvailability,
        disabled:
            config.password ||
            config.configuredReadOnly ||
            computed ||
            !snapshot.canEdit ||
            snapshot.pending ||
            !selection ||
            selection.state.disabled ||
            selection.state.readOnly,
        pending: snapshot.pending,
        invalid: snapshot.error !== null || snapshot.validation.length > 0,
        feedback:
            selection?.state.error ??
            snapshot.error ??
            snapshot.validation.map((error) => error.errorMessage).join('\n'),
    });
}

/** Borrows the accepted binding; local choice text is scoped to its identity. */
export function BindingSingleSelectField({
    binding,
    render,
    ...options
}: BindingSingleSelectFieldProps): ReactNode {
    const snapshot = useFieldBinding(binding);
    if (render) return render({ snapshot, binding });
    return singleSelectBinding(binding, snapshot, options);
}

/** Additive controlled API; existing bindings keep their original semantics. */
// Preserve the published binding props contract, including indexed access to
// `binding`; controlled callers use the separately named controlled props.
export type SingleSelectFieldProps = BindingSingleSelectFieldProps;
export type SingleSelectFieldInputProps =
    | SingleSelectFieldProps
    | ControlledSingleSelectFieldProps;
export function SingleSelectField(
    props: SingleSelectFieldInputProps
): ReactNode {
    return 'binding' in props
        ? createElement(BindingSingleSelectField, props)
        : createElement(ControlledSingleSelectField, props);
}
export const BindingMultipleSelectsField = MultipleSelectField;
export type MultipleSelectsFieldProps =
    | MultipleSelectFieldProps
    | ControlledMultipleSelectsFieldProps;
export function MultipleSelectsField(
    props: MultipleSelectsFieldProps
): ReactNode {
    return 'binding' in props
        ? createElement(MultipleSelectField, props)
        : createElement(ControlledMultipleSelectsField, props);
}

export function SelectField({ binding, render }: FieldProps): ReactNode {
    const snapshot = useFieldBinding(binding);
    // Renderer-local text is not native data; replacement owners get a fresh input.
    const [intent, setIntent] = useState({ binding, name: '' });
    const name = intent.binding === binding ? intent.name : '';
    if (render) return render({ snapshot, binding });
    if (snapshot.field?.schema.fieldType === 'singleSelect')
        return singleSelectBinding(binding, snapshot);
    if (
        snapshot.retired ||
        snapshot.visibility.type !== 'visible' ||
        !snapshot.selection
    )
        return null;
    const state = snapshot.selection;
    const options = new Map(
        [...state.selectedOptions, ...state.options].map((option) => [
            option.value,
            option,
        ])
    );
    return createElement(
        'div',
        null,
        createElement(
            'label',
            null,
            snapshot.field?.title,
            createElement(
                'select',
                {
                    multiple: state.multiple,
                    value: state.multiple
                        ? [...state.value]
                        : (state.value[0] ?? ''),
                    disabled: !snapshot.canEdit,
                    onChange: (event: ChangeEvent<HTMLSelectElement>) =>
                        binding.selection?.choose(
                            Array.from(
                                event.currentTarget.selectedOptions,
                                (option) => option.value
                            ).filter((value) => value !== '')
                        ),
                },
                !state.multiple
                    ? createElement('option', { value: '' }, 'None')
                    : null,
                [...options.values()].map((option) =>
                    createElement(
                        'option',
                        {
                            key: option.value,
                            value: option.value,
                            disabled: option.disabled,
                        },
                        option.label
                    )
                )
            )
        ),
        snapshot.choiceCreation != null
            ? createElement(
                  'div',
                  null,
                  createElement(
                      'label',
                      null,
                      'New choice name',
                      createElement('input', {
                          value: name,
                          disabled: !snapshot.choiceCreation.canCreate,
                          onChange: (event: ChangeEvent<HTMLInputElement>) =>
                              setIntent({
                                  binding,
                                  name: event.currentTarget.value,
                              }),
                      })
                  ),
                  createElement(
                      'button',
                      {
                          type: 'button',
                          disabled:
                              !snapshot.choiceCreation.canCreate ||
                              name.trim() === '',
                          onClick: () => {
                              const captured = name;
                              void binding.choiceCreation
                                  ?.create(captured)
                                  .then((accepted) => {
                                      if (accepted)
                                          setIntent((now) =>
                                              now.binding === binding &&
                                              now.name === captured
                                                  ? { binding, name: '' }
                                                  : now
                                          );
                                  });
                          },
                      },
                      'Create choice'
                  ),
                  createElement(
                      'button',
                      {
                          type: 'button',
                          disabled: !snapshot.choiceCreation.busy,
                          onClick: () => binding.choiceCreation?.cancel(),
                      },
                      'Cancel choice creation'
                  ),
                  createElement(
                      'p',
                      {
                          role: 'status',
                          'aria-busy': snapshot.choiceCreation.busy,
                      },
                      snapshot.choiceCreation.error ??
                          (snapshot.choiceCreation.phase === 'created-selected'
                              ? 'Choice created and selected in the draft. Save to update the record.'
                              : snapshot.choiceCreation.phase ===
                                  'created-not-selected'
                                ? 'Choice created but not currently selectable. The record has not been saved.'
                                : snapshot.choiceCreation.busy
                                  ? 'Creating choice…'
                                  : '')
                  )
              )
            : null,
        status(snapshot)
    );
}
export function LinkedField({ binding, render }: FieldProps): ReactNode {
    const snapshot = useFieldBinding(binding);
    if (render) return render({ snapshot, binding });
    if (
        snapshot.retired ||
        snapshot.visibility.type !== 'visible' ||
        !snapshot.selection
    )
        return null;
    const state = snapshot.selection;
    const options = new Map(
        [...state.selectedOptions, ...state.options].map((option) => [
            option.value,
            option,
        ])
    );
    return createElement(
        'fieldset',
        { disabled: !snapshot.canEdit },
        createElement('legend', null, snapshot.field?.title),
        createElement(
            'label',
            null,
            'Search linked records',
            createElement('input', {
                value: state.searchTerm,
                onChange: (event: ChangeEvent<HTMLInputElement>) => {
                    if (binding.getSnapshot().canEdit)
                        binding.selection?.setSearchInput(
                            event.currentTarget.value
                        );
                },
            })
        ),
        createElement(
            'button',
            {
                type: 'button',
                disabled: state.loading,
                onClick: () => {
                    if (binding.getSnapshot().canEdit)
                        void binding.selection?.reload();
                },
            },
            'Search'
        ),
        [...options.values()].map((option) =>
            createElement(
                'label',
                { key: option.value },
                createElement('input', {
                    type: 'checkbox',
                    checked: state.value.includes(option.value),
                    disabled: option.disabled,
                    onChange: () => binding.selection?.toggle(option.value),
                }),
                option.label
            )
        ),
        createElement(
            'button',
            {
                type: 'button',
                disabled: state.loading || state.offset === null,
                onClick: () => {
                    if (binding.getSnapshot().canEdit)
                        void binding.selection?.loadMore();
                },
            },
            'More'
        ),
        status(snapshot)
    );
}

/** Optional subscription bridge. Mount/StrictMode/remount never reads. */
export function usePortalListOwner(
    owner: import('../portals/listOwner.js').PortalListOwner
): import('../portals/listOwner.js').PortalListSnapshot {
    const store = useMemo(() => {
        let snapshot = owner.getSnapshot();
        return {
            getSnapshot: () => {
                // Observe session/configuration retirement on same-owner rerenders.
                // Cache by revision so useSyncExternalStore retains stable identity.
                const next = owner.getSnapshot();
                if (next.revision !== snapshot.revision) snapshot = next;
                return snapshot;
            },
            subscribe: (notify: () => void) =>
                owner.subscribe((next) => {
                    snapshot = next;
                    notify();
                }),
        };
    }, [owner]);
    return useSyncExternalStore(
        store.subscribe,
        store.getSnapshot,
        store.getSnapshot
    );
}
export type PortalListProps = {
    owner: import('../portals/listOwner.js').PortalListOwner;
    readOptions: import('../portals/types.js').PortalReadOptions;
    render?(state: {
        snapshot: import('../portals/listOwner.js').PortalListSnapshot;
        owner: import('../portals/listOwner.js').PortalListOwner;
    }): ReactNode;
};
/** Safe default list shell: app renderers own privacy-aware cell presentation, not state. */
export function PortalList({
    owner,
    readOptions,
    render,
}: PortalListProps): ReactNode {
    const snapshot = usePortalListOwner(owner);
    if (render) return render({ snapshot, owner });
    if (snapshot.phase === 'retired') return null;
    return createElement(
        'section',
        { 'aria-label': 'Portal records' },
        createElement(
            'p',
            { role: 'status', 'aria-busy': snapshot.pending },
            snapshot.error ??
                (snapshot.phase === 'empty'
                    ? 'No records returned.'
                    : snapshot.phase === 'cleanup'
                      ? 'The server proposed criteria cleanup. Inspect replacements before acceptance.'
                      : snapshot.pending
                        ? 'Loading records…'
                        : '')
        ),
        createElement(
            'button',
            {
                type: 'button',
                disabled: snapshot.pending || snapshot.phase === 'cleanup',
                onClick: () => {
                    void owner.readFirst(snapshot.revision, readOptions);
                },
            },
            'Load records'
        ),
        createElement(
            'button',
            {
                type: 'button',
                disabled: snapshot.pending || !snapshot.hasNext,
                onClick: () => {
                    void owner.readNext(snapshot.revision, readOptions);
                },
            },
            'Next page'
        ),
        createElement(
            'button',
            {
                type: 'button',
                disabled: !snapshot.pending,
                onClick: () => owner.cancel(snapshot.revision),
            },
            'Cancel read'
        ),
        createElement(
            'ol',
            null,
            ...(snapshot.page?.recordIds ?? []).map((id, index) =>
                createElement('li', { key: id }, `Record ${index + 1}`)
            )
        )
    );
}

/** Calendar-only date or explicit-offset dateTime; no browser local-time conversion. */
export type DateFieldProps = FieldProps & DateFieldOptions;
export type DateTimeFieldProps = FieldProps & DateTimeFieldOptions;
export function DateField({
    binding,
    render,
    className,
    clearLabel,
}: DateFieldProps): ReactNode {
    useFieldBinding(binding);
    // Date context can change independently of a native write; observe it on rerender.
    const snapshot = binding.getSnapshot();
    if (render) return render({ snapshot, binding });
    if (
        snapshot.retired ||
        snapshot.visibility.type !== 'visible' ||
        snapshot.date == null
    )
        return null;
    if (snapshot.date.kind === 'date') {
        if (snapshot.date.retired) return null;
        const config = dateConfiguration(snapshot.field?.schema.miniExtConfig);
        return createElement(DateControl, {
            ...config,
            className,
            clearLabel,
            title: snapshot.field?.title.trim()
                ? snapshot.field.title
                : (snapshot.field?.schema.airtableField.name ?? ''),
            input: snapshot.date.input,
            disabled:
                config.configuredReadOnly ||
                !snapshot.canEdit ||
                !snapshot.date.canEdit ||
                snapshot.pending,
            pending: snapshot.pending,
            invalid:
                !snapshot.date.valid ||
                snapshot.error !== null ||
                snapshot.validation.length > 0,
            feedback:
                snapshot.date.error ??
                snapshot.error ??
                snapshot.validation
                    .map((error) => error.errorMessage)
                    .join('\n'),
            setInput: (value) => binding.date?.setInput(value),
            clear: () => binding.date?.clear(),
        });
    }
    if (snapshot.date.retired)
        return createElement(
            'p',
            { role: 'status' },
            'Load a fresh Form before editing this date.'
        );
    const config = dateTimeConfiguration(snapshot.field?.schema.miniExtConfig);
    return createElement(DateTimeControl, {
        ...config,
        className,
        clearLabel,
        title: snapshot.field?.title.trim()
            ? snapshot.field.title
            : (snapshot.field?.schema.airtableField.name ?? ''),
        input: snapshot.date.input,
        disabled:
            config.configuredReadOnly ||
            !snapshot.canEdit ||
            !snapshot.date.canEdit ||
            snapshot.pending,
        pending: snapshot.pending,
        invalid:
            !snapshot.date.valid ||
            snapshot.error !== null ||
            snapshot.validation.length > 0,
        feedback:
            snapshot.date.error ??
            snapshot.error ??
            snapshot.validation.map((error) => error.errorMessage).join('\n'),
        setInput: (value) => binding.date?.setInput(value),
        clear: () => binding.date?.clear(),
    });
}
/** Explicit legacy binding API; complete date/time pickers use /react/date. */
export const BindingDateTimeField = DateField;
export type BindingDateTimeFieldProps = DateTimeFieldProps;
/** Legacy binding name retained unchanged. Controlled DateTimeField uses /react/date. */
export const DateTimeField = BindingDateTimeField;
/** Explicit legacy ISO/binding API. Complete calendar dates use /react/date. */
export const BindingDateField = DateField;
export type BindingDateFieldProps = DateFieldProps;

import type {
    PortalSortEditorModel,
    PortalSortEditorSnapshot,
    PortalFilterEditorModel,
    PortalFilterEditorSnapshot,
} from '../portals/editors.js';
/** Unmount only removes a subscription; the accepted Portal owner retains prepared state. */
export function PortalSortEditor({
    model,
    render,
}: {
    model: PortalSortEditorModel;
    render(state: {
        snapshot: PortalSortEditorSnapshot;
        model: PortalSortEditorModel;
    }): ReactNode;
}): ReactNode {
    const store = useMemo(() => {
        let value = model.getSnapshot();
        return {
            getSnapshot: () => value,
            subscribe: (notify: () => void) => {
                const stop = model.subscribe((next) => {
                    value = next;
                    notify();
                });
                // A child layout effect may have changed the model after render.
                // Refresh once on subscription; getSnapshot remains reference-stable.
                value = model.getSnapshot();
                notify();
                return stop;
            },
        };
    }, [model]);
    const snapshot = useSyncExternalStore(
        store.subscribe,
        store.getSnapshot,
        store.getSnapshot
    );
    return render({ snapshot, model });
}
/** Custom markup uses the same explicit replacement/Apply/Clear actions as stock DOM. */
export function PortalFilterEditor({
    model,
    render,
}: {
    model: PortalFilterEditorModel;
    render(state: {
        snapshot: PortalFilterEditorSnapshot;
        model: PortalFilterEditorModel;
    }): ReactNode;
}): ReactNode {
    const store = useMemo(() => {
        let value = model.getSnapshot();
        return {
            getSnapshot: () => value,
            subscribe: (notify: () => void) => {
                const stop = model.subscribe((next) => {
                    value = next;
                    notify();
                });
                // A child layout effect may have changed the model after render.
                // Refresh once on subscription; getSnapshot remains reference-stable.
                value = model.getSnapshot();
                notify();
                return stop;
            },
        };
    }, [model]);
    const snapshot = useSyncExternalStore(
        store.subscribe,
        store.getSnapshot,
        store.getSnapshot
    );
    return render({ snapshot, model });
}

/** Optional React subscription; the host owns model disposal, not a renderer remount. */
export function useButtonField(
    model: import('../ui/buttonModel.js').ButtonFieldModel
): import('../ui/buttonModel.js').ButtonFieldRenderProps {
    const store = useMemo(() => {
        let snapshot = model.getSnapshot();
        let key = JSON.stringify(snapshot);
        return {
            getSnapshot: () => {
                const next = model.getSnapshot();
                const nextKey = JSON.stringify(next);
                if (nextKey !== key) {
                    snapshot = next;
                    key = nextKey;
                }
                return snapshot;
            },
            subscribe: (notify: () => void) => {
                const stop = model.subscribe((next) => {
                    snapshot = next;
                    key = JSON.stringify(next);
                    notify();
                });
                const next = model.getSnapshot();
                if (JSON.stringify(next) !== key) {
                    snapshot = next;
                    key = JSON.stringify(next);
                    notify();
                }
                return stop;
            },
        };
    }, [model]);
    const snapshot = useSyncExternalStore(
        store.subscribe,
        store.getSnapshot,
        store.getSnapshot
    );
    return useMemo(
        () => ({
            ...snapshot,
            prepareLink: () => model.prepareLink(snapshot.revision),
            triggerWebhook: () => model.triggerWebhook(snapshot.revision),
            cancel: () => model.cancel(snapshot.revision),
            acknowledgeNewIntent: () =>
                model.acknowledgeNewIntent(snapshot.revision),
        }),
        [model, snapshot]
    );
}

export type FieldRendererFallback =
    | Exclude<
          import('../ui/rendererRegistry.js').FieldRendererHostSnapshot,
          { status: 'ready' }
      >
    | {
          status: 'missing-renderer';
          physicalKind: import('../ui/rendererRegistry.js').FieldKind;
      };
export type FieldRendererProps = {
    host: import('../ui/rendererRegistry.js').FieldRendererHost;
    renderers: import('../ui/rendererRegistry.js').FieldRendererSlots<ReactNode>;
    fallback?(state: FieldRendererFallback): ReactNode;
};

/** Subscription only: the supplied owner retains drafts, input buffers, Files and uncertainty. */
export function useFieldRendererHost(
    host: import('../ui/rendererRegistry.js').FieldRendererHost
): import('../ui/rendererRegistry.js').FieldRendererHostSnapshot {
    const store = useMemo(() => {
        let value = host.getSnapshot();
        let key = JSON.stringify(value);
        const read = () => {
            const next = host.getSnapshot();
            const nextKey = JSON.stringify(next);
            if (nextKey !== key) {
                value = next;
                key = nextKey;
            }
            return value;
        };
        return {
            getSnapshot: read,
            subscribe: (notify: () => void) => {
                const stop = host.subscribe(() => {
                    const before = value;
                    read();
                    if (value !== before) notify();
                });
                const before = value;
                read();
                if (value !== before) notify();
                return stop;
            },
        };
    }, [host]);
    return useSyncExternalStore(
        store.subscribe,
        store.getSnapshot,
        store.getSnapshot
    );
}

/** Named per-kind slots; no default markup, owner disposal, or automatic I/O. */
export function FieldRenderer({
    host,
    renderers,
    fallback,
}: FieldRendererProps): ReactNode {
    const snapshot = useFieldRendererHost(host);
    if (snapshot.status !== 'ready') return fallback?.(snapshot) ?? null;
    return createElement(
        FieldRendererSource.Provider,
        { value: host },
        ...snapshot.fields.map((field) =>
            createElement(
                Fragment,
                { key: field.fieldId },
                dispatchField(
                    renderers,
                    field,
                    (missing) =>
                        fallback?.({
                            status: 'missing-renderer',
                            physicalKind: missing.physicalKind,
                        }) ?? null
                )
            )
        )
    );
}

export type AirtableFormRenderState<
    Submit = Awaited<ReturnType<FormRenderSnapshot['actions']['submit']>>,
> = Omit<FormRenderSnapshot<Submit>, 'fields'> & {
    fields: readonly { fieldId: string; node: ReactNode }[];
};
type AirtableFormSourceProps<Submit> = {
    scope: {
        getSnapshot(): FormRenderSnapshot<Submit>;
        subscribe(
            listener: (snapshot: FormRenderSnapshot<Submit>) => void
        ): () => void;
    };
    renderers: import('../ui/rendererRegistry.js').FieldRendererSlots<ReactNode>;
    fallback?(state: FieldRendererFallback): ReactNode;
    /** Layout only; actions retain the revision that produced this render. */
    children(state: AirtableFormRenderState<Submit>): ReactNode;
};

/** Default props retain the complete legacy scope; native Submit types are additive. */
export type AirtableFormProps<
    Submit = Awaited<ReturnType<FormRenderSnapshot['actions']['submit']>>,
> = AirtableFormSourceProps<Submit> &
    ([Submit] extends [
        Awaited<ReturnType<FormRenderSnapshot['actions']['submit']>>,
    ]
        ? { scope: FormRenderScope }
        : unknown);

/** A subscription shell: unmount never disposes the supplied rendering scope. */
export function AirtableForm<
    Submit = Awaited<ReturnType<FormRenderSnapshot['actions']['submit']>>,
>({
    scope,
    renderers,
    fallback,
    children,
}: AirtableFormSourceProps<Submit>): ReactNode {
    const store = useMemo(() => {
        let value = scope.getSnapshot();
        const read = () => {
            const next = scope.getSnapshot();
            if (next.revision !== value.revision) value = next;
            return value;
        };
        return {
            getSnapshot: read,
            subscribe: (notify: () => void) => {
                const refresh = () => {
                    const before = value;
                    read();
                    if (value !== before) notify();
                };
                const stop = scope.subscribe(refresh);
                refresh();
                return stop;
            },
        };
    }, [scope]);
    const state = useSyncExternalStore(
        store.subscribe,
        store.getSnapshot,
        store.getSnapshot
    );
    if (state.retired) return null;
    return children({
        ...state,
        fields: state.fields.map(({ fieldId, host }) => ({
            fieldId,
            node: createElement(FieldRenderer, {
                key: fieldId,
                host,
                renderers,
                fallback: (failure) =>
                    failure.status === 'hidden' || failure.status === 'retired'
                        ? null
                        : (fallback?.(failure) ?? null),
            }),
        })),
    });
}

export type AirtablePortalRenderState<
    S extends PortalPresentationSnapshot = PortalRenderSnapshot,
> = Omit<S, 'rows'> & {
    rows: readonly {
        recordId: string;
        cells: readonly { fieldId: string; node: ReactNode }[];
    }[];
};
export type AirtableGridProps<
    S extends PortalPresentationSnapshot = PortalRenderSnapshot,
> = {
    scope: PortalPresentationSource<S>;
    renderers: import('../ui/rendererRegistry.js').FieldRendererSlots<ReactNode>;
    fallback?(state: FieldRendererFallback): ReactNode;
    /** App-owned layout; every action retains this accepted render's revision. */
    children(state: AirtablePortalRenderState<S>): ReactNode;
};
export type AirtableListProps<
    S extends PortalPresentationSnapshot = PortalRenderSnapshot,
> = AirtableGridProps<S>;

function usePortalPresentation<S extends PortalPresentationSnapshot>(
    scope: PortalPresentationSource<S>
): S {
    const store = useMemo(() => {
        let value = scope.getSnapshot();
        const read = () => {
            const next = scope.getSnapshot();
            if (next.revision !== value.revision) value = next;
            return value;
        };
        return {
            getSnapshot: read,
            subscribe: (notify: () => void) => {
                const refresh = () => {
                    const before = value;
                    read();
                    if (value !== before) notify();
                };
                const stop = scope.subscribe(refresh);
                refresh();
                return stop;
            },
        };
    }, [scope]);
    return useSyncExternalStore(
        store.subscribe,
        store.getSnapshot,
        store.getSnapshot
    );
}

function renderPortalRows<S extends PortalPresentationSnapshot>(
    state: S,
    renderers: AirtableGridProps<S>['renderers'],
    fallback: AirtableGridProps<S>['fallback']
): AirtablePortalRenderState<S> {
    return {
        ...state,
        rows: state.rows.map(({ recordId, cells }) => ({
            recordId,
            cells: cells.map(({ fieldId, host }) => ({
                fieldId,
                node: createElement(FieldRenderer, {
                    key: fieldId,
                    host,
                    renderers,
                    fallback: (failure) =>
                        failure.status === 'hidden' ||
                        failure.status === 'retired'
                            ? null
                            : (fallback?.(failure) ?? null),
                }),
            })),
        })),
    };
}

function AirtablePortal<S extends PortalPresentationSnapshot>({
    scope,
    renderers,
    fallback,
    children,
}: AirtableGridProps<S>): ReactNode {
    const state = usePortalPresentation(scope);
    return state.retired
        ? null
        : children(renderPortalRows(state, renderers, fallback));
}

/** Grid layout shell over supplied field hosts. Unmount never disposes them. */
export function AirtableGrid<
    S extends PortalPresentationSnapshot = PortalRenderSnapshot,
>(props: AirtableGridProps<S>): ReactNode {
    if (
        props.renderers.renderMultipleRecordLinksField !==
        renderMultipleRecordLinksField
    )
        return createElement(AirtablePortal<S>, props);

    const renderers: AirtableGridProps<S>['renderers'] = Object.create(
        props.renderers,
        {
            renderMultipleRecordLinksField: {
                value: renderPortalGridLinkedRecordsField,
            },
        }
    );
    return createElement(AirtablePortal<S>, { ...props, renderers });
}

/** List layout shell over the same accepted records, hosts and action authority. */
export function AirtableList<
    S extends PortalPresentationSnapshot = PortalRenderSnapshot,
>(props: AirtableListProps<S>): ReactNode {
    return createElement(AirtablePortal<S>, props);
}

/** Accepted read-only presentation; this source never owns collection transport. */
export type ReadonlyPortalListSnapshot = BorrowedPortalRenderSnapshot;

/** A registered host command, not authority conferred by its revision number. */
export type ReadonlyPortalListOpenAction = {
    readonly revision: number;
    readonly testId?: string;
    activate(isCurrent: () => boolean, returnFocus: () => void): void;
};

export type ReadonlyPortalListProps<
    S extends ReadonlyPortalListSnapshot = ReadonlyPortalListSnapshot,
> = Omit<AirtableListProps<S>, 'children'> & {
    label?: string;
    openRecordLabel?: string;
    /** Host-supplied accessible row name for an accepted List record. */
    recordLabel?: (recordId: string) => string | null;
    /** Omit in preview or when no current native child is admitted. */
    openActions?: ReadonlyMap<string, ReadonlyPortalListOpenAction>;
};

type PreparedPortalOpen = {
    isCurrent: () => boolean;
    activate: () => void;
};

function usePortalOpen<S extends ReadonlyPortalListSnapshot>(
    scope: PortalPresentationSource<S>,
    revision: number,
    openActions?: ReadonlyMap<string, ReadonlyPortalListOpenAction>,
    preferenceScopeKey?: string | null
) {
    type Registration = { readonly action: ReadonlyPortalListOpenAction };
    const lifetime = useMemo(() => ({}), [scope, revision, preferenceScopeKey]);
    const committed = useRef<{
        lifetime: object;
        registrations: ReadonlyMap<string, Registration>;
    } | null>(null);
    const commit = typeof window === 'undefined' ? useEffect : useLayoutEffect;
    commit(
        () => () => {
            committed.current = null;
        },
        []
    );
    commit(() => {
        const previous = committed.current;
        const retained =
            previous?.lifetime === lifetime ? previous.registrations : null;
        const registrations = new Map<string, Registration>();
        for (const [recordId, action] of openActions ?? []) {
            const registration = retained?.get(recordId);
            // Equivalent host maps preserve each continuous registration.
            // A replacement or removal ends it even if the same action returns.
            registrations.set(
                recordId,
                registration?.action === action ? registration : { action }
            );
        }
        committed.current = { lifetime, registrations };
    });
    return (
        recordId: string,
        action: ReadonlyPortalListOpenAction,
        trigger: HTMLButtonElement
    ): PreparedPortalOpen | undefined => {
        const registration = committed.current?.registrations.get(recordId);
        if (registration?.action !== action) return;
        const isCurrent = () => {
            const accepted = committed.current;
            if (
                !trigger.isConnected ||
                accepted?.lifetime !== lifetime ||
                accepted.registrations.get(recordId) !== registration ||
                action.revision !== revision
            )
                return false;
            try {
                const snapshot = scope.getSnapshot();
                return (
                    !snapshot.retired &&
                    snapshot.revision === revision &&
                    snapshot.rows.some((row) => row.recordId === recordId)
                );
            } catch {
                return false;
            }
        };
        return {
            isCurrent,
            activate() {
                if (!isCurrent()) return;
                action.activate(isCurrent, () => {
                    if (isCurrent()) trigger.focus({ preventScroll: true });
                });
            },
        };
    };
}

function ReadonlyPortalListOpenButton({
    label,
    rowLabel,
    testId,
    prepare,
}: {
    label: string;
    rowLabel?: string | null;
    testId?: string;
    prepare: (trigger: HTMLButtonElement) => PreparedPortalOpen | undefined;
}) {
    const pointer = useRef<{
        id: number;
        open: PreparedPortalOpen | undefined;
    } | null>(null);
    const space = useRef<{ open: PreparedPortalOpen | undefined } | null>(null);
    return createElement(
        'button',
        {
            type: 'button',
            className: 'mx-sdk-readonly-portal-list__open',
            'aria-label': rowLabel ? `${label} ${rowLabel}` : undefined,
            'data-testid': testId,
            onPointerDown(event: PointerEvent<HTMLButtonElement>) {
                if (event.isPrimary && event.button === 0)
                    pointer.current = {
                        id: event.pointerId,
                        open: prepare(event.currentTarget),
                    };
            },
            onPointerCancel(event: PointerEvent<HTMLButtonElement>) {
                if (pointer.current?.id === event.pointerId)
                    pointer.current = null;
            },
            onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
                if (event.key === ' ' && !event.repeat)
                    space.current = { open: prepare(event.currentTarget) };
            },
            onKeyUp(event: KeyboardEvent<HTMLButtonElement>) {
                if (event.key !== ' ') return;
                const pressed = space.current;
                space.current = null;
                // Native Space activates on release. A retired command must
                // not turn that release into a click on its replacement.
                if (pressed && !pressed.open?.isCurrent())
                    event.preventDefault();
            },
            onBlur() {
                space.current = null;
            },
            onClick(event: MouseEvent<HTMLButtonElement>) {
                event.preventDefault();
                event.stopPropagation();
                const pressed = event.detail > 0 ? pointer.current : null;
                if (pressed) pointer.current = null;
                const open = pressed
                    ? pressed.open
                    : prepare(event.currentTarget);
                open?.activate();
            },
        },
        label
    );
}

function ReadonlyPortalListContent<S extends ReadonlyPortalListSnapshot>({
    scope,
    state,
    openActions,
    label,
    openRecordLabel,
    recordLabel,
}: {
    scope: PortalPresentationSource<S>;
    state: AirtablePortalRenderState<S>;
    openActions?: ReadonlyMap<string, ReadonlyPortalListOpenAction>;
    label?: string;
    openRecordLabel: string;
    recordLabel?: ReadonlyPortalListProps<S>['recordLabel'];
}): ReactNode {
    const prepareOpen = usePortalOpen(scope, state.revision, openActions);
    return createElement(
        'div',
        { className: 'mx-sdk-readonly-portal-list' },
        state.rows.length === 0
            ? state.columns.map((column) =>
                  createElement(
                      'h3',
                      {
                          key: column.fieldId,
                          className: 'mx-sdk-readonly-portal-list__empty-title',
                      },
                      column.title
                  )
              )
            : null,
        createElement(
            'ul',
            {
                className: 'mx-sdk-readonly-portal-list__rows',
                'aria-label': label,
            },
            state.rows.map((row) => {
                const action = openActions?.get(row.recordId);
                const rowLabel = recordLabel?.(row.recordId);
                const cells = row.cells.map((cell) =>
                    createElement(
                        'div',
                        {
                            key: cell.fieldId,
                            'data-field-id': cell.fieldId,
                        },
                        cell.node
                    )
                );
                const openButton =
                    action?.revision === state.revision
                        ? createElement(ReadonlyPortalListOpenButton, {
                              label: openRecordLabel,
                              rowLabel,
                              testId: action.testId,
                              prepare: (trigger) =>
                                  prepareOpen(row.recordId, action, trigger),
                          })
                        : null;
                return createElement(
                    'li',
                    {
                        key: row.recordId,
                        className: 'mx-sdk-readonly-portal-list__row',
                        'data-record-id': row.recordId,
                    },
                    ...(rowLabel
                        ? [
                              createElement(
                                  'div',
                                  { role: 'group', 'aria-label': rowLabel },
                                  cells,
                                  openButton
                              ),
                          ]
                        : [cells, openButton])
                );
            })
        )
    );
}

/**
 * Complete borrowed readonly List UI. Cells use the existing SDK FieldRenderer;
 * no collection, native child owner, query, write or implicit Save is created.
 * AirtableList retains its existing app-owned children API unchanged.
 */
export function ReadonlyPortalList<
    S extends ReadonlyPortalListSnapshot = ReadonlyPortalListSnapshot,
>({
    scope,
    renderers,
    fallback,
    openActions,
    label,
    openRecordLabel = 'Open record',
    recordLabel,
}: ReadonlyPortalListProps<S>): ReactNode {
    return createElement(AirtableList<S>, {
        scope,
        renderers,
        fallback,
        children: (state) =>
            createElement(ReadonlyPortalListContent<S>, {
                scope,
                state,
                openActions,
                label,
                openRecordLabel,
                recordLabel,
            }),
    });
}

export type ReadonlyPortalRecordsGridOptions = Omit<
    ReadonlyPortalGridProps,
    | 'columns'
    | 'rows'
    | 'revision'
    | 'isCurrent'
    | 'onOpenRecord'
    | 'openRecordTestIds'
> & {
    /** Optional accessible Open label for a record already in the accepted scope. */
    recordLabel?: (recordId: string) => string | null;
    /** Optional host bindings for the supplied preferences, scoped to admitted columns. */
    renderPreferenceBindings?: (
        columns: ReadonlyPortalListSnapshot['columns'],
        revision: number
    ) => { ready: boolean; nodes: ReactNode };
};

export type ReadonlyPortalRecordsProps<
    S extends ReadonlyPortalListSnapshot = ReadonlyPortalListSnapshot,
> = Omit<ReadonlyPortalListProps<S>, 'openActions'> & {
    layout: 'grid' | 'list';
    grid: ReadonlyPortalRecordsGridOptions;
    /** Bind host registrations to their exact source as well as their accepted revision. */
    openActions?: {
        scope: PortalPresentationSource<S>;
        byRecordId: ReadonlyMap<string, ReadonlyPortalListOpenAction>;
    };
    /** A host-owned readiness state. Omit to display the accepted records. */
    status?: {
        kind: 'loading' | 'unavailable' | 'error';
        message: string;
    };
    /** Optional existing host command registration for one accepted record. */
    renderChildRegistration?: (
        snapshot: S,
        recordId: string,
        index: number
    ) => ReactNode;
};

function ReadonlyPortalRecordsGrid<S extends ReadonlyPortalListSnapshot>({
    scope,
    state,
    options,
    openActions,
}: {
    scope: PortalPresentationSource<S>;
    state: AirtablePortalRenderState<S>;
    options: ReadonlyPortalRecordsGridOptions;
    openActions: ReadonlyMap<string, ReadonlyPortalListOpenAction> | undefined;
}): ReactNode {
    const { recordLabel, renderPreferenceBindings, ...grid } = options;
    const bindings = renderPreferenceBindings?.(state.columns, state.revision);
    const ready = grid.ready && (bindings?.ready ?? true);
    const controlsReady =
        ready &&
        openActions != null &&
        state.rows.every(
            (row) => openActions.get(row.recordId)?.revision === state.revision
        );
    const prepareOpen = usePortalOpen(
        scope,
        state.revision,
        controlsReady ? openActions : undefined,
        grid.preferenceScopeKey
    );
    // A different scope can publish the same revision and preference key.
    // Remount only the Grid to release that previous owner's controls and gestures.
    const [owner, setOwner] = useState({ scope, generation: 0 });
    if (owner.scope !== scope) {
        setOwner({ scope, generation: owner.generation + 1 });
        return null;
    }
    const view = createElement(ReadonlyPortalGrid, {
        ...grid,
        ready,
        revision: state.revision,
        columns: state.columns,
        rows: state.rows.map((row) => ({
            ...row,
            label: recordLabel?.(row.recordId),
        })),
        isCurrent: () => {
            const live = scope.getSnapshot();
            return !live.retired && live.revision === state.revision;
        },
        openRecordTestIds: controlsReady
            ? Object.fromEntries(
                  state.rows.map(({ recordId }) => [
                      recordId,
                      openActions.get(recordId)?.testId,
                  ])
              )
            : undefined,
        onOpenRecord: controlsReady
            ? (recordId, trigger) => {
                  const action = openActions.get(recordId);
                  if (action)
                      prepareOpen(recordId, action, trigger)?.activate();
              }
            : undefined,
    });
    return createElement(
        Fragment,
        { key: owner.generation },
        bindings?.nodes,
        view
    );
}

/** Complete Grid/List layout over one host-owned collection and action scope. */
export function ReadonlyPortalRecords<
    S extends ReadonlyPortalListSnapshot = ReadonlyPortalListSnapshot,
>({
    scope,
    layout,
    grid,
    renderers,
    fallback,
    openActions,
    label,
    openRecordLabel = 'Open record',
    recordLabel,
    status,
    renderChildRegistration,
}: ReadonlyPortalRecordsProps<S>): ReactNode {
    const snapshot = usePortalPresentation(scope);
    if (status)
        return createElement(
            'div',
            { role: status.kind === 'error' ? 'alert' : 'status' },
            status.message
        );
    if (snapshot.retired) return null;
    const state = renderPortalRows(snapshot, renderers, fallback);
    const currentActions =
        openActions?.scope === scope ? openActions.byRecordId : undefined;
    const view =
        layout === 'grid'
            ? createElement(ReadonlyPortalRecordsGrid<S>, {
                  scope,
                  state,
                  options: grid,
                  openActions: currentActions,
              })
            : createElement(ReadonlyPortalListContent<S>, {
                  scope,
                  state,
                  openActions: currentActions,
                  label,
                  openRecordLabel,
                  recordLabel,
              });
    return createElement(
        Fragment,
        null,
        view,
        renderChildRegistration &&
            snapshot.rows.map(({ recordId }, index) =>
                createElement(
                    Fragment,
                    { key: recordId },
                    renderChildRegistration(snapshot, recordId, index)
                )
            )
    );
}

export {
    CompleteRecordComments,
    CompleteRecordCommentsDialog,
    recordCommentsLabels,
    type RecordCommentsLabels,
    type CompleteRecordCommentsProps,
    type CompleteRecordCommentsDialogProps,
} from './CompleteRecordComments.js';
export { ButtonField, renderButtonField } from './ButtonField.js';
export type {
    ButtonFieldProps,
    ModelButtonFieldProps,
    ControlledButtonFieldProps,
    ButtonFieldMessages,
} from './ButtonField.js';

export {
    useFileSelection,
    type FileSelectionOptions,
} from './useFileSelection.js';

export {
    CompletePortalChart,
    type CompletePortalChartProps,
    type PortalChartData,
    type PortalChartRow,
} from './CompletePortalChart.js';

export {
    CompleteFormTrackingDisclosure,
    type CompleteFormTrackingDisclosureProps,
    type FormTrackingDisclosureLabels,
} from './CompleteFormTrackingDisclosure.js';

export {
    FormGroup,
    type FormGroupProps,
    type FormGroupPreview,
} from './FormGroup.js';

export {
    CompleteFormCompletion,
    CompleteFormCompletionMessage,
    useFormCompletionCountdown,
    type CompleteFormCompletionProps,
    type CompleteFormCompletionMessageProps,
    type FormCompletionAction,
} from './CompleteFormCompletion.js';

export {
    CompleteFormReadonlyFooterActions,
    type CompleteFormReadonlyFooterActionsProps,
    type FormReadonlyFooterAction,
} from './CompleteFormReadonlyFooterActions.js';

export {
    CompleteBarcodeScanner,
    defaultBarcodeScannerLabels,
} from './CompleteBarcodeScanner.js';
export type {
    CompleteBarcodeScannerProps,
    BarcodeScannerLabels,
    BarcodeScannerLayout,
} from './CompleteBarcodeScanner.js';
export {
    useBarcodeScannerButton,
    useBarcodeScannerButtonInField,
    qrScannerButtonTestId,
} from './useBarcodeScannerButton.js';
export type {
    BarcodeScannerButtonOptions,
    BarcodeScannerFieldOptions,
} from './useBarcodeScannerButton.js';

export {
    ThemeBoundary,
    getThemePortalProps,
    useThemeSnapshot,
    type ThemeBoundaryProps,
    type ThemeSnapshot,
    type ThemePortalProps,
    type ThemeStyle,
} from './ThemeBoundary.js';

export {
    CompleteFormHeader,
    CompleteFormFooterDescription,
    CompleteFormCover,
    formHeaderLabels,
    type CompleteFormHeaderProps,
    type CompleteFormFooterDescriptionProps,
    type CompleteFormCoverProps,
    type FormHeaderPreview,
    type FormHeaderSettingsTarget,
    type FormHeaderLabels,
} from './CompleteFormHeader.js';

export {
    FormValidationSummary,
    type FormValidationSummaryProps,
    type FormValidationDiagnostic,
} from './FormValidationSummary.js';

export {
    CompleteFormFieldPresentation,
    type CompleteFormFieldPresentationProps,
} from './CompleteFormFieldPresentation.js';
export {
    useFieldPresentationAssociation,
    hasFieldDescription,
    fieldPresentationDescribedBy,
    type FieldPresentationAssociation,
    type FieldPresentationComposition,
} from './fieldPresentation.js';
export {
    CompleteCheckboxField,
    type CompleteCheckboxFieldProps,
} from './CompleteCheckboxField.js';

export {
    SignatureField,
    type SignatureFieldProps,
    type SignatureMessages,
} from './SignatureField.js';
export {
    SignatureCanvas,
    type SignatureCanvasHandle,
    type SignatureCanvasProps,
} from './SignatureCanvas.js';
export {
    SignatureStorageError,
    type SignatureAuthority,
    type SignatureMethod,
    type SignatureReceiptState,
    type SignatureReleaseResult,
    type SignatureStorage,
    type SignatureAppend,
    type SignatureRecovery,
    type TemporarySignature,
} from './signatureReceipt.js';
export {
    NativeLinkedFinderCascade,
    NativeLinkedFinderCascadeDriverView,
    type NativeLinkedFinderCascadeDriverViewProps,
    type NativeLinkedFinderCascadeProps,
    type NativeLinkedFinderCascadeDescriptor,
    type NativeLinkedFinderCascadeLabels,
} from './NativeLinkedFinderCascade.js';
export {
    LinkedFinderAttachmentCollection,
    type LinkedFinderAttachmentCollectionProps,
    type LinkedFinderAttachmentRow,
} from './LinkedFinderAttachmentCollection.js';
export {
    CompleteLinkedFinder,
    CompleteLinkedFinderView,
} from './CompleteLinkedFinder.js';
export type {
    CompleteLinkedFinderProps,
    CompleteLinkedFinderLabels,
    CompleteLinkedFinderCandidate,
    CompleteLinkedFinderViewProps,
} from './CompleteLinkedFinder.js';

export {
    CSVExportButton,
    type CSVExportButtonProps,
    type CSVExportLabels,
} from './CSVExportButton.js';
export {
    LinkedFinderCard,
    LinkedFinderRichLeaf,
    type LinkedFinderCardProjection,
    type LinkedFinderMapCardProjection,
    type LinkedFinderCardField,
    type LinkedFinderCardLeaf,
    type LinkedFinderAttachmentThumbnail,
    type LinkedFinderPill,
} from './LinkedFinderCard.js';
export {
    PortalGallery,
    resolvePortalGalleryColumns,
    type PortalGalleryColumns,
    type PortalGalleryRow,
    type PortalGalleryContent,
    type PortalGalleryProps,
} from './PortalGallery.js';
export { Kanban, type KanbanProps, type KanbanCard } from './Kanban.js';
export {
    PortalMap,
    createGoogleMapsPortalMapDriver,
    type PortalMapProps,
    type PortalMapMarker,
} from './PortalMap.js';
export {
    PortalMapCard,
    type PortalMapCardData,
    type PortalMapCardProjection,
} from './PortalMapCard.js';
export {
    AttachmentPreview,
    type AttachmentPreviewProps,
    type AttachmentPreviewLabels,
} from './AttachmentPreview.js';
export type { AttachmentPreviewSource } from '../ui/attachmentPreview.js';
export {
    AttachmentTileOpenButton,
    type AttachmentTileOpenButtonProps,
} from './AttachmentTileOpenButton.js';
export {
    AttachmentSliderNavigation,
    type AttachmentSliderNavigationProps,
} from './AttachmentSliderNavigation.js';
export {
    AttachmentSliderBody,
    type AttachmentSliderBodyProps,
    type AttachmentSliderBodyRow,
} from './AttachmentSliderBody.js';
export {
    AttachmentSlider,
    type AttachmentSliderProps,
} from './AttachmentSlider.js';
export {
    AttachmentSliderActions,
    type AttachmentSliderActionsProps,
} from './AttachmentSliderActions.js';
export {
    AttachmentSliderThumbnailRail,
    type AttachmentSliderThumbnailRailProps,
    type AttachmentSliderThumbnail,
} from './AttachmentSliderThumbnailRail.js';
export {
    useAttachmentGalleryNavigation,
    type AttachmentGalleryNavigation,
    type AttachmentGalleryRowIdentity,
} from './useAttachmentGalleryNavigation.js';
export {
    useAttachmentDownload,
    type AttachmentDownload,
    type AttachmentDownloadOptions,
} from './useAttachmentDownload.js';

export {
    PortalSummaryCards,
    type PortalSummaryCard,
    type PortalSummaryCardsProps,
    type PortalSummaryFieldsHeight,
} from './PortalSummaryCards.js';
export {
    useNativeFormProgress,
    type NativeFormProgressOptions,
    type NativeFormProgressPorts,
    type NativeFormProgressRead,
    type NativeFormProgressStorageEvent,
} from './useNativeFormProgress.js';
export {
    FormProgressConflictAlert,
    formProgressConflictHeading,
    formProgressConflictMessage,
} from './FormProgressConflictAlert.js';
export { CompletePortalShell } from './CompletePortalShell.js';
export type {
    CompletePortalShellProps,
    PortalShellSnapshot,
    PortalShellLabels,
    PortalShellSidebarWidthCommit,
    PortalShellSettingsTarget,
    PortalShellSettingsRequest,
    PortalShellSelectionActivation,
    PortalShellItemHoverRequest,
} from './CompletePortalShell.js';

export {
    CompleteFormComposition,
    type CompleteFormCompositionProps,
    type FormCompositionField,
    type FormCompositionHostSlots,
    type FormCompositionItem,
    type FormCompositionPrimaryAction,
} from './CompleteFormComposition.js';
export {
    FormSubmitButton,
    type FormSubmitButtonProps,
} from './FormSubmitButton.js';
export {
    FormLinkedChildCreateDialog,
    type FormLinkedChildCreateDialogProps,
    type FormLinkedChildCreateOpening,
    BorrowedFormLinkedChildCreateDialog,
    BorrowedFormLinkedChildEditDialog,
    type BorrowedFormLinkedChildEditDialogProps,
    type BorrowedFormLinkedChildEditOpening,
    type BorrowedFormLinkedChildEditOwner,
    type BorrowedFormLinkedChildEditRef,
    type BorrowedFormLinkedChildEditSnapshot,
    type BorrowedFormLinkedChildCreateDialogProps,
    type BorrowedFormLinkedChildCreateOpening,
    type BorrowedFormLinkedChildCreateRef,
    type BorrowedFormLinkedChildCreateSnapshot,
    type BorrowedFormLinkedChildCreateOwner,
    type BorrowedFormLinkedChildCreateSaveOutcome,
    type BorrowedFormLinkedChildCreateDismissOutcome,
} from './FormLinkedChildCreateDialog.js';
export {
    FormLinkedChildEditDialog,
    type FormLinkedChildEditDialogProps,
    type FormLinkedChildEditOpening,
} from './FormLinkedChildEditDialog.js';
export {
    FormRecordDeleteConfirmation,
    FormRecordActionsFooter,
    FormRecordActionsMenu,
    FormRecordActionsHeaderMenu,
    type FormRecordActionsHeaderMenuProps,
    type FormRecordActionsLabels,
    type FormRecordDeleteConfirmationProps,
    type FormRecordActionsProps,
} from './FormRecordActions.js';
export {
    FormCaptcha,
    type FormCaptchaProps,
    type FormCaptchaLabels,
} from './FormCaptcha.js';
export {
    AutomaticPrefillStatus,
    type AutomaticPrefillStatusProps,
    type AutomaticPrefillStatusLabels,
} from './AutomaticPrefillStatus.js';
export {
    createFormCaptchaProviderRegistry,
    type FormCaptchaToken,
    type FormCaptchaScope,
    type FormCaptchaAdmission,
    type FormCaptchaCallbacks,
    type FormCaptchaWidgetHandle,
    type FormCaptchaRenderer,
    type FormCaptchaProvider,
    type FormCaptchaSnapshot,
    type FormCaptchaNotice,
    type FormCaptchaHost,
    type FormCaptchaState,
} from '../ui/formCaptcha.js';
export {
    createRecaptchaV2Provider,
    type RecaptchaV2Options,
    type RecaptchaV2Api,
} from '../ui/recaptchaV2Provider.js';
export {
    ReadonlyPrintDocumentView,
    prepareReadonlyPrintDocument,
    type ReadonlyPrintDocumentViewProps,
} from './ReadonlyPrintDocumentView.js';
export {
    captureReadonlyPrintDocument,
    type ReadonlyPrintDocument,
    type ReadonlyPrintField,
    type ReadonlyPrintFacet,
    type ReadonlyPrintLinkedRecord,
    type ReadonlyPrintCapture,
} from '../ui/readonlyPrintDocument.js';
export {
    PrintableForm,
    type PrintableFormHandle,
    type PrintableFormProps,
} from './PrintableForm.js';
export {
    createBrowserPrintableFormEngine,
    createBrowserReadonlyDOMPrintEngine,
} from './printableFormEngine.js';
export {
    PrintableFormJobControls,
    PrintableFormPreparationControls,
    type PrintableFormJobLabels,
} from './PrintableFormJobControls.js';

export {
    CompleteFormPageNavigation,
    FormPageNavigationButton,
    type FormPageNavigationDescriptor,
    type CompleteFormPageNavigationProps,
    type FormPageNavigationButtonProps,
} from './CompleteFormPageNavigation.js';
export {
    CompleteFormReview,
    type FormReviewItem,
    type FormReviewDialogFrameProps,
    type CompleteFormReviewProps,
} from './CompleteFormReview.js';
export { ReadonlyPortalGrid };
export {
    PortalPagingControls,
    type PortalPagingControlsLabels,
    type PortalPagingControlsProps,
    type PortalPagingControlsState,
    type PortalPagingIntent,
    type PortalPagingOffer,
} from './PortalPagingControls.js';
export { PortalVisitorSearch } from './PortalVisitorSearch.js';
export type {
    PortalVisitorSearchLabels,
    PortalVisitorSearchProps,
} from './PortalVisitorSearch.js';
export { PortalVisitorSort } from './PortalVisitorSort.js';
export type {
    PortalVisitorSortLabels,
    PortalVisitorSortProps,
} from './PortalVisitorSort.js';
export { PortalVisitorFilter } from './PortalVisitorFilter.js';
export type {
    PortalVisitorFilterLabels,
    PortalVisitorFilterProps,
} from './PortalVisitorFilter.js';
export { PortalVisitorViewButtons } from './PortalVisitorViewButtons.js';
export type {
    PortalVisitorViewButton,
    PortalVisitorViewButtonsProps,
} from './PortalVisitorViewButtons.js';
export type {
    ReadonlyPortalGridProps,
    ReadonlyPortalGridColumn,
    ReadonlyPortalGridRow,
    ReadonlyPortalGridRowHeight,
    ReadonlyPortalGridHeaderIcon,
    ReadonlyPortalGridLabels,
} from './ReadonlyPortalGrid.js';
export {
    PortalGridSingleLineTextCell,
    type PortalGridSingleLineTextCellProps,
    type PortalGridSingleLineTextEditor,
} from './PortalGridSingleLineTextCell.js';
export {
    PortalGridMultilineTextCell,
    type PortalGridMultilineTextCellProps,
    type PortalGridMultilineTextEditor,
} from './PortalGridMultilineTextCell.js';
export {
    PortalGridEmailCell,
    type PortalGridEmailCellProps,
    type PortalGridEmailCellEditor,
} from './PortalGridEmailCell.js';
export {
    PortalGridPhoneNumberCell,
    type PortalGridPhoneNumberCellProps,
    type PortalGridPhoneNumberCellEditor,
} from './PortalGridPhoneNumberCell.js';
export {
    PortalGridEmptyCell,
    type PortalGridEmptyCellProps,
} from './PortalGridEmptyCell.js';
export {
    PortalGridReadonlyLinkedPills,
    type PortalGridReadonlyLinkedPillsProps,
} from './PortalGridReadonlyLinkedPills.js';
export {
    PortalGridRatingCell,
    type PortalGridRatingCellProps,
    type PortalGridRatingCellEditor,
} from './PortalGridRatingCell.js';
export {
    PortalGridCheckboxCell,
    type PortalGridCheckboxCellProps,
    type PortalGridCheckboxCellEditor,
} from './PortalGridCheckboxCell.js';
export {
    PortalGridButtonCell,
    type PortalGridButtonCellProps,
} from './PortalGridButtonCell.js';
export {
    PortalGridSingleSelectCell,
    type PortalGridSingleSelectCellEditor,
    type PortalGridSingleSelectCellProps,
} from './PortalGridSingleSelectCell.js';
export {
    PortalGridMultipleSelectCell,
    type PortalGridMultipleSelectCellEditor,
    type PortalGridMultipleSelectCellProps,
} from './PortalGridMultipleSelectCell.js';

export { PortalSidePanelNavigation } from './PortalSidePanelNavigation.js';
export type {
    PortalSidePanelNavigationFrame,
    PortalSidePanelNavigationProps,
    PortalSidePanelNavigationRequest,
} from './PortalSidePanelNavigation.js';
