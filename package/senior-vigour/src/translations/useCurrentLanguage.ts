import { useEffect, useState } from 'react';
import * as TolgeeReact from '@tolgee/react';
import { getCurrentLocale } from './utils';

type TolgeeInstanceLike = {
    getLanguage: () => string | undefined;
};

export const useCurrentLanguage = (): string => {
    const [fallbackLang, setFallbackLang] = useState<string>(() =>
        getCurrentLocale(),
    );

    useEffect(() => {
        const handleStorage = (event: StorageEvent) => {
            if (event.key === 'locale') {
                setFallbackLang(getCurrentLocale());
            }
        };
        window.addEventListener('storage', handleStorage);
        return () => {
            window.removeEventListener('storage', handleStorage);
        };
    }, []);

    try {
        const readTolgee = (TolgeeReact as {
            useTolgee?: (events?: Array<'language'>) => TolgeeInstanceLike;
        }).useTolgee;

        if (typeof readTolgee === 'function') {
            const tolgee = readTolgee(['language']);
            return tolgee?.getLanguage() || fallbackLang;
        }
    } catch {
        // TolgeeProvider or useTolgee mock may be absent in isolated unit tests
    }

    return fallbackLang;
};
