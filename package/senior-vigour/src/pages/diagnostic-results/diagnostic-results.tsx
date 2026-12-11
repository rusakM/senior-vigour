import { type FC, useState, useEffect, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslate } from '@tolgee/react';

import BackgroundShapes from '../../components/background-shapes/background-shapes';
import Footer from '../../components/footer/footer';
import { AccessibilityTrigger } from '../../components/accessibility-widget/accessibility-widget';
import DiagnosticBanner from './components/diagnostic-banner/diagnostic-banner';
import CategoryAccordion from './components/category-accordion/category-accordion';
import NotFound from '../not-found/not-found';
import {
    DIAGNOSTIC_CATEGORIES_CONFIG,
    getCompetenceLevel,
} from './diagnostic-results.constants';

import { constantsUrls } from '../../helpers/constants';
import { useAppDispatch, useAppSelector } from '../../redux/hooks';
import {
    selectActivePoll,
    selectPollQuestions,
    selectPollError,
} from '../../redux/poll/poll.selectors';
import { selectCurrentUser } from '../../redux/user/user.selectors';
import {
    clearActivePoll,
    fetchPlayerPollStart,
    fetchQuestionsStart,
} from '../../redux/poll/poll.actions';
import type { QuestionCategoryEnum } from '../../types/poll';

import styles from './diagnostic-results.module.scss';

