/**
 * Role-based access control (RBAC) guard middleware.
 * Restricts route access to users matching one of the permitted roles.
 */

/**
 * Returns Express middleware permitting only authenticated users whose `req.user.role`
 * appears in `allowedRoles`; otherwise responds with HTTP 403 Forbidden.
 */
export function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user?.role || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: you do not have permission to perform this action.",
      });
    }
    return next();
  };
}

export default authorizeRoles;
