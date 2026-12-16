import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Footer from '../src/components/footer/footer';
import * as legalHelpers from '../src/helpers/legalDocuments.functions';

let mockTolgeeLanguage = 'en';

vi.mock('@tolgee/react', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@tolgee/react')>();
    return {
        ...actual,
        useTranslate: () => ({
            t: (key: string, defaultValue?: string) => defaultValue || key,
        }),
        useTolgee: () => ({
            getLanguage: () => mockTolgeeLanguage,
        }),
    };
});

vi.mock('react-pdf', () => ({
    Document: ({
        file,
        children,
        onLoadError,
    }: {
        file?: string;
        children?: React.ReactNode;
        onLoadError?: (error: Error) => void;
    }) => (
        <div data-testid="mock-legal-pdf-document" data-file={file}>
            <button
                type="button"
                tabIndex={-1}
                data-testid="mock-trigger-load-error"
                onClick={() => onLoadError?.(new Error('Not found on CDN'))}
            >
                trigger error
            </button>
            {children}
        </div>
    ),
    Page: ({ pageNumber }: { pageNumber?: number }) => (
        <div data-testid="mock-legal-pdf-page" data-page={pageNumber}>
            Page {pageNumber}
        </div>
    ),
    pdfjs: {
        GlobalWorkerOptions: {
            workerSrc: '',
        },
    },
}));

describe('Footer Component', () => {
    const originalFetch = globalThis.fetch;
    let fetchSpy: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        mockTolgeeLanguage = 'en';
        localStorage.clear();
        vi.restoreAllMocks();
        fetchSpy = vi.fn();
        globalThis.fetch = fetchSpy;
    });

    afterEach(() => {
        globalThis.fetch = originalFetch;
        vi.restoreAllMocks();
    });

    it('renders EU logo and disclaimer text', () => {
        render(<Footer />);

        const euLogo = screen.getByAltText('Co-funded by the European Union');
        expect(euLogo).toBeInTheDocument();
        expect(screen.getByText(/Funded by the European Union/i)).toBeInTheDocument();
    });

    it('renders social icons and legal links with CDN URLs and a11y attributes without fetch or login', () => {
        render(<Footer />);

        expect(fetchSpy).not.toHaveBeenCalled();
        expect(screen.getByAltText('LinkedIn')).toBeInTheDocument();
        expect(screen.getByAltText('Instagram')).toBeInTheDocument();
        expect(screen.getByAltText('YouTube')).toBeInTheDocument();

        const privacyLink = screen.getByRole('link', { name: 'Privacy Policy' });
        const termsLink = screen.getByRole('link', { name: 'Terms of Use' });

        expect(privacyLink).toHaveAttribute('data-a11y-link', 'true');
        expect(termsLink).toHaveAttribute('data-a11y-link', 'true');
        expect(privacyLink).toHaveAttribute(
            'href',
            '/cdn/legal/privacy-policy/SeniorVigour_Privacy_Policy_en.pdf',
        );
        expect(termsLink).toHaveAttribute(
            'href',
            '/cdn/legal/terms-of-use/SeniorVigour_Terms_of_Use_en.pdf',
        );

        expect(screen.queryByTestId('footer-privacy-contact')).not.toBeInTheDocument();
        expect(screen.queryByText(/gdpr@seniorvigour/i)).not.toBeInTheDocument();
        expect(
            screen.queryByRole('link', { name: /gdpr@seniorvigour|data protection contact/i }),
        ).not.toBeInTheDocument();
    });

    it('interpolates PL CDN URLs when Tolgee language is pl', () => {
        mockTolgeeLanguage = 'pl';
        render(<Footer />);

        const privacyLink = screen.getByRole('link', { name: 'Privacy Policy' });
        const termsLink = screen.getByRole('link', { name: 'Terms of Use' });

        expect(privacyLink).toHaveAttribute(
            'href',
            '/cdn/legal/privacy-policy/SeniorVigour_Privacy_Policy_pl.pdf',
        );
        expect(termsLink).toHaveAttribute(
            'href',
            '/cdn/legal/terms-of-use/SeniorVigour_Terms_of_Use_pl.pdf',
        );

        expect(screen.queryByTestId('footer-privacy-contact')).not.toBeInTheDocument();
        expect(screen.queryByText(/gdpr@seniorvigour/i)).not.toBeInTheDocument();
    });

    it('interpolates ES CDN URL and falls back to EN in modal with fallback banner when ES PDF triggers onLoadError', async () => {
        mockTolgeeLanguage = 'es';
        render(<Footer />);

        const privacyLink = screen.getByRole('link', { name: 'Privacy Policy' });
        const expectedEsUrl =
            '/cdn/legal/privacy-policy/SeniorVigour_Privacy_Policy_es.pdf';
        const expectedEnUrl =
            '/cdn/legal/privacy-policy/SeniorVigour_Privacy_Policy_en.pdf';

        expect(privacyLink).toHaveAttribute('href', expectedEsUrl);

        fireEvent.click(privacyLink);

        const dialog = await screen.findByRole('dialog');
        expect(dialog).toBeInTheDocument();
        expect(screen.getByTestId('mock-legal-pdf-document')).toHaveAttribute(
            'data-file',
            expectedEsUrl,
        );

        // Simulate missing ES PDF on CDN -> modal automatically falls back to EN and shows notice
        fireEvent.click(screen.getByTestId('mock-trigger-load-error'));

        expect(screen.getByTestId('legal-modal-fallback-banner')).toBeInTheDocument();
        expect(screen.getByTestId('mock-legal-pdf-document')).toHaveAttribute(
            'data-file',
            expectedEnUrl,
        );

        const downloadSpy = vi
            .spyOn(legalHelpers, 'downloadLegalDocument')
            .mockImplementation(() => {});
        fireEvent.click(screen.getByRole('button', { name: /download pdf/i }));
        expect(downloadSpy).toHaveBeenCalledWith(
            expectedEnUrl,
            'SeniorVigour_Privacy_Policy_en.pdf',
        );
    });

    it('does not open modal on Ctrl+Click or Meta+Click so browser can open public PDF in new tab', () => {
        mockTolgeeLanguage = 'pl';
        render(<Footer />);

        const termsLink = screen.getByRole('link', { name: 'Terms of Use' });
        fireEvent.click(termsLink, { ctrlKey: true });
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

        fireEvent.click(termsLink, { metaKey: true });
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('closes modal via Escape key and keeps focus accessible', async () => {
        render(<Footer />);

        const termsLink = screen.getByRole('link', { name: 'Terms of Use' });
        termsLink.focus();
        fireEvent.click(termsLink);

        expect(await screen.findByRole('dialog')).toBeInTheDocument();

        fireEvent.keyDown(window, { key: 'Escape' });
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
});
