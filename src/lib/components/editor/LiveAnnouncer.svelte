<script lang="ts">
  import { onMount } from 'svelte';
  import { announcement } from '$lib/stores/announce';
  import { startPlanAnnouncements } from '$lib/utils/planAnnouncements';

  // Mounted once by the editor page, so the 2D plan, the 3D view and the panels all speak through it.
  onMount(() => startPlanAnnouncements());
</script>

<!-- Heard, not seen: what just changed in the plan. The region stays in the page so a change of its text is read
     out; the no-break space makes the same message twice in a row a change. aria-live rather than role="status":
     it is announced the same way, and an empty region is not one more "status" on the page. -->
<div aria-live="polite" aria-atomic="true" data-live-announcer data-spoken-notice class="sr-only">{$announcement.text ? $announcement.text + ($announcement.turn % 2 ? '' : ' ') : ''}</div>
