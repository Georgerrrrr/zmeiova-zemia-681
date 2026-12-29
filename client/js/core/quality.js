// Нива на картината: 'low' | 'medium' | 'high' | 'ultra'. Ултра е „високо" плюс HD текстури 2K, паралакс, трета каскада сенки и обемна светлина.
/** Високо или ултра. */
export const isHigh = (q) => q === 'high' || q === 'ultra';
/** Нивото за таблици, които не различават ултра: 'ultra' → 'high'. */
export const baseQuality = (q) => (q === 'ultra' ? 'high' : q);
/** Далечина на виждане: колко пъти по-надалеч от обичайното се рисуват тревата, дърветата и подробностите. */
export const VIEWS = { near: 0.7, mid: 1, far: 1.6, max: 2.4 };
/** Изборът на играча; без избор „Ултра“ гледа надалеч, другите обичайно. */
export const viewOf = (S) => (VIEWS[S.view] ? S.view : S.quality === 'ultra' ? 'far' : 'mid');
/** По-лекото ниво под q или null. */
export const lowerQuality = (q) => ({ ultra: 'high', high: 'medium', medium: 'low' })[q] || null;
/** Вградена или програмна графика: започва се от „ниско". */
export function weakGpu(renderer) {
  try { const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), n = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    return /swiftshader|llvmpipe|basic render|intel.*(hd|uhd) graphics|gma/i.test(n); } catch { return false; }
}
