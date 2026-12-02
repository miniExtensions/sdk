import { Component, createElement, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { RichTextField } from '@miniextensions/sdk/react';
import type { RichTextEditorModule } from './boundRichText.js';

type BoundaryProps = {
    children: ReactNode;
    onError(error: unknown): void;
};

class RichTextErrorBoundary extends Component<
    BoundaryProps,
    { failed: boolean }
> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    componentDidCatch(error: unknown) {
        this.props.onError(error);
    }

    render() {
        return this.state.failed ? null : this.props.children;
    }
}

export const mountRichTextEditor: RichTextEditorModule['mountRichTextEditor'] =
    (host, onError) => {
        const root = createRoot(host);
        return {
            render(props) {
                root.render(
                    createElement(RichTextErrorBoundary, {
                        onError,
                        children: createElement(RichTextField, props),
                    })
                );
            },
            destroy() {
                // A draft write may retire the host inside an editor event.
                queueMicrotask(() => root.unmount());
            },
        };
    };
