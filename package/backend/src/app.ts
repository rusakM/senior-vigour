import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import http from 'http';
import * as Sentry from '@sentry/node';
import { nodeProfilingIntegration } from '@sentry/profiling-node';

import routes from './controllers/index';
import { appRoute } from './shared/route';
import setupSchedulers from './schedulers';
import { ConstantsEnv } from './core/constants';

import { Helper } from './shared/defs';
import { sanitizeSentryEvent } from './shared/piiSanitizer';
import { sanitizeNoSqlMiddleware } from './middlewares/sanitize';
import { errorHandler } from './middlewares/error.handler';

const app: express.Express = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(
    helmet({
        crossOriginResourcePolicy: { policy: 'same-site' },
        referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    })
);

Sentry.init({
    dsn: ConstantsEnv.Sentry.SENTRY_DSN,
    environment: ConstantsEnv.Main.APP_MODE ? ConstantsEnv.Main.APP_MODE : 'undefined',
    sendDefaultPii: false,
    beforeSend: (event) => sanitizeSentryEvent(event),
    integrations: [
        nodeProfilingIntegration(),
        Sentry.captureConsoleIntegration({
            levels: ['warn', 'error'],
        }),
    ],
    tracesSampleRate: Helper.isTestModeEnabled() ? 0 : 0.1,
    profilesSampleRate: Helper.isTestModeEnabled() ? 0 : 0.1,
});

app.use(
    cors({
        allowedHeaders: ['Origin', 'X-Requested-With', 'Content-Type', 'Accept', 'Authorization'],
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        credentials: true,
        origin: (origin, cb) => {
            const { ALLOWED_ORIGINS } = ConstantsEnv.Main;
            if (ALLOWED_ORIGINS === '*') cb(null, true);
            else if (origin && ALLOWED_ORIGINS.split(';').includes(origin)) cb(null, true);
            else cb(null, false);
        },
    })
);
app.use(express.json({ limit: '128kb' }));
app.use(express.urlencoded({ extended: true, limit: '128kb' }));
app.use(sanitizeNoSqlMiddleware);

const router: express.Router = express.Router();

router.get(appRoute.getMap().public.status, (request, response) => {
    response.status(200);
    if (ConstantsEnv.Main.APP_MODE) {
        response.json({
            backend: request.hostname,
            deploy: ConstantsEnv.Main.APP_MODE,
            port: ConstantsEnv.Main.PORT,
        });
    } else {
        response.json({
            backend: request.hostname,
            deploy: 'local',
            port: ConstantsEnv.Main.PORT,
        });
    }
});

router.get(appRoute.getMap().public.test, (request, response) => {
    response.status(200);
    response.send('OK');
});

app.use(router);
app.use(routes);

app.use(function (_req, res) {
    res.status(404).json({ error: 'Address not found.' });
});

app.use(errorHandler);

async function init(): Promise<http.Server> {
    try {
        setupSchedulers();
        const server = http.createServer(app);
        return server;
    } catch (error) {
        console.error(error);
    }
}

export default init;
