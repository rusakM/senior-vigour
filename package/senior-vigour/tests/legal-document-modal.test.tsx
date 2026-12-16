import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import LegalDocumentModal from '../src/components/legal-document-modal/legal-document-modal';
import {
    downloadLegalDocument,
    getLegalDocumentInfo,
    normalizeLegalLocale,
} from '../src/helpers/legalDocuments.functions';
import * as legalHelpers from '../src/helpers/legalDocuments.functions';
import { LegalDocumentTypeEnum } from '../src/types/rodo.contract';

vi.mock('@tolgee/react', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@tolgee/react')>();
    return {
        ...actual,
        useTranslate: () => ({
            t: (key: string, defaultValue?: string) => {
                if (key === 'legalModal.titles.privacyPolicy') {
                    return 'Translated Privacy Policy';
                }
                return defaultValue || key;
            },
        }),
        useTolgee: () => ({
            getLanguage: () => 'en',
        }),
    };
});

let mockPdfShouldFail = false;
let mockPdfNumPages = 3;

vi.mock('react-pdf', () => ({
    Document: ({
        file,
        children,
        onLoadSuccess,
        onLoadError,
    }: {
        file?: string;
        children?: React.ReactNode;
        onLoadSuccess?: (info: { numPages: number }) => void;
        onLoadError?: (error: Error) => void;
    }) => {
        return (
            <div data-testid="mock-legal-pdf-document" data-file={file}>
                <button
                    type="button"
                    tabIndex={-1}
                    data-testid="mock-trigger-load-success"
                    onClick={() => onLoadSuccess?.({ numPages: mockPdfNumPages })}
                >
                    trigger success
                </button>
                <button
                    type="button"
                    tabIndex={-1}
                    data-testid="mock-trigger-load-error"
                    onClick={() => onLoadError?.(new Error('Failed to load PDF'))}
                >
                    trigger error
                </button>
                {!mockPdfShouldFail && children}
            </div>
        );
    },
    Page: ({
        pageNumber,
        scale,
        width,
    }: {
        pageNumber?: number;
        scale?: number;
        width?: number;
    }) => (
        <div
            data-testid="mock-legal-pdf-page"
            data-page={pageNumber}
            data-scale={scale}
            data-width={width}
        >
            Page {pageNumber}
        </div>
    ),
    pdfjs: {
        GlobalWorkerOptions: {
            workerSrc: '',
        },
    },
}));

describe('legalDocuments.functions', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.restoreAllMocks();
    });

    it('normalizes locale codes cleanly and builds interpolated CDN URLs for en, pl, and es', () => {
        expect(normalizeLegalLocale('pl-PL')).toBe('pl');
        expect(normalizeLegalLocale('EN_US')).toBe('en');
        expect(normalizeLegalLocale('')).toBe('en');

        const enPrivacy = getLegalDocumentInfo(LegalDocumentTypeEnum.PRIVACY_POLICY, 'en');
        expect(enPrivacy).toEqual({
            type: LegalDocumentTypeEnum.PRIVACY_POLICY,
            locale: 'en',
            fileName: 'SeniorVigour_Privacy_Policy_en.pdf',
            fileUrl: '/cdn/legal/privacy-policy/SeniorVigour_Privacy_Policy_en.pdf',
            englishFileName: 'SeniorVigour_Privacy_Policy_en.pdf',
            englishFileUrl: '/cdn/legal/privacy-policy/SeniorVigour_Privacy_Policy_en.pdf',
            titleKey: 'legalModal.titles.privacyPolicy',
            defaultTitle: 'Privacy Policy',
        });

        const plTerms = getLegalDocumentInfo(LegalDocumentTypeEnum.TERMS_OF_USE, 'pl-PL');
        expect(plTerms).toEqual({
            type: LegalDocumentTypeEnum.TERMS_OF_USE,
            locale: 'pl',
            fileName: 'SeniorVigour_Terms_of_Use_pl.pdf',
            fileUrl: '/cdn/legal/terms-of-use/SeniorVigour_Terms_of_Use_pl.pdf',
            englishFileName: 'SeniorVigour_Terms_of_Use_en.pdf',
            englishFileUrl: '/cdn/legal/terms-of-use/SeniorVigour_Terms_of_Use_en.pdf',
            titleKey: 'legalModal.titles.termsOfUse',
            defaultTitle: 'Terms of Use',
        });

        const esPrivacy = getLegalDocumentInfo(LegalDocumentTypeEnum.PRIVACY_POLICY, 'es');
        expect(esPrivacy).toEqual({
            type: LegalDocumentTypeEnum.PRIVACY_POLICY,
            locale: 'es',
            fileName: 'SeniorVigour_Privacy_Policy_es.pdf',
            fileUrl: '/cdn/legal/privacy-policy/SeniorVigour_Privacy_Policy_es.pdf',
            englishFileName: 'SeniorVigour_Privacy_Policy_en.pdf',
            englishFileUrl: '/cdn/legal/privacy-policy/SeniorVigour_Privacy_Policy_en.pdf',
            titleKey: 'legalModal.titles.privacyPolicy',
            defaultTitle: 'Privacy Policy',
        });
    });

    it('creates and clicks download link with exact fileUrl and fileName', () => {
        const clickSpy = vi.fn();
        const setAttributeSpy = vi.fn();
        const mockAnchor = {
            href: '',
            setAttribute: setAttributeSpy,
            click: clickSpy,
        } as unknown as HTMLAnchorElement;

        const createSpy = vi.spyOn(document, 'createElement').mockReturnValue(mockAnchor);
        const appendSpy = vi.spyOn(document.body, 'appendChild').mockImplementation(() => mockAnchor);
        const removeSpy = vi.spyOn(document.body, 'removeChild').mockImplementation(() => mockAnchor);

        downloadLegalDocument(
            '/cdn/legal/privacy-policy/SeniorVigour_Privacy_Policy_pl.pdf',
            'SeniorVigour_Privacy_Policy_pl.pdf',
        );

        expect(createSpy).toHaveBeenCalledWith('a');
        expect(mockAnchor.href).toBe('/cdn/legal/privacy-policy/SeniorVigour_Privacy_Policy_pl.pdf');
        expect(setAttributeSpy).toHaveBeenCalledWith('download', 'SeniorVigour_Privacy_Policy_pl.pdf');
        expect(appendSpy).toHaveBeenCalledWith(mockAnchor);
        expect(clickSpy).toHaveBeenCalledTimes(1);
        expect(removeSpy).toHaveBeenCalledWith(mockAnchor);
    });
});

