/** The signed-in user saved at login, or null. Only for showing the right pages; the server checks every request. */
export function getCurrentUser() {
  if (!localStorage.getItem("token")) return null;
  try {
    return JSON.parse(localStorage.getItem("currentUser"));
  } catch {
    return null;
  }
}

/** Where each role lands after login. */
export function homeFor(user) {
  return user?.role === "doctor" ? "/doctor-dashboard" : "/dashboard";
}
