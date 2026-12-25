// Нива на картината: 'low' | 'medium' | 'high' | 'ultra'. Ултра е „високо" плюс HD текстури 2K, паралакс и трета каскада сенки.
/** Високо или ултра. */
export const isHigh = (q) => q === 'high' || q === 'ultra';
/** Нивото за таблици, които не различават ултра: 'ultra' → 'high'. */
export const baseQuality = (q) => (q === 'ultra' ? 'high' : q);