describe('LegalDocumentModal Component', () => {
    const originalFetch = globalThis.fetch;
    let fetchSpy: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        vi.restoreAllMocks();
        fetchSpy = vi.fn();
        globalThis.fetch = fetchSpy;
        mockPdfShouldFail = false;
        mockPdfNumPages = 3;
    });

    afterEach(() => {
        globalThis.fetch = originalFetch;
        vi.restoreAllMocks();
    });

    it('does not render when closed or documentType is null', () => {
        const { rerender } = render(
            <LegalDocumentModal
                isOpen={false}
                documentType={LegalDocumentTypeEnum.PRIVACY_POLICY}
                onClose={vi.fn()}
            />,
        );
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

        rerender(
            <LegalDocumentModal
                isOpen={true}
                documentType={null}
                onClose={vi.fn()}
            />,
        );
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('renders dialog with Tolgee title, no manifest fetch, PDF preview, Open in new tab link, and Download PDF button', () => {
        render(
            <LegalDocumentModal
                isOpen={true}
                documentType={LegalDocumentTypeEnum.PRIVACY_POLICY}
                locale="pl"
                onClose={vi.fn()}
            />,
        );

        expect(fetchSpy).not.toHaveBeenCalled();

        const dialog = screen.getByRole('dialog');
        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(screen.getByRole('heading', { name: 'Translated Privacy Policy' })).toBeInTheDocument();
        expect(screen.queryByTestId('legal-modal-fallback-banner')).not.toBeInTheDocument();

        const expectedUrl =
            '/cdn/legal/privacy-policy/SeniorVigour_Privacy_Policy_pl.pdf';
        expect(screen.getByTestId('mock-legal-pdf-document')).toHaveAttribute('data-file', expectedUrl);

        const openLink = screen.getByRole('link', { name: /open in new tab/i });
        expect(openLink).toHaveAttribute('href', expectedUrl);
        expect(openLink).toHaveAttribute('target', '_blank');
        expect(openLink).toHaveAttribute('rel', 'noopener noreferrer');
        expect(openLink).toHaveAttribute('data-a11y-link', 'true');

        const downloadSpy = vi
            .spyOn(legalHelpers, 'downloadLegalDocument')
            .mockImplementation(() => {});
        const downloadBtn = screen.getByRole('button', { name: /download pdf/i });
        fireEvent.click(downloadBtn);
        expect(downloadSpy).toHaveBeenCalledWith(
            expectedUrl,
            'SeniorVigour_Privacy_Policy_pl.pdf',
        );
    });

    it('renders Print button and calls window.print() when clicked', () => {
        const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});

        render(
            <LegalDocumentModal
                isOpen={true}
                documentType={LegalDocumentTypeEnum.PRIVACY_POLICY}
                locale="en"
                onClose={vi.fn()}
            />,
        );

        const printBtn = screen.getByTestId('legal-modal-print');
        expect(printBtn).toHaveTextContent('Print');
        fireEvent.click(printBtn);
        expect(printSpy).toHaveBeenCalledTimes(1);
    });

    it('automatically falls back to English and shows fallback banner when non-English PDF fails to load, then shows error if English also fails', () => {
        const onFallbackUsed = vi.fn();
        const { rerender } = render(
            <LegalDocumentModal
                isOpen={true}
                documentType={LegalDocumentTypeEnum.PRIVACY_POLICY}
                locale="es"
                onClose={vi.fn()}
                onFallbackUsed={onFallbackUsed}
            />,
        );

        const esUrl = '/cdn/legal/privacy-policy/SeniorVigour_Privacy_Policy_es.pdf';
        const enUrl = '/cdn/legal/privacy-policy/SeniorVigour_Privacy_Policy_en.pdf';

        expect(screen.getByTestId('mock-legal-pdf-document')).toHaveAttribute('data-file', esUrl);
        expect(screen.queryByTestId('legal-modal-fallback-banner')).not.toBeInTheDocument();

        // Simulate missing ES PDF on CDN -> auto-switch to EN with fallback banner
        fireEvent.click(screen.getByTestId('mock-trigger-load-error'));

        expect(onFallbackUsed).toHaveBeenCalledWith(LegalDocumentTypeEnum.PRIVACY_POLICY, true);
        expect(screen.getByTestId('legal-modal-fallback-banner')).toBeInTheDocument();
        expect(screen.getByTestId('mock-legal-pdf-document')).toHaveAttribute('data-file', enUrl);
        expect(screen.getByRole('link', { name: /open in new tab/i })).toHaveAttribute('href', enUrl);
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();

        const downloadSpy = vi
            .spyOn(legalHelpers, 'downloadLegalDocument')
            .mockImplementation(() => {});
        fireEvent.click(screen.getByRole('button', { name: /download pdf/i }));
        expect(downloadSpy).toHaveBeenCalledWith(
            enUrl,
            'SeniorVigour_Privacy_Policy_en.pdf',
        );

        // If EN PDF also fails -> show accessible error box with EN download link
        mockPdfShouldFail = true;
        fireEvent.click(screen.getByTestId('mock-trigger-load-error'));

        const errorBox = screen.getByRole('alert');
        expect(errorBox).toHaveTextContent(/unable to display the pdf preview/i);
        expect(screen.getByTestId('legal-modal-error-download')).toHaveAttribute('href', enUrl);

        // Changing documentType resets fallback back to requested locale
        mockPdfShouldFail = false;
        rerender(
            <LegalDocumentModal
                isOpen={true}
                documentType={LegalDocumentTypeEnum.TERMS_OF_USE}
                locale="es"
                onClose={vi.fn()}
            />,
        );

        expect(screen.queryByTestId('legal-modal-fallback-banner')).not.toBeInTheDocument();
        expect(screen.getByTestId('mock-legal-pdf-document')).toHaveAttribute(
            'data-file',
            '/cdn/legal/terms-of-use/SeniorVigour_Terms_of_Use_es.pdf',
        );
    });

    it('supports pagination across pages and zoom from 100% to 200%', () => {
        render(
            <LegalDocumentModal
                isOpen={true}
                documentType={LegalDocumentTypeEnum.PRIVACY_POLICY}
                locale="en"
                onClose={vi.fn()}
            />,
        );

        fireEvent.click(screen.getByTestId('mock-trigger-load-success'));

        const prevBtn = screen.getByTestId('legal-modal-prev-page');
        const nextBtn = screen.getByTestId('legal-modal-next-page');
        expect(prevBtn).toBeDisabled();
        expect(nextBtn).not.toBeDisabled();
        expect(screen.getByTestId('legal-modal-page-indicator')).toHaveTextContent('1 / 3');
        expect(screen.getByTestId('mock-legal-pdf-page')).toHaveAttribute('data-page', '1');

        fireEvent.click(nextBtn);
        expect(screen.getByTestId('legal-modal-page-indicator')).toHaveTextContent('2 / 3');
        expect(screen.getByTestId('mock-legal-pdf-page')).toHaveAttribute('data-page', '2');
        expect(prevBtn).not.toBeDisabled();

        fireEvent.click(nextBtn);
        expect(screen.getByTestId('legal-modal-page-indicator')).toHaveTextContent('3 / 3');
        expect(nextBtn).toBeDisabled();

        fireEvent.click(prevBtn);
        expect(screen.getByTestId('legal-modal-page-indicator')).toHaveTextContent('2 / 3');

        const zoomOutBtn = screen.getByTestId('legal-modal-zoom-out');
        const zoomInBtn = screen.getByTestId('legal-modal-zoom-in');
        const zoomResetBtn = screen.getByTestId('legal-modal-zoom-reset');

        expect(zoomOutBtn).toBeDisabled();
        expect(zoomResetBtn).toHaveTextContent('100%');
        expect(screen.getByTestId('mock-legal-pdf-page')).toHaveAttribute('data-scale', '1');

        fireEvent.click(zoomInBtn);
        expect(zoomResetBtn).toHaveTextContent('125%');
        expect(screen.getByTestId('mock-legal-pdf-page')).toHaveAttribute('data-scale', '1.25');
        expect(zoomOutBtn).not.toBeDisabled();

        fireEvent.click(zoomInBtn);
        fireEvent.click(zoomInBtn);
        fireEvent.click(zoomInBtn);
        expect(zoomResetBtn).toHaveTextContent('200%');
        expect(zoomInBtn).toBeDisabled();
        expect(screen.getByTestId('mock-legal-pdf-page')).toHaveAttribute('data-scale', '2');

        fireEvent.click(zoomResetBtn);
        expect(zoomResetBtn).toHaveTextContent('100%');
        expect(zoomOutBtn).toBeDisabled();
    });

    it('renders accessible error state with direct CDN download link when English PDF loading fails', () => {
        mockPdfShouldFail = true;

        render(
            <LegalDocumentModal
                isOpen={true}
                documentType={LegalDocumentTypeEnum.PRIVACY_POLICY}
                locale="en"
                onClose={vi.fn()}
            />,
        );

        fireEvent.click(screen.getByTestId('mock-trigger-load-error'));

        const errorBox = screen.getByRole('alert');
        expect(errorBox).toHaveTextContent(/unable to display the pdf preview/i);

        const fallbackDownload = screen.getByTestId('legal-modal-error-download');
        expect(fallbackDownload).toHaveAttribute(
            'href',
            '/cdn/legal/privacy-policy/SeniorVigour_Privacy_Policy_en.pdf',
        );
        expect(fallbackDownload).toHaveAttribute('data-a11y-link', 'true');
    });

    it('handles Escape key, backdrop click, close button, and restores focus on close', async () => {
        const opener = document.createElement('button');
        opener.textContent = 'Open Modal';
        document.body.appendChild(opener);
        opener.focus();

        const onClose = vi.fn();

        const { unmount } = render(
            <LegalDocumentModal
                isOpen={true}
                documentType={LegalDocumentTypeEnum.PRIVACY_POLICY}
                locale="en"
                onClose={onClose}
            />,
        );

        await waitFor(() => {
            expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
        });

        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByTestId('legal-modal-close'));
        expect(onClose).toHaveBeenCalledTimes(2);

        fireEvent.click(screen.getByTestId('legal-modal-overlay'));
        expect(onClose).toHaveBeenCalledTimes(3);

        unmount();
        expect(opener).toHaveFocus();
        opener.remove();
    });

    it('traps Tab and Shift+Tab focus inside the modal dialog', async () => {
        render(
            <LegalDocumentModal
                isOpen={true}
                documentType={LegalDocumentTypeEnum.PRIVACY_POLICY}
                locale="en"
                onClose={vi.fn()}
            />,
        );

        const dialog = screen.getByRole('dialog');
        await waitFor(() => {
            expect(dialog).toHaveFocus();
        });

        const closeBtn = screen.getByTestId('legal-modal-close');
        const openTabLink = screen.getByTestId('legal-modal-open-tab');

        fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
        expect(openTabLink).toHaveFocus();

        fireEvent.keyDown(window, { key: 'Tab' });
        expect(closeBtn).toHaveFocus();

        fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
        expect(openTabLink).toHaveFocus();
    });

    it('renders into document.body via portal and adapts PDF page width to narrow mobile viewports', () => {
        const { container } = render(
            <footer style={{ position: 'relative', zIndex: 1 }}>
                <LegalDocumentModal
                    isOpen={true}
                    documentType={LegalDocumentTypeEnum.PRIVACY_POLICY}
                    locale="en"
                    onClose={vi.fn()}
                />
            </footer>,
        );

        const overlay = screen.getByTestId('legal-modal-overlay');
        expect(overlay.parentElement).toBe(document.body);
        expect(container.querySelector('[data-testid="legal-modal-overlay"]')).toBeNull();

        const viewer = screen.getByTestId('legal-modal-viewer');
        Object.defineProperty(viewer, 'clientWidth', {
            configurable: true,
            value: 402,
        });
        fireEvent(window, new Event('resize'));

        expect(screen.getByTestId('mock-legal-pdf-page')).toHaveAttribute(
            'data-width',
            '378',
        );
    });
});
