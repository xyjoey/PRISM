import { usePage } from './page-context';

export const usePathname = () => usePage().path;
