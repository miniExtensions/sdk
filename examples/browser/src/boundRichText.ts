import {
    AirtableFieldType,
    type RuntimeFieldSchema,
} from '@miniextensions/sdk';
import type {
    FormFieldBinding,
    FormFieldSnapshot,
} from '@miniextensions/sdk/forms';
import { element } from './dom.js';
import type { FieldControl } from './fields.js';
import { hasMaskedValuePolicy } from './privacy.js';

export type BoundRichTextOwner = {
    identity: string;
    isCurrent(): boolean;
    validationTargetChanged?(): void;
};

type RichTextEditorProps = {
    value: string | null;
    onValueChange(value: string): void;
    identity: string;
    id: string;
    ariaLabelledBy: string;
    ariaDescribedBy?: string;
    ariaInvalid?: boolean;
    placeholder?: string;
};

type MountedRichTextEditor = {
    render(props: RichTextEditorProps): void;
    destroy(): void;
};

export type RichTextEditorModule = {
    mountRichTextEditor(
        host: HTMLDivElement,
        onError: (error: unknown) => void
    ): MountedRichTextEditor;
};

const isWritablePhysicalRichText = (
    schema: RuntimeFieldSchema,
    fieldId: string
): boolean => {
    const config = schema.miniExtConfig;
    return (
        schema.fieldType === AirtableFieldType.RICH_TEXT &&
        schema.airtableField.id === fieldId &&
        schema.airtableField.config.type === AirtableFieldType.RICH_TEXT &&
        schema.airtableField.isComputed === false &&
        !hasMaskedValuePolicy(config) &&
        !(config && 'readOnly' in config && config.readOnly === true)
    );
};

const isBoundRichText = (state: FormFieldSnapshot, fieldId: string): boolean =>
    !state.retired &&
    !state.readOnly &&
    state.field?.fieldId === fieldId &&
    state.field.fieldType === AirtableFieldType.RICH_TEXT &&
    !state.field.isComputed &&
    isWritablePhysicalRichText(state.field.schema, fieldId) &&
    (state.value == null || typeof state.value === 'string');

export const canMountBoundRichText = (
    state: FormFieldSnapshot,
    schema: RuntimeFieldSchema
): boolean =>
    isWritablePhysicalRichText(schema, schema.airtableField.id) &&
    isBoundRichText(state, schema.airtableField.id);

const stylesByDocument = new WeakMap<Document, Promise<void>>();

function loadStyles(document: Document): Promise<void> {
    const existing = stylesByDocument.get(document);
    if (existing) return existing;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('./rich-text-editor.css', import.meta.url).href;
    const loaded = new Promise<void>((resolve, reject) => {
        link.addEventListener('load', () => resolve(), { once: true });
        link.addEventListener(
            'error',
            () => {
                stylesByDocument.delete(document);
                link.remove();
                reject(
                    new Error(
                        'The Rich Text editor stylesheet could not be loaded.'
                    )
                );
            },
            { once: true }
        );
    });
    stylesByDocument.set(document, loaded);
    document.head.append(link);
    return loaded;
}

async function loadRichTextEditor(
    document: Document
): Promise<RichTextEditorModule> {
    const url = new URL('./rich-text-editor.js', import.meta.url).href;
    const [editor] = await Promise.all([import(url), loadStyles(document)]);
    return editor as RichTextEditorModule;
}

type BoundRichTextOptions = {
    binding: FormFieldBinding;
    fieldId: string;
    owner: BoundRichTextOwner;
    changed(): void;
    beforeChange?(): void;
    onError?(error: unknown): void;
    validationText?(state: FormFieldSnapshot): string;
};

type EditAuthority = { expected: string | null };

type EditorLease = {
    authority?: EditAuthority;
    host: HTMLDivElement;
    editor?: MountedRichTextEditor;
    failed?: true;
    rendered?: string;
    targetObserver?: MutationObserver;
    reportedTarget?: true;
};

let nextEditorId = 0;

