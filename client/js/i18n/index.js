// Език на клиента. Импортирай T оттук (не от shared): така езикът и речникът са готови преди първото викане,
// дори когато е в константа на модул.
import { state } from '../core/state.js';
import { setLang, addDict } from '../../shared/i18n.js';
import en from './en.js';
export { T, trMsg, getLang, LANGS, addRefs } from '../../shared/i18n.js';

addDict('en', en);
export const LANG = setLang(state.settings.lang);
