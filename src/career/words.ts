// 'Make {n} saves' with n = 1 reads 'Make 1 save'.
export const count = (text: string, n: number, shown = String(n)) => text.replace(/\{n\}( [a-z-]+)?/, (_, w: string | undefined) => shown + (w ? (n === 1 ? w.replace(/(ch|sh|ss)es$/, '$1').replace(/ies$/, 'y').replace(/([^s])s$/, '$1') : w) : ''));
