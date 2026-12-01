export function applyQuillLinkPolicy(content: ParentNode): void {
    for (const link of content.querySelectorAll('a')) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
    }
}
