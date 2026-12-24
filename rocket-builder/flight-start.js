/* flight-start.js: runs before the flight's own scripts when the flight is inside the builder.
 * The flight keeps its state across page updates through claude.hot. In a frame there is none, so
 * this stands in for it. flight-bridge.js then decides when to start, and with which saved flight.
 */
if (window.parent !== window) {
  window.Hot = { save: null, start: null };
  const hot = { snapshot: fn => { Hot.save = fn; }, ready: fn => { Hot.start = fn; } };
  Object.defineProperty(window, 'claude', { value: { hot }, configurable: true });
}
