'use client';

import { useEffect, useState } from 'react';
import { Tldraw } from 'tldraw';
import { useSyncDemo } from '@tldraw/sync';
import { ComponentDetailPanel } from './component-detail-panel';
import { RiskBadgeOverlay } from './risk-badge-overlay';
import { CommitCountOverlay } from './commit-count-overlay';

interface CollaborativeCanvasProps {
    canvasId: string;
}

interface Component {
    id: string;
    componentId: string;
    name: string;
    position: { x: number; y: number };
}

export function CollaborativeCanvas({ canvasId }: CollaborativeCanvasProps) {
    // Real-time collaboration via tldraw sync. Callers pass canvasId only.
    const store = useSyncDemo({ roomId: `canvas-${canvasId}` });

    const [mounted, setMounted] = useState(false);
    const [selectedComponentId, setSelectedComponentId] = useState<string | null>(null);
    const [components, setComponents] = useState<Component[]>([]);
    const [tldrawTheme, setTldrawTheme] = useState<'light' | 'dark'>('light');

    useEffect(() => {
        const media = window.matchMedia?.('(prefers-color-scheme: dark)');
        const getTheme = () => {
            if (document.documentElement.classList.contains('dark')) return 'dark';
            return media?.matches ? 'dark' : 'light';
        };

        setTldrawTheme(getTheme());

        const onMediaChange = (e: MediaQueryListEvent) => setTldrawTheme(e.matches ? 'dark' : 'light');
        media?.addEventListener?.('change', onMediaChange);

        const observer = new MutationObserver(() => setTldrawTheme(getTheme()));
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

        return () => {
            media?.removeEventListener?.('change', onMediaChange);
            observer.disconnect();
        };
    }, []);

    useEffect(() => {
        setMounted(true);
    }, []);

    useEffect(() => {
        async function fetchComponents() {
            try {
                const response = await fetch(`/api/canvas/${canvasId}/components`);
                if (response.ok) {
                    const data = await response.json();
                    setComponents(data || []);
                }
            } catch (error) {
                console.error('Error fetching components:', error);
            }
        }

        if (canvasId) {
            fetchComponents();
        }
    }, [canvasId]);

    // Persist the synced document to the app API. useSyncDemo may return a
    // store or a status wrapper, so only subscribe when snapshot APIs exist.
    useEffect(() => {
        const tlStore =
            store && typeof (store as { listen?: unknown }).listen === 'function'
                ? store
                : store &&
                    typeof (store as { store?: { listen?: unknown } }).store?.listen === 'function'
                  ? (store as { store: typeof store }).store
                  : null;

        if (!tlStore || typeof (tlStore as { getSnapshot?: unknown }).getSnapshot !== 'function') {
            return;
        }

        let saveTimeout: ReturnType<typeof setTimeout>;

        const handleChange = () => {
            clearTimeout(saveTimeout);
            saveTimeout = setTimeout(async () => {
                try {
                    const snapshot = (tlStore as { getSnapshot: () => unknown }).getSnapshot();
                    await fetch(`/api/canvas/${canvasId}`, {
                        method: 'PUT',
                        headers: {
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({
                            state: snapshot,
                        }),
                    });
                } catch (error) {
                    console.error('Error auto-saving canvas:', error);
                }
            }, 2000);
        };

        const unsubscribe = (tlStore as { listen: (cb: () => void) => () => void }).listen(handleChange);

        return () => {
            clearTimeout(saveTimeout);
            unsubscribe();
        };
    }, [store, canvasId]);

    if (!mounted || !store) {
        return (
            <div className="flex items-center justify-center w-full h-full">
                <div className="text-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600 mx-auto mb-4"></div>
                    <p className="text-sm text-gray-600">Loading Architecture Map...</p>
                </div>
            </div>
        );
    }

    return (
        <div className={`relative w-full h-full ${tldrawTheme === 'dark' ? 'bg-neutral-900' : 'bg-white'}`}>
            <div className="absolute top-4 right-4 z-10 bg-green-100 border border-green-400 text-green-800 px-3 py-1 rounded-md text-sm flex items-center gap-2">
                <div className="w-2 h-2 bg-green-600 rounded-full animate-pulse"></div>
                Auto-saving enabled
            </div>
            <Tldraw
                store={store}
                licenseKey='tldraw-2026-02-25/WyJDd1FjTzVOWiIsWyIqIl0sMTYsIjIwMjYtMDItMjUiXQ.6SjAGtDmbrZj+mebgzhmbiRN715/aKs0UbEV6KdpgzimEELQQQaQhB4ashVhZ0DxtL2MVfijw6wi5U60u3zQ2A'
            />

            {components.length > 0 && (
                <RiskBadgeOverlay canvasId={canvasId} components={components} />
            )}

            {components.length > 0 && (
                <CommitCountOverlay canvasId={canvasId} components={components} />
            )}

            {selectedComponentId && (
                <ComponentDetailPanel
                    componentId={selectedComponentId}
                    onClose={() => setSelectedComponentId(null)}
                />
            )}
        </div>
    );
}
