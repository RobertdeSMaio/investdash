import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "../hooks/useAuth";
import { ThemeProvider } from "../context/ThemeContext";
import { PrivateRoute } from "./PrivateRoute";
import Login from "../pages/Login";
import Register from "../pages/Register";
import ForgotPassword from "../pages/ForgotPassword";
import ResetPassword from "../pages/ResetPassword";
import ConfirmEmail from "../pages/ConfirmEmail";
import Home from "../pages/Home";
import Profile from "../pages/Profile";
import SimpleJ from "../pages/SimpleJ";
import ComposeJ from "../pages/ComposeJ";
import Tracking from "../pages/Tracking";
import Analysis from "../pages/Analysis";
import Advisor from "../pages/Advisor";
import Finance from "../pages/Finance";

export function AppRoutes() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/confirm-email" element={<ConfirmEmail />} />

            <Route element={<PrivateRoute />}>
              <Route path="/" element={<Home />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/acompanhamento" element={<Tracking />} />
              <Route path="/analise" element={<Analysis />} />
              <Route path="/sugestoes" element={<Advisor />} />
              <Route path="/gastos" element={<Finance />} />
              <Route path="/juros-simples" element={<SimpleJ />} />
              <Route path="/juros-compostos" element={<ComposeJ />} />
              <Route path="/invest/simples" element={<SimpleJ />} />
              <Route path="/invest/composto" element={<ComposeJ />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}
