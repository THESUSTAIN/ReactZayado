/**
 * Centralized dayjs configuration.
 * Import from '~/utilities/dayjs' instead of 'dayjs' directly
 * to ensure all plugins are already registered.
 */
import dayjs from 'dayjs';
import duration from 'dayjs/plugin/duration';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import localizedFormat from 'dayjs/plugin/localizedFormat';

dayjs.extend(duration);
dayjs.extend(customParseFormat);
dayjs.extend(localizedFormat);

export default dayjs;
