import {
    Component,
    createElement as h,
    createContext,
    useContext,
    useRef,
    type Context,
    type MouseEventHandler,
    type ReactElement,
    type RefObject,
} from 'react';
import { CompleteQuillHTMLRenderer } from './html/CompleteQuillHTMLRenderer.js';

/** Presentation facts only. The page lifecycle and canonical fields stay outside this view. */
export type FormPageNavigationDescriptor = {
    title: string | null;
    description: string | null;
    fieldIds: readonly string[];
    hidden: boolean;
};

export type CompleteFormPageNavigationProps = {
    pages: readonly FormPageNavigationDescriptor[];
    activePageIndex: number;
    /** An admitted authoring action; absent on ordinary public forms. */
    onSelectTitle?: () => void;
    progressTestId?: string;
    progressItemTestId?: string;
    progressLabel?: string;
    formatProgressValue?: (currentStep: number, totalSteps: number) => string;
    className?: string;
};

export type FormPageKeyboardFocus =
    | ({ button: HTMLButtonElement; root: Node } & (
          | { direction: 'next' }
          | { direction: 'back'; fields: HTMLDivElement | null }
      ))
    | null;

export const FormPageKeyboardFocusContext: Context<FormPageKeyboardFocus> =
    createContext<FormPageKeyboardFocus>(null);

const nonAnswerInputTypes = new Set([
    'hidden',
    'button',
    'submit',
    'reset',
    'image',
]);

function firstEditableAnswer(fields: HTMLDivElement | null) {
    if (!fields?.isConnected) return undefined;
    return Array.from(
        fields.querySelectorAll<
            HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
        >('input, select, textarea')
    ).find((field) => {
        if (
            nonAnswerInputTypes.has(field.type) ||
            field.tabIndex < 0 ||
            field.matches(':disabled, [readonly], [aria-readonly="true"]') ||
            field.closest(
                '[hidden], [inert], [aria-hidden="true"], [aria-disabled="true"]'
            ) ||
            field.getClientRects().length === 0
        )
            return false;
        const visibility =
            field.ownerDocument.defaultView?.getComputedStyle(field).visibility;
        return visibility !== 'hidden' && visibility !== 'collapse';
    });
}

type FormPageFocusProps = {
    activePage: FormPageNavigationDescriptor | undefined;
    activePageIndex: number;
    canSelectTitle: boolean;
    heading: RefObject<HTMLHeadingElement | null>;
    keyboardFocus: FormPageKeyboardFocus;
    children?: ReactElement | null;
};

function activeInRoot(root: Node) {
    return 'activeElement' in root ? root.activeElement : null;
}

class FormPageFocus extends Component<FormPageFocusProps> {
    getSnapshotBeforeUpdate(before: FormPageFocusProps): boolean | null {
        const { activePage, activePageIndex, canSelectTitle, keyboardFocus } =
            this.props;
        if (
            !keyboardFocus ||
            keyboardFocus === before.keyboardFocus ||
            !activePage ||
            activePage.hidden ||
            canSelectTitle
        )
            return null;
        const movedInRequestedDirection =
            keyboardFocus.direction === 'back'
                ? activePageIndex < before.activePageIndex
                : activePageIndex > before.activePageIndex;
        // A rejected request cannot be reused by a later page publication.
        if (!movedInRequestedDirection) return null;
        return activeInRoot(keyboardFocus.root) === keyboardFocus.button;
    }

    componentDidUpdate(
        _before: FormPageFocusProps,
        _state: unknown,
        ownedBeforeUpdate: boolean | null
    ) {
        const { activePage, activePageIndex, heading, keyboardFocus } =
            this.props;
        if (!keyboardFocus || ownedBeforeUpdate == null) return;
        const { button, root } = keyboardFocus;
        const document = button.ownerDocument;
        const active = activeInRoot(root);
        // Next can become Save, and Back disappears on the first page. In
        // shadow DOM, fallback focus only counts if this commit removed the
        // previously focused button without giving focus to another control.
        const documentFallback =
            root === document &&
            active === document.body &&
            (keyboardFocus.direction === 'next' || !button.isConnected);
        const removedFocusedButton =
            root !== document &&
            active == null &&
            ownedBeforeUpdate &&
            !button.isConnected &&
            (document.activeElement === document.body ||
                ('host' in root && document.activeElement === root.host));
        if (active !== button && !documentFallback && !removedFocusedButton)
            return;
        const destination =
            heading.current ??
            (keyboardFocus.direction === 'back' &&
            activePageIndex === 0 &&
            activePage?.title == null &&
            activePage?.description == null
                ? firstEditableAnswer(keyboardFocus.fields)
                : undefined);
        if (destination?.isConnected && destination.getRootNode() === root)
            destination.focus({ preventScroll: true });
    }

    render() {
        return this.props.children;
    }
}

