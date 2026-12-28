import Navbar from "./components/layout/Navbar";
import Hero from "./components/sections/Hero";
import About from "./components/sections/About";
import Skills from "./components/sections/Skills";
import ToolBox from "./components/sections/ToolBox";
import Training from "./components/sections/Training";
import Projects from "./components/sections/Projects";
import Contact from "./components/sections/Contact";
import Footer from "./components/layout/Footer";
import { site } from "./data/site";
import MotionEffects from "./components/layout/MotionEffects";
import { useRef } from "react";
import MobileBottomNav from "./components/layout/MobileBottomNav";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./admin/auth/AuthProvider";
import ProtectedRoute from "./admin/auth/ProtectedRoute";
import AdminLayout from "./admin/layout/AdminLayout";
import AdminLogin from "./admin/pages/AdminLogin";
import AdminDashboard from "./admin/pages/AdminDashboard";
import AdminProjects from "./admin/pages/AdminProjects";
import ProjectForm from "./admin/pages/ProjectForm";
import PublicProjectDetail from "./components/pages/PublicProjectDetail";
import PublicProjects from "./components/pages/PublicProjects";

function PublicPortfolio() {
  const appRoot = useRef(null);

  return (
    <div id="app-root" ref={appRoot} className="app-shell">
      <Navbar />
      <MotionEffects root={appRoot} />
      <a href="#main-content" className="sr-only z-[100] bg-white p-3 text-blue-700 focus:not-sr-only focus:fixed focus:left-4 focus:top-4">{site.copy.skipToContent}</a>
      <main id="main-content">
        <Hero />
        <About />
        <Skills />
        <ToolBox />
        <Training />
        <Projects />
        <Contact />
      </main>
      <Footer />
      <MobileBottomNav />
    </div>
  );
}

function App() {
  return <BrowserRouter><AuthProvider><Routes>
    <Route path="/" element={<PublicPortfolio />} />
    <Route path="/projects" element={<PublicProjects />} />
    <Route path="/projects/:slug" element={<PublicProjectDetail />} />
    <Route path="/admin/login" element={<AdminLogin />} />
    <Route element={<ProtectedRoute />}>
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<AdminDashboard />} />
        <Route path="projects" element={<AdminProjects />} />
        <Route path="projects/new" element={<ProjectForm />} />
        <Route path="projects/:id/edit" element={<ProjectForm />} />
        <Route path="trash" element={<AdminProjects trash />} />
      </Route>
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></AuthProvider></BrowserRouter>;
}

export default App;