export function mountBoundRichText(
    {
        binding,
        fieldId,
        owner,
        changed,
        beforeChange,
        onError,
        validationText,
    }: BoundRichTextOptions,
    load = loadRichTextEditor
): FieldControl {
    const node = element('div');
    node.dataset.fieldId = fieldId;
    const id = `mx-starter-rich-text-${++nextEditorId}`;
    const title = element('label');
    title.id = `${id}-title`;
    const status = element('p', '', 'field-hint');
    status.id = `${id}-status`;
    status.setAttribute('role', 'status');
    node.append(title, status);

    const identity = JSON.stringify([owner.identity, fieldId]);
    let active = false;
    let destroyed = false;
    let lease: EditorLease | null = null;
    const canEdit = (state: FormFieldSnapshot) =>
        active &&
        !destroyed &&
        node.isConnected &&
        owner.isCurrent() &&
        state.visibility.type === 'visible' &&
        state.canEdit &&
        isBoundRichText(state, fieldId);

    const validationTarget = (current: EditorLease | null) => {
        if (
            current == null ||
            current !== lease ||
            current.failed ||
            !canEdit(binding.getSnapshot())
        )
            return null;
        const target = current.host.querySelector<HTMLElement>(
            `#${id}[role="textbox"][contenteditable="true"]`
        );
        return target?.isConnected ? target : null;
    };

    const retire = () => {
        const previous = lease;
        lease = null;
        previous?.targetObserver?.disconnect();
        previous?.host.remove();
        previous?.editor?.destroy();
    };

    const commit = (
        current: EditorLease,
        authority: EditAuthority,
        value: string
    ) => {
        if (lease !== current || current.authority !== authority) return;
        const before = binding.getSnapshot();
        if (
            !canEdit(before) ||
            (before.value ?? null) !== authority.expected ||
            (before.value ?? '') === value
        )
            return;
        try {
            beforeChange?.();
            const after = binding.getSnapshot();
            if (
                lease === current &&
                current.authority === authority &&
                canEdit(after) &&
                after.revision === before.revision &&
                Object.is(after.value, before.value)
            ) {
                // The synchronous echo of this write retains the editor’s authority.
                authority.expected = value;
                if (binding.setValue(value).accepted) changed();
            }
        } catch (error) {
            onError?.(error);
        } finally {
            refresh();
        }
    };

    const render = (current: EditorLease, state: FormFieldSnapshot) => {
        const config = state.field?.schema.miniExtConfig;
        const value = typeof state.value === 'string' ? state.value : null;
        const placeholder =
            config &&
            'placeholderText' in config &&
            typeof config.placeholderText === 'string'
                ? config.placeholderText
                : undefined;
        const validation = validationText?.(state) ?? '';
        const message = current.failed
            ? 'The Rich Text editor is unavailable.'
            : current.editor == null
              ? 'Loading rich text editor…'
              : validation;
        if (status.textContent !== message) status.textContent = message;
        if (!current.editor || current.failed) return;
        const invalid = validation !== '';
        const priorAuthority = current.authority;
        const authority =
            priorAuthority?.expected === value
                ? priorAuthority
                : { expected: value };
        const rendered = JSON.stringify([value, placeholder, invalid]);
        if (current.rendered === rendered && priorAuthority === authority)
            return;
        current.authority = authority;
        current.rendered = rendered;
        current.editor.render({
            value,
            onValueChange: (next) => commit(current, authority, next),
            identity,
            id,
            ariaLabelledBy: title.id,
            ariaDescribedBy: status.id,
            ariaInvalid: invalid,
            placeholder,
        });
    };

    const refresh = () => {
        if (destroyed) return;
        const state = binding.getSnapshot();
        node.hidden =
            !owner.isCurrent() ||
            state.visibility.type !== 'visible' ||
            !isBoundRichText(state, fieldId);
        const nextTitle = state.field?.title ?? '';
        if (title.textContent !== nextTitle) title.textContent = nextTitle;
        const editable = canEdit(state);
        node.inert = !editable;
        if (!editable) {
            retire();
            status.textContent = '';
            return;
        }
        if (lease) {
            render(lease, state);
            return;
        }

        const current: EditorLease = { host: element('div') };
        lease = current;
        render(current, state);
        const fail = () => {
            if (lease !== current) return;
            current.authority = undefined;
            current.failed = true;
            current.targetObserver?.disconnect();
            refresh();
            if (current.reportedTarget) owner.validationTargetChanged?.();
        };
        void load(node.ownerDocument)
            .then((module) => {
                if (lease !== current) return;
                const latest = binding.getSnapshot();
                if (!canEdit(latest)) {
                    refresh();
                    return;
                }
                node.insertBefore(current.host, status);
                current.editor = module.mountRichTextEditor(current.host, fail);
                const Observer =
                    node.ownerDocument.defaultView?.MutationObserver;
                if (Observer && owner.validationTargetChanged) {
                    // The public editor assigns its ID after mounting the editable DOM.
                    const observer = new Observer(() => {
                        if (!validationTarget(current)) return;
                        observer.disconnect();
                        current.targetObserver = undefined;
                        current.reportedTarget = true;
                        owner.validationTargetChanged?.();
                    });
                    current.targetObserver = observer;
                    observer.observe(current.host, {
                        subtree: true,
                        childList: true,
                        attributes: true,
                        attributeFilter: ['id', 'role', 'contenteditable'],
                    });
                }
                render(current, latest);
            })
            .catch(fail);
    };

    const stop = binding.subscribe(refresh);
    return {
        node,
        editable: true,
        read: () => binding.getSnapshot().value ?? null,
        write: refresh,
        validationTarget: () => validationTarget(lease),
        setActive(value) {
            if (active === value) return;
            active = value;
            refresh();
        },
        destroy() {
            if (destroyed) return;
            destroyed = true;
            stop();
            retire();
            node.inert = true;
            node.hidden = true;
            title.textContent = '';
            status.textContent = '';
        },
    };
}