const DiagnosticResults: FC = () => {
    const { t } = useTranslate();
    const navigate = useNavigate();
    const dispatch = useAppDispatch();
    const { playerPollId } = useParams<{ playerPollId: string }>();

    const activePoll = useAppSelector(selectActivePoll);
    const questions = useAppSelector(selectPollQuestions);
    const pollError = useAppSelector(selectPollError);
    const currentUser = useAppSelector(selectCurrentUser);

    const isPollBelongingToOtherUser = useMemo(() => {
        if (!activePoll || !currentUser) return false;
        const isOwner = activePoll.playerId === currentUser._id;
        const isMentor = activePoll.mentorId === currentUser._id;
        return !isOwner && !isMentor;
    }, [activePoll, currentUser]);

    const [expandedCategoryKey, setExpandedCategoryKey] =
        useState<QuestionCategoryEnum | null>(null);
    const [copiedPollId, setCopiedPollId] = useState<string | null>(null);

    useEffect(() => {
        if (!copiedPollId) return;
        const timer = window.setTimeout(() => {
            setCopiedPollId(null);
        }, 2500);
        return () => window.clearTimeout(timer);
    }, [copiedPollId]);

    useEffect(() => {
        if (
            playerPollId &&
            !pollError &&
            (!activePoll || activePoll._id !== playerPollId)
        ) {
            dispatch(fetchPlayerPollStart(playerPollId));
        }
    }, [playerPollId, activePoll, pollError, dispatch]);

    useEffect(() => {
        if (!pollError && questions.length === 0) {
            dispatch(fetchQuestionsStart());
        }
    }, [questions.length, pollError, dispatch]);

    const sortedCategories = useMemo(() => {
        const itemsWithScore = DIAGNOSTIC_CATEGORIES_CONFIG.map((cfg, index) => {
            const categoryScoreEntry = activePoll?.categoryScores?.find(
                (cs) => cs.category === cfg.category
            );

            const categoryPoints =
                categoryScoreEntry !== undefined
                    ? categoryScoreEntry.points
                    : (activePoll?.answers
                          ?.filter((a) => a.category === cfg.category)
                          .reduce((sum, a) => sum + (a.points || 0), 0) ?? 0);

            const questionsInCategory = questions.filter(
                (q) => q.category === cfg.category
            );
            const totalQuestions =
                questionsInCategory.length > 0 ? questionsInCategory.length : 10;

            const rawNormalized = Math.round(
                (categoryPoints / totalQuestions) * 10
            );
            const scoreOutOf10 = Math.max(0, Math.min(10, rawNormalized));
            const level = getCompetenceLevel(scoreOutOf10);

            return {
                ...cfg,
                scoreOutOf10,
                level,
                originalIndex: index,
            };
        });

        return itemsWithScore.sort((a, b) => {
            if (b.scoreOutOf10 !== a.scoreOutOf10) {
                return b.scoreOutOf10 - a.scoreOutOf10;
            }
            return a.originalIndex - b.originalIndex;
        });
    }, [activePoll, questions]);

    const handleToggleCategory = (category: QuestionCategoryEnum) => {
        setExpandedCategoryKey((prev) => (prev === category ? null : category));
    };

    const handleGoToMaterials = (
        category: QuestionCategoryEnum,
        categoryKey: string
    ) => {
        dispatch(clearActivePoll());
        navigate(constantsUrls.Main.materials, {
            state: {
                category,
                categoryKey,
            },
        });
    };

    const handleClose = () => {
        dispatch(clearActivePoll());
        navigate(constantsUrls.Main.diagnosticResults);
    };

    const handleCopySurveyId = async () => {
        if (!activePoll?._id) return;
        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(activePoll._id);
                setCopiedPollId(activePoll._id);
            }
        } catch {
            // Clipboard access may be unavailable in restricted contexts
        }
    };

    if (!playerPollId || pollError || isPollBelongingToOtherUser) {
        return <NotFound />;
    }

    const isSurveyIdCopied = Boolean(
        activePoll?._id && copiedPollId === activePoll._id
    );

    return (
        <div className={styles.pageWrapper} data-testid="diagnostic-results-page">
            <BackgroundShapes />
            <AccessibilityTrigger variant="floating" />

            <main className={styles.contentContainer}>
                <DiagnosticBanner />

                {activePoll?.mentorId && activePoll._id && (
                    <section
                        className={styles.surveyReferenceBox}
                        data-testid="survey-reference-box"
                        aria-label={t(
                            'questionnaire.results.surveyIdLabel',
                            'Assessment reference ID'
                        )}
                    >
                        <div className={styles.surveyReferenceContent}>
                            <div className={styles.surveyReferenceHeader}>
                                <span className={styles.surveyReferenceLabel}>
                                    {t(
                                        'questionnaire.results.surveyIdLabel',
                                        'Assessment reference ID'
                                    )}
                                </span>
                                <code
                                    className={styles.surveyReferenceId}
                                    data-testid="survey-reference-id"
                                >
                                    {activePoll._id}
                                </code>
                            </div>
                            <p className={styles.surveyReferenceHint}>
                                {t(
                                    'questionnaire.results.surveyIdHint',
                                    'Keep or share this ID with the senior so consent can be located and withdrawn later if requested.'
                                )}
                            </p>
                        </div>

                        <button
                            type="button"
                            className={styles.copySurveyIdButton}
                            onClick={handleCopySurveyId}
                            data-testid="survey-reference-copy-btn"
                        >
                            {isSurveyIdCopied
                                ? t('questionnaire.results.surveyIdCopied', 'Copied')
                                : t('questionnaire.results.copySurveyId', 'Copy ID')}
                        </button>
                    </section>
                )}

                <div
                    className={styles.categoriesList}
                    data-testid="diagnostic-categories-list"
                >
                    {sortedCategories.map((item) => {
                        const feedbackEntry = item.feedback[item.level];
                        return (
                            <CategoryAccordion
                                key={item.category}
                                category={item.category}
                                categoryKey={item.categoryKey}
                                title={t(item.titleKey, item.defaultTitle)}
                                icon={item.icon}
                                scoreOutOf10={item.scoreOutOf10}
                                feedbackText={t(
                                    feedbackEntry.key,
                                    feedbackEntry.defaultText
                                )}
                                isExpanded={expandedCategoryKey === item.category}
                                onToggle={() =>
                                    handleToggleCategory(item.category)
                                }
                                onGoToMaterials={handleGoToMaterials}
                            />
                        );
                    })}
                </div>

                <button
                    type="button"
                    className={styles.closeButton}
                    onClick={handleClose}
                    data-testid="diagnostic-results-close-btn"
                >
                    {t(
                        'diagnosticResults.closeButton',
                        'Go to assessment results'
                    )}
                </button>
            </main>

            <Footer />
        </div>
    );
};

export default DiagnosticResults;
