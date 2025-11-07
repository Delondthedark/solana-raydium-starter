export function createLogger() {
  const stamp = () => new Date().toISOString().slice(11,19)
  return {
    info: (m,o={}) => console.log(`[${stamp()}] INFO`, m, o),
    warn: (m,o={}) => console.warn(`[${stamp()}] WARN`, m, o),
    error:(m,o={}) => console.error(`[${stamp()}] ERROR`, m, o),
  }
}
