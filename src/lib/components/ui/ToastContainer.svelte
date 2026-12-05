<script lang="ts">
	import Toast from './Toast.svelte';
	import { dismissToast, getToasts } from './toast.svelte.js';

	const items = $derived(getToasts());
</script>

{#if items.length > 0}
	<section
		aria-label="Notifikasi status"
		class="fixed top-4 right-4 left-4 sm:left-auto sm:w-[380px] z-50 flex flex-col gap-2.5 pointer-events-none"
	>
		{#each items as item (item.id)}
			<div class="pointer-events-auto">
				<Toast
					variant={item.variant}
					title={item.title}
					message={item.message}
					onclose={() => dismissToast(item.id)}
				/>
			</div>
		{/each}
	</section>
{/if}
