import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import "./styles.css";
import { UploadPage } from "./pages/UploadPage";
import { ReviewPage } from "./pages/ReviewPage";
import { PublicPage } from "./pages/PublicPage";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<UploadPage />} />
        <Route path="/review" element={<ReviewPage />} />
        <Route path="/o/:slug" element={<PublicPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
