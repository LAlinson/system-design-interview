import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import Home from './pages/Home.jsx';
import UrlShortener from './topics/url-shortener/index.jsx';
import Navbar from './components/Navbar.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <Navbar />
      <AnimatePresence mode="wait">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/topic/url-shortener" element={<UrlShortener />} />
        </Routes>
      </AnimatePresence>
    </BrowserRouter>
  );
}
