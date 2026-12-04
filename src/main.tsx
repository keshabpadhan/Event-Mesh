import { createRoot } from 'react-dom/client';
import 'lenis/dist/lenis.css';
import App from './App.tsx';
import './styles/tokens.css';
import './styles/global.css';

createRoot(document.getElementById('root')!).render(<App />);
