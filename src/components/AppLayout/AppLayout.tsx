import { Outlet } from "react-router-dom";
import Navbar from "../Navbar/Navbar";
import FocusProvider from "../../features/focus/FocusProvider";

import "./AppLayout.css";

export default function AppLayout() {
  return (
    <FocusProvider>
      <div className="app-layout">
        <Navbar />

        <main className="app-content">
          <Outlet />
        </main>
      </div>
    </FocusProvider>
  );
}
