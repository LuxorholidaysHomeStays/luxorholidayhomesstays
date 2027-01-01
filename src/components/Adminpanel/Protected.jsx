import Spinner from '../Spinner'

import React, { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

const ProtectedRoute = ({ children }) => {
  const { loading, isAuthenticated, isAdmin, authToken, loggingOutRef } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (loading) return;
    // An intentional logout drives its own navigation (Navbar -> /home); do
    // not race it with a redirect to /sign-in.
    if (loggingOutRef?.current) return;

    if (!isAuthenticated || !authToken) {
      // Store the current path for redirection after login
      const returnTo = location.pathname + location.search;
      localStorage.setItem("authRedirectUrl", returnTo);
      navigate("/sign-in", { state: { from: returnTo }, replace: true });
    } else if (!isAdmin) {
      // Admin status comes from the server profile response, not from a list of
      // email addresses compiled into the bundle.
      navigate("/");
    }
  }, [loading, isAuthenticated, authToken, isAdmin, navigate, location.pathname, location.search, loggingOutRef]);

  // Show loading spinner until the session is resolved, and never render the
  // admin tree before a token exists.
  if (loading || !isAuthenticated || !isAdmin || !authToken) {
    return (
      <Spinner fullHeight />
    );
  }

  return children;
};

export default ProtectedRoute;
