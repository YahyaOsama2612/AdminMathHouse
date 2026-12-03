import { Navigate } from "react-router-dom";
import Home from "@/pages/Home/Home";

/* The admin home: assistants (accounts given "My students") start on their students instead of the dashboard. */
export default function HomeGate() {
  let perms = [];
  try {
    perms = JSON.parse(localStorage.getItem("admin_profile") || "null")?.permissions || [];
  } catch {
    perms = [];
  }
  const isAssistant = Array.isArray(perms) && perms.some((p) => p?.module === "my_students");
  return isAssistant ? <Navigate to="/admin/my-students" replace /> : <Home />;
}
