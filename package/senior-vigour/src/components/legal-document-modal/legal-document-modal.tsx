import {
    useCallback,
    useEffect,
    useId,
    useRef,
    useState,
    type FC,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslate } from '@tolgee/react';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';

import { useAccessibility } from '../../context/accessibility-context';
import { useCurrentLanguage } from '../../translations/useCurrentLanguage';
import {
    downloadLegalDocument,
    getLegalDocumentInfo,
    type LegalDocumentInfo,
} from '../../helpers/legalDocuments.functions';
import type { LegalDocumentType } from '../../types/rodo.contract';

import BtnNext from '../../assets/icons/right.svg';
import BtnPrev from '../../assets/icons/left.svg';
import BtnClose from '../../assets/icons/x.svg';
import BtnZoomIn from '../../assets/icons/plus.svg';
import BtnZoomOut from '../../assets/icons/minus.svg';
import BtnDownload from '../../assets/icons/download.svg';

import styles from './legal-document-modal.module.scss';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
).toString();

const ZOOM_MIN = 1;
const ZOOM_MAX = 2;
const ZOOM_STEP = 0.25;

export interface LegalDocumentModalProps {
    isOpen: boolean;
    documentType: LegalDocumentType | null;
    locale?: string;
    onClose: () => void;
    onFallbackUsed?: (documentType: LegalDocumentType, fallbackUsed: boolean) => void;
}

interface LegalDocumentModalDialogProps {
    docInfo: LegalDocumentInfo;
    activeFileUrl: string;
    activeFileName: string;
    isFallbackEn: boolean;
    onFallbackToEn: () => void;
    onClose: () => void;
}

