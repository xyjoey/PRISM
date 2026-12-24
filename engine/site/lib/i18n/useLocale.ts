import { usePage } from '@/page-context';

/** Language of the page */
export const useLocale = () => usePage().language.locale;

/** What stands between the parts of a list, and behind the name of something */
export const useSigns = () => (/^(zh|ja)/.test(useLocale()) ? { list: '、', colon: '：' } : { list: ', ', colon: ': ' });
