import cron from 'node-cron';

import { retentionService } from '../services';
import * as defs from '../shared/defs';

/**
 * Schedules daily RODO retention cleanup at 03:00 server time outside test mode.
 */
export default function setupSchedulers() {
    if (!defs.Helper.isTestModeEnabled()) {
        cron.schedule('0 3 * * *', async () => {
            try {
                await retentionService.Helpers.runRetentionCleanup();
            } catch (error) {
                console.error('[RetentionScheduler] Retention cleanup failed:', error);
            }
        });
    }
}
