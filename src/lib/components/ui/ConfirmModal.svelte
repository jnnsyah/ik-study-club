<script lang="ts">
	interface Props {
		open?: boolean;
		variant?: 'primary' | 'destructive';
		title: string;
		description: string;
		icon?: string;
		confirmLabel?: string;
		cancelLabel?: string;
		loading?: boolean;
		onconfirm?: () => void;
		oncancel?: () => void;
	}

	let {
		open = $bindable(false),
		variant = 'primary',
		title,
		description,
		icon,
		confirmLabel = 'Konfirmasi',
		cancelLabel = 'Batal',
		loading = false,
		onconfirm,
		oncancel
	}: Props = $props();

	function cancel() {
		if (loading) return;
		open = false;
		oncancel?.();
	}

	function handleKeydown(e: KeyboardEvent) {
		if (open && e.key === 'Escape') cancel();
	}
</script>

<svelte:window onkeydown={handleKeydown} />

{#if open}
	<div class="fixed inset-0 z-40 flex items-center justify-center p-4">
		<div
			class="fixed inset-0 bg-on-surface/55 backdrop-blur-[1px]"
			aria-hidden="true"
			onclick={cancel}
		></div>

		<div
			role="dialog"
			aria-modal="true"
			aria-labelledby="confirm-modal-title"
			aria-describedby="confirm-modal-desc"
			class="relative z-10 w-full max-w-[400px] bg-surface-card rounded-lg border border-outline-variant/60 p-6 shadow-[0_20px_40px_-12px_rgba(15,23,42,0.2)] flex flex-col gap-6"
		>
			<div class="flex flex-col {icon ? 'items-center text-center' : ''} gap-2">
				{#if icon}
					<div
						class="w-11 h-11 rounded-full flex items-center justify-center mb-2 {variant === 'destructive'
							? 'bg-error-container text-error'
							: 'bg-primary-container text-primary'}"
					>
						<span class="material-symbols-outlined text-[22px]" aria-hidden="true">{icon}</span>
					</div>
				{/if}

				<h2
					id="confirm-modal-title"
					class="font-headline text-[18px] leading-[26px] font-bold text-on-surface text-balance"
				>
					{title}
				</h2>
				<p
					id="confirm-modal-desc"
					class="text-[14px] leading-[22px] text-on-surface-muted text-pretty"
				>
					{description}
				</p>
			</div>

			<div class="flex items-center justify-end gap-3 pt-1">
				<button
					type="button"
					disabled={loading}
					onclick={cancel}
					class="inline-flex items-center justify-center rounded border border-outline-variant bg-surface-card px-4 py-2.5 text-[14px] leading-[20px] font-semibold text-on-surface transition-colors duration-state-change hover:bg-surface disabled:opacity-50 cursor-pointer"
				>
					{cancelLabel}
				</button>
				<button
					type="button"
					disabled={loading}
					onclick={() => onconfirm?.()}
					class="inline-flex items-center justify-center gap-2 rounded px-4 py-2.5 text-[14px] leading-[20px] font-semibold shadow-sm transition-all duration-state-change disabled:opacity-60 cursor-pointer {variant ===
					'destructive'
						? 'bg-error text-on-error hover:opacity-90'
						: 'bg-primary text-on-primary hover:bg-primary-hover'}"
				>
					{#if loading}
						<span class="material-symbols-outlined text-[18px] animate-spin" aria-hidden="true">
							progress_activity
						</span>
					{/if}
					<span>{confirmLabel}</span>
				</button>
			</div>
		</div>
	</div>
{/if}
