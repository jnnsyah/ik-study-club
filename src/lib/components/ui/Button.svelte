<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';

	type Variant = 'primary' | 'secondary' | 'ghost' | 'destructive' | 'destructive-outline' | 'icon';

	interface Props extends HTMLButtonAttributes {
		variant?: Variant;
		icon?: string;
		loading?: boolean;
		children?: Snippet;
	}

	let {
		variant = 'primary',
		icon,
		loading = false,
		disabled = false,
		type = 'button',
		class: className = '',
		children,
		...rest
	}: Props = $props();

	const variantClasses: Record<Variant, string> = {
		primary:
			'gap-2 rounded-md bg-primary px-5 py-2.5 font-label text-label-lg text-on-primary shadow-sm hover:bg-primary-hover disabled:bg-primary/40',
		secondary:
			'gap-1.5 rounded-DEFAULT border border-primary bg-surface-card px-4 py-2 font-label text-label-sm text-primary hover:bg-primary-container disabled:border-outline-variant disabled:text-on-surface-muted/50 disabled:hover:bg-surface-card',
		ghost:
			'gap-1.5 rounded-DEFAULT px-4 py-2 font-label text-label-sm text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface disabled:text-on-surface-muted/40 disabled:hover:bg-transparent',
		destructive:
			'gap-1.5 rounded-md bg-error px-4 py-2 font-label text-label-sm text-on-error shadow-sm hover:opacity-90 disabled:bg-error/40',
		'destructive-outline':
			'gap-1.5 rounded-md border border-error bg-surface-card px-4 py-2 font-label text-label-sm text-error hover:bg-error-container/40 disabled:border-outline-variant disabled:text-on-surface-muted/50',
		icon: 'h-9 w-9 rounded-DEFAULT border border-outline-variant bg-surface-card text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface disabled:opacity-40'
	};
</script>

<button
	{type}
	disabled={disabled || loading}
	aria-busy={loading || undefined}
	class="inline-flex items-center justify-center transition-colors duration-state-change ease-state-change cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 {variantClasses[variant]} {className}"
	{...rest}
>
	{#if loading}
		<span class="material-symbols-outlined text-[18px] animate-spin" aria-hidden="true">
			progress_activity
		</span>
	{:else if icon}
		<span class="material-symbols-outlined text-[18px]" aria-hidden="true">{icon}</span>
	{/if}
	{#if children}
		{@render children()}
	{/if}
</button>
