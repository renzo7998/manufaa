// Express 4 does not forward rejected async route-handler promises automatically.
// This small patch forwards them to the existing centralized error middleware.
const Layer = require('express/lib/router/layer');
const originalHandleRequest = Layer.prototype.handle_request;

Layer.prototype.handle_request = function patchedHandleRequest(req, res, next) {
  const fn = this.handle;
  if (fn.length > 3) return originalHandleRequest.call(this, req, res, next);
  try {
    const returned = fn(req, res, next);
    if (returned && typeof returned.then === 'function') {
      returned.catch(next);
    }
  } catch (error) {
    next(error);
  }
};
