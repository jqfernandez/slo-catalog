import React from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Catalog } from "./pages/Catalog";

export const App = () => {
  return (
    <Routes>
      <Route path="/" element={<Catalog />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};