const LegalDocumentModalDialog: FC<LegalDocumentModalDialogProps> = ({
    docInfo,
    activeFileUrl,
    activeFileName,
    isFallbackEn,
    onFallbackToEn,
    onClose,
}) => {
    const { t } = useTranslate();
    const { isPanelOpen: isA11yPanelOpen } = useAccessibility();
    const titleId = useId();

    const [numPages, setNumPages] = useState<number>(0);
    const [currentPage, setCurrentPage] = useState<number>(1);
    const [zoom, setZoom] = useState<number>(ZOOM_MIN);
    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [loadError, setLoadError] = useState<boolean>(false);
    const [viewerWidth, setViewerWidth] = useState<number>(595);

    const modalRef = useRef<HTMLDivElement | null>(null);
    const viewerRef = useRef<HTMLDivElement | null>(null);
    const previousActiveElementRef = useRef<HTMLElement | null>(null);

    useEffect(() => {
        const viewer = viewerRef.current;
        if (!viewer) return;

        const updateWidth = () => {
            const measured = viewer.clientWidth;
            if (measured > 0) {
                setViewerWidth(measured);
            }
        };

        updateWidth();

        let observer: ResizeObserver | null = null;
        if (typeof ResizeObserver !== 'undefined') {
            observer = new ResizeObserver(() => {
                updateWidth();
            });
            observer.observe(viewer);
        }

        window.addEventListener('resize', updateWidth);
        return () => {
            observer?.disconnect();
            window.removeEventListener('resize', updateWidth);
        };
    }, []);

    useEffect(() => {
        previousActiveElementRef.current =
            document.activeElement instanceof HTMLElement
                ? document.activeElement
                : null;
        modalRef.current?.focus();

        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        return () => {
            document.body.style.overflow = previousOverflow;
            const prev = previousActiveElementRef.current;
            previousActiveElementRef.current = null;
            if (prev && prev.isConnected) {
                prev.focus();
            }
        };
    }, []);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (isA11yPanelOpen) return;

            if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
                return;
            }

            if (e.key === 'Tab') {
                const modal = modalRef.current;
                if (!modal) return;
                const focusable = Array.from(
                    modal.querySelectorAll<HTMLElement>(
                        'button:not(:disabled):not([tabindex="-1"]), [href], [tabindex]:not([tabindex="-1"])',
                    ),
                ).filter((el) => {
                    const style = window.getComputedStyle(el);
                    return (
                        style.display !== 'none' &&
                        style.visibility !== 'hidden' &&
                        !el.closest('[hidden], [aria-hidden="true"]')
                    );
                });

                if (focusable.length === 0) return;
                const first = focusable[0];
                const last = focusable[focusable.length - 1];
                const active = document.activeElement;
                const isOutsideOrRoot = active === modal || !modal.contains(active);

                if (e.shiftKey) {
                    if (active === first || isOutsideOrRoot) {
                        e.preventDefault();
                        last.focus();
                    }
                } else if (active === last || isOutsideOrRoot) {
                    e.preventDefault();
                    first.focus();
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isA11yPanelOpen, onClose]);

    const handlePrevPage = useCallback(() => {
        setCurrentPage((prev) => Math.max(1, prev - 1));
    }, []);

    const handleNextPage = useCallback(() => {
        setCurrentPage((prev) => (numPages > 0 ? Math.min(numPages, prev + 1) : prev));
    }, [numPages]);

    const handleZoomOut = useCallback(() => {
        setZoom((prev) => Math.max(ZOOM_MIN, Number((prev - ZOOM_STEP).toFixed(2))));
    }, []);

    const handleZoomIn = useCallback(() => {
        setZoom((prev) => Math.min(ZOOM_MAX, Number((prev + ZOOM_STEP).toFixed(2))));
    }, []);

    const handleZoomReset = useCallback(() => {
        setZoom(ZOOM_MIN);
    }, []);

    const handleDownload = useCallback(() => {
        downloadLegalDocument(activeFileUrl, activeFileName);
    }, [activeFileUrl, activeFileName]);

    const handlePrint = useCallback(() => {
        window.print?.();
    }, []);

    const zoomPercent = `${Math.round(zoom * 100)}%`;
    const horizontalPadding = viewerWidth >= 768 ? 48 : 24;
    const basePageWidth = Math.max(
        240,
        Math.min(760, viewerWidth - horizontalPadding),
    );
    const canFallbackToEn = !isFallbackEn && docInfo.locale !== 'en';

    const modalMarkup = (
        <div
            className={styles.overlay}
            data-testid="legal-modal-overlay"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div
                ref={modalRef}
                className={styles.modal}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                tabIndex={-1}
                data-testid="legal-modal"
            >
                <div className={styles.header}>
                    <div className={styles.headerText}>
                        <h2 id={titleId} className={styles.title}>
                            {t(docInfo.titleKey, docInfo.defaultTitle)}
                        </h2>
                    </div>

                    <button
                        type="button"
                        className={styles.closeBtn}
                        onClick={onClose}
                        aria-label={t('legalModal.close', 'Close document preview')}
                        data-testid="legal-modal-close"
                    >
                        <img src={BtnClose} alt="" aria-hidden="true" />
                    </button>
                </div>

                {isFallbackEn && (
                    <div
                        className={styles.fallbackBanner}
                        role="status"
                        data-testid="legal-modal-fallback-banner"
                    >
                        {t(
                            'legalModal.fallbackEnNotice',
                            'This document is not yet available in your selected language. The English version is displayed below.',
                        )}
                    </div>
                )}

                <div
                    className={styles.toolbar}
                    role="toolbar"
                    aria-label={t('legalModal.toolbarLabel', 'Document controls')}
                >
                    <div className={styles.toolbarGroup}>
                        <button
                            type="button"
                            className={styles.iconBtn}
                            onClick={handlePrevPage}
                            disabled={currentPage <= 1 || numPages === 0 || loadError}
                            aria-label={t('legalModal.prevPage', 'Previous page')}
                            data-testid="legal-modal-prev-page"
                        >
                            <img src={BtnPrev} alt="" aria-hidden="true" />
                        </button>

                        <span
                            className={styles.indicatorText}
                            data-testid="legal-modal-page-indicator"
                        >
                            {currentPage} / {numPages || '—'}
                        </span>

                        <button
                            type="button"
                            className={styles.iconBtn}
                            onClick={handleNextPage}
                            disabled={numPages === 0 || currentPage >= numPages || loadError}
                            aria-label={t('legalModal.nextPage', 'Next page')}
                            data-testid="legal-modal-next-page"
                        >
                            <img src={BtnNext} alt="" aria-hidden="true" />
                        </button>
                    </div>

                    <div className={styles.toolbarGroup}>
                        <button
                            type="button"
                            className={styles.iconBtn}
                            onClick={handleZoomOut}
                            disabled={zoom <= ZOOM_MIN || loadError}
                            aria-label={t('legalModal.zoomOut', 'Zoom out')}
                            data-testid="legal-modal-zoom-out"
                        >
                            <img src={BtnZoomOut} alt="" aria-hidden="true" />
                        </button>

                        <button
                            type="button"
                            className={styles.zoomResetBtn}
                            onClick={handleZoomReset}
                            disabled={zoom === ZOOM_MIN || loadError}
                            aria-label={t('legalModal.zoomReset', 'Reset zoom')}
                            data-testid="legal-modal-zoom-reset"
                        >
                            {zoomPercent}
                        </button>

                        <button
                            type="button"
                            className={styles.iconBtn}
                            onClick={handleZoomIn}
                            disabled={zoom >= ZOOM_MAX || loadError}
                            aria-label={t('legalModal.zoomIn', 'Zoom in')}
                            data-testid="legal-modal-zoom-in"
                        >
                            <img src={BtnZoomIn} alt="" aria-hidden="true" />
                        </button>
                    </div>

                    <div className={styles.actionsGroup}>
                        <button
                            type="button"
                            className={styles.downloadBtn}
                            onClick={handleDownload}
                            data-testid="legal-modal-download"
                        >
                            <img src={BtnDownload} alt="" aria-hidden="true" />
                            <span>{t('legalModal.downloadPdf', 'Download PDF')}</span>
                        </button>

                        <button
                            type="button"
                            className={styles.printBtn}
                            onClick={handlePrint}
                            data-testid="legal-modal-print"
                        >
                            {t('legalModal.print', 'Print')}
                        </button>

                        <a
                            href={activeFileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.openTabLink}
                            data-a11y-link="true"
                            data-testid="legal-modal-open-tab"
                        >
                            {t('legalModal.openInNewTab', 'Open in new tab')}
                        </a>
                    </div>
                </div>

                <div ref={viewerRef} className={styles.viewer} data-testid="legal-modal-viewer">
                    {isLoading && !loadError && (
                        <p className={styles.loadingNotice} role="status">
                            {t('legalModal.loading', 'Loading document...')}
                        </p>
                    )}

                    {loadError ? (
                        <div className={styles.errorBox} role="alert" data-testid="legal-modal-error">
                            <p className={styles.errorText}>
                                {t(
                                    'legalModal.loadError',
                                    'Unable to display the PDF preview. You can still download or open the document using the links below.',
                                )}
                            </p>
                            <div className={styles.errorLinks}>
                                <a
                                    href={activeFileUrl}
                                    download={activeFileName}
                                    className={styles.errorDownloadLink}
                                    data-a11y-link="true"
                                    data-testid="legal-modal-error-download"
                                >
                                    {t('legalModal.downloadPdf', 'Download PDF')}
                                </a>
                                <a
                                    href={activeFileUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={styles.openTabLink}
                                    data-a11y-link="true"
                                >
                                    {t('legalModal.openInNewTab', 'Open in new tab')}
                                </a>
                            </div>
                        </div>
                    ) : (
                        <Document
                            file={activeFileUrl}
                            className={styles.documentContainer}
                            loading={null}
                            onLoadSuccess={({ numPages: total }) => {
                                setNumPages(total);
                                setIsLoading(false);
                                setLoadError(false);
                            }}
                            onLoadError={() => {
                                if (canFallbackToEn) {
                                    onFallbackToEn();
                                    return;
                                }
                                setLoadError(true);
                                setIsLoading(false);
                            }}
                        >
                            <div className={styles.pageWrapper}>
                                <Page
                                    pageNumber={currentPage}
                                    width={basePageWidth}
                                    scale={zoom}
                                    renderAnnotationLayer
                                    renderTextLayer
                                />
                            </div>
                        </Document>
                    )}
                </div>
            </div>
        </div>
    );

    return typeof document !== 'undefined'
        ? createPortal(modalMarkup, document.body)
        : modalMarkup;
};

