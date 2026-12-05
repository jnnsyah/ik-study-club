<script lang="ts">
	import type { ToastVariant } from './toast.svelte.js';

	interface Props {
		variant?: ToastVariant;
		title: string;
		message?: string;
		onclose?: () => void;
	}

	let { variant = 'info', title, message, onclose }: Props = $props();

	const meta: Record<ToastVariant, { bar: string; iconColor: string; icon: string }> = {
		success: { bar: 'bg-success', iconColor: 'text-success', icon: 'check_circle' },
		error: { bar: 'bg-error', iconColor: 'text-error', icon: 'error' },
		warning: { bar: 'bg-warning', iconColor: 'text-warning', icon: 'warning' },
		info: { bar: 'bg-primary', iconColor: 'text-primary', icon: 'info' }
	};

	const cfg = $derived(meta[variant]);
</script>

<div
	role={variant === 'error' ? 'alert' : 'status'}
	class="relative overflow-hidden bg-surface-card rounded-md border border-outline-variant/80 shadow-[0_6px_16px_-4px_rgba(15,23,42,0.07),0_2px_6px_-2px_rgba(15,23,42,0.04)] flex items-stretch transition-all duration-200"
>
	<div class="w-1 shrink-0 {cfg.bar}" aria-hidden="true"></div>

	<div class="flex-1 flex items-start gap-3 px-4 py-3.5 min-w-0">
		<span class="material-symbols-outlined text-[20px] shrink-0 mt-0.5 {cfg.iconColor}" aria-hidden="true">
			{cfg.icon}
		</span>

		<div class="flex-1 min-w-0">
			<p class="font-headline text-[14px] font-bold leading-snug text-on-surface">{title}</p>
			{#if message}
				<p class="mt-0.5 text-[13px] leading-[1.45] text-on-surface-muted">{message}</p>
			{/if}
		</div>

		{#if onclose}
			<button
				type="button"
				aria-label="Tutup notifikasi"
				onclick={onclose}
				class="-mr-1 -mt-0.5 p-1 rounded text-on-surface-muted hover:text-on-surface hover:bg-surface transition-colors shrink-0 cursor-pointer"
			>
				<span class="material-symbols-outlined text-[18px] block" aria-hidden="true">close</span>
			</button>
		{/if}
	</div>
</div>
