export function createPhoneCountryEditor(
    value: string | null,
    defaultCountry?: string
): {
    countries: readonly { value: string; label: string }[];
    getSnapshot(): { value: string | null; country: string; text: string };
    input(element: HTMLInputElement): void;
    keyDown(element: HTMLInputElement, event: KeyboardEvent): void;
    selectCountry(country: string): void;
};
