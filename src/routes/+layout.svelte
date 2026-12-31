<script>
  import '../app.css';
  import '$lib/i18n/languages.css';
  import { initializeLocale } from '$lib/i18n';
  // A saved or detected language that cannot be fetched leaves English on screen; say why.
  onMount(() => { void initializeLocale().then(loaded => { if (!loaded) reportLoadingFailure(); }); });
  import { browser } from '$app/env';
  import { onMount } from 'svelte';
  import * as env from '$app/env/public';
  import { asset, resolve } from '$app/paths';
  import { messageOrigins, parseAllowedOrigins } from '$lib/embed/origins';
  import { startEmbedSession } from '$lib/embed/session';
  import { themePreference } from '$lib/stores/theme';
  import DeploymentNotice from '$lib/components/DeploymentNotice.svelte';
  import { reportLoadingFailure } from '$lib/services/deployment';
  // Embed mode (docs/embedding-v1.md) is decided once, before any page code saves or loads: `?embed=1`, inside a
  // frame, and an allowed origin from the server. With PUBLIC_EMBED_ALLOWED_ORIGINS unset this is always false.
  const embedded = browser && !!env.PUBLIC_EMBED_ALLOWED_ORIGINS && startEmbedSession(window.location.search, window.parent !== window,
    messageOrigins(parseAllowedOrigins(env.PUBLIC_EMBED_ALLOWED_ORIGINS), window.location.origin));
  // Self-hosted instances and browser tests can run without sending analytics. An embedded editor never sends any.
  onMount(() => { if (!embedded && window.location.pathname !== resolve('/render-lab') && env.PUBLIC_ENABLE_ANALYTICS !== 'false') void import('$lib/firebase'); });
  let { children } = $props();
</script>

<svelte:head>
  <link rel="icon" href={asset('favicon.ico')} sizes="any" />
  <link rel="icon" type="image/png" sizes="32x32" href={asset('favicon-32x32.png')} />
  <link rel="icon" type="image/png" sizes="16x16" href={asset('favicon-16x16.png')} />
  <link rel="apple-touch-icon" sizes="180x180" href={asset('apple-touch-icon.png')} />
  <link rel="manifest" href={asset('site.webmanifest')} />
  <meta name="theme-color" content="#0f172a" />
</svelte:head>

{@render children()}
<DeploymentNotice />
