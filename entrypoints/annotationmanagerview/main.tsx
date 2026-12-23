import React from 'react';
import ReactDOM from 'react-dom/client';
import { AnnotationManagerView } from './AnnotationManagerView';
import { ToastProvider } from '@/providers/ToastProvider';

ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
            <ToastProvider>
                <AnnotationManagerView />
            </ToastProvider>
    </React.StrictMode>
);