const LegalDocumentModal: FC<LegalDocumentModalProps> = ({
    isOpen,
    documentType,
    locale,
    onClose,
    onFallbackUsed,
}) => {
    const currentLanguage = useCurrentLanguage();
    const [fallbackState, setFallbackState] = useState<{
        key: string;
        active: boolean;
    }>({ key: '', active: false });

    const activeLocale = locale || currentLanguage;
    const resetKey = `${isOpen}:${documentType ?? ''}:${activeLocale}`;

    if (!isOpen || !documentType) {
        return null;
    }

    const docInfo = getLegalDocumentInfo(documentType, activeLocale);
    const isFallbackEn =
        fallbackState.key === resetKey &&
        fallbackState.active &&
        docInfo.locale !== 'en';
    const activeFileUrl = isFallbackEn ? docInfo.englishFileUrl : docInfo.fileUrl;
    const activeFileName = isFallbackEn
        ? docInfo.englishFileName
        : docInfo.fileName;

    return (
        <LegalDocumentModalDialog
            key={activeFileUrl}
            docInfo={docInfo}
            activeFileUrl={activeFileUrl}
            activeFileName={activeFileName}
            isFallbackEn={isFallbackEn}
            onFallbackToEn={() => {
                setFallbackState({ key: resetKey, active: true });
                onFallbackUsed?.(documentType, true);
            }}
            onClose={onClose}
        />
    );
};

export default LegalDocumentModal;
