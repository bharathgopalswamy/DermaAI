import { Navigate, useLocation } from "react-router-dom";
import { getCurrentUser, homeFor } from "../auth/session";

/**
 * Shows the page only to a signed-in user with one of the given roles.
 * This is for navigation only: the API refuses anything the user may not do.
 */
function RequireAuth({ roles, children }) {
  const location = useLocation();
  const user = getCurrentUser();

  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homeFor(user)} replace />;
  return children;
}

export default RequireAuth;
