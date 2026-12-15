import { builtInTypeWording } from '@omniva/schemas';
import pageMessages from '../../messages/en.json';

/**
 * Every English string of the web app. The words of the built-in Types are not in the messages
 * file: they live in `@omniva/schemas`, where the API reads them too, and are merged in here
 * under `types`.
 */
export const messages = { ...pageMessages, types: builtInTypeWording };
