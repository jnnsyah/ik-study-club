<script lang="ts">
	import '../app.css';
	import favicon from '#lib/assets/favicon.ico';
	import { ToastContainer } from '#lib/components/ui';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{@render children()}
<ToastContainer />
