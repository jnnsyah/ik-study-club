<script lang="ts">
	import type { Snippet } from 'svelte';

	type Variant = 'success' | 'warning' | 'error' | 'primary' | 'neutral';

	interface Props {
		variant?: Variant;
		icon?: string;
		filledIcon?: boolean;
		dot?: boolean;
		class?: string;
		children: Snippet;
	}

	let {
		variant = 'neutral',
		icon,
		filledIcon = false,
		dot = false,
		class: className = '',
		children
	}: Props = $props();

	const variantClasses: Record<Variant, string> = {
		success: 'bg-success-container text-on-success-container',
		warning: 'bg-warning-container text-on-warning-container',
		error: 'bg-error-container text-on-error-container',
		primary: 'bg-primary-container text-on-primary-container',
		neutral: 'bg-surface border border-outline-variant text-on-surface-muted'
	};

	const dotClasses: Record<Variant, string> = {
		success: 'bg-success',
		warning: 'bg-warning',
		error: 'bg-error',
		primary: 'bg-primary',
		neutral: 'bg-outline'
	};
</script>

<span
	class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-label text-label-sm {variantClasses[variant]} {className}"
>
	{#if dot}
		<span class="h-1.5 w-1.5 rounded-full {dotClasses[variant]}" aria-hidden="true"></span>
	{:else if icon}
		<span
			class="material-symbols-outlined text-[14px]"
			style={filledIcon ? "font-variation-settings: 'FILL' 1;" : undefined}
			aria-hidden="true"
		>
			{icon}
		</span>
	{/if}
	{@render children()}
</span>
