import { keepPageWhenHotReloadDrops } from '$lib/utils/devReloadGuard';

// import.meta.hot exists only under `vite dev`. A production build removes this statement and the import.
if (import.meta.hot) keepPageWhenHotReloadDrops(import.meta.hot, window);
