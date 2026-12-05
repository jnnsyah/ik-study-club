<script lang="ts">
	import type { Snippet } from 'svelte';

	type Variant = 'elevated' | 'action' | 'locked';

	interface Props {
		variant?: Variant;
		class?: string;
		children: Snippet;
	}

	let { variant = 'elevated', class: className = '', children }: Props = $props();

	const variantClasses: Record<Variant, string> = {
		elevated:
			'rounded-lg border border-outline-variant bg-surface-card p-6 shadow-[0_10px_30px_-10px_rgba(11,28,48,0.08)]',
		action: 'rounded-DEFAULT border border-outline-variant bg-surface p-4',
		locked: 'rounded-lg border border-outline-variant/80 bg-surface-card/70 p-6'
	};
</script>

<div class="{variantClasses[variant]} {className}">
	{@render children()}
</div>