/** Complete progress, current title and HTML description without a second page index. */
export function CompleteFormPageNavigation({
    pages,
    activePageIndex,
    onSelectTitle,
    progressTestId = 'form-page-progress',
    progressItemTestId = 'form-page-progress-item',
    progressLabel = 'Form progress',
    formatProgressValue = (currentStep, totalSteps) =>
        `Step ${currentStep} of ${totalSteps}`,
    className,
}: CompleteFormPageNavigationProps): ReactElement | null {
    const activePage = pages[activePageIndex];
    const keyboardFocus = useContext(FormPageKeyboardFocusContext);
    const heading = useRef<HTMLHeadingElement>(null);
    const canSelectTitle =
        onSelectTitle != null && (activePage?.fieldIds.length ?? 0) > 0;
    const focusProps = {
        activePage,
        activePageIndex,
        canSelectTitle,
        heading,
        keyboardFocus,
    };

    if (
        !activePage ||
        (activePage.title == null && activePage.description == null)
    )
        return h(FormPageFocus, focusProps);
    const visibleSections = pages
        .map((page, index) => ({ page, index }))
        .filter(
            ({ page }) =>
                !page.hidden && (page.title != null || page.description != null)
        );
    const currentStep = visibleSections.filter(
        ({ index }) => index <= activePageIndex
    ).length;
    const totalSteps = visibleSections.length;
    const presentation = h(
        'div',
        {
            className: ['mx-sdk-form-pages', className]
                .filter(Boolean)
                .join(' '),
        },
        totalSteps > 1
            ? h(
                  'div',
                  {
                      className: 'mx-sdk-form-pages-progress',
                      role: 'progressbar',
                      'aria-label': progressLabel,
                      'aria-valuemin': 0,
                      'aria-valuenow': currentStep,
                      'aria-valuemax': totalSteps,
                      'aria-valuetext': formatProgressValue(
                          currentStep,
                          totalSteps
                      ),
                      'data-testid': progressTestId,
                  },
                  visibleSections.map(({ index }) =>
                      h('div', {
                          key: index,
                          className: `mx-sdk-form-pages-progress-item${
                              index <= activePageIndex
                                  ? ' mx-sdk-form-pages-progress-item--reached bg-theme-600'
                                  : ' bg-gray-200'
                          }`,
                          'aria-hidden': true,
                          'data-testid': progressItemTestId,
                      })
                  )
              )
            : null,
        activePage.title != null
            ? h(
                  'h2',
                  {
                      className: 'mx-sdk-form-pages-title',
                      ref: heading,
                      tabIndex: canSelectTitle ? undefined : -1,
                  },
                  canSelectTitle
                      ? h(
                            'button',
                            {
                                type: 'button',
                                className: 'mx-sdk-form-pages-select-title',
                                onClick: onSelectTitle,
                            },
                            activePage.title
                        )
                      : activePage.title
              )
            : null,
        activePage.description != null
            ? h(
                  'div',
                  { className: 'mx-sdk-form-pages-description' },
                  h(CompleteQuillHTMLRenderer, {
                      html: activePage.description,
                  })
              )
            : null
    );
    return h(FormPageFocus, focusProps, presentation);
}

export type FormPageNavigationButtonProps = {
    direction: 'back' | 'next';
    label: string;
    loading?: boolean;
    disabled?: boolean;
    onClick?: MouseEventHandler<HTMLButtonElement>;
    /** Associate with the existing host form even when rendered outside it. */
    form?: string;
    type?: 'button' | 'submit';
    className?: string;
};

/** Back is a command; Next keeps the host form as the sole submit route. */
export function FormPageNavigationButton({
    direction,
    label,
    loading = false,
    disabled = false,
    onClick,
    form,
    type = direction === 'next' ? 'submit' : 'button',
    className,
}: FormPageNavigationButtonProps): ReactElement {
    const chevron = h(
        'svg',
        {
            viewBox: '0 0 24 24',
            fill: 'currentColor',
            className: 'mx-sdk-form-page-button-icon',
            'aria-hidden': true,
        },
        h('path', {
            fillRule: 'evenodd',
            d:
                direction === 'back'
                    ? 'M7.72 12.53a.75.75 0 0 1 0-1.06l7.5-7.5a.75.75 0 1 1 1.06 1.06L9.31 12l6.97 6.97a.75.75 0 1 1-1.06 1.06l-7.5-7.5Z'
                    : 'M16.28 11.47a.75.75 0 0 1 0 1.06l-7.5 7.5a.75.75 0 0 1-1.06-1.06L14.69 12 7.72 5.03a.75.75 0 1 1 1.06-1.06l7.5 7.5Z',
            clipRule: 'evenodd',
        })
    );
    const indicator = loading
        ? h(
              'svg',
              {
                  viewBox: '0 0 24 24',
                  fill: 'none',
                  className:
                      'mx-sdk-form-page-button-icon mx-sdk-form-page-button-spinner',
                  'aria-hidden': true,
              },
              h('circle', {
                  cx: 12,
                  cy: 12,
                  r: 10,
                  stroke: 'currentColor',
                  strokeWidth: 4,
                  opacity: 0.25,
              }),
              h('path', {
                  fill: 'currentColor',
                  opacity: 0.75,
                  d: 'M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4Z',
              })
          )
        : chevron;
    return h(
        'button',
        {
            type,
            form,
            onClick,
            disabled: disabled || loading,
            'aria-label': label,
            'aria-busy': loading || undefined,
            className: [
                'mx-sdk-form-page-button',
                `mx-sdk-form-page-button--${direction}`,
                className,
            ]
                .filter(Boolean)
                .join(' '),
        },
        direction === 'back' ? indicator : null,
        h('span', null, label),
        direction === 'next' ? indicator : null
    );
}
