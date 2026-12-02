const mongoose = require('mongoose');
const auditSchema = new mongoose.Schema({
  actor: { type: String, required: true }, method: String, route: String, status: Number,
  at: { type: Date, default: Date.now, expires: 30 * 86400 }
});
const Audit = mongoose.model('AdminAuditEvent', auditSchema);
module.exports = function auditMiddleware(req, res, next) {
  if (req.method !== 'GET') res.once('finish', () => {
    if (req.user?.role !== 'admin' || mongoose.connection.readyState !== 1 || !req.route) return;
    Audit.create({ actor: req.user.id, method: req.method, route: req.route.path, status: res.statusCode })
      .catch(error => console.error('Unable to save admin audit event:', error.name));
  });
  next();
};
module.exports.Audit = Audit;
