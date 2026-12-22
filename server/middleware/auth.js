const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { HttpError } = require("../lib/errors");

/**
 * Requires "Authorization: Bearer <token>". The token is verified and the
 * user is loaded from the database on every request, so a deleted account
 * or a changed role takes effect immediately.
 */
function requireAuth(config) {
  return async (req, res, next) => {
    try {
      const [scheme, token] = (req.get("Authorization") || "").split(" ");
      if (scheme !== "Bearer" || !token) throw new HttpError(401, "Please log in.");

      let payload;
      try {
        payload = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"] });
      } catch {
        throw new HttpError(401, "Your session has expired. Please log in again.");
      }

      const user = await User.findById(payload.id).select("-password").lean();
      if (!user) throw new HttpError(401, "Your session has expired. Please log in again.");

      req.user = { id: String(user._id), role: user.role, name: user.name, email: user.email };
      next();
    } catch (error) {
      next(error);
    }
  };
}

function requireRole(...roles) {
  return (req, res, next) =>
    next(roles.includes(req.user?.role) ? undefined : new HttpError(403, "You don't have access to this."));
}

module.exports = { requireAuth, requireRole };
