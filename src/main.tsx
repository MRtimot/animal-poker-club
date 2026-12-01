import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import './audio/audioLifecycle';
// 节日季必须在第一帧之前确定（加载页就是圣诞体验的第一幕）
import './store/seasonStore';

createRoot(document.getElementById('root')!).render(<App />);
