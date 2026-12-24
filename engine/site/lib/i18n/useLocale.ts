import { usePage } from '@/page-context';

/** Language of the page */
export const useLocale = () => usePage().language.locale;
