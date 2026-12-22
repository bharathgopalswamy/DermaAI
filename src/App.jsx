import { BrowserRouter, Routes, Route } from "react-router-dom";

import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import ScanSkin from "./pages/ScanSkin";
import ScanResult from "./pages/ScanResult";
import Doctors from "./pages/Doctors";
import BookAppointment from "./pages/BookAppointment";
import MyAppointments from "./pages/MyAppointments";
import DoctorDashboard from "./pages/DoctorDashboard";
import AdminDashboard from "./pages/AdminDashboard";
import RequireAuth from "./components/RequireAuth";

const patient = (page) => <RequireAuth roles={["user"]}>{page}</RequireAuth>;
const doctor = (page) => <RequireAuth roles={["doctor"]}>{page}</RequireAuth>;

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        <Route path="/dashboard" element={patient(<Dashboard />)} />
        <Route path="/scan" element={patient(<ScanSkin />)} />
        <Route path="/scan-result" element={patient(<ScanResult />)} />

        <Route path="/doctors" element={<Doctors />} />
        <Route path="/book-appointment/:id" element={patient(<BookAppointment />)} />
        <Route path="/appointments" element={patient(<MyAppointments />)} />

        <Route path="/doctor-dashboard" element={doctor(<DoctorDashboard />)} />
        <Route path="/admin-dashboard" element={<RequireAuth roles={["admin"]}><AdminDashboard /></RequireAuth>} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;