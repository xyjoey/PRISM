import { createContext, useContext } from 'react';
import { getMessages } from '@/lib/i18n/messages';

/** The texts of the interface in the language of the page */
export const MessagesContext = createContext(getMessages('en'));
export const useMessages = () => useContext(MessagesContext);
