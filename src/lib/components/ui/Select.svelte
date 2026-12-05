<script lang="ts">
	export interface SelectOption {
		value: string;
		label: string;
		dotClass?: string;
	}

	interface Props {
		options: SelectOption[];
		value?: string;
		placeholder?: string;
		label?: string;
		icon?: string;
		variant?: 'pill' | 'boxed';
		onchange?: (value: string) => void;
		class?: string;
	}

	let {
		options,
		value = $bindable(''),
		placeholder = 'Pilih opsi',
		label,
		icon,
		variant = 'pill',
		onchange,
		class: className = ''
	}: Props = $props();

	let open = $state(false);
	let rootEl: HTMLDivElement | undefined = $state();

	const selected = $derived(options.find((o) => o.value === value));

	function choose(val: string) {
		value = val;
		open = false;
		onchange?.(val);
	}

	function handleWindowClick(e: MouseEvent) {
		if (open && rootEl && !rootEl.contains(e.target as Node)) {
			open = false;
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (open && e.key === 'Escape') open = false;
	}
</script>

<svelte:window onclick={handleWindowClick} onkeydown={handleKeydown} />

<div bind:this={rootEl} class="relative inline-block {variant === 'boxed' ? 'w-full' : ''} {className}">
	{#if label}
		<span class="block font-headline text-[13px] font-bold text-on-surface mb-1.5">{label}</span>
	{/if}

	<button
		type="button"
		aria-expanded={open}
		aria-haspopup="listbox"
		onclick={() => (open = !open)}
		class="inline-flex items-center justify-between gap-2.5 bg-surface-card text-[14px] font-medium text-on-surface shadow-xs transition-all cursor-pointer {variant ===
		'pill'
			? 'px-3.5 py-2 rounded-full'
			: 'w-full px-3.5 py-2.5 rounded-md text-left'} {open
			? 'border border-primary ring-4 ring-primary/15'
			: 'border border-outline-variant hover:border-outline'}"
	>
		<span class="flex items-center gap-2 min-w-0">
			{#if icon}
				<span
					class="material-symbols-outlined text-[18px] shrink-0 {open ? 'text-primary' : 'text-on-surface-muted'}"
					aria-hidden="true"
				>
					{icon}
				</span>
			{:else if selected?.dotClass}
				<span class="w-2 h-2 rounded-full shrink-0 {selected.dotClass}"></span>
			{/if}
			<span class="truncate">{selected ? selected.label : placeholder}</span>
		</span>

		<span
			class="material-symbols-outlined text-[18px] leading-none shrink-0 transition-transform duration-state-change {open
				? 'text-primary'
				: 'text-on-surface-muted'}"
			aria-hidden="true"
		>
			{open ? 'expand_less' : 'expand_more'}
		</span>
	</button>

	{#if open}
		<div
			role="listbox"
			aria-label={label ?? placeholder}
			class="absolute left-0 z-30 mt-2 {variant === 'boxed' ? 'w-full' : 'w-[232px]'} bg-surface-card rounded-md border border-outline-variant/80 shadow-[0_10px_25px_-5px_rgba(15,23,42,0.08),0_4px_10px_-4px_rgba(15,23,42,0.04)] p-1.5 flex flex-col gap-0.5"
		>
			{#each options as opt (opt.value)}
				{@const isSelected = opt.value === value}
				<button
					type="button"
					role="option"
					aria-selected={isSelected}
					onclick={() => choose(opt.value)}
					class="w-full flex items-center justify-between px-3 py-2 rounded text-[14px] transition-colors text-left cursor-pointer {isSelected
						? 'font-medium bg-primary-container text-primary'
						: 'text-on-surface hover:bg-surface'}"
				>
					<span class="flex items-center gap-2.5 min-w-0">
						{#if opt.dotClass}
							<span class="w-2 h-2 rounded-full shrink-0 {opt.dotClass}"></span>
						{/if}
						<span class="truncate">{opt.label}</span>
					</span>
					{#if isSelected}
						<span class="material-symbols-outlined text-[18px] text-primary shrink-0" aria-hidden="true">
							check
						</span>
					{/if}
				</button>
			{/each}
		</div>
	{/if}
</div>
