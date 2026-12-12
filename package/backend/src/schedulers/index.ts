import translationsSchedulers from './translations.schedulers';
import retentionSchedulers from './retention.schedulers';

export default function setup() {
    translationsSchedulers();
    retentionSchedulers();
}
