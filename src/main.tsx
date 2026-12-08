import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import './audio/audioLifecycle';
// 节日季必须在第一帧之前确定（加载页就是圣诞体验的第一幕）
import './store/seasonStore';
// 界面语言：<html lang>、网页标题与描述跟着玩家选的语言（首屏由 index.html 的内联脚本先处理）
import { initDocumentLanguage } from './i18n';

initDocumentLanguage();

createRoot(document.getElementById('root')!).render(<App />);
